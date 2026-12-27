"""Unit tests for the weather-compensated daily power forecast."""

from __future__ import annotations

import asyncio
import copy
from datetime import date, datetime, timedelta, timezone
import importlib.util
import math
from pathlib import Path
import sys
import types
from unittest import mock

import pytest

from test_manager_logic import make_runtime, manager as manager_module

entity_map = manager_module.entity_map


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "deye_energy_forecast", ROOT / "custom_components" / "deye_energy" / "forecast.py"
)
assert SPEC and SPEC.loader
forecast = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = forecast
SPEC.loader.exec_module(forecast)

DailySample = forecast.DailySample


def _series(days: int, *, start: date = date(2026, 5, 1)):
    return [start + timedelta(days=index) for index in range(days)]


# ---------------------------------------------------------------------------
# Heating degree days
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "value,expected",
    [
        (10.0, 5.5),
        (15.5, 0.0),
        (20.0, 0.0),
        (None, 0.0),
        (float("nan"), 0.0),
        ("nope", 0.0),
    ],
)
def test_heating_degree_days(value, expected):
    assert forecast.heating_degree_days(value) == pytest.approx(expected)


# ---------------------------------------------------------------------------
# Sanitisation
# ---------------------------------------------------------------------------


def test_sanitise_drops_negative_and_non_finite():
    rows = [
        DailySample(date(2026, 5, 1), 10.0, 8.0),
        DailySample(date(2026, 5, 2), -900.0, 8.0),
        DailySample(date(2026, 5, 3), float("nan"), 8.0),
        DailySample(date(2026, 5, 4), 11.0, 7.0),
    ]
    kept, rejected = forecast.sanitise_samples(rows)
    assert [sample.day for sample in kept] == [date(2026, 5, 1), date(2026, 5, 4)]
    reasons = {item["reason"] for item in rejected}
    assert reasons == {"negative", "invalid"}


def test_sanitise_drops_a_single_absurd_outlier():
    rows = [DailySample(day, 10.0, 8.0) for day in _series(10)]
    rows[4] = DailySample(rows[4].day, 400.0, 8.0)
    kept, rejected = forecast.sanitise_samples(rows)
    assert len(kept) == 9
    assert [item["reason"] for item in rejected] == ["outlier"]
    assert rejected[0]["value"] == 400.0


def test_sanitise_keeps_all_normal_values():
    rows = [DailySample(day, 8.0 + index * 0.2, 8.0) for index, day in enumerate(_series(8))]
    kept, rejected = forecast.sanitise_samples(rows)
    assert len(kept) == len(rows)
    assert rejected == []


def test_model_relative_sanitise_keeps_high_use_cold_day():
    days = _series(20)
    rows = []
    expected = []
    for index, day in enumerate(days):
        temp = 12.0 if index % 3 else 2.0
        rows.append(DailySample(day, 3.0 + forecast.heating_degree_days(temp), temp))
        expected.append(3.0 + forecast.heating_degree_days(temp))
    # A genuinely cold day uses 24 kWh, exactly as the model predicts.
    rows[3] = DailySample(days[3], 24.0, 2.0)
    expected[3] = 24.0
    kept, rejected = forecast.sanitise_samples(
        rows, expected=expected, modified_z=4.0, min_abs_deviation=1.0
    )
    assert len(kept) == len(rows)
    assert rejected == []


def test_model_relative_sanitise_keeps_cold_day_alongside_spike():
    days = _series(20)
    rows = []
    expected = []
    for index, day in enumerate(days):
        temp = 12.0 if index % 3 else 2.0
        value = 3.0 + forecast.heating_degree_days(temp)
        rows.append(DailySample(day, value, temp))
        expected.append(value)
    rows[3] = DailySample(days[3], 24.0, 2.0)
    expected[3] = 24.0
    rows[9] = DailySample(days[9], 95.0, 12.0)
    expected[9] = 3.0
    kept, rejected = forecast.sanitise_samples(
        rows, expected=expected, modified_z=4.0, min_abs_deviation=1.0
    )
    assert {sample.day for sample in kept} == set(days) - {days[9]}
    assert [item["value"] for item in rejected] == [95.0]


def test_model_relative_sanitise_drops_implausible_spike():
    days = _series(20)
    rows = [DailySample(day, 5.0, 10.0) for day in days]
    expected = [5.0] * len(days)
    expected[7] = 5.0
    rows[7] = DailySample(days[7], 90.0, 10.0)
    kept, rejected = forecast.sanitise_samples(
        rows, expected=expected, modified_z=4.0, min_abs_deviation=1.0
    )
    assert len(kept) == len(rows) - 1
    assert rejected[0]["date"] == days[7].isoformat()
    assert rejected[0]["value"] == 90.0


def test_time_of_use_weights_learn_evening_peak():
    days = []
    for index in range(7):
        bucket = [0.1] * 24
        bucket[18] = 2.0
        bucket[19] = 1.5
        days.append(bucket)
    weights = forecast.time_of_use_weights(days)
    assert weights is not None
    assert len(weights) == 24
    assert sum(weights) == pytest.approx(1.0)
    assert weights[18] > weights[0] * 5
    assert weights[19] > weights[0] * 3


def test_time_of_use_weights_needs_history():
    assert forecast.time_of_use_weights([[0.5] * 24]) is None
    assert forecast.time_of_use_weights([[None] * 24] * 5) is None


def test_walk_forward_residuals_predict_without_self():
    rows = _synthetic_days(days=40)
    residuals = forecast.walk_forward_residuals(rows, weather_sensitive=True, folds=5, min_train_days=14)
    assert len(residuals) == 5
    for (day, actual, predicted), original in zip(residuals, rows[-5:]):
        assert day == original.day
        assert actual == original.kwh
        # Predictions are fitted from earlier days only, so noise in the target
        # day does not shift its own prediction.
        assert predicted > 0


def test_walk_forward_residuals_excludes_weather_days_without_temperature():
    rows = _synthetic_days(days=40)
    rows[-1] = DailySample(rows[-1].day, 10.0, None)
    residuals = forecast.walk_forward_residuals(rows, weather_sensitive=True, folds=5, min_train_days=14)
    assert all(day != rows[-1].day for day, _, _ in residuals)


def test_model_selection_prefers_weather_when_validated():
    rows = _synthetic_days(days=40)
    fit, residuals = forecast.select_model_by_walk_forward(rows, folds=5, min_train_days=14)
    assert fit.weather_sensitive is True
    assert len(residuals) == 5


def test_model_selection_rejects_flat_history():
    rows = [DailySample(day, 5.0 + (index % 2) * 0.1, 2.0 + index % 12) for index, day in enumerate(_series(40))]
    fit, residuals = forecast.select_model_by_walk_forward(rows, folds=5, min_train_days=14)
    assert fit.weather_sensitive is False
    assert len(residuals) == 5


def test_hourly_profile_uses_learned_time_of_use():
    fit = forecast.FitResult(0.0, 1.0, 0.0, 0.0, 30, 1.0, False)
    temps = [10.0] * 24
    weights = [1e-5] * 24
    weights[8] = 1.0
    profile = forecast.hourly_usage_profile(temps, fit=fit, daily_kwh=24.0, table=None, time_of_use=weights)
    assert sum(point["kwh"] for point in profile) == pytest.approx(24.0, abs=0.01)
    assert profile[8]["kwh"] > profile[0]["kwh"] * 10


# ---------------------------------------------------------------------------
# Fit window
# ---------------------------------------------------------------------------


def test_fit_window_excludes_today_and_truncates():
    today = date(2026, 7, 1)
    rows = [DailySample(today - timedelta(days=offset), 5.0, 8.0) for offset in range(0, 90)]
    window = forecast.select_fit_window(rows, today=today, days=60)
    assert len(window) == 60
    assert all(sample.day < today for sample in window)
    assert window[0].day == today - timedelta(days=60)
    assert window[-1].day == today - timedelta(days=1)
    assert window == sorted(window, key=lambda sample: sample.day)


# ---------------------------------------------------------------------------
# Model fit
# ---------------------------------------------------------------------------


def _synthetic_days(days=60, *, intercept=2.0, slope=1.5, noise=0.0):
    rows = []
    for index, day in enumerate(_series(days)):
        mean_temp = 2.0 + (index % 12)  # 2..13 °C, all below the 15.5 °C base
        kwh = intercept + slope * forecast.heating_degree_days(mean_temp)
        if noise:
            kwh += (index % 2) * noise
        rows.append(DailySample(day, kwh, mean_temp))
    return rows


def test_fit_detects_weather_sensitivity():
    rows = _synthetic_days()
    fit = forecast.fit_daily_model(rows)
    assert fit.weather_sensitive is True
    assert fit.slope == pytest.approx(1.5, rel=0.02)
    assert fit.r2 > 0.99
    assert fit.days_used == len(rows)
    assert fit.predict(2.0) > fit.predict(12.0)


def test_fit_ignores_weather_when_item_is_not_weather_dependent():
    rows = _synthetic_days()
    fit = forecast.fit_daily_model(rows, weather_sensitive=False)
    assert fit.weather_sensitive is False
    assert fit.slope == 0.0
    assert fit.days_used == len(rows)
    # A flat mean model predicts the same value at every temperature.
    assert fit.predict(2.0) == pytest.approx(fit.predict(12.0))
    assert fit.predict(2.0) == pytest.approx(fit.mean_kwh)


def test_fit_non_weather_keeps_samples_without_temperature():
    rows = _daily_samples(10) + [DailySample(date(2026, 7, 1), 4.0, None)]
    fit = forecast.fit_daily_model(rows, weather_sensitive=False)
    assert fit.days_used == len(rows)


def test_fit_falls_back_to_mean_without_weather_signal():
    rows = [DailySample(day, 4.0 + (index % 3) * 0.1, 2.0 + index % 12) for index, day in enumerate(_series(40))]
    fit = forecast.fit_daily_model(rows)
    assert fit.weather_sensitive is False
    assert fit.slope == 0.0
    assert fit.predict(0.0) == pytest.approx(fit.intercept)
    assert fit.predict(14.0) == pytest.approx(fit.intercept)


def test_fit_requires_enough_days():
    rows = _synthetic_days(days=4)
    fit = forecast.fit_daily_model(rows)
    assert fit.weather_sensitive is False
    assert fit.days_used == 4
    assert fit.slope == 0.0


def test_fit_ignores_samples_without_temperature():
    rows = _synthetic_days()
    rows.append(DailySample(date(2026, 8, 1), 99.0, None))
    fit = forecast.fit_daily_model(rows)
    assert fit.days_used == 60


def test_fit_with_no_samples_is_safe():
    fit = forecast.fit_daily_model([])
    assert fit.days_used == 0
    assert fit.predict(3.0) == 0.0


def test_fit_predict_never_negative():
    fit = forecast.FitResult(slope=5.0, intercept=-4.0, r2=0.9, mae=0.1, days_used=60, mean_kwh=2.0, weather_sensitive=True)
    assert fit.predict(15.5) == 0.0  # HDD 0 -> -4 clamped


# ---------------------------------------------------------------------------
# Bias correction
# ---------------------------------------------------------------------------


def test_bias_needs_agreement():
    base = date(2026, 6, 1)
    agreeing = [(base + timedelta(days=index), 12.0, 10.0) for index in range(5)]
    assert forecast.compute_bias(agreeing, mean_kwh=10.0) == pytest.approx(2.0)

    mixed = [
        (base + timedelta(days=0), 12.0, 10.0),
        (base + timedelta(days=1), 8.0, 10.0),
        (base + timedelta(days=2), 12.0, 10.0),
    ]
    assert forecast.compute_bias(mixed, mean_kwh=10.0) == 0.0


def test_bias_is_capped():
    base = date(2026, 6, 1)
    history = [(base + timedelta(days=index), 100.0, 10.0) for index in range(5)]
    bias = forecast.compute_bias(history, mean_kwh=10.0)
    assert bias == pytest.approx(max(0.25, 10.0 * forecast.MAX_BIAS_FRACTION))


def test_bias_ignores_stale_days():
    base = date(2026, 6, 1)
    history = [(base + timedelta(days=index), 12.0, 10.0) for index in range(10)]
    # Only the last window (5 days) counts, still agreeing.
    assert forecast.compute_bias(history, mean_kwh=10.0) > 0


# ---------------------------------------------------------------------------
# Forecast series
# ---------------------------------------------------------------------------


def test_forecast_series_clamps_and_rounds():
    fit = forecast.FitResult(slope=1.0, intercept=5.0, r2=0.8, mae=0.1, days_used=60, mean_kwh=8.0, weather_sensitive=True)
    days = [(date(2026, 7, 1), 5.0), (date(2026, 7, 2), 20.0)]
    series = forecast.forecast_series(fit, days, bias=0.5)
    # HDD(5) = 10.5 -> 5 + 10.5 + 0.5 = 16.0 ; HDD(20) = 0 -> 5 + 0 + 0.5 = 5.5
    assert series == [16.0, 5.5]


def test_forecast_series_never_negative_with_bias():
    fit = forecast.FitResult(slope=0.0, intercept=1.0, r2=0.0, mae=0.0, days_used=10, mean_kwh=1.0, weather_sensitive=False)
    series = forecast.forecast_series(fit, [(date(2026, 7, 1), 5.0)], bias=-5.0)
    assert series == [0.0]


# ---------------------------------------------------------------------------
# Manager payload assembly
# ---------------------------------------------------------------------------


def _runtime_with_weather():
    runtime = make_runtime()
    today = runtime.hass.states  # touch the fixture so the helper is obviously used
    assert today is not None
    return runtime


def _items(*rows):
    """Build forecast items shaped like ``power_forecast_items`` output."""
    if not rows:
        rows = (
            ("left_ac", "Left AC", True),
            ("right_ac", "Right AC", True),
            ("unifi", "UniFi", False),
            ("washing_machine", "Washing machine", False),
            ("dryer", "Dryer", False),
        )
    return [
        {
            "key": key,
            "label": label,
            "entity_id": f"sensor.{key}",
            "weather_dependent": weather,
        }
        for key, label, weather in rows
    ]


def _daily_samples(days=60, base=date(2026, 7, 18)):
    return [
        DailySample(base - timedelta(days=offset), 5.0 + (offset % 5), 5.0 + (offset % 10))
        for offset in range(1, days + 1)
    ]


def test_build_power_forecast_payload_shape():
    runtime = _runtime_with_weather()
    # The manager uses ha_now(); the fake clock is 2026-07-18.
    fake_today = date(2026, 7, 18)
    items = _items()
    samples = {item["key"]: _daily_samples() for item in items}
    weather = [
        (fake_today + timedelta(days=offset), 4.0 + offset, "sunny" if offset % 2 else "rainy")
        for offset in range(7)
    ]
    payload = runtime.build_power_forecast(items, samples, weather)

    assert payload["status"] == "ok"
    assert len(payload["daily"]) == 7
    assert len(payload["devices"]) == 5
    assert payload["fit_days"] == 60
    assert payload["today"]["date"] == fake_today.isoformat()
    assert payload["tomorrow"]["date"] == (fake_today + timedelta(days=1)).isoformat()
    yesterday = payload["yesterday"]
    assert yesterday["date"] == (fake_today - timedelta(days=1)).isoformat()
    assert set(yesterday["devices"]) == {item["key"] for item in items}
    assert yesterday["total"] == pytest.approx(
        sum(value for value in yesterday["devices"].values() if value is not None), abs=0.01
    )
    assert all(value == pytest.approx(6.0) for value in yesterday["devices"].values())
    hindsight = yesterday["forecast"]
    assert set(hindsight["devices"]) == {item["key"] for item in items}
    assert all(
        value is not None and value >= 0 for value in hindsight["devices"].values()
    )
    assert hindsight["complete"] is True
    assert hindsight["total"] == pytest.approx(
        sum(hindsight["devices"].values()), abs=0.01
    )
    # The measured mean comes from the probe; nothing was stored as forecast
    # for this synthetic day, so the forecast mean stays unknown.
    assert yesterday["temperature"] == pytest.approx(6.0)
    assert hindsight["temperature"] is None
    assert yesterday["hourly_temps_c"] == []
    assert set(payload["totals"]) == {item["key"] for item in items}
    assert payload["week_total"] == pytest.approx(
        sum(payload["totals"].values()), abs=0.01
    )
    assert all(math.isfinite(value) and value >= 0 for value in payload["totals"].values())
    for row in payload["daily"]:
        assert set(row["devices"]) == {item["key"] for item in items}
        assert row["total"] == pytest.approx(sum(row["devices"].values()), abs=0.01)
    for device in payload["devices"]:
        assert device["days_used"] == 60
        assert device["label"]
    assert payload["temperature_entity"] == runtime.power_forecast_temperature_entity()


def test_build_power_forecast_publishes_yesterday_actual_hourly_temps():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    items = _items(("left_ac", "Left AC", True))
    samples = {item["key"]: _daily_samples() for item in items}
    weather = [
        {
            "date": fake_today,
            "mean_temp": 10.0,
            "condition": "sunny",
            "hourly_temps_c": [10.0] * 24,
        }
    ]
    payload = runtime.build_power_forecast(
        items,
        samples,
        weather,
        yesterday_hourly_actual_temp={0: 3.25, 12: 7.5, 23: 2.0},
    )
    hourly = payload["yesterday"]["hourly_temps_c"]
    assert len(hourly) == 24
    assert hourly[0] == pytest.approx(3.25)
    assert hourly[1] is None
    assert hourly[12] == pytest.approx(7.5)
    assert hourly[23] == pytest.approx(2.0)
    # Actual hourly observations must not replace the forecast hourly profile
    # used by the model for the forecast day.
    assert payload["daily"][0]["hourly_temps_c"] == [10.0] * 24


def test_collect_power_forecast_samples_reads_live_current_hour_and_yesterday_hourly():
    from datetime import datetime as dt, timezone

    fake_now = dt(2026, 7, 18, 12, 30, tzinfo=timezone.utc)
    runtime = _runtime_with_weather()
    temperature_id = "sensor.probe"
    runtime.hass.states.values[temperature_id] = types.SimpleNamespace(
        state="7.81", attributes={"unit_of_measurement": "°C"}
    )
    calls = []

    def statistics_during_period(hass, start, end, ids, period, unit, types_req):
        calls.append((set(ids), period, set(types_req)))
        if period == "day":
            if temperature_id in ids:
                return {
                    temperature_id: [
                        {"start": "2026-07-17T00:00:00+00:00", "mean": 8.0, "min": 2.0, "max": 12.0},
                        {"start": "2026-07-18T00:00:00+00:00", "mean": 5.0, "min": 3.0, "max": 7.0},
                    ]
                }
            return {
                "sensor.left_ac": [
                    {"start": "2026-07-17T00:00:00+00:00", "mean": 1000.0},
                ]
            }
        if period == "hour":
            if temperature_id in ids:
                return {
                    temperature_id: [
                        {"start": "2026-07-17T05:00:00+00:00", "mean": 4.25},
                        {"start": "2026-07-17T23:00:00+00:00", "mean": 2.5},
                        {"start": "2026-07-18T09:00:00+00:00", "mean": 5.5},
                        {"start": "2026-07-18T11:00:00+00:00", "mean": 6.25},
                    ]
                }
            return {"sensor.left_ac": []}
        return {}

    class _Recorder:
        async def async_add_executor_job(self, func, *args):
            return func(*args)

    recorder_module = types.ModuleType("homeassistant.components.recorder")
    recorder_module.get_instance = lambda hass: _Recorder()
    statistics_module = types.ModuleType("homeassistant.components.recorder.statistics")
    statistics_module.statistics_during_period = statistics_during_period
    with mock.patch.dict(
        sys.modules,
        {
            "homeassistant.components.recorder": recorder_module,
            "homeassistant.components.recorder.statistics": statistics_module,
        },
    ), mock.patch.object(manager_module, "ha_now", return_value=fake_now):
        collected = asyncio.run(
            runtime.async_collect_power_forecast_samples(
                [
                    {
                        "key": "left_ac",
                        "label": "Left AC",
                        "entity_id": "sensor.left_ac",
                        "weather_dependent": False,
                    }
                ],
                temperature_id,
            )
        )
    assert len(calls) == 4
    assert collected["today_hourly_actual_temp"][9] == pytest.approx(5.5)
    assert collected["today_hourly_actual_temp"][11] == pytest.approx(6.25)
    # The in-progress hour comes from the probe's live state.
    assert collected["today_hourly_actual_temp"][12] == pytest.approx(7.81)
    assert collected["yesterday_hourly_actual_temp"] == {5: 4.25, 23: 2.5}


def test_build_power_forecast_point_mode_forecasts_daily_total_without_hourly_profile():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    point_item = _items(("washer", "Washer", False))[0]
    point_item["usage_mode"] = "point"
    full_day_item = _items(("fridge", "Fridge", False))[0]
    items = [point_item, full_day_item]
    samples = {item["key"]: _daily_samples() for item in items}
    weather = [
        {
            "date": fake_today + timedelta(days=offset),
            "mean_temp": 10.0,
            "condition": "sunny",
            "hourly_temps_c": [10.0] * 24,
        }
        for offset in range(7)
    ]

    payload = runtime.build_power_forecast(items, samples, weather)

    assert payload["status"] == "ok"
    metadata = {device["key"]: device for device in payload["devices"]}
    assert metadata["washer"]["usage_mode"] == "point"
    assert metadata["fridge"]["usage_mode"] == "24h"

    for row in payload["daily"]:
        # Both items have the same flat fitted daily total: point mode now
        # reports the full daily total at day level (so the bar chart shows
        # it), while keeping every hourly cell at zero — no per-hour
        # forecast for a switch-on/switch-off appliance.
        assert row["devices"]["washer"] == pytest.approx(row["devices"]["fridge"], abs=0.01)
        assert row["devices"]["washer"] > 0
        point_profile = [hour["devices"]["washer"] for hour in row["hourly"]]
        full_profile = [hour["devices"]["fridge"] for hour in row["hourly"]]
        assert len(point_profile) == 24
        assert all(value == 0 for value in point_profile)
        assert all(value > 0 for value in full_profile)
        # The day total combines both types: hourly sum (24h item only)
        # plus the point item's full daily total.
        assert row["total"] == pytest.approx(
            round(sum(hour["kwh"] for hour in row["hourly"]) + row["devices"]["washer"], 3),
            abs=1e-9,
        )
        assert row["calc_mode"] == "hourly"


def test_build_power_forecast_daily_total_matches_hourly_cells():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    items = _items()
    samples = {item["key"]: _daily_samples() for item in items}
    weather = [
        {
            "date": fake_today + timedelta(days=offset),
            "mean_temp": 10.0,
            "condition": "sunny",
            "hourly_temps_c": [10.0] * 24,
        }
        for offset in range(7)
    ]
    payload = runtime.build_power_forecast(items, samples, weather)
    assert payload["status"] == "ok"
    for row in payload["daily"]:
        assert len(row["hourly"]) == 24
        assert row["total"] == pytest.approx(
            round(sum(hour["kwh"] for hour in row["hourly"]), 3), abs=1e-9
        )


def test_build_power_forecast_without_yesterday_sample_reports_none():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    items = _items(("left_ac", "Left AC", False))
    yesterday_day = fake_today - timedelta(days=1)
    samples = {
        item["key"]: [sample for sample in _daily_samples() if sample.day != yesterday_day]
        for item in items
    }
    weather = [(fake_today + timedelta(days=offset), 6.0, "sunny") for offset in range(7)]
    payload = runtime.build_power_forecast(items, samples, weather)
    assert payload["yesterday"] is None


def test_build_power_forecast_hindcast_ignores_yesterday_actual():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    yesterday_day = fake_today - timedelta(days=1)
    items = _items(("server", "Server", False))
    prior = [
        DailySample(fake_today - timedelta(days=offset), 1.0 + (offset % 3), 4.0 + (offset % 8))
        for offset in range(2, 61)
    ]
    weather = [(fake_today + timedelta(days=offset), 6.0, "sunny") for offset in range(7)]

    def forecast_for(actual: float) -> float | None:
        samples = {"server": [*prior, DailySample(yesterday_day, actual, 6.0)]}
        payload = runtime.build_power_forecast(items, samples, weather)
        return payload["yesterday"]["forecast"]["devices"]["server"]

    # The hindcast refits without yesterday, so a different actual cannot move
    # the value the model would have predicted for it.
    low = forecast_for(1.0)
    high = forecast_for(9.0)
    assert low is not None and low > 0
    assert low == high


def test_build_power_forecast_hindcast_without_temperature_reports_none():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    yesterday_day = fake_today - timedelta(days=1)
    items = _items(("heater", "Heater", True))
    prior = [
        DailySample(
            fake_today - timedelta(days=offset),
            2.0 + 1.5 * forecast.heating_degree_days(float(offset % 12)),
            float(offset % 12),
        )
        for offset in range(2, 61)
    ]
    # Prior days carry temperatures, but yesterday's probe reading is missing,
    # so a weather-sensitive model cannot be evaluated for it.
    samples = {"heater": [*prior, DailySample(yesterday_day, 4.0, None)]}
    weather = [(fake_today + timedelta(days=offset), 6.0, "sunny") for offset in range(7)]
    payload = runtime.build_power_forecast(items, samples, weather)

    hindsight = payload["yesterday"]["forecast"]
    assert payload["yesterday"]["temperature"] is None
    assert hindsight["devices"]["heater"] is None
    assert hindsight["complete"] is False
    assert hindsight["total"] is None
    assert hindsight["temperature"] is None


def test_build_power_forecast_hindcast_without_prior_history_reports_none():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    yesterday_day = fake_today - timedelta(days=1)
    items = _items(("server", "Server", False))
    samples = {"server": [DailySample(yesterday_day, 3.5, 6.0)]}
    weather = [(fake_today + timedelta(days=offset), 6.0, "sunny") for offset in range(7)]
    payload = runtime.build_power_forecast(items, samples, weather)

    hindsight = payload["yesterday"]["forecast"]
    assert hindsight["devices"]["server"] is None
    assert hindsight["complete"] is False
    assert hindsight["total"] is None


def test_build_power_forecast_reports_stored_forecast_temperature():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    yesterday_day = fake_today - timedelta(days=1)
    runtime.power_forecast_temperatures = {yesterday_day.isoformat(): 3.4}
    items = _items(("server", "Server", False))
    samples = {"server": _daily_samples()}
    weather = [(fake_today + timedelta(days=offset), 6.0, "sunny") for offset in range(7)]
    payload = runtime.build_power_forecast(items, samples, weather)

    yesterday = payload["yesterday"]
    # Measured mean from the probe, forecast mean from the stored publication.
    assert yesterday["temperature"] == pytest.approx(6.0)
    assert yesterday["forecast"]["temperature"] == pytest.approx(3.4)


def test_remember_power_forecast_temperatures_stores_and_prunes():
    runtime = _runtime_with_weather()
    today = date(2026, 7, 18)
    days = [
        (today, 4.0, "sunny"),
        (today + timedelta(days=1), None, "sunny"),
        (today - timedelta(days=90), 3.0, "rain"),
    ]
    assert runtime.remember_power_forecast_temperatures(days) is True
    assert runtime.power_forecast_temperatures == {today.isoformat(): 4.0}

    # Repeating a publication is not a change, old dates are pruned, and
    # second-decimal noise is rounded away before it is compared.
    assert runtime.remember_power_forecast_temperatures(days) is False
    assert runtime.power_forecast_temperatures == {today.isoformat(): 4.0}
    assert runtime.remember_power_forecast_temperatures([(today, 4.004, "sunny")]) is False
    assert runtime.remember_power_forecast_temperatures([(today, 5.2, "sunny")]) is True
    assert runtime.power_forecast_temperatures[today.isoformat()] == 5.2


def test_forecast_temperature_days_rejects_bad_payloads():
    parse = manager_module.DeyeEnergyRuntime._forecast_temperature_days
    assert parse(None) == {}
    assert parse({}) == {}
    assert parse({"days": []}) == {}
    assert parse({"days": {"2026-07-17": "4.5"}}) == {"2026-07-17": 4.5}
    assert parse({"days": {"2026-07-17": None, "2026-07-18": "x"}}) == {}


def test_build_power_forecast_without_weather_reports_no_weather():
    runtime = _runtime_with_weather()
    payload = runtime.build_power_forecast(_items(), {}, [])
    assert payload["status"] == "no_weather"
    assert payload["daily"] == []
    assert payload["errors"]


def test_build_power_forecast_without_history_reports_insufficient():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    items = _items()
    weather = [(fake_today + timedelta(days=offset), 6.0, "cloudy") for offset in range(7)]
    payload = runtime.build_power_forecast(items, {item["key"]: [] for item in items}, weather)
    assert payload["status"] == "insufficient_history"
    assert payload["errors"]


def test_build_power_forecast_dynamic_items_and_weather_flags():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    # Two items only: one weather dependent, one flat.
    items = _items(("hall_heater", "Hall heater", True), ("server", "Server", False))
    items[1]["entity_id"] = "sensor.server_power"
    # Weather-dependent history has a clear temperature slope; the flat item
    # does not, and its own history is a constant 1.5 kWh a day.
    heater_rows = [
        DailySample(
            fake_today - timedelta(days=offset),
            2.0 + 1.5 * forecast.heating_degree_days(2.0 + (offset % 12)),
            2.0 + (offset % 12),
        )
        for offset in range(1, 61)
    ]
    samples = {
        "hall_heater": heater_rows,
        "server": [
            DailySample(fake_today - timedelta(days=offset), 1.5, 5.0 + (offset % 10))
            for offset in range(1, 61)
        ],
    }
    weather = [
        (fake_today + timedelta(days=offset), 4.0 + offset, "sunny")
        for offset in range(7)
    ]
    payload = runtime.build_power_forecast(items, samples, weather)

    assert [device["key"] for device in payload["devices"]] == ["hall_heater", "server"]
    assert payload["devices"][0]["weather_dependent"] is True
    assert payload["devices"][0]["weather_sensitive"] is True
    assert payload["devices"][1]["weather_dependent"] is False
    # A non-weather item never regresses, even though its history has a slope
    # opportunity: it is the flat mean.
    assert payload["devices"][1]["weather_sensitive"] is False
    assert payload["devices"][1]["slope"] == 0.0
    # The flat mean is 1.5 kWh/day, but the AI layer's total reconciliation
    # scales the daily sums to the direct total model.
    reconciliation = payload["model"]["reconciliation"]
    assert payload["totals"]["server"] == pytest.approx(
        10.5 * reconciliation["scale"], abs=0.1
    )
    # Colder forecast days use more for the heater, fewer for the server flat line.
    cold_total = next(
        row["devices"]["hall_heater"] for row in payload["daily"] if row["date"] == fake_today.isoformat()
    )
    warm_total = next(
        row["devices"]["hall_heater"]
        for row in payload["daily"]
        if row["mean_temp"] is not None and row["mean_temp"] >= 10.0
    )
    assert cold_total > warm_total


def test_build_power_forecast_uses_custom_labels_and_entities():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    items = [{"key": "custom", "label": "Custom load", "entity_id": "sensor.custom_power", "weather_dependent": False}]
    samples = {"custom": _daily_samples()}
    weather = [(fake_today, 8.0, "sunny")]
    payload = runtime.build_power_forecast(items, samples, weather)
    assert payload["devices"][0]["label"] == "Custom load"
    assert payload["devices"][0]["energy_entity"] == "sensor.custom_power"
    assert payload["devices"][0]["power_entity"] == "sensor.custom_power"
    assert payload["devices"][0]["source_entity"] == "sensor.custom_power"


def test_hourly_statistics_helpers_parse_period_and_kwh():
    runtime = _runtime_with_weather()
    from datetime import datetime as dt, time as dtime, timezone

    stamp = dt(2026, 7, 17, 8, 0, tzinfo=timezone.utc)
    assert runtime._statistic_period_day_hour(stamp) == (date(2026, 7, 17), 8)
    assert runtime._statistic_period_day_hour(stamp.timestamp()) == (date(2026, 7, 17), 8)
    assert runtime._statistic_period_day_hour(stamp.isoformat()) == (date(2026, 7, 17), 8)
    assert runtime._statistic_period_day_hour("bad") == (None, None)

    assert runtime._statistic_hourly_kwh({"change": 2.4, "mean": 2400.0}) == pytest.approx(2.4)
    assert runtime._statistic_hourly_kwh({"mean": 1500.0}) == pytest.approx(1.5)
    assert runtime._statistic_hourly_kwh({}) is None

    # A week's hourly readings with a strong 08:00 peak produce a learned
    # time-of-use profile; weekend rows are separate.
    hourly_rows = []
    weekdays = []
    day = date(2026, 7, 17)
    while len(weekdays) < 5:
        if day.weekday() < 5:
            weekdays.append(day)
        day -= timedelta(days=1)
    for day in weekdays:
        for hour in range(24):
            hourly_rows.append(
                {"start": dt.combine(day, dtime(hour), tzinfo=timezone.utc), "mean": 2000.0 if hour == 8 else 100.0}
            )
    per_day: dict = {}
    for row in hourly_rows:
        day, hour = runtime._statistic_period_day_hour(row["start"])
        kwh = runtime._statistic_hourly_kwh(row)
        per_day.setdefault(day, [None] * 24)[hour] = kwh
    weekday = forecast.time_of_use_weights(
        [bucket for day, bucket in per_day.items() if day.weekday() < 5]
    )
    weekend = forecast.time_of_use_weights(
        [bucket for day, bucket in per_day.items() if day.weekday() >= 5]
    )
    assert weekday is not None and weekend is None
    assert weekday[8] > weekday[0] * 5


def test_build_power_forecast_uses_learned_hourly_shape():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    items = _items(("washer", "Washer", False))
    samples = {item["key"]: _daily_samples() for item in items}
    shape = [1e-5] * 24
    shape[8] = 1.0
    hourly_profiles = {"washer": {"weekday": shape, "weekend": shape}}
    weather = [
        {"date": fake_today + timedelta(days=offset), "mean_temp": 10.0, "condition": "cloudy", "hourly_temps_c": [10.0] * 24}
        for offset in range(7)
    ]
    payload = runtime.build_power_forecast(items, samples, weather, hourly_profiles=hourly_profiles)
    hourly = payload["daily"][0]["hourly"]
    assert sum(point["kwh"] for point in hourly) == pytest.approx(payload["daily"][0]["total"], abs=0.05)
    assert hourly[8]["kwh"] > hourly[0]["kwh"] * 10


def test_statistic_daily_kwh_prefers_change_then_power_mean():
    runtime = _runtime_with_weather()
    # An energy meter exposes a cumulative daily change.
    assert runtime._statistic_daily_kwh({"change": 4.2, "mean": 10.0}) == pytest.approx(4.2)
    # A power sensor has only the mean; it is integrated over 24 hours.
    assert runtime._statistic_daily_kwh({"mean": 1000.0}) == pytest.approx(24.0)
    assert runtime._statistic_daily_kwh({"mean": 500.0}) == pytest.approx(12.0)
    # A zero-mean power day is a real 0 kWh day, not a rejection.
    assert runtime._statistic_daily_kwh({"mean": 0.0}) == pytest.approx(0.0)
    assert runtime._statistic_daily_kwh({}) is None
    assert runtime._statistic_daily_kwh({"mean": float("nan")}) is None


def test_power_forecast_items_follow_power_flow_home_rows():
    runtime = _runtime_with_weather()
    display = entity_map.power_flow_display()
    original = copy.deepcopy(display.get("node_detail_layout"))
    try:
        display["node_detail_layout"] = {
            "home": [
                {"builtin": "home_energy"},
                {"label": "Left AC", "entity": "sensor.left_power", "format": "num", "weather_dependent": True},
                {"label": "Shed", "entity": "sensor.shed_power", "format": "num"},
                # Duplicate entities are ignored; blank entities are skipped.
                {"label": "Left AC again", "entity": "sensor.left_power", "format": "num"},
                {"label": "Blank", "entity": "", "format": "num"},
            ]
        }
        with mock.patch.object(entity_map, "power_flow_display", return_value=display):
            items = runtime.power_forecast_items()
        assert [item["key"] for item in items] == ["left_ac", "shed"]
        assert [item["label"] for item in items] == ["Left AC", "Shed"]
        assert items[0]["weather_dependent"] is True
        assert items[1]["weather_dependent"] is False
    finally:
        display["node_detail_layout"] = original


def test_power_forecast_items_read_usage_mode():
    runtime = _runtime_with_weather()
    display = {
        "node_detail_layout": {
            "home": [
                {"label": "Kettle", "entity": "sensor.kettle", "usage_mode": "point"},
                {"label": "Fridge", "entity": "sensor.fridge", "usage_mode": "24h"},
                # Invalid values fall back to the whole-day model.
                {"label": "Shed", "entity": "sensor.shed", "usage_mode": "hourly"},
                {"label": "Dryer", "entity": "sensor.dryer"},
            ]
        }
    }
    with mock.patch.object(entity_map, "power_flow_display", return_value=display):
        items = runtime.power_forecast_items()
    assert [item["usage_mode"] for item in items] == ["point", "24h", "24h", "24h"]
    assert all("usage_mode" in item for item in items)


def test_power_forecast_items_read_bar_colours():
    runtime = _runtime_with_weather()
    display = {
        "node_detail_layout": {
            "home": [
                {"label": "Left AC", "entity": "sensor.left", "color_dark": "#111111", "color_light": "#222222"},
                {"label": "Right AC", "entity": "sensor.right"},
                {"label": "Dryer", "entity": "sensor.dryer", "color_dark": "not-a-colour"},
                {"label": "Kettle", "entity": "sensor.kettle"},
            ]
        }
    }
    with mock.patch.object(entity_map, "power_flow_display", return_value=display):
        items = runtime.power_forecast_items()
    assert (items[0]["color_dark"], items[0]["color_light"]) == ("#111111", "#222222")
    assert (items[1]["color_dark"], items[1]["color_light"]) == ("#6366F1", "#4F46E5")
    assert (items[2]["color_dark"], items[2]["color_light"]) == ("#FB7185", "#E11D48")
    assert items[3]["color_dark"] == "" and items[3]["color_light"] == ""


def test_build_power_forecast_carries_bar_colours():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    items = [{
        "key": "left_ac", "label": "Left AC", "entity_id": "sensor.left_power",
        "weather_dependent": False, "color_dark": "#38BDF8", "color_light": "#0284C7",
    }]
    payload = runtime.build_power_forecast(items, {"left_ac": _daily_samples()}, [(fake_today, 8.0, "sunny")])
    assert payload["devices"][0]["color_dark"] == "#38BDF8"
    assert payload["devices"][0]["color_light"] == "#0284C7"


def test_power_forecast_items_deduplicate_slug_collisions():
    runtime = _runtime_with_weather()
    display = {
        "node_detail_layout": {
            "home": [
                {"label": "Left AC", "entity": "sensor.a", "format": "num"},
                # Same slug after trimming/lower-casing, so a numeric suffix is used.
                {"label": "Left AC ", "entity": "sensor.b", "format": "num"},
            ]
        }
    }
    with mock.patch.object(entity_map, "power_flow_display", return_value=display):
        items = runtime.power_forecast_items()
    assert [item["key"] for item in items] == ["left_ac", "left_ac_2"]


def test_power_forecast_items_read_node_details_when_layout_absent():
    runtime = _runtime_with_weather()
    display = {
        "node_details": {
            "home": [
                {"label": "Fridge", "entity": "sensor.fridge", "format": "num", "weather_dependent": True}
            ]
        }
    }
    with mock.patch.object(entity_map, "power_flow_display", return_value=display):
        items = runtime.power_forecast_items()
    assert [(item["key"], item["entity_id"], item["weather_dependent"]) for item in items] == [
        ("fridge", "sensor.fridge", True)
    ]


def test_power_forecast_items_fall_back_to_bundled_rows():
    runtime = _runtime_with_weather()
    display = {"node_detail_layout": {}, "node_details": {}}
    with mock.patch.object(entity_map, "power_flow_display", return_value=display):
        items = runtime.power_forecast_items()
    assert [item["key"] for item in items] == [
        "left_ac",
        "right_ac",
        "unifi",
        "washing_machine",
        "dryer",
    ]
    assert [item["weather_dependent"] for item in items] == [True, True, False, False, False]


def test_power_forecast_slug_is_stable_and_bounded():
    slug = manager_module._power_forecast_slug
    assert slug("Left AC") == "left_ac"
    assert slug("  Washing machine! ") == "washing_machine"
    assert slug("") == ""
    assert slug("a" * 40) == "a" * 32


def test_power_forecast_temperature_entity_configured_and_default():
    runtime = _runtime_with_weather()
    configured = {"entities": {"forecast_temperature": "sensor.custom_probe"}}
    with mock.patch.object(entity_map, "power_flow_display", return_value=configured):
        assert runtime.power_forecast_temperature_entity() == "sensor.custom_probe"
    with mock.patch.object(entity_map, "power_flow_display", return_value={"entities": {}}):
        assert (
            runtime.power_forecast_temperature_entity()
            == manager_module.POWER_FORECAST_TEMPERATURE_ENTITY
        )


def test_async_update_power_forecast_caches_until_config_or_force():
    runtime = _runtime_with_weather()
    items = [
        {"key": "fridge", "label": "Fridge", "entity_id": "sensor.fridge", "weather_dependent": False}
    ]
    payload = {"status": "ok", "week_total": 1.0}
    collect = mock.AsyncMock(return_value={})
    build = mock.Mock(return_value=payload)
    runtime.power_forecast = {}
    runtime.weather_daily_forecast = [
        {"datetime": "2026-07-18T00:00:00+00:00", "temperature": 20.0, "templow": 10.0}
    ]
    with mock.patch.object(runtime, "power_forecast_items", return_value=items), mock.patch.object(
        runtime, "power_forecast_temperature_entity", return_value="sensor.temp"
    ), mock.patch.object(
        runtime, "async_collect_power_forecast_samples", collect
    ), mock.patch.object(
        runtime, "build_power_forecast", build
    ), mock.patch.object(
        runtime, "_notify_update_for", mock.Mock()
    ):
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 1
        # Same config, same weather and an ok status: no refit.
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 1
        # Force always refits.
        asyncio.run(runtime.async_update_power_forecast(force=True))
        assert collect.await_count == 2
        # A changed item list invalidates the signature and refits.
        items.append(
            {"key": "shed", "label": "Shed", "entity_id": "sensor.shed", "weather_dependent": False}
        )
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 3


def test_async_update_power_forecast_refits_when_local_hour_changes():
    runtime = _runtime_with_weather()
    items = [
        {"key": "fridge", "label": "Fridge", "entity_id": "sensor.fridge", "weather_dependent": False}
    ]
    runtime.power_forecast = {"status": "ok", "week_total": 1.0}
    runtime.weather_daily_forecast = [
        {"datetime": "2026-07-18T00:00:00+00:00", "temperature": 20.0, "templow": 10.0}
    ]
    collect = mock.AsyncMock(return_value={})
    build = mock.Mock(return_value={"status": "ok", "week_total": 1.0})
    now = {"value": datetime(2026, 7, 18, 12, 0, tzinfo=timezone.utc)}
    with mock.patch.object(runtime, "power_forecast_items", return_value=items), mock.patch.object(
        runtime, "power_forecast_temperature_entity", return_value="sensor.temp"
    ), mock.patch.object(
        runtime, "async_collect_power_forecast_samples", collect
    ), mock.patch.object(
        runtime, "build_power_forecast", build
    ), mock.patch.object(
        runtime, "_notify_update_for", mock.Mock()
    ), mock.patch.object(
        manager_module, "ha_now", side_effect=lambda: now["value"]
    ):
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 1
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 1
        # A new local hour refreshes today_detail's elapsed/current-hour data.
        now["value"] = datetime(2026, 7, 18, 13, 0, tzinfo=timezone.utc)
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 2


def test_async_update_power_forecast_refits_on_slope_table_change():
    runtime = _runtime_with_weather()
    items = [
        {"key": "fridge", "label": "Fridge", "entity_id": "sensor.fridge", "weather_dependent": False}
    ]
    runtime.power_forecast = {"status": "ok", "week_total": 1.0}
    runtime.weather_daily_forecast = [
        {"datetime": "2026-07-18T00:00:00+00:00", "temperature": 20.0, "templow": 10.0}
    ]
    collect = mock.AsyncMock(return_value={})
    build = mock.Mock(return_value={"status": "ok", "week_total": 1.0})
    table = {"rows": list(manager_module.DEFAULT_WEATHER_SLOPE_TABLE)}
    with mock.patch.object(runtime, "power_forecast_items", return_value=items), mock.patch.object(
        runtime, "power_forecast_temperature_entity", return_value="sensor.temp"
    ), mock.patch.object(
        runtime,
        "power_forecast_weather_slope_table",
        side_effect=lambda: table["rows"],
    ), mock.patch.object(
        runtime, "async_collect_power_forecast_samples", collect
    ), mock.patch.object(
        runtime, "build_power_forecast", build
    ), mock.patch.object(
        runtime, "_notify_update_for", mock.Mock()
    ):
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 1
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 1
        # A changed slope table invalidates the cache even when the daily
        # weather means stay the same.
        table["rows"] = [{"min_temp_c": -15.0, "max_temp_c": 20.0, "multiplier": 2.0}]
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 2


def test_async_update_power_forecast_refits_on_hourly_weather_change():
    runtime = _runtime_with_weather()
    items = [
        {"key": "fridge", "label": "Fridge", "entity_id": "sensor.fridge", "weather_dependent": False}
    ]
    runtime.power_forecast = {"status": "ok", "week_total": 1.0}
    runtime.weather_daily_forecast = [
        {"datetime": "2026-07-18T00:00:00+00:00", "temperature": 20.0, "templow": 10.0}
    ]
    runtime.weather_forecast = [
        {"datetime": "2026-07-18T00:00:00+00:00", "temperature": 10.0},
        {"datetime": "2026-07-18T01:00:00+00:00", "temperature": 11.0},
    ]
    collect = mock.AsyncMock(return_value={})
    build = mock.Mock(return_value={"status": "ok", "week_total": 1.0})
    with mock.patch.object(runtime, "power_forecast_items", return_value=items), mock.patch.object(
        runtime, "power_forecast_temperature_entity", return_value="sensor.temp"
    ), mock.patch.object(
        runtime, "async_collect_power_forecast_samples", collect
    ), mock.patch.object(
        runtime, "build_power_forecast", build
    ), mock.patch.object(
        runtime, "_notify_update_for", mock.Mock()
    ):
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 1
        # Same daily mean and same hourly count, different hourly values.
        runtime.weather_forecast[1]["temperature"] = 7.0
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 2


def test_async_update_power_forecast_refits_on_provider_and_usage_mode_change():
    runtime = _runtime_with_weather()
    state = {
        "provider": "weather.home",
        "items": [
            {
                "key": "fridge",
                "label": "Fridge",
                "entity_id": "sensor.fridge",
                "weather_dependent": False,
                "usage_mode": "24h",
            }
        ],
    }
    runtime.power_forecast = {"status": "ok", "week_total": 1.0}
    runtime.weather_daily_forecast = [
        {"datetime": "2026-07-18T00:00:00+00:00", "temperature": 20.0, "templow": 10.0}
    ]
    collect = mock.AsyncMock(return_value={})
    build = mock.Mock(return_value={"status": "ok", "week_total": 1.0})
    with mock.patch.object(
        runtime, "power_forecast_items", side_effect=lambda: state["items"]
    ), mock.patch.object(
        runtime, "power_forecast_provider_entity", side_effect=lambda: state["provider"]
    ), mock.patch.object(
        runtime, "power_forecast_temperature_entity", return_value="sensor.temp"
    ), mock.patch.object(
        runtime, "async_collect_power_forecast_samples", collect
    ), mock.patch.object(
        runtime, "build_power_forecast", build
    ), mock.patch.object(
        runtime, "_notify_update_for", mock.Mock()
    ):
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 1
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 1

        # A different forecast provider invalidates the cached forecast.
        state["provider"] = "weather.pirate_weather"
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 2
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 2

        # Usage mode is part of the model configuration, not just presentation.
        state["items"][0]["usage_mode"] = "point"
        asyncio.run(runtime.async_update_power_forecast())
        assert collect.await_count == 3


def test_async_update_power_forecast_captures_collection_errors():
    runtime = _runtime_with_weather()
    items = [
        {"key": "fridge", "label": "Fridge", "entity_id": "sensor.fridge", "weather_dependent": False}
    ]
    runtime.power_forecast = {}
    runtime.weather_daily_forecast = [
        {"datetime": "2026-07-18T00:00:00+00:00", "temperature": 20.0, "templow": 10.0}
    ]
    collect = mock.AsyncMock(side_effect=RuntimeError("recorder down"))
    with mock.patch.object(runtime, "power_forecast_items", return_value=items), mock.patch.object(
        runtime, "power_forecast_temperature_entity", return_value="sensor.temp"
    ), mock.patch.object(
        runtime, "async_collect_power_forecast_samples", collect
    ), mock.patch.object(
        runtime, "_notify_update_for", mock.Mock()
    ):
        asyncio.run(runtime.async_update_power_forecast())
    assert runtime.power_forecast["status"] == "error"
    assert "recorder down" in runtime.power_forecast_last_error
    assert runtime.power_forecast["temperature_entity"] == "sensor.temp"


def test_weather_forecast_rows_parse_dates_and_means():
    runtime = _runtime_with_weather()
    runtime.weather_daily_forecast = [
        {"datetime": "2026-07-18T00:00:00+00:00", "temperature": 20.0, "templow": 10.0, "condition": "sunny"},
        {"datetime": "2026-07-19T00:00:00+00:00", "temperature": 18.0, "templow": 12.0, "condition": "rainy"},
    ]
    rows = runtime.power_forecast_weather_days
    assert len(rows) == 2
    assert rows[0]["date"] == date(2026, 7, 18)
    assert rows[0]["mean_temp"] == pytest.approx(15.0)
    assert rows[1]["condition"] == "rainy"
    assert "hourly_temps_c" in rows[0]


def test_weather_days_backfill_current_hour_from_live_temperature():
    # ha_now() is patched to 2026-07-18 12:00 UTC; the hourly forecast only
    # starts at 13:00, so hour 12 must come from the live weather state.
    runtime = _runtime_with_weather()
    class _LiveWeather:
        entity_id = "weather.home"
        state = "rainy"
        attributes = {"temperature": 11.4}

    runtime.hass.states.values["weather.home"] = _LiveWeather()
    runtime.weather_forecast = [
        {"datetime": "2026-07-18T13:00:00+00:00", "temperature": 11.9},
        {"datetime": "2026-07-18T14:00:00+00:00", "temperature": 12.2},
    ]
    runtime.weather_daily_forecast = [
        {"datetime": "2026-07-18T00:00:00+00:00", "temperature": 12.3, "templow": 10.7, "condition": "rainy"},
    ]
    rows = runtime.power_forecast_weather_days
    assert len(rows) == 1
    assert rows[0]["hourly_temps_c"][12] == pytest.approx(11.4)
    assert rows[0]["hourly_temps_c"][13] == pytest.approx(11.9)


def test_daily_effective_hdd_from_hourly_uses_24h_profile() -> None:
    from custom_components.deye_energy.forecast import daily_effective_hdd_from_hourly, DEFAULT_WEATHER_SLOPE_TABLE, weather_slope_energy
    # 24 hours at 0C => mean effective HDD should equal table-weighted HDD at 0C.
    hourly = [0.0] * 24
    eff = daily_effective_hdd_from_hourly(hourly, DEFAULT_WEATHER_SLOPE_TABLE)
    assert eff is not None
    assert eff == pytest.approx(weather_slope_energy(0.0, DEFAULT_WEATHER_SLOPE_TABLE))


def test_hourly_usage_profile_sums_to_daily_total() -> None:
    from custom_components.deye_energy.forecast import FitResult, hourly_usage_profile, DEFAULT_WEATHER_SLOPE_TABLE
    fit = FitResult(slope=1.0, intercept=2.0, r2=0.8, mae=0.1, days_used=60, mean_kwh=8.0, weather_sensitive=True)
    hourly = [5.0] * 12 + [10.0] * 12
    profile = hourly_usage_profile(hourly, fit=fit, daily_kwh=12.0, table=DEFAULT_WEATHER_SLOPE_TABLE)
    assert len(profile) == 24
    assert sum(p["kwh"] for p in profile) == pytest.approx(12.0, abs=0.01)
    # colder hours (5C) should use more than milder hours (10C)
    assert profile[0]["kwh"] > profile[12]["kwh"]


def test_hourly_usage_profile_non_weather_sensitive_partial_temps_stays_flat() -> None:
    fit = forecast.FitResult(
        slope=0.0,
        intercept=10.0,
        r2=0.0,
        mae=1.0,
        days_used=60,
        mean_kwh=10.0,
        weather_sensitive=False,
    )
    profile = forecast.hourly_usage_profile(
        [10.0] + [None] * 23,
        fit=fit,
        daily_kwh=24.0,
        table=forecast.DEFAULT_WEATHER_SLOPE_TABLE,
    )
    assert len(profile) == 24
    assert sum(item["kwh"] for item in profile) == pytest.approx(24.0, abs=0.01)
    # A non-weather-sensitive fit must not use a known hour's model value as a
    # weight while unknown hours fall back to 1.0.
    assert all(item["kwh"] == pytest.approx(1.0, abs=1e-6) for item in profile)


def test_hourly_usage_profile_weather_sensitive_partial_temps_use_known_mean() -> None:
    fit = forecast.FitResult(
        slope=1.0,
        intercept=2.0,
        r2=0.8,
        mae=0.1,
        days_used=60,
        mean_kwh=8.0,
        weather_sensitive=True,
    )
    profile = forecast.hourly_usage_profile(
        [0.0] + [None] * 23,
        fit=fit,
        daily_kwh=24.0,
        table=forecast.DEFAULT_WEATHER_SLOPE_TABLE,
    )
    assert len(profile) == 24
    assert sum(item["kwh"] for item in profile) == pytest.approx(24.0, abs=0.01)
    # Missing temperatures use the mean known weight, so partial coverage must
    # not make the one known hour dominate the profile.
    assert all(item["kwh"] == pytest.approx(1.0, abs=1e-6) for item in profile)


def test_build_power_forecast_includes_hourly_profile_when_available():
    runtime = _runtime_with_weather()
    fake_today = date(2026, 7, 18)
    items = _items(("left_ac", "Left AC", True))
    samples = {item["key"]: _daily_samples() for item in items}
    weather = []
    for offset in range(7):
        day = fake_today + timedelta(days=offset)
        hourly = [4.0 + offset] * 24
        weather.append({"date": day, "mean_temp": 4.0 + offset, "condition": "cloudy", "hourly_temps_c": hourly})
    payload = runtime.build_power_forecast(items, samples, weather)
    assert payload["calc_mode"] == "hourly_24"
    day0 = payload["daily"][0]
    assert day0["calc_mode"] == "hourly"
    assert len(day0["hourly"]) == 24
    assert len(day0["hourly_temps_c"]) == 24
    assert sum(h["kwh"] for h in day0["hourly"]) == pytest.approx(day0["total"], abs=0.05)


def test_weather_slope_table_makes_cold_band_steeper() -> None:
    from custom_components.deye_energy.forecast import (
        DEFAULT_WEATHER_SLOPE_TABLE,
        fit_daily_model,
        weather_slope_energy,
    )

    # synthetic history: linear 2 + 1*HDD
    samples = []
    for i in range(60):
        day = date(2026, 1, 1) + timedelta(days=i)
        t = 5.0 + (i % 10)
        kwh = 2.0 + 1.0 * max(0.0, 15.5 - t)
        samples.append(DailySample(day=day, kwh=kwh, mean_temp_c=t))
    fit = fit_daily_model(samples)
    table = list(DEFAULT_WEATHER_SLOPE_TABLE)
    # cold band should add more per degree than mild band
    mild = fit.predict(4.5, table) - fit.predict(5.0, table)   # 0.5 degree around 5C
    cold = fit.predict(-0.5, table) - fit.predict(0.0, table)   # 0.5 degree around 0C
    assert cold > mild
    # table gives larger effective HDD at cold temps than linear
    assert weather_slope_energy(-5.0, table) > max(0.0, 15.5 - (-5.0))
    # no table falls back to linear
    assert fit.predict(0.0, None) == fit.predict(0.0, [])


def test_power_forecast_week_attrs_exposes_today_detail():
    """The 7-day sensor must expose today_detail/today for the forecast card UI."""
    # Load only the attr function from source to avoid importing HA sensor deps.
    from pathlib import Path

    src = (Path(__file__).resolve().parents[1] / "custom_components" / "deye_energy" / "sensor.py").read_text()
    start = src.find("def power_forecast_week_attrs")
    end = src.find("def weather_attrs", start)
    ns = {}
    exec(src[start:end], ns)
    power_forecast_week_attrs = ns["power_forecast_week_attrs"]

    runtime = make_runtime()
    runtime.power_forecast = {
        "status": "ok",
        "generated_at": "2026-12-17T10:00:00+00:00",
        "daily": [],
        "totals": {},
        "week_total": 1.0,
        "yesterday": {"date": "2026-12-16"},
        "today": {"date": "2026-12-17", "total": 10.0},
        "tomorrow": {"date": "2026-12-18", "total": 11.0},
        "today_detail": {
            "actual_so_far": {"devices": {"left_ac": 2.0}, "total": 2.0},
            "forecast_remaining": {"devices": {"left_ac": 8.0}, "total": 8.0},
            "forecast_full_day": {"devices": {"left_ac": 10.0}, "total": 10.0},
            "blended": {"devices": {"left_ac": 10.0}, "total": 10.0},
        },
        "calc_mode": "hourly_24",
        "devices": [],
        "errors": [],
    }

    attrs = power_forecast_week_attrs(runtime)
    assert attrs["today_detail"]["actual_so_far"]["total"] == 2.0
    assert attrs["today"]["date"] == "2026-12-17"
    assert attrs["tomorrow"]["date"] == "2026-12-18"
    assert attrs["calc_mode"] == "hourly_24"

def test_build_power_forecast_today_detail_blends_actual_and_remaining_hourly():
    fake_today = date(2026, 6, 11)
    from datetime import timezone, datetime as dt
    fake_now = dt(2026, 6, 11, 12, 0, 0, tzinfo=timezone.utc)

    runtime = make_runtime()
    items = [
        {"key": "left_ac", "label": "Left AC", "entity_id": "sensor.left_ac", "weather_dependent": True},
    ]
    samples = {
        "left_ac": [
            DailySample(fake_today - timedelta(days=10 - i), 10.0 + i, 10.0)
            for i in range(10)
        ]
    }
    hourly = [10.0] * 24
    weather_days = [{"date": fake_today, "mean_temp": 10.0, "condition": "cloudy", "hourly_temps_c": hourly}]
    with mock.patch.object(manager_module, "ha_now", return_value=fake_now):
        payload = runtime.build_power_forecast(
            items,
            samples,
            weather_days,
            today_actual_devices={"left_ac": 2.0},
            today_actual_temp=10.0,
        )
    detail = payload["today_detail"]
    assert detail["date"] == fake_today.isoformat()
    assert detail["actual_so_far"]["devices"]["left_ac"] == pytest.approx(2.0)
    assert detail["actual_so_far"]["total"] == pytest.approx(2.0)
    full = detail["forecast_full_day"]["devices"]["left_ac"]
    rem = detail["forecast_remaining"]["devices"]["left_ac"]
    blended = detail["blended"]["devices"]["left_ac"]
    assert full > 0
    assert rem == pytest.approx(full / 2.0, abs=0.2)
    assert blended == pytest.approx(2.0 + rem, abs=0.01)
    assert detail["calc_mode"] == "hourly"


def test_build_power_forecast_today_detail_point_item_remaining_is_full_day_less_actual():
    fake_today = date(2026, 6, 11)
    from datetime import timezone, datetime as dt
    fake_now = dt(2026, 6, 11, 12, 0, 0, tzinfo=timezone.utc)

    runtime = make_runtime()
    items = [
        {
            "key": "washer",
            "label": "Washer",
            "entity_id": "sensor.washer",
            "weather_dependent": False,
            "usage_mode": "point",
        },
    ]
    samples = {
        "washer": [
            DailySample(fake_today - timedelta(days=10 - i), 10.0 + i, 10.0)
            for i in range(10)
        ]
    }
    hourly = [10.0] * 24
    weather_days = [{"date": fake_today, "mean_temp": 10.0, "condition": "cloudy", "hourly_temps_c": hourly}]
    with mock.patch.object(manager_module, "ha_now", return_value=fake_now):
        payload = runtime.build_power_forecast(
            items,
            samples,
            weather_days,
            today_actual_devices={"washer": 2.0},
            today_actual_temp=10.0,
        )
    detail = payload["today_detail"]
    full = detail["forecast_full_day"]["devices"]["washer"]
    rem = detail["forecast_remaining"]["devices"]["washer"]
    blended = detail["blended"]["devices"]["washer"]
    assert full > 0
    # No hourly profile for a point item: remaining is the full-day
    # forecast less actual so far, so the blend stays on the full day.
    assert rem == pytest.approx(full - 2.0, abs=0.01)
    assert blended == pytest.approx(full, abs=0.01)
    assert all(hour["devices"]["washer"] == 0 for hour in payload["daily"][0]["hourly"])


def test_statistic_partial_day_kwh_uses_local_midnight_for_mean_power():
    from datetime import timezone, datetime as dt, timedelta

    # 12:00 local in UTC+1 => 12 elapsed local hours (and should NOT use UTC midnight).
    now = dt(2026, 6, 11, 12, 0, 0, tzinfo=timezone(timedelta(hours=1)))
    row = {"mean": 1000.0}
    # In this environment astimezone() may normalize to local tz; compute expected from same rule.
    local_now = now.astimezone()
    midnight = local_now.replace(hour=0, minute=0, second=0, microsecond=0)
    elapsed_hours = (local_now - midnight).total_seconds() / 3600.0
    assert manager_module.DeyeEnergyRuntime._statistic_partial_day_kwh(row, now=now) == pytest.approx(elapsed_hours)


def test_statistic_partial_day_kwh_prefers_change_for_cumulative_meter():
    runtime = make_runtime()
    from datetime import timezone, datetime as dt

    now = dt(2026, 6, 11, 12, 0, 0, tzinfo=timezone.utc)
    row = {"change": 4.2, "mean": 9999.0}
    assert manager_module.DeyeEnergyRuntime._statistic_partial_day_kwh(row, now=now) == pytest.approx(4.2)
