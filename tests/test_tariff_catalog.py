from __future__ import annotations

from datetime import date, datetime
import importlib.util
from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
MODULE_PATH = ROOT / "custom_components" / "deye_energy" / "tariffs.py"
SPEC = importlib.util.spec_from_file_location("dem_tariffs_catalog_tests", MODULE_PATH)
tariffs = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(tariffs)


class TariffCatalogTests(unittest.TestCase):
    def setUp(self):
        self.catalog = tariffs.load_bundled_catalog()

    def test_octopus_provider_and_plans_are_present(self):
        self.assertIn("octopus", self.catalog["providers"])
        plans = self.catalog["providers"]["octopus"]["tariffs"]
        self.assertEqual({"intelligent_go", "agile", "flexible"}, set(plans))

    def test_intelligent_go_off_peak_window_is_overnight(self):
        night = tariffs.catalog_tariff_row(datetime(2026, 11, 10, 2), self.catalog, "octopus", "intelligent_go")
        late_before = tariffs.catalog_tariff_row(datetime(2026, 11, 10, 23, 29), self.catalog, "octopus", "intelligent_go")
        late = tariffs.catalog_tariff_row(datetime(2026, 11, 10, 23, 30), self.catalog, "octopus", "intelligent_go")
        morning_before = tariffs.catalog_tariff_row(datetime(2026, 11, 10, 5, 29), self.catalog, "octopus", "intelligent_go")
        morning = tariffs.catalog_tariff_row(datetime(2026, 11, 10, 5, 30), self.catalog, "octopus", "intelligent_go")
        day = tariffs.catalog_tariff_row(datetime(2026, 11, 10, 12), self.catalog, "octopus", "intelligent_go")
        self.assertEqual("offpeak", night["zone"])
        self.assertEqual("peak", late_before["zone"])
        self.assertEqual("offpeak", late["zone"])
        self.assertEqual("offpeak", morning_before["zone"])
        self.assertEqual("peak", morning["zone"])
        self.assertEqual("peak", day["zone"])

    def test_manual_custom_window_honors_minute_boundaries(self):
        before_start = tariffs.tariff_zone(datetime(2026, 7, 20, 23, 29), "custom", "23:30-05:30", "other")
        at_start = tariffs.tariff_zone(datetime(2026, 7, 20, 23, 30), "custom", "23:30-05:30", "other")
        before_end = tariffs.tariff_zone(datetime(2026, 7, 21, 5, 29), "custom", "23:30-05:30", "other")
        at_end = tariffs.tariff_zone(datetime(2026, 7, 21, 5, 30), "custom", "23:30-05:30", "other")
        self.assertEqual("peak", before_start)
        self.assertEqual("offpeak", at_start)
        self.assertEqual("offpeak", before_end)
        self.assertEqual("peak", at_end)

    def test_seller_rates_match_the_account_tariff(self):
        entry = self.catalog["seller_tariffs"]["octopus"]["tariffs"]["intelligent_go_2026"]
        self.assertEqual({"peak": 0.3281, "offpeak": 0.066}, entry["rates"])
        self.assertEqual("GBP/kWh", entry["unit"])

    def test_profile_contains_today_and_tomorrow(self):
        profile = tariffs.catalog_hourly_profile(datetime(2026, 11, 10, 8), self.catalog, "octopus", "intelligent_go", 48)
        self.assertEqual(96, len(profile))
        self.assertEqual("2026-11-10", profile[0]["date"])
        self.assertEqual("2026-11-11", profile[-1]["date"])
        self.assertTrue(all(row["total_distribution_rate"] >= row["rate"] for row in profile))
        self.assertEqual(48 * 60, sum(row["end_minute"] - row["start_minute"] for row in profile))

    def test_profile_splits_half_hour_zone_boundaries(self):
        profile = tariffs.catalog_hourly_profile(datetime(2026, 11, 10, 8), self.catalog, "octopus", "intelligent_go", 48)
        by_label = {row["label"]: row for row in profile}
        self.assertEqual("peak", by_label["23:00-23:30"]["zone"])
        self.assertEqual("offpeak", by_label["23:30-00:00"]["zone"])
        self.assertEqual("offpeak", by_label["05:00-05:30"]["zone"])
        self.assertEqual("peak", by_label["05:30-06:00"]["zone"])

    def test_invalid_remote_catalog_is_rejected(self):
        with self.assertRaises(ValueError):
            tariffs.validate_catalog({"schema_version": 1, "catalog_version": "x", "providers": {}})

    def test_dynamic_plan_is_listed_but_not_used_without_signal(self):
        plans = {row["id"]: row for row in tariffs.available_tariffs(self.catalog, "octopus")}
        self.assertIn("agile", plans)
        self.assertFalse(plans["agile"]["available"])
        self.assertIn("signal", plans["agile"]["unavailable_reason"])

    def test_future_plan_is_not_activated_early(self):
        available, reason = tariffs.tariff_availability({"effective_from": "2099-01-01"}, date(2026, 11, 9))
        self.assertFalse(available)
        self.assertIn("2099-01-01", reason)

    def test_manual_profile_honors_custom_windows(self):
        profile = tariffs.hourly_tariff_profile(
            datetime(2026, 7, 20, 0), "custom", 0.55, 0.10, "09:00-11:00", "other"
        )
        by_label = {row["label"]: row for row in profile}
        self.assertEqual("offpeak", by_label["09:00-09:30"]["zone"])
        self.assertEqual(0.10, by_label["09:00-09:30"]["rate"])
        self.assertEqual("peak", by_label["12:00-12:30"]["zone"])
        self.assertEqual(48, len(profile))
        self.assertEqual(24 * 60, sum(row["end_minute"] - row["start_minute"] for row in profile))

    def test_manual_profile_splits_half_hour_window(self):
        profile = tariffs.hourly_tariff_profile(
            datetime(2026, 7, 20, 0), "custom", 0.55, 0.10, "23:30-05:30", "other"
        )
        by_label = {row["label"]: row for row in profile}
        self.assertEqual("peak", by_label["23:00-23:30"]["zone"])
        self.assertEqual("offpeak", by_label["23:30-00:00"]["zone"])
        self.assertEqual("offpeak", by_label["05:00-05:30"]["zone"])
        self.assertEqual("peak", by_label["05:30-06:00"]["zone"])


if __name__ == "__main__":
    unittest.main()
