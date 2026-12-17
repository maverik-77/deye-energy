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
    "DEFAULT_WEATHER_SLOPE_TABLE",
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
    "normalise_weather_slope_table",
    "sanitise_samples",
    "select_fit_window",
    "weather_slope_energy",
]

#: Outside temperature at which space heating demand is assumed to start.
HDD_BASE_C = 15.5

# Evidence note (checked 2026-12-16, last 60 complete days, Left+Right AC only):
# mean temp bands vs combined actual kWh/day (n): (0,5]=21.85 (16), (5,10]=14.85 (36), (10,15.5]=10.25 (9).
# Per-item linear HDD fits (R²): Left AC kwh=2.629+0.945*HDD (0.60), Right AC kwh=1.204+0.514*HDD (0.41).
# Empirical marginal slope rises in colder bands (~1.44 -> ~1.59 kWh/HDD), supporting a >1 multiplier below ~10C.
# Default table is calibrated to that shape; sub-zero multipliers remain extrapolated (no sub-zero days observed).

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

# Default global per-degree weather slope table.
# Each row applies when the daily mean temperature is at or below "max_temp_c".
# "multiplier" scales that degree's contribution relative to each item's own
# fitted linear slope:
#   effective_HDD = Σ(multiplier_band × degrees_in_band)
#   daily_kwh = intercept + slope * effective_HDD
# This keeps per-item calibration (slope/intercept from history) but makes the
# response nonlinear across temperature bands (colder bands can ramp faster).
# 1.0 = same as the plain linear HDD model.
# Defaults were sanity-checked against 60 days of actual Left/Right AC usage
# (the only weather-dependent items) vs mean outdoor temperature; sub-zero
# bands are extrapolated (no sub-zero days in that window).
# Per-degree global multipliers (max_temp_c is the upper bound °C for that degree band).
# Range covers -15..20C (36 rows) as used by the Weather slope editor; values above 15.5C
# have no HDD effect but are kept for a complete visual table.
DEFAULT_WEATHER_SLOPE_TABLE: tuple[dict[str, float], ...] = (
    {"max_temp_c": -15.0, "multiplier": 1.90},
    {"max_temp_c": -14.0, "multiplier": 1.88},
    {"max_temp_c": -13.0, "multiplier": 1.86},
    {"max_temp_c": -12.0, "multiplier": 1.84},
    {"max_temp_c": -11.0, "multiplier": 1.82},
    {"max_temp_c": -10.0, "multiplier": 1.80},
    {"max_temp_c": -9.0, "multiplier": 1.75},
    {"max_temp_c": -8.0, "multiplier": 1.70},
    {"max_temp_c": -7.0, "multiplier": 1.65},
    {"max_temp_c": -6.0, "multiplier": 1.60},
    {"max_temp_c": -5.0, "multiplier": 1.55},
    {"max_temp_c": -4.0, "multiplier": 1.50},
    {"max_temp_c": -3.0, "multiplier": 1.45},
    {"max_temp_c": -2.0, "multiplier": 1.40},
    {"max_temp_c": -1.0, "multiplier": 1.35},
    {"max_temp_c": 0.0, "multiplier": 1.30},
    {"max_temp_c": 1.0, "multiplier": 1.27},
    {"max_temp_c": 2.0, "multiplier": 1.24},
    {"max_temp_c": 3.0, "multiplier": 1.21},
    {"max_temp_c": 4.0, "multiplier": 1.18},
    {"max_temp_c": 5.0, "multiplier": 1.15},
    {"max_temp_c": 6.0, "multiplier": 1.12},
    {"max_temp_c": 7.0, "multiplier": 1.10},
    {"max_temp_c": 8.0, "multiplier": 1.07},
    {"max_temp_c": 9.0, "multiplier": 1.04},
    {"max_temp_c": 10.0, "multiplier": 1.02},
    {"max_temp_c": 11.0, "multiplier": 1.01},
    {"max_temp_c": 12.0, "multiplier": 1.00},
    {"max_temp_c": 13.0, "multiplier": 0.99},
    {"max_temp_c": 14.0, "multiplier": 0.98},
    {"max_temp_c": 15.0, "multiplier": 0.98},
    {"max_temp_c": 16.0, "multiplier": 0.98},
    {"max_temp_c": 17.0, "multiplier": 0.98},
    {"max_temp_c": 18.0, "multiplier": 0.98},
    {"max_temp_c": 19.0, "multiplier": 0.98},
    {"max_temp_c": 20.0, "multiplier": 0.98},
)


@dataclass(frozen=True)
class DailySample:
    """One complete day of measured energy use and its mean temperature."""

    day: date
    kwh: float
    mean_temp_c: float | None = None


def _coerce_float(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number):
        return None
    return number


def normalise_weather_slope_table(value: Any) -> list[dict[str, float]]:
    """Return a validated, temperature-ordered global slope table.

    Rows are dictionaries with ``max_temp_c`` (upper bound, inclusive) and a
    per-degree factor.  The factor key is ``multiplier`` (preferred) or the
    legacy ``kwh_per_degree_day`` name.  The factor scales each item's own
    fitted linear slope for degrees in that band (1.0 = linear HDD).  Invalid
    rows are ignored; the result is sorted coldest-to-warmest.
    """
    if isinstance(value, (list, tuple)):
        items = list(value)
    else:
        return []
    rows: list[dict[str, float]] = []
    for row in items:
        if not isinstance(row, dict):
            continue
        max_temp = _coerce_float(row.get("max_temp_c"))
        rate = _coerce_float(row.get("multiplier"))
        if rate is None:
            rate = _coerce_float(row.get("kwh_per_degree_day"))
        if max_temp is None or rate is None:
            continue
        max_temp = max(-40.0, min(30.0, max_temp))
        rate = max(0.0, min(10.0, rate))
        rows.append({"max_temp_c": round(max_temp, 1), "multiplier": round(rate, 4)})
    rows.sort(key=lambda item: item["max_temp_c"])
    # Deduplicate by max_temp_c keeping the last explicit row.
    deduped: list[dict[str, float]] = []
    for row in rows:
        if deduped and deduped[-1]["max_temp_c"] == row["max_temp_c"]:
            deduped[-1] = row
        else:
            deduped.append(row)
    return deduped


def weather_slope_energy(
    mean_temp_c: float | None,
    table: Sequence[dict[str, Any]] | None,
    *,
    base: float = HDD_BASE_C,
) -> float | None:
    """Return effective heating-degree-days from a per-degree multiplier table.

    The table is integrated piecewise from the day's mean temperature up to
    ``base``: each band contributes ``multiplier * degrees_in_band``.  The
    result is an *effective HDD* value that scales each item's own fitted slope
    (``kwh = intercept + slope * effective_hdd``).  This keeps per-item
    calibration but makes the response nonlinear across bands (colder bands can
    have a higher multiplier, so 0→-5 adds more than 10→5).  Returns ``None``
    when no usable table is provided (caller falls back to linear HDD).
    """
    rows = normalise_weather_slope_table(list(table) if isinstance(table, list) else table)
    if not rows:
        return None
    if mean_temp_c is None:
        return 0.0
    temp = _coerce_float(mean_temp_c)
    if temp is None:
        return 0.0
    if temp >= base:
        return 0.0

    effective_hdd = 0.0
    prev_bound = -273.15
    for row in rows:
        upper = min(float(row["max_temp_c"]), base)
        multiplier = max(0.0, float(row.get("multiplier", 1.0)))
        lo = max(temp, prev_bound)
        hi = min(upper, base)
        if hi > lo:
            effective_hdd += multiplier * (hi - lo)
        prev_bound = float(row["max_temp_c"])
        if prev_bound >= base:
            break
    # Extend the last band's multiplier up to base if the table stops short.
    if prev_bound < base and temp < base:
        last_multiplier = max(0.0, float(rows[-1].get("multiplier", 1.0)))
        lo = max(temp, prev_bound)
        if base > lo:
            effective_hdd += last_multiplier * (base - lo)
    return max(0.0, effective_hdd)


def daily_effective_hdd_from_hourly(
    hourly_temps_c: Sequence[Any] | None,
    table: Sequence[dict[str, Any]] | None,
    *,
    base: float = HDD_BASE_C,
) -> float | None:
    """Return mean effective HDD computed from hourly temperatures.

    This is the true 24-hour dynamic calculation: each hour's temperature is
    converted to effective HDD via the slope table, then averaged over the day.
    Averaging hourly HDD contributions preserves the fitted per-day kWh scale
    (``kwh = intercept + slope * mean_hourly_effective_hdd``).  Returns None
    when no usable hourly temperatures or no usable table are available.
    """
    rows = normalise_weather_slope_table(list(table) if isinstance(table, list) else table)
    if not rows or not hourly_temps_c:
        return None
    values: list[float] = []
    for raw in hourly_temps_c:
        temp = _coerce_float(raw)
        if temp is None:
            continue
        eff = weather_slope_energy(temp, rows, base=base)
        if eff is None:
            eff = heating_degree_days(temp, base)
        values.append(max(0.0, float(eff)))
    if not values:
        return None
    return sum(values) / len(values)


def hourly_usage_profile(
    hourly_temps_c: Sequence[Any] | None,
    *,
    fit: "FitResult",
    daily_kwh: float,
    table: Sequence[dict[str, Any]] | None,
    base: float = HDD_BASE_C,
) -> list[dict[str, Any]]:
    """Build a 24-point hourly usage profile for a forecast day.

    Each point contains the hour index, temperature (when known) and the
    predicted kWh share for that hour.  The shares sum to ``daily_kwh``.  When
    hourly temperatures are missing the daily total is spread evenly.
    """
    temps: list[float | None] = []
    for raw in (hourly_temps_c or []):
        temps.append(_coerce_float(raw))
    # keep up to 24 points in order
    temps = temps[:24]
    total = max(0.0, float(daily_kwh))
    if not temps:
        return []

    weights: list[float] = []
    for temp in temps:
        if temp is None:
            weights.append(1.0)
            continue
        if fit.weather_sensitive:
            eff = weather_slope_energy(temp, table, base=base)
            if eff is None:
                eff = heating_degree_days(temp, base)
            raw_kwh = fit.intercept + fit.slope * max(0.0, float(eff))
        else:
            raw_kwh = fit.intercept
        # weight by modelled demand (clamped small positive so distribution exists)
        weights.append(max(0.05, float(raw_kwh)))

    weight_sum = sum(weights) or 1.0
    profile: list[dict[str, Any]] = []
    for idx, (temp, weight) in enumerate(zip(temps, weights)):
        share = total * (weight / weight_sum)
        profile.append({
            "hour": idx,
            "temp_c": round(temp, 2) if temp is not None else None,
            "kwh": round(share, 4),
        })
    return profile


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

    def predict(
        self,
        mean_temp_c: float | None,
        weather_slope_table: Sequence[dict[str, Any]] | None = None,
    ) -> float:
        """Return the modelled daily energy in kWh, never below zero.

        When a global per-degree weather slope table is supplied, it provides
        an effective HDD (band multipliers × degrees) so colder bands can
        contribute more per degree than mild bands, while preserving this
        item's own fitted slope/intercept.  Otherwise the plain linear HDD
        slope is used (legacy behaviour).
        """
        if self.weather_sensitive:
            effective_hdd = weather_slope_energy(mean_temp_c, weather_slope_table)
            if effective_hdd is not None:
                value = self.intercept + self.slope * effective_hdd
            else:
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
    weather_slope_table: Sequence[dict[str, Any]] | None = None,
) -> list[float]:
    """Return one modelled kWh value per forecast day."""
    return [
        round(max(0.0, fit.predict(mean_temp, weather_slope_table) + float(bias)), 3)
        for _day, mean_temp in forecast_days
    ]


def _iso(value: Any) -> str | None:
    if isinstance(value, date):
        return value.isoformat()
    return None
