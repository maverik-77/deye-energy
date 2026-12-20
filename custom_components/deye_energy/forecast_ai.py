"""Pure-Python AI/ML helpers for the Deye Energy power forecast.

Everything in this module is deliberately independent of Home Assistant.  The
forecast keeps its explainable HDD model as the anchor; these helpers provide:

* a rolling-origin backtest harness;
* a small, deterministic gradient-boosted regression ensemble;
* calendar/weather/lag features built only from data available at prediction
  time;
* conformal residuals for P10/P50/P90 intervals;
* provider error weighting, regime detection and hierarchical reconciliation.

No third-party ML package is required, and no function starts a thread.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta
import math
from typing import Any, Callable, Iterable, Sequence

__all__ = [
    "FEATURE_NAMES",
    "MODEL_VERSION",
    "BacktestMetrics",
    "BacktestReport",
    "GradientBoostedRegressor",
    "adaptive_bias",
    "blend_provider_temperatures",
    "build_feature_matrix",
    "build_feature_row",
    "blend_predictions",
    "conformal_interval",
    "contextual_outlier_flags",
    "detect_regime",
    "is_uk_bank_holiday",
    "provider_blend_weights",
    "reconcile_totals",
    "rolling_backtest",
    "update_provider_scores",
    "weight_from_backtest",
]

MODEL_VERSION = "deye-ai-1"

FEATURE_NAMES: tuple[str, ...] = (
    "mean_temp_c",
    "hdd",
    "temp_min_c",
    "temp_max_c",
    "temp_range_c",
    "heating_hours",
    "day_of_week",
    "weekend",
    "bank_holiday",
    "day_of_year_sin",
    "day_of_year_cos",
    "regime_cold",
    "lag_1_kwh",
    "lag_7_kwh",
    "rolling_7_kwh",
    "rolling_14_kwh",
    "provider_code",
    "condition_code",
    "point_hour",
)


# ---------------------------------------------------------------------------
# Small pure-Python gradient boosting
# ---------------------------------------------------------------------------


@dataclass
class _TreeNode:
    value: float
    feature: int | None = None
    threshold: float | None = None
    left: "_TreeNode | None" = None
    right: "_TreeNode | None" = None

    def predict(self, row: Sequence[float]) -> float:
        if self.feature is None or self.threshold is None:
            return self.value
        index = int(self.feature)
        value = float(row[index]) if index < len(row) else 0.0
        branch = self.left if value <= self.threshold else self.right
        return branch.predict(row) if branch is not None else self.value


def _mean(values: Sequence[float]) -> float:
    return sum(values) / len(values) if values else 0.0


def _median(values: Sequence[float]) -> float:
    ordered = sorted(float(value) for value in values)
    if not ordered:
        return 0.0
    mid = len(ordered) // 2
    if len(ordered) % 2:
        return ordered[mid]
    return (ordered[mid - 1] + ordered[mid]) / 2.0


def _best_split(
    rows: Sequence[Sequence[float]],
    targets: Sequence[float],
    indices: Sequence[int],
    *,
    min_samples_leaf: int,
) -> tuple[int, float, tuple[int, ...], tuple[int, ...]] | None:
    if len(indices) < min_samples_leaf * 2:
        return None
    parent = sum(targets[index] for index in indices)
    parent_sq = sum(targets[index] ** 2 for index in indices)
    count = len(indices)
    best: tuple[float, int, float, tuple[int, ...], tuple[int, ...]] | None = None
    feature_count = len(FEATURE_NAMES)
    for feature in range(feature_count):
        values = sorted({float(rows[index][feature]) for index in indices})
        if len(values) < 2:
            continue
        thresholds = [(low + high) / 2.0 for low, high in zip(values, values[1:])]
        for threshold in thresholds:
            left = [index for index in indices if float(rows[index][feature]) <= threshold]
            if len(left) < min_samples_leaf or len(indices) - len(left) < min_samples_leaf:
                continue
            left_set = set(left)
            right = [index for index in indices if index not in left_set]
            if len(right) < min_samples_leaf:
                continue
            left_sum = sum(targets[index] for index in left)
            right_sum = parent - left_sum
            left_sq = sum(targets[index] ** 2 for index in left)
            right_sq = parent_sq - left_sq
            score = (
                parent_sq - parent**2 / count
                - (left_sq - left_sum**2 / len(left))
                - (right_sq - right_sum**2 / len(right))
            )
            if best is None or score > best[0]:
                best = (score, feature, threshold, tuple(left), tuple(right))
    if best is None:
        return None
    return best[1], best[2], best[3], best[4]


def _fit_tree(
    rows: Sequence[Sequence[float]],
    targets: Sequence[float],
    indices: Sequence[int],
    *,
    depth: int,
    max_depth: int,
    min_samples_leaf: int,
) -> _TreeNode:
    node = _TreeNode(value=_mean([targets[index] for index in indices]))
    if depth >= max_depth:
        return node
    split = _best_split(rows, targets, indices, min_samples_leaf=min_samples_leaf)
    if split is None:
        return node
    feature, threshold, left, right = split
    node.feature = feature
    node.threshold = threshold
    node.left = _fit_tree(
        rows,
        targets,
        left,
        depth=depth + 1,
        max_depth=max_depth,
        min_samples_leaf=min_samples_leaf,
    )
    node.right = _fit_tree(
        rows,
        targets,
        right,
        depth=depth + 1,
        max_depth=max_depth,
        min_samples_leaf=min_samples_leaf,
    )
    return node


class GradientBoostedRegressor:
    """A tiny deterministic regression ensemble suitable for HA's event loop."""

    def __init__(
        self,
        *,
        n_estimators: int = 24,
        learning_rate: float = 0.08,
        max_depth: int = 2,
        min_samples_leaf: int = 3,
    ) -> None:
        self.n_estimators = max(1, int(n_estimators))
        self.learning_rate = float(learning_rate)
        self.max_depth = max(1, int(max_depth))
        self.min_samples_leaf = max(1, int(min_samples_leaf))
        self.baseline = 0.0
        self.trees: list[_TreeNode] = []

    @staticmethod
    def _row(values: Sequence[float]) -> tuple[float, ...]:
        row = [0.0] * len(FEATURE_NAMES)
        for index, value in enumerate(values[: len(FEATURE_NAMES)]):
            try:
                number = float(value)
            except (TypeError, ValueError):
                number = 0.0
            row[index] = number if math.isfinite(number) else 0.0
        return tuple(row)

    def fit(self, rows: Sequence[Sequence[float]], targets: Sequence[float]) -> "GradientBoostedRegressor":
        matrix = [self._row(row) for row in rows]
        values = [float(target) for target in targets]
        if not matrix:
            self.baseline = 0.0
            self.trees = []
            return self
        self.baseline = _mean(values)
        predictions = [self.baseline] * len(values)
        self.trees = []
        indices = tuple(range(len(values)))
        for _ in range(self.n_estimators):
            residuals = [value - prediction for value, prediction in zip(values, predictions)]
            tree = _fit_tree(
                matrix,
                residuals,
                indices,
                depth=0,
                max_depth=self.max_depth,
                min_samples_leaf=self.min_samples_leaf,
            )
            for index, row in enumerate(matrix):
                predictions[index] += self.learning_rate * tree.predict(row)
            self.trees.append(tree)
        return self

    def predict(self, row: Sequence[float]) -> float:
        values = self._row(row)
        return self.baseline + self.learning_rate * sum(tree.predict(values) for tree in self.trees)

    def as_dict(self) -> dict[str, Any]:
        return {
            "version": MODEL_VERSION,
            "estimators": len(self.trees),
            "learning_rate": round(self.learning_rate, 4),
            "max_depth": self.max_depth,
            "baseline": round(self.baseline, 4),
        }


# ---------------------------------------------------------------------------
# Calendar helpers
# ---------------------------------------------------------------------------


def _easter(year: int) -> date:
    """Gregorian Easter Sunday, used for UK bank holiday derivation."""
    a = year % 19
    b = year // 100
    c = year % 100
    d = b // 4
    e = b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i = c // 4
    k = c % 4
    leap = (32 + 2 * e + 2 * i - h - k) % 7
    month_factor = (a + 11 * h + 22 * leap) // 451
    month = (h + leap - 7 * month_factor + 114) // 31
    day = ((h + leap - 7 * month_factor + 114) % 31) + 1
    return date(year, month, day)


def _observed(day: date) -> date:
    if day.weekday() == 5:
        return day + timedelta(days=2)
    if day.weekday() == 6:
        return day + timedelta(days=1)
    return day


def _last_weekday(year: int, month: int, weekday: int) -> date:
    if month == 12:
        candidate = date(year, month, 31)
    else:
        candidate = date(year, month + 1, 1) - timedelta(days=1)
    return candidate - timedelta(days=(candidate.weekday() - weekday) % 7)


def is_uk_bank_holiday(day: date) -> bool:
    """Return True for the usual England/Wales bank holidays."""
    year = day.year
    easter = _easter(year)
    may_day = date(year, 5, 1)
    first_may_monday = may_day + timedelta(days=(7 - may_day.weekday()) % 7)
    holidays = {
        _observed(date(year, 1, 1)),
        easter - timedelta(days=2),
        easter + timedelta(days=1),
        first_may_monday,
        _last_weekday(year, 5, 0),
        _last_weekday(year, 8, 0),
        _observed(date(year, 12, 25)),
        _observed(date(year, 12, 26)),
    }
    return day in holidays


# ---------------------------------------------------------------------------
# Features
# ---------------------------------------------------------------------------


def _sample_date(sample: Any) -> date | None:
    day = getattr(sample, "day", None)
    return day if isinstance(day, date) else None


def _sample_kwh(sample: Any) -> float | None:
    try:
        value = float(getattr(sample, "kwh"))
    except (TypeError, ValueError, AttributeError):
        return None
    return value if math.isfinite(value) else None


def _sample_temp(sample: Any) -> float | None:
    try:
        value = getattr(sample, "mean_temp_c")
    except AttributeError:
        return None
    if value is None:
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _weather_for(weather_by_date: dict[date, dict[str, Any]], day: date) -> dict[str, Any]:
    row = weather_by_date.get(day)
    return row if isinstance(row, dict) else {}


def _hourly_temperatures(row: dict[str, Any]) -> list[float]:
    values: list[float] = []
    for raw in row.get("hourly_temps_c") or []:
        try:
            number = float(raw)
        except (TypeError, ValueError):
            continue
        if math.isfinite(number):
            values.append(number)
    return values[:24]


def _temperature_bounds(sample: Any, row: dict[str, Any], mean_temp: float | None) -> tuple[float, float, float]:
    hourly = _hourly_temperatures(row)
    low = getattr(sample, "min_temp_c", None)
    high = getattr(sample, "max_temp_c", None)
    if low is None:
        low = min(hourly) if hourly else mean_temp
    if high is None:
        high = max(hourly) if hourly else mean_temp
    try:
        low_value = float(low) if low is not None else (mean_temp or 0.0)
        high_value = float(high) if high is not None else (mean_temp or 0.0)
    except (TypeError, ValueError):
        low_value = high_value = mean_temp or 0.0
    if not math.isfinite(low_value):
        low_value = mean_temp or 0.0
    if not math.isfinite(high_value):
        high_value = mean_temp or 0.0
    if high_value < low_value:
        low_value, high_value = high_value, low_value
    return low_value, high_value, high_value - low_value


def _provider_code(provider: str | None) -> float:
    value = str(provider or "").lower()
    if "pirate" in value:
        return 1.0
    if "tomorrow" in value:
        return 2.0
    if "meteo" in value or value.endswith("home"):
        return 0.0
    return 3.0


def _condition_code(row: dict[str, Any]) -> float:
    condition = str(row.get("condition") or "").lower()
    for name, code in (("rain", 1.0), ("cloud", 2.0), ("sunny", 3.0), ("clear", 4.0), ("snow", 5.0)):
        if name in condition:
            return code
    return 0.0


def detect_regime(samples: Sequence[Any]) -> str:
    """Return ``cold`` or ``mild`` from recent temperature/lag evidence."""
    ordered = [sample for sample in samples if _sample_date(sample) is not None]
    if not ordered:
        return "mild"
    recent = [_sample_temp(sample) for sample in ordered[-14:]]
    recent = [value for value in recent if value is not None]
    if not recent:
        return "mild"
    recent_mean = _mean(recent)
    return "cold" if recent_mean < 10.0 else "mild"


def build_feature_row(
    day: date,
    history: Sequence[Any],
    *,
    mean_temp_c: float | None,
    weather: dict[str, Any] | None = None,
    provider: str | None = None,
    point_hour: float | None = None,
) -> tuple[float, ...]:
    """Build one feature vector using only history and already-known weather."""
    weather = weather or {}
    ordered = sorted(
        (sample for sample in history if _sample_date(sample) is not None and _sample_date(sample) < day),
        key=_sample_date,
    )
    by_day = {_sample_date(sample): _sample_kwh(sample) for sample in ordered}
    values: list[float] = []

    def lag(days: int) -> float:
        target = day - timedelta(days=days)
        value = by_day.get(target)
        return float(value) if value is not None else 0.0

    def rolling(days: int) -> float:
        pool = [
            value
            for offset in range(1, days + 1)
            if (value := by_day.get(day - timedelta(days=offset))) is not None
        ]
        return _mean(pool)

    temp = float(mean_temp_c) if mean_temp_c is not None else 0.0
    low, high, spread = _temperature_bounds(history[-1] if history else None, weather, mean_temp_c)
    hourly = _hourly_temperatures(weather)
    heating_hours = float(sum(1 for value in hourly if value < 15.5)) if hourly else (15.5 - temp if temp < 15.5 else 0.0)
    regime = 1.0 if detect_regime(ordered) == "cold" else 0.0
    day_of_year = float(day.timetuple().tm_yday)
    values.extend(
        (
            temp,
            max(0.0, 15.5 - temp),
            low,
            high,
            spread,
            heating_hours,
            float(day.weekday()) / 6.0,
            1.0 if day.weekday() >= 5 else 0.0,
            1.0 if is_uk_bank_holiday(day) else 0.0,
            math.sin(2.0 * math.pi * day_of_year / 365.25),
            math.cos(2.0 * math.pi * day_of_year / 365.25),
            regime,
            lag(1),
            lag(7),
            rolling(7),
            rolling(14),
            _provider_code(provider),
            _condition_code(weather),
            float(point_hour) if point_hour is not None else 0.0,
        )
    )
    return tuple(values)


def build_feature_matrix(
    samples: Sequence[Any],
    weather_by_date: dict[date, dict[str, Any]] | None = None,
    provider: str | None = None,
) -> list[tuple[float, ...]]:
    """Build feature rows for a history window, strictly without future data."""
    weather_by_date = weather_by_date or {}
    ordered = sorted(
        (sample for sample in samples if _sample_date(sample) is not None),
        key=_sample_date,
    )
    rows: list[tuple[float, ...]] = []
    for index, sample in enumerate(ordered):
        day = _sample_date(sample)
        assert day is not None
        rows.append(
            build_feature_row(
                day,
                ordered[:index],
                mean_temp_c=_sample_temp(sample),
                weather=_weather_for(weather_by_date, day),
                provider=provider,
            )
        )
    return rows


# ---------------------------------------------------------------------------
# Backtesting and metrics
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class BacktestMetrics:
    name: str
    mae: float
    rmse: float
    bias: float
    count: int

    def as_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "mae": round(self.mae, 4),
            "rmse": round(self.rmse, 4),
            "bias": round(self.bias, 4),
            "count": self.count,
        }


@dataclass
class BacktestReport:
    metrics: list[BacktestMetrics] = field(default_factory=list)
    residuals: dict[str, list[float]] = field(default_factory=dict)
    winner: str | None = None
    min_train_days: int = 60
    folds: int = 30

    def as_dict(self) -> dict[str, Any]:
        return {
            "winner": self.winner,
            "min_train_days": self.min_train_days,
            "folds": self.folds,
            "models": [metric.as_dict() for metric in self.metrics],
        }


Predictor = Callable[[list[Any], Any, tuple[float, ...], dict[str, Any]], float]


def rolling_backtest(
    samples: Sequence[Any],
    weather_by_date: dict[date, dict[str, Any]],
    provider: str,
    predictors: dict[str, Predictor],
    *,
    min_train_days: int = 60,
    folds: int = 30,
) -> BacktestReport:
    """Evaluate predictors with strict rolling-origin, out-of-sample targets."""
    ordered = sorted(
        (sample for sample in samples if _sample_date(sample) is not None and _sample_kwh(sample) is not None),
        key=_sample_date,
    )
    report = BacktestReport(min_train_days=min_train_days, folds=folds)
    if not ordered or len(ordered) <= min_train_days or not predictors:
        return report
    start = max(min_train_days, len(ordered) - max(1, folds))
    errors: dict[str, list[float]] = {name: [] for name in predictors}
    for index in range(start, len(ordered)):
        train = ordered[:index]
        target = ordered[index]
        day = _sample_date(target)
        assert day is not None
        actual = _sample_kwh(target)
        assert actual is not None
        row = build_feature_row(
            day,
            train,
            mean_temp_c=_sample_temp(target),
            weather=_weather_for(weather_by_date, day),
            provider=provider,
        )
        context = {"weather_by_date": weather_by_date, "provider": provider}
        for name, predictor in predictors.items():
            try:
                predicted = float(predictor(train, target, row, context))
            except Exception:
                continue
            if math.isfinite(predicted):
                errors[name].append(actual - max(0.0, predicted))
    for name, residuals in errors.items():
        if not residuals:
            continue
        report.metrics.append(
            BacktestMetrics(
                name=name,
                mae=_mean([abs(value) for value in residuals]),
                rmse=math.sqrt(_mean([value * value for value in residuals])),
                bias=_mean(residuals),
                count=len(residuals),
            )
        )
        report.residuals[name] = residuals
    if report.metrics:
        report.winner = min(report.metrics, key=lambda metric: metric.mae).name
    return report


def weight_from_backtest(report: BacktestReport, *, challenger: str = "ensemble", baseline: str = "hdd", margin: float = 0.05) -> tuple[float, str]:
    """Return a bounded ensemble weight and the reason for it."""
    by_name = {metric.name: metric for metric in report.metrics}
    base = by_name.get(baseline)
    candidate = by_name.get(challenger)
    if base is None or candidate is None or base.mae <= 0 or candidate.count < 10:
        return 0.0, "insufficient_backtest"
    improvement = (base.mae - candidate.mae) / base.mae
    if improvement < margin:
        return 0.0, f"no_win:{improvement:.3f}"
    weight = min(0.75, max(0.0, improvement * 2.0))
    return weight, f"backtest_win:{improvement:.3f}"


def blend_predictions(baseline: float, challenger: float, weight: float) -> float:
    weight = min(1.0, max(0.0, float(weight)))
    return max(0.0, (1.0 - weight) * float(baseline) + weight * float(challenger))


def adaptive_bias(
    residuals: Sequence[tuple[date, float, float] | float],
    mean_kwh: float,
    *,
    window: int = 14,
    process_variance: float = 0.08,
    measurement_variance: float = 1.0,
    max_fraction: float = 0.25,
) -> float:
    """Track persistent residual drift with a small Kalman-style filter.

    Unlike a flat trailing mean, this distinguishes a one-off shock from a
    level shift: uncertain observations move the estimate only slightly while
    consistent residuals move it quickly.  A directional gate keeps a handful
    of alternating errors from producing a correction at all.
    """
    values: list[float] = []
    for item in list(residuals)[-max(1, int(window)):]:
        raw = item[1] - item[2] if isinstance(item, tuple) and len(item) >= 3 else item
        try:
            number = float(raw)
        except (TypeError, ValueError):
            continue
        if math.isfinite(number):
            values.append(number)
    if not values:
        return 0.0
    agreeing = sum(1 for value in values if value > 0) if sum(values) >= 0 else sum(1 for value in values if value < 0)
    if agreeing < max(2, math.ceil(len(values) * 0.5)):
        return 0.0
    estimate = 0.0
    variance = 1.0
    process = max(0.0, float(process_variance))
    measurement = max(0.01, float(measurement_variance))
    for value in values:
        variance += process
        gain = variance / (variance + measurement)
        estimate += gain * (value - estimate)
        variance *= 1.0 - gain
    cap = max(0.25, abs(float(mean_kwh)) * float(max_fraction))
    return max(-cap, min(cap, estimate))


def contextual_outlier_flags(
    samples: Sequence[Any],
    expected: Sequence[float | None],
    *,
    modified_z: float = 4.0,
    min_abs_deviation: float = 1.0,
    weather_by_date: dict[date, dict[str, Any]] | None = None,
) -> list[bool]:
    """Flag kWh residuals that remain implausible after weather context.

    A cold day with high use has a small residual against the weather model
    and is kept.  A meter reset, a holiday spike or a freak reading has a large
    residual even after temperature, weekday and lag context are considered.
    """
    weather_by_date = weather_by_date or {}
    deviations: list[float] = []
    for sample, expectation in zip(samples, expected):
        kwh = _sample_kwh(sample)
        base = None
        try:
            base = float(expectation) if expectation is not None else None
        except (TypeError, ValueError):
            base = None
        if base is None or not math.isfinite(base) or kwh is None:
            deviations.append(0.0)
            continue
        deviations.append(kwh - base)
    if not deviations:
        return []
    median = _median(deviations)
    mad = _median([abs(value - median) for value in deviations])
    scale = 1.4826 * mad if mad > 0 else 0.0
    if scale <= 0:
        mean_abs = sum(abs(value - median) for value in deviations) / len(deviations)
        scale = 1.2533 * mean_abs
    flags: list[bool] = []
    for sample, deviation in zip(samples, deviations):
        z_score = 0.6745 * (deviation - median) / scale if scale > 0 else 0.0
        flag = abs(z_score) > float(modified_z) and abs(deviation - median) >= float(min_abs_deviation)
        # A same-weekday lag guards against a whole cold spell being rejected:
        # a high day is only suspicious if it also broke from last week.
        day = _sample_date(sample)
        row = weather_by_date.get(day, {}) if day is not None else {}
        lag = row.get("lag_7_kwh")
        try:
            lag_value = float(lag) if lag is not None else None
        except (TypeError, ValueError):
            lag_value = None
        if flag and lag_value is not None and math.isfinite(lag_value):
            kwh = _sample_kwh(sample) or 0.0
            if kwh > 0 and lag_value > 0 and kwh <= max(3.0, lag_value * 2.5):
                flag = False
        flags.append(flag)
    return flags


# ---------------------------------------------------------------------------
# Uncertainty, providers and reconciliation
# ---------------------------------------------------------------------------


def _quantile(values: Sequence[float], fraction: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(float(value) for value in values)
    if len(ordered) == 1:
        return ordered[0]
    position = min(len(ordered) - 1, max(0.0, fraction * (len(ordered) - 1)))
    lower = int(math.floor(position))
    upper = int(math.ceil(position))
    if lower == upper:
        return ordered[lower]
    share = position - lower
    return ordered[lower] * (1.0 - share) + ordered[upper] * share


def conformal_interval(residuals: Sequence[float], prediction: float, *, coverage: float = 0.8) -> tuple[float, float]:
    """Return a bounded P10/P90 interval from out-of-sample residuals."""
    if not residuals:
        error = abs(float(prediction)) * 0.15
        return max(0.0, float(prediction) - error), float(prediction) + error
    low_error = abs(_quantile(residuals, (1.0 - coverage) / 2.0))
    high_error = abs(_quantile(residuals, 1.0 - (1.0 - coverage) / 2.0))
    return (
        max(0.0, float(prediction) - low_error),
        max(0.0, float(prediction) + high_error),
    )


def provider_blend_weights(scores: dict[str, float]) -> dict[str, float]:
    """Return inverse-error weights for providers with recorded scores."""
    usable = {
        str(name): max(0.01, float(value))
        for name, value in scores.items()
        if value is not None and math.isfinite(float(value)) and float(value) >= 0
    }
    if not usable:
        return {}
    inverse = {name: 1.0 / value for name, value in usable.items()}
    total = sum(inverse.values())
    return {name: value / total for name, value in inverse.items()}


def blend_provider_temperatures(
    day: Any,
    forecasts: dict[str, dict[Any, float]],
    scores: dict[str, float] | None = None,
) -> tuple[float | None, dict[str, float]]:
    """Return a score-weighted mean temperature and the weights actually used."""
    available: dict[str, float] = {}
    for provider, by_day in forecasts.items():
        value = by_day.get(day)
        if value is None:
            continue
        try:
            number = float(value)
        except (TypeError, ValueError):
            continue
        if math.isfinite(number):
            available[str(provider)] = number
    if not available:
        return None, {}
    weights = provider_blend_weights(scores or {})
    usable = {name: weight for name, weight in weights.items() if name in available}
    if not usable:
        total = len(available)
        usable = {name: 1.0 / total for name in available}
    normaliser = sum(usable.values()) or 1.0
    mean = sum(available[name] * weight for name, weight in usable.items()) / normaliser
    used = {name: round(weight / normaliser, 4) for name, weight in usable.items()}
    return round(mean, 3), used


def update_provider_scores(
    scores: dict[str, float],
    forecasts: dict[str, dict[Any, float]],
    actuals: dict[Any, float],
    *,
    decay: float = 0.9,
) -> dict[str, float]:
    """Update EWMA absolute error scores from completed days."""
    updated = dict(scores)
    for provider, by_day in forecasts.items():
        errors = []
        for day, predicted in by_day.items():
            actual = actuals.get(day)
            if actual is None:
                continue
            try:
                error = abs(float(predicted) - float(actual))
            except (TypeError, ValueError):
                continue
            if math.isfinite(error):
                errors.append(error)
        if not errors:
            continue
        mean_error = _mean(errors)
        previous = updated.get(str(provider))
        updated[str(provider)] = (
            float(decay) * float(previous) + (1.0 - float(decay)) * mean_error
            if previous is not None
            else mean_error
        )
    return updated


def reconcile_totals(values: dict[str, float], target_total: float) -> dict[str, float]:
    """Scale item values so they sum to a directly modelled total."""
    current = sum(max(0.0, float(value)) for value in values.values())
    if current <= 0 or target_total <= 0:
        return {key: max(0.0, float(value)) for key, value in values.items()}
    factor = float(target_total) / current
    return {key: round(max(0.0, float(value)) * factor, 3) for key, value in values.items()}
