import importlib.util
import sys
import unittest
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AI_SPEC = importlib.util.spec_from_file_location(
    "deye_energy_forecast_ai", ROOT / "custom_components" / "deye_energy" / "forecast_ai.py"
)
assert AI_SPEC and AI_SPEC.loader
forecast_ai = importlib.util.module_from_spec(AI_SPEC)
sys.modules[AI_SPEC.name] = forecast_ai
AI_SPEC.loader.exec_module(forecast_ai)

F_SPEC = importlib.util.spec_from_file_location(
    "deye_energy_forecast", ROOT / "custom_components" / "deye_energy" / "forecast.py"
)
assert F_SPEC and F_SPEC.loader
forecast = importlib.util.module_from_spec(F_SPEC)
sys.modules[F_SPEC.name] = forecast
F_SPEC.loader.exec_module(forecast)

DailySample = forecast.DailySample
fit_daily_model = forecast.fit_daily_model


class ForecastAiTests(unittest.TestCase):
    def _samples(self, days=90):
        out = []
        start = date(2026, 1, 1)
        for i in range(days):
            day = start + timedelta(days=i)
            temp = 2 + (i % 10)
            hdd = max(0, 15.5 - temp)
            kwh = 2.0 + 1.3 * hdd + (0.3 if day.weekday() >= 5 else 0.0)
            out.append(DailySample(day=day, kwh=kwh, mean_temp_c=temp, min_temp_c=temp - 2, max_temp_c=temp + 2, condition="cloudy"))
        return out

    def test_rolling_backtest_returns_metrics_and_winner(self):
        samples = self._samples()
        weather = {s.day: {"mean_temp_c": s.mean_temp_c, "hourly_temps_c": [s.mean_temp_c] * 24} for s in samples}

        def hdd(train, target, row, ctx):
            return fit_daily_model(train, weather_sensitive=True).predict(target.mean_temp_c, None)

        def ens(train, target, row, ctx):
            matrix = forecast_ai.build_feature_matrix(train, weather_by_date=ctx.get("weather_by_date") or {})
            model = forecast_ai.GradientBoostedRegressor().fit(matrix, [x.kwh for x in train])
            return 0.5 * hdd(train, target, row, ctx) + 0.5 * model.predict(row)

        report = forecast_ai.rolling_backtest(
            samples,
            weather,
            "weather.home",
            {"hdd": hdd, "ensemble": ens},
            min_train_days=30,
            folds=12,
        )
        self.assertEqual(len(report.metrics), 2)
        self.assertIn(report.winner, {"hdd", "ensemble"})
        weight, reason = forecast_ai.weight_from_backtest(report)
        self.assertGreaterEqual(weight, 0.0)
        self.assertLessEqual(weight, 1.0)
        self.assertTrue(reason)

    def test_conformal_interval_and_reconciliation(self):
        low, high = forecast_ai.conformal_interval([0.5, -0.2, 0.1, -0.4, 0.3], 10.0, coverage=0.8)
        self.assertLessEqual(low, 10.0)
        self.assertGreaterEqual(high, 10.0)
        reconciled = forecast_ai.reconcile_totals({"a": 2.0, "b": 1.0}, 6.0)
        self.assertAlmostEqual(sum(reconciled.values()), 6.0)

    def test_provider_weights_favour_lower_error(self):
        weights = forecast_ai.provider_blend_weights({"good": 1.0, "bad": 4.0})
        self.assertGreater(weights["good"], weights["bad"])
        self.assertAlmostEqual(sum(weights.values()), 1.0)

    def test_contextual_outlier_flags_large_unexplained_spike(self):
        samples = [DailySample(day=date(2026, 1, d), kwh=5.0, mean_temp_c=10.0) for d in range(1, 20)]
        samples.append(DailySample(day=date(2026, 1, 20), kwh=20.0, mean_temp_c=10.0))
        predicted = [5.0] * 19 + [5.0]
        flags = forecast_ai.contextual_outlier_flags(samples, predicted, modified_z=3.0, min_abs_deviation=1.0)
        self.assertTrue(flags[-1])


if __name__ == "__main__":
    unittest.main()
