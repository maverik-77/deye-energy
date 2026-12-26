"""Coverage for the pure telemetry quality helpers."""

from __future__ import annotations

import importlib.util
from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
MODULE_PATH = ROOT / "custom_components" / "deye_energy" / "telemetry.py"
SPEC = importlib.util.spec_from_file_location("dem_telemetry_tests", MODULE_PATH)
telemetry = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(telemetry)


class TelemetryTests(unittest.TestCase):
    def test_finite_rejects_non_finite_and_non_numeric(self):
        self.assertIsNone(telemetry.finite(float("nan")))
        self.assertIsNone(telemetry.finite(float("inf")))
        self.assertIsNone(telemetry.finite("unavailable"))
        self.assertIsNone(telemetry.finite(None))
        self.assertEqual(telemetry.finite("2.5"), 2.5)
        self.assertEqual(telemetry.finite(0), 0.0)

    def test_record_channel_accumulates_valid_samples(self):
        channel = telemetry.record_channel(None, value=12.5, elapsed_seconds=60)
        self.assertEqual(channel["samples"], 1)
        self.assertEqual(channel["valid_samples"], 1)
        self.assertEqual(channel["covered_seconds"], 60.0)
        self.assertEqual(channel["quality_sum"], 100.0)
        self.assertEqual(channel["last_value"], 12.5)
        channel = telemetry.record_channel(channel, value=10, elapsed_seconds=60, quality="low")
        self.assertEqual(channel["valid_samples"], 2)
        self.assertEqual(channel["quality_sum"], 140.0)

    def test_record_channel_does_not_convert_missing_to_zero(self):
        channel = telemetry.record_channel(None, value="unavailable", elapsed_seconds=60, status="missing")
        self.assertEqual(channel["samples"], 1)
        self.assertEqual(channel["valid_samples"], 0)
        self.assertEqual(channel["covered_seconds"], 0.0)
        self.assertIsNone(channel["last_value"])
        self.assertEqual(channel["last_status"], "missing")

    def test_record_channel_caps_elapsed_seconds(self):
        channel = telemetry.record_channel(None, value=1, elapsed_seconds=9999)
        self.assertEqual(channel["covered_seconds"], 120.0)

    def test_channel_summary_levels(self):
        self.assertEqual(telemetry.channel_summary(None)["level"], "missing")
        full = {"valid_samples": 36, "covered_seconds": 3600.0, "quality_sum": 3600.0}
        self.assertEqual(telemetry.channel_summary(full)["level"], "full")
        partial = {"valid_samples": 40, "covered_seconds": 2400.0, "quality_sum": 4000.0}
        self.assertEqual(telemetry.channel_summary(partial)["level"], "partial")
        low = {"valid_samples": 5, "covered_seconds": 300.0, "quality_sum": 500.0}
        self.assertEqual(telemetry.channel_summary(low)["level"], "very_low")

    def test_channel_summary_usable_for_scheduling(self):
        good = telemetry.record_channel(None, value=1, elapsed_seconds=60, quality="good")
        self.assertTrue(telemetry.channel_summary(good)["usable_for_scheduling"])
        bad = telemetry.record_channel(None, value=1, elapsed_seconds=60, quality="unavailable")
        self.assertFalse(telemetry.channel_summary(bad)["usable_for_scheduling"])

    def test_split_directional_power_preserves_sign_and_missing(self):
        result = telemetry.split_directional_power(grid_power_w=-50, battery_power_w=25)
        self.assertEqual(result["grid_import_power"], 0.0)
        self.assertEqual(result["grid_export_power"], 50.0)
        self.assertEqual(result["battery_charge_power"], 0.0)
        self.assertEqual(result["battery_discharge_power"], 25.0)
        result = telemetry.split_directional_power(grid_power_w=None, battery_power_w=0)
        self.assertIsNone(result["grid_import_power"])
        self.assertIsNone(result["grid_export_power"])
        self.assertEqual(result["battery_charge_power"], 0.0)


if __name__ == "__main__":
    unittest.main()
