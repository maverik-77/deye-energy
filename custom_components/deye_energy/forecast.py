"""Weather-compensated daily energy forecast for Deye Energy.

This module is deliberately free of Home Assistant imports.  The model is a
single heating-degree-day regression per measured circuit::

    daily_kwh = intercept + slope * max(0, HDD_BASE_C - daily_mean_temperature)

Only a circuit that is flagged as weather dependent, whose fitted slope is
positive and whose coefficient of determination clears ``MIN_WEATHER_R2``, is
treated as weather sensitive; every other circuit (including those marked not
weather dependent) falls back to the mean of the fit window.  A short, weighted
residual correction is applied on top of the fitted model when the last few
days disagree with it in a consistent direction.

The helpers are pure functions so the maths can be unit tested without a
recorder, an event loop or a running Home Assistant instance.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
import math
from typing import Any, Iterable, Sequence

__all__ = [
    "BIAS_HALF_LIFE_DAYS",
    "BIAS_WINDOW_DAYS",
    "DEFAULT_FIT_DAYS",
    "HDD_BASE_C",
    "MAX_BIAS_FRACTION",
    "MIN_FIT_DAYS",
    "MIN_WEATHER_DAYS",
    "MIN_WEATHER_R2",
    "DailySample",
    "FitResult",
    "compute_bias",
    "fit_daily_model",
    "forecast_series",
    "heating_degree_days",
    "sanitise_samples",
    "select_fit_window",
]

#: Outside temperature at which space heating demand is assumed to start.
HDD_BASE_C = 15.5

#: Number of complete days used to fit each circuit.
DEFAULT_FIT_DAYS = 60

#: A regression needs this many days before its slope is trusted.
MIN_FIT_DAYS = 7

#: Weather sensitivity additionally needs this many days of overlap.
MIN_WEATHER_DAYS = 14

#: Minimum R² before the fitted slope replaces the flat mean.
MIN_WEATHER_R2 = 0.25

#: Residual correction looks at this many trailing days.
BIAS_WINDOW_DAYS = 5

#: Exponential half-life, in days, for weighting the residual history.
BIAS_HALF_LIFE_DAYS = 2.5

#: Bias is capped at this fraction of the circuit mean, with a floor of 0.25 kWh.
MAX_BIAS_FRACTION = 0.25


@dataclass(frozen=True)
class DailySample:
    """One complete day of measured energy use and its mean temperature."""

    day: date
    kwh: float
    mean_temp_c: float | None = None


@dataclass(frozen=True)
class FitResult:
    """The selected daily model for one circuit."""

    slope: float
    intercept: float
    r2: float
    mae: float
    days_used: int
    mean_kwh: float
    weather_sensitive: bool

    def predict(self, mean_temp_c: float | None) -> float:
        """Return the modelled daily energy in kWh, never below zero."""
        if self.weather_sensitive:
            value = self.intercept + self.slope * heating_degree_days(mean_temp_c)
        else:
            value = self.intercept
        return max(0.0, float(value))

    def as_dict(self) -> dict[str, Any]:
        return {
            "slope": round(float(self.slope), 4),
            "intercept": round(float(self.intercept), 4),
            "r2": round(float(self.r2), 3),
            "mae": round(float(self.mae), 3),
            "days_used": int(self.days_used),
            "mean_kwh": round(float(self.mean_kwh), 3),
            "weather_sensitive": bool(self.weather_sensitive),
        }


def heating_degree_days(mean_temp_c: float | None, base: float = HDD_BASE_C) -> float:
    """Return heating degree days for a daily mean temperature."""
    if mean_temp_c is None:
        return 0.0
    try:
        value = float(mean_temp_c)
    except (TypeError, ValueError):
        return 0.0
    if not math.isfinite(value):
        return 0.0
    return max(0.0, float(base) - value)


def _median(values: Sequence[float]) -> float:
    ordered = sorted(float(value) for value in values)
    count = len(ordered)
    if count == 0:
        return 0.0
    middle = count // 2
    if count % 2:
        return ordered[middle]
    return (ordered[middle - 1] + ordered[middle]) / 2.0


def sanitise_samples(
    samples: Iterable[DailySample],
    *,
    modified_z: float = 3.5,
    ratio_guard: float = 6.0,
) -> tuple[list[DailySample], list[dict[str, Any]]]:
    """Drop meter resets and absurd daily changes before fitting.

    Negative deltas are meter resets (the statistics "change" goes negative when
    a total resets).  Positive outliers are rejected with a modified z-score,
    with an extra ratio guard so a single huge value can never dominate a short
    window.  Missing values are left for :func:`fit_daily_model`, which ignores
    samples without a temperature.
    """
    rejected: list[dict[str, Any]] = []
    candidates: list[tuple[DailySample, float]] = []
    for sample in samples:
        day = getattr(sample, "day", None)
        try:
            kwh = float(sample.kwh)
        except (TypeError, ValueError):
            rejected.append({"date": _iso(day), "value": getattr(sample, "kwh", None), "reason": "invalid"})
            continue
        if not math.isfinite(kwh):
            rejected.append({"date": _iso(day), "value": kwh, "reason": "invalid"})
            continue
        if kwh < 0:
            rejected.append({"date": _iso(day), "value": round(kwh, 3), "reason": "negative"})
            continue
        candidates.append((sample, kwh))

    if not candidates:
        return [], rejected

    median = _median([kwh for _, kwh in candidates])
    mad = _median([abs(kwh - median) for _, kwh in candidates])
    if mad > 0:
        scale = 1.4826 * mad
    else:
        mean_abs = sum(abs(kwh - median) for _, kwh in candidates) / len(candidates)
        scale = 1.2533 * mean_abs

    kept: list[DailySample] = []
    for sample, kwh in candidates:
        outlier = False
        if scale > 0 and 0.6745 * (kwh - median) / scale > modified_z:
            outlier = True
        elif (
            median > 0
            and kwh > median * ratio_guard
            and kwh - median > 3.0 * (scale or median)
        ):
            outlier = True
        if outlier:
            rejected.append({"date": _iso(sample.day), "value": round(kwh, 3), "reason": "outlier"})
            continue
        kept.append(sample)
    return kept, rejected


def select_fit_window(
    samples: Iterable[DailySample],
    *,
    today: date,
    days: int = DEFAULT_FIT_DAYS,
) -> list[DailySample]:
    """Return the most recent complete days, oldest first."""
    complete = [sample for sample in samples if sample.day < today]
    complete.sort(key=lambda sample: sample.day)
    limit = max(1, int(days))
    return complete[-limit:]


def fit_daily_model(
    samples: Sequence[DailySample],
    *,
    weather_sensitive: bool = True,
    min_r2: float = MIN_WEATHER_R2,
    min_weather_days: int = MIN_WEATHER_DAYS,
    min_fit_days: int = MIN_FIT_DAYS,
) -> FitResult:
    """Fit ``kwh = intercept + slope * HDD`` and select the final model.

    ``weather_sensitive=False`` skips the regression entirely and returns the
    flat window mean, which is the intended model for appliances whose use is
    driven by habit rather than by outside temperature.
    """
    usable: list[DailySample] = []
    for sample in samples:
        if weather_sensitive and sample.mean_temp_c is None:
            continue
        try:
            kwh = float(sample.kwh)
        except (TypeError, ValueError):
            continue
        if math.isfinite(kwh):
            usable.append(sample)

    count = len(usable)
    if count == 0:
        return FitResult(0.0, 0.0, 0.0, 0.0, 0, 0.0, False)

    values = [float(sample.kwh) for sample in usable]
    mean_kwh = sum(values) / count
    if not weather_sensitive:
        mae = sum(abs(value - mean_kwh) for value in values) / count
        return FitResult(0.0, mean_kwh, 0.0, mae, count, mean_kwh, False)
    if count < max(1, int(min_fit_days)):
        return FitResult(0.0, mean_kwh, 0.0, 0.0, count, mean_kwh, False)

    xs = [heating_degree_days(sample.mean_temp_c) for sample in usable]
    mean_x = sum(xs) / count
    sxx = sum((x - mean_x) ** 2 for x in xs)
    if sxx <= 1e-9:
        mae = sum(abs(value - mean_kwh) for value in values) / count
        return FitResult(0.0, mean_kwh, 0.0, mae, count, mean_kwh, False)

    sxy = sum((x - mean_x) * (value - mean_kwh) for x, value in zip(xs, values))
    syy = sum((value - mean_kwh) ** 2 for value in values)
    slope = sxy / sxx
    intercept = mean_kwh - slope * mean_x
    r2 = 0.0 if syy <= 1e-12 else (sxy * sxy) / (sxx * syy)

    weather_sensitive = (
        slope > 0
        and count >= max(1, int(min_weather_days))
        and r2 >= float(min_r2)
    )
    if weather_sensitive:
        predictions = [max(0.0, intercept + slope * x) for x in xs]
    else:
        slope = 0.0
        intercept = mean_kwh
        predictions = [mean_kwh] * count

    mae = sum(abs(value - predicted) for value, predicted in zip(values, predictions)) / count
    return FitResult(
        slope=float(slope),
        intercept=float(intercept),
        r2=float(r2),
        mae=float(mae),
        days_used=count,
        mean_kwh=float(mean_kwh),
        weather_sensitive=bool(weather_sensitive),
    )


def compute_bias(
    history: Iterable[tuple[date, float, float]],
    *,
    window: int = BIAS_WINDOW_DAYS,
    mean_kwh: float = 0.0,
    min_observations: int = 3,
    half_life: float = BIAS_HALF_LIFE_DAYS,
    max_fraction: float = MAX_BIAS_FRACTION,
) -> float:
    """Return a capped, weighted residual correction for the fitted model.

    ``history`` holds ``(day, actual_kwh, predicted_kwh)`` triples for the most
    recent complete days.  The correction is only applied when at least
    ``min_observations`` days inside the window agree on its direction.
    """
    ordered = sorted(
        (item for item in history if item and item[0] is not None),
        key=lambda item: item[0],
    )
    if not ordered:
        return 0.0
    latest = ordered[-1][0]
    recent = [item for item in ordered if (latest - item[0]).days < max(1, int(window))]
    if len(recent) < max(2, int(min_observations)):
        return 0.0

    weights: list[float] = []
    residuals: list[float] = []
    for day, actual, predicted in recent:
        age = max(0, (latest - day).days)
        weights.append(0.5 ** (age / max(0.1, float(half_life))))
        residuals.append(float(actual) - float(predicted))

    total_weight = sum(weights)
    if total_weight <= 0:
        return 0.0
    bias = sum(weight * residual for weight, residual in zip(weights, residuals)) / total_weight
    if abs(bias) < 1e-9:
        return 0.0

    direction = bias > 0
    agreeing = sum(
        1
        for residual in residuals
        if abs(residual) > 1e-9 and (residual > 0) == direction
    )
    required = max(int(min_observations), int(math.ceil(len(residuals) * 0.6)))
    if agreeing < required:
        return 0.0

    cap = max(0.25, abs(float(mean_kwh)) * float(max_fraction))
    return max(-cap, min(cap, bias))


def forecast_series(
    fit: FitResult,
    forecast_days: Sequence[tuple[date, float | None]],
    *,
    bias: float = 0.0,
) -> list[float]:
    """Return one modelled kWh value per forecast day."""
    return [
        round(max(0.0, fit.predict(mean_temp) + float(bias)), 3)
        for _day, mean_temp in forecast_days
    ]


def _iso(value: Any) -> str | None:
    if isinstance(value, date):
        return value.isoformat()
    return None
