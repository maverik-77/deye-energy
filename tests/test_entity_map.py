"""The shared mqtt_entity_map.json catalogue is the single source of truth.

These tests make sure the Python consumers and the config defaults stay
derived from that catalogue instead of accumulating their own entity id
literals again.
"""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import types
import unittest


ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "custom_components" / "deye_energy"
MAP_PATH = PACKAGE / "mqtt_entity_map.json"


def _load_entity_map():
    spec = importlib.util.spec_from_file_location(
        "deye_test_entity_map_standalone", PACKAGE / "entity_map.py"
    )
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


entity_map = _load_entity_map()
BUNDLED = json.loads(MAP_PATH.read_text(encoding="utf-8"))


def _load_const():
    """Load const.py with a minimal package exposing entity_map."""
    pkg = types.ModuleType("deye_test_entity_map_pkg")
    pkg.__path__ = [str(PACKAGE)]
    pkg.entity_map = entity_map
    sys.modules[pkg.__name__] = pkg
    spec = importlib.util.spec_from_file_location(
        f"{pkg.__name__}.const", PACKAGE / "const.py"
    )
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


class EntityMapCatalogueTests(unittest.TestCase):
    def tearDown(self):
        entity_map.reset()

    def test_bundled_schema_and_profiles(self):
        self.assertEqual(BUNDLED["version"], 1)
        self.assertEqual(BUNDLED["default_profile"], "sunsynk")
        for name in ("sunsynk", "solarman", "deye_addon", "lewa_reka", "custom"):
            self.assertIn(name, BUNDLED["profiles"])
        for key, value in BUNDLED["common"]["entities"].items():
            if value:
                self.assertIn(".", value)
                self.assertRegex(value, r"^[a-z_]+\.[a-z0-9_]+$")

    # const.py alias name -> catalogue key.  These are historical short names
    # that must keep resolving to the same catalogue entry.
    CONST_ALIASES = {
        "DEFAULT_WORK_MODE_SELECT": "work_mode_select",
        "DEFAULT_MAX_SELL_POWER": "max_sell_power_number",
        "DEFAULT_DISCHARGE_CURRENT": "discharge_current_number",
        "DEFAULT_CHARGE_CURRENT": "charge_current_number",
        "DEFAULT_GRID_CHARGE_CURRENT": "grid_charge_current_number",
        "DEFAULT_BATTERY_SOC": "battery_soc_sensor",
        "DEFAULT_GRID_POWER_SENSOR": "grid_power_sensor",
        "DEFAULT_PV_POWER_SENSOR": "pv_power_sensor",
        "DEFAULT_LOAD_POWER_SENSOR": "load_power_sensor",
        "DEFAULT_BATTERY_POWER_SENSOR": "battery_power_sensor",
        "DEFAULT_DAILY_PV_PRODUCTION_SENSOR": "daily_pv_production_sensor",
        "DEFAULT_WEATHER_ENTITY": "weather_entity",
        "DEFAULT_PV1_POWER_SENSOR": "pv1_power_sensor",
        "DEFAULT_PV1_VOLTAGE_SENSOR": "pv1_voltage_sensor",
        "DEFAULT_PV1_CURRENT_SENSOR": "pv1_current_sensor",
        "DEFAULT_PV2_POWER_SENSOR": "pv2_power_sensor",
        "DEFAULT_PV2_VOLTAGE_SENSOR": "pv2_voltage_sensor",
        "DEFAULT_PV2_CURRENT_SENSOR": "pv2_current_sensor",
        "DEFAULT_PV3_POWER_SENSOR": "pv3_power_sensor",
        "DEFAULT_BATTERY_BMS_VOLTAGE_SENSOR": "battery_bms_voltage_sensor",
        "DEFAULT_BATTERY_CURRENT_SENSOR": "battery_current_sensor",
        "DEFAULT_BATTERY_TEMPERATURE_SENSOR": "battery_temperature_sensor",
        "DEFAULT_BATTERY_SOH_SENSOR": "battery_soh_sensor",
        "DEFAULT_DAILY_BATTERY_CHARGE_SENSOR": "daily_battery_charge_sensor",
        "DEFAULT_DAILY_BATTERY_DISCHARGE_SENSOR": "daily_battery_discharge_sensor",
        "DEFAULT_DAILY_ENERGY_BOUGHT_SENSOR": "daily_energy_bought_sensor",
        "DEFAULT_DAILY_ENERGY_SOLD_SENSOR": "daily_energy_sold_sensor",
        "DEFAULT_GRID_L1_POWER_SENSOR": "grid_l1_power_sensor",
        "DEFAULT_GRID_L2_POWER_SENSOR": "grid_l2_power_sensor",
        "DEFAULT_GRID_L3_POWER_SENSOR": "grid_l3_power_sensor",
        "DEFAULT_GRID_L1_VOLTAGE_SENSOR": "grid_l1_voltage_sensor",
        "DEFAULT_GRID_L2_VOLTAGE_SENSOR": "grid_l2_voltage_sensor",
        "DEFAULT_GRID_L3_VOLTAGE_SENSOR": "grid_l3_voltage_sensor",
        "DEFAULT_LOAD_FREQUENCY_SENSOR": "load_frequency_sensor",
        "DEFAULT_DAILY_LOAD_CONSUMPTION_SENSOR": "daily_load_consumption_sensor",
        "DEFAULT_LOAD_L1_POWER_SENSOR": "load_l1_power_sensor",
        "DEFAULT_LOAD_L2_POWER_SENSOR": "load_l2_power_sensor",
        "DEFAULT_LOAD_L3_POWER_SENSOR": "load_l3_power_sensor",
        "DEFAULT_INVERTER_AC_TEMPERATURE_SENSOR": "inverter_ac_temperature_sensor",
    }

    def test_entity_defaults_match_const_aliases(self):
        const = _load_const()
        for const_name, key in self.CONST_ALIASES.items():
            self.assertEqual(
                getattr(const, const_name),
                entity_map.entity_default(key),
                const_name,
            )
        self.assertEqual(
            const.DEFAULT_INVERTER_DATETIME_ENTITY,
            entity_map.special_entity("inverter_datetime"),
        )

    def test_const_catalog_alignment(self):
        const = _load_const()
        for const_name, key in self.CONST_ALIASES.items():
            self.assertTrue(hasattr(const, const_name), const_name)
            self.assertEqual(
                getattr(const, const_name),
                BUNDLED["common"]["entities"][key],
                const_name,
            )
        self.assertEqual(
            const.DEFAULT_INVERTER_DATETIME_ENTITY,
            BUNDLED["common"]["special"]["inverter_datetime"],
        )
        # work_mode_aux_entity has no DEFAULT_* alias: it is a profile-only
        # mapping (empty common default, Sunsynk fallback).
        self.assertEqual(
            set(BUNDLED["common"]["entities"]) - set(self.CONST_ALIASES.values()),
            {"work_mode_aux_entity"},
        )

    def test_profiles_tou_templates_and_tokens(self):
        self.assertEqual(
            entity_map.tou_fallback_templates("sunsynk")["start"],
            "select.deye_prog{index}_time",
        )
        fallbacks = entity_map.fallback_map("sunsynk")
        self.assertEqual(fallbacks["tou_1_start_entity"], "select.deye_prog1_time")
        self.assertEqual(fallbacks["tou_6_voltage_entity"], "number.deye_prog6_voltage")
        self.assertEqual(entity_map.fallback_map("solarman"), {})
        self.assertEqual(
            entity_map.tou_match_tokens(3, "start", "solarman"),
            ("program 3 time",),
        )
        self.assertEqual(
            entity_map.tou_match_tokens(2, "grid", "sunsynk"),
            ("prog2 charge", "prog 2 charge"),
        )
        self.assertEqual(
            entity_map.match_tokens("grid_power_sensor", "deye_addon"),
            ("grid power", "external ct power"),
        )

    def test_special_and_config_field_entities(self):
        self.assertEqual(
            entity_map.special_entity("grid_charge_enable"),
            "switch.deye_grid_charge_enabled",
        )
        self.assertEqual(
            entity_map.special_entity("battery_restart_capacity"),
            "number.deye_battery_restart_capacity",
        )
        self.assertEqual(
            entity_map.config_field_entity("grid_voltage"),
            "sensor.deye_grid_voltage",
        )
        self.assertIsNone(entity_map.config_field_entity("not_a_field"))

    def test_override_deep_merges_and_defaults_fail_closed(self):
        with tempfile.TemporaryDirectory(
            prefix="deye_entity_map_"
        ) as tmp:
            path = Path(tmp) / BUNDLED["override_file"]
            path.write_text(
                json.dumps(
                    {
                        "default_profile": "sunsynk",
                        "common": {"entities": {"battery_soc_sensor": "sensor.my_battery_soc"}},
                        "profiles": {
                            "sunsynk": {
                                "fallbacks": {"work_mode_select": "select.my_work_mode"}
                            }
                        },
                    }
                ),
                encoding="utf-8",
            )
            self.assertTrue(entity_map.configure(tmp))
            self.assertEqual(
                entity_map.entity_default("battery_soc_sensor"), "sensor.my_battery_soc"
            )
            # Untouched entries remain from the bundled catalogue.
            self.assertEqual(
                entity_map.entity_default("grid_power_sensor"), "sensor.deye_grid_power"
            )
            self.assertEqual(
                entity_map.fallback_map("sunsynk")["work_mode_select"], "select.my_work_mode"
            )
            self.assertEqual(
                entity_map.fallback_map("sunsynk")["tou_1_start_entity"],
                "select.deye_prog1_time",
            )

            path.write_text("{not json", encoding="utf-8")
            self.assertFalse(entity_map.configure(tmp))
            self.assertTrue(entity_map.override_errors())
            self.assertEqual(
                entity_map.entity_default("battery_soc_sensor"), "sensor.deye_battery_soc"
            )
            self.assertEqual(
                entity_map.fallback_map("sunsynk")["work_mode_select"],
                "select.deye_load_limit",
            )

    def test_consumers_derive_from_map(self):
        sources = {
            name: (PACKAGE / name).read_text(encoding="utf-8")
            for name in ("const.py", "config_flow.py", "inverter_config.py", "manager.py")
        }
        self.assertIn("entity_map.entity_default", sources["const.py"])
        self.assertIn("entity_map.fallback_map", (PACKAGE / "__init__.py").read_text(encoding="utf-8"))
        self.assertIn("entity_map.spec", sources["config_flow.py"])
        self.assertIn("entity_map.match_tokens", sources["config_flow.py"])
        self.assertIn("entity_map.config_field_entity", sources["inverter_config.py"])
        self.assertIn("entity_map.special_entity", sources["manager.py"])
        # Known point-of-use literals now come from the catalogue.
        self.assertNotIn('"switch.deye_grid_charge_enabled"', sources["manager.py"])
        self.assertNotIn('"number.deye_battery_restart_capacity"', sources["manager.py"])
        for literal in (
            '"select.deye_load_limit"',
            '"sensor.deye_battery_soc"',
            '"sensor.deye_grid_power"',
        ):
            self.assertNotIn(literal, sources["const.py"])

    def test_power_flow_defaults_and_effective_merge(self):
        defaults = entity_map.power_flow_display()
        self.assertEqual(defaults["schema_version"], 1)
        self.assertEqual(len(defaults["entities"]), 27)
        self.assertTrue(defaults["entities"].get("forecast_temperature"))
        self.assertEqual(
            [group["key"] for group in defaults["sensor_groups"]],
            [
                "grid", "pv", "inverter", "home", "battery",
                "overall_grid", "electricity", "gas", "export",
            ],
        )
        self.assertEqual(
            defaults["node_detail_keys"],
            ["grid", "pv", "inverter", "home", "battery"],
        )
        self.assertEqual(defaults["chip_rows"], {"summary": []})
        self.assertEqual(defaults["artwork_mode"], "theme")

        with tempfile.TemporaryDirectory(
            prefix="deye_power_flow_map_"
        ) as tmp:
            path = Path(tmp) / BUNDLED["override_file"]
            path.write_text(
                json.dumps(
                    {
                        "power_flow": {
                            "entities": {"pv": "sensor.my_pv"},
                            "node_details": {
                                "pv": [{"label": "Extra", "entity": "sensor.extra", "format": "w"}]
                            },
                            "chip_rows": {
                                "main": [{"label": "Legacy", "entity": "sensor.chip", "format": "num"}],
                                "summary": [{
                                    "label": "Extra",
                                    "items": [{
                                        "label": "Reading",
                                        "entity": "sensor.summary_chip",
                                        "format": "num",
                                        "kind": "bolt",
                                        "color": "#123abc",
                                    }],
                                }],
                            },
                        }
                    }
                ),
                encoding="utf-8",
            )
            self.assertTrue(entity_map.configure(tmp))
            merged = entity_map.power_flow_display()
            self.assertEqual(merged["entities"]["pv"], "sensor.my_pv")
            self.assertEqual(
                merged["entities"]["grid"], defaults["entities"]["grid"]
            )
            self.assertEqual(merged["node_details"]["pv"][0]["label"], "Extra")
            self.assertEqual(set(merged["chip_rows"]), {"summary"})
            self.assertEqual(merged["chip_rows"]["summary"][0]["label"], "Extra")
            self.assertEqual(merged["sensor_groups"], defaults["sensor_groups"])

    def test_power_flow_artwork_mode_validation_and_merge(self):
        self.assertEqual(
            entity_map.validate_power_flow_payload({})["artwork_mode"], "theme"
        )
        self.assertEqual(
            entity_map.validate_power_flow_payload({"artwork_mode": " Sun "})[
                "artwork_mode"
            ],
            "sun",
        )
        for bad in ("night", "bogus", 1, True):
            with self.assertRaises(ValueError):
                entity_map.validate_power_flow_payload({"artwork_mode": bad})

        with tempfile.TemporaryDirectory(
            prefix="deye_power_flow_artwork_"
        ) as tmp:
            path = Path(tmp) / BUNDLED["override_file"]
            path.write_text(
                json.dumps({"power_flow": {"artwork_mode": "sun"}}),
                encoding="utf-8",
            )
            self.assertTrue(entity_map.configure(tmp))
            self.assertEqual(entity_map.power_flow_display()["artwork_mode"], "sun")

            path.write_text(
                json.dumps({"power_flow": {"artwork_mode": "bogus"}}),
                encoding="utf-8",
            )
            entity_map.configure(tmp)
            self.assertEqual(
                entity_map.power_flow_display()["artwork_mode"], "theme"
            )




    def test_save_power_flow_display_preserves_other_sections_and_fails_closed(self):
        with tempfile.TemporaryDirectory(
            prefix="deye_power_flow_save_"
        ) as tmp:
            entity_map.configure(tmp)
            path = entity_map.power_flow_override_path()
            self.assertIsNotNone(path)
            assert path is not None
            result = entity_map.save_power_flow_display(
                {
                    "schema_version": 1,
                    "entities": {"pv": "sensor.saved_pv"},
                    "node_details": {
                        "grid": [{"label": "Frequency", "entity": "sensor.freq", "format": "num"}]
                    },
                    "chip_rows": {
                        "main": [{"label": "Legacy", "entity": "sensor.legacy", "format": "num"}],
                        "summary": [
                            {
                                "label": "Water",
                                "items": [
                                    {
                                        "label": "Litres",
                                        "entity": "sensor.water",
                                        "format": "num",
                                        "kind": "bolt",
                                        "color": "#123abc",
                                    }
                                ],
                            }
                        ]
                    },
                }
            )
            saved = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(set(saved), {"power_flow"})
            self.assertEqual(result["entities"]["pv"], "sensor.saved_pv")
            self.assertEqual(set(result["chip_rows"]), {"summary"})
            self.assertEqual(result["chip_rows"]["summary"][0]["label"], "Water")
            self.assertEqual(set(saved["power_flow"]["chip_rows"]), {"summary"})
            self.assertEqual(entity_map.power_flow_display()["entities"]["pv"], "sensor.saved_pv")

            saved["common"] = {"entities": {"battery_soc_sensor": "sensor.keep_me"}}
            path.write_text(json.dumps(saved), encoding="utf-8")
            self.assertTrue(entity_map.configure(tmp))
            entity_map.save_power_flow_display({"entities": {"grid": "sensor.new_grid"}})
            saved = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(
                saved["common"]["entities"]["battery_soc_sensor"], "sensor.keep_me"
            )
            self.assertEqual(
                entity_map.power_flow_display()["entities"]["grid"], "sensor.new_grid"
            )

            before = path.read_text(encoding="utf-8")
            with self.assertRaises(ValueError):
                entity_map.save_power_flow_display({"entities": {"nope": "sensor.bad"}})
            with self.assertRaises(ValueError):
                entity_map.save_power_flow_display(
                    {"chip_rows": {"unknown": []}}
                )
            self.assertEqual(path.read_text(encoding="utf-8"), before)

    def test_power_flow_date_format_round_trip_and_validation(self):
        self.assertEqual(entity_map.power_flow_display()["date_format"], "DD/MM/YYYY")
        payload = entity_map.validate_power_flow_payload({"date_format": "DD/MM"})
        self.assertEqual(payload["date_format"], "DD/MM")
        payload = entity_map.validate_power_flow_payload({"date_format": "  DD/MM/YYYY  "})
        self.assertEqual(payload["date_format"], "DD/MM/YYYY")
        with self.assertRaises(ValueError):
            entity_map.validate_power_flow_payload({"date_format": "MM/DD/YYYY"})
        payload = entity_map.validate_power_flow_payload({"date_format": ""})
        self.assertEqual(payload["date_format"], "DD/MM/YYYY")
        with tempfile.TemporaryDirectory(
            prefix="deye_power_flow_date_format_"
        ) as tmp:
            entity_map.configure(tmp)
            path = entity_map.power_flow_override_path()
            self.assertIsNotNone(path)
            assert path is not None
            entity_map.save_power_flow_display({"date_format": "DD/MM"})
            saved = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(saved["power_flow"]["date_format"], "DD/MM")
            self.assertEqual(entity_map.power_flow_display()["date_format"], "DD/MM")

    def test_power_flow_show_pv_round_trip_and_validation(self):
        # Bundled defaults predate show_pv; the card treats a missing value as visible.
        self.assertNotIn("show_pv", entity_map.power_flow_display())
        # validate_power_flow_payload always emits show_pv, defaulting to True.
        self.assertIs(entity_map.validate_power_flow_payload({})["show_pv"], True)
        self.assertIs(
            entity_map.validate_power_flow_payload({"show_pv": False})["show_pv"],
            False,
        )
        for bad in ("false", "true", 1, 0, None, [], {}):
            with self.assertRaises(ValueError):
                entity_map.validate_power_flow_payload({"show_pv": bad})

        with tempfile.TemporaryDirectory(
            prefix="deye_power_flow_show_pv_"
        ) as tmp:
            entity_map.configure(tmp)
            path = entity_map.power_flow_override_path()
            self.assertIsNotNone(path)
            assert path is not None
            result = entity_map.save_power_flow_display({"show_pv": False})
            self.assertIs(result["show_pv"], False)
            saved = json.loads(path.read_text(encoding="utf-8"))
            self.assertIs(saved["power_flow"]["show_pv"], False)
            self.assertIs(entity_map.power_flow_display()["show_pv"], False)

            # A saved display without show_pv keeps the visible default.
            result = entity_map.save_power_flow_display({"date_format": "DD/MM"})
            self.assertIs(result["show_pv"], True)
            saved = json.loads(path.read_text(encoding="utf-8"))
            self.assertIs(saved["power_flow"]["show_pv"], True)

            # Overrides merge show_pv; invalid values fall back to the bundled default.
            path.write_text(
                json.dumps({"power_flow": {"show_pv": False}}),
                encoding="utf-8",
            )
            self.assertTrue(entity_map.configure(tmp))
            self.assertIs(entity_map.power_flow_display()["show_pv"], False)

            path.write_text(
                json.dumps({"power_flow": {"show_pv": "yes"}}),
                encoding="utf-8",
            )
            entity_map.configure(tmp)
            self.assertNotIn("show_pv", entity_map.power_flow_display())

    def test_power_flow_detail_layout_validation_and_merge(self):
        payload = entity_map.validate_power_flow_payload({
            "node_detail_layout": {
                "inverter": [
                    {"builtin": "inv_status"},
                    {"label": "Extra", "entity": "sensor.extra", "format": "num"},
                ],
                "grid": [{"builtin": "grid_export"}, {"builtin": "grid_import"}],
            }
        })
        self.assertEqual(payload["node_detail_layout"]["inverter"][0], {"builtin": "inv_status"})
        self.assertEqual(payload["node_details"], {})
        for bad in (
            {"node_detail_layout": {"inverter": [{"builtin": "nope"}]}},
            {"node_detail_layout": {"inverter": [{"builtin": "inv_status", "label": "x"}]}},
            {"node_detail_layout": {"unknown": []}},
            {"node_detail_layout": {"grid": [{"label": "Bad", "entity": "light.x"}]}},
        ):
            with self.assertRaises(ValueError):
                entity_map.validate_power_flow_payload(bad)

        with tempfile.TemporaryDirectory(
            prefix="deye_power_flow_layout_"
        ) as tmp:
            entity_map.configure(tmp)
            path = entity_map.power_flow_override_path()
            self.assertIsNotNone(path)
            assert path is not None
            result = entity_map.save_power_flow_display({
                "node_detail_layout": {"grid": [{"builtin": "grid_export"}]},
            })
            self.assertEqual(result["node_detail_layout"]["grid"], [{"builtin": "grid_export"}])
            saved = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(set(saved), {"power_flow"})
            self.assertEqual(
                saved["power_flow"]["node_detail_layout"]["grid"],
                [{"builtin": "grid_export"}],
            )

    def test_power_flow_weather_dependent_flag_round_trip(self):
        payload = entity_map.validate_power_flow_payload({
            "node_detail_layout": {
                "home": [
                    {"label": "Left AC", "entity": "sensor.left", "format": "num", "weather_dependent": True},
                    {"label": "Shed", "entity": "sensor.shed", "format": "num", "weather_dependent": False},
                ]
            },
            "node_details": {
                "home": [
                    {"label": "Left AC", "entity": "sensor.left", "format": "num", "weather_dependent": True},
                ]
            },
        })
        self.assertIs(payload["node_detail_layout"]["home"][0]["weather_dependent"], True)
        self.assertIs(payload["node_detail_layout"]["home"][1]["weather_dependent"], False)
        self.assertIs(payload["node_details"]["home"][0]["weather_dependent"], True)

        for bad in (
            {"node_detail_layout": {"home": [{"label": "x", "entity": "sensor.x", "format": "num", "weather_dependent": "yes"}]}},
            {"node_details": {"home": [{"label": "x", "entity": "sensor.x", "format": "num", "weather_dependent": 1}]}},
            {"node_detail_layout": {"home": [{"label": "x", "entity": "sensor.x", "format": "num", "weather": True}]}},
        ):
            with self.assertRaises(ValueError):
                entity_map.validate_power_flow_payload(bad)

        with tempfile.TemporaryDirectory(prefix="deye_power_flow_weather_") as tmp:
            entity_map.configure(tmp)
            result = entity_map.save_power_flow_display({
                "node_detail_layout": {
                    "home": [
                        {"label": "Left AC", "entity": "sensor.left", "format": "num", "weather_dependent": True},
                    ]
                }
            })
            self.assertIs(
                result["node_detail_layout"]["home"][0]["weather_dependent"],
                True,
            )
            path = entity_map.power_flow_override_path()
            assert path is not None
            saved = json.loads(path.read_text(encoding="utf-8"))
            self.assertIs(
                saved["power_flow"]["node_detail_layout"]["home"][0]["weather_dependent"],
                True,
            )

    def test_power_flow_bar_colour_fields_round_trip(self):
        payload = entity_map.validate_power_flow_payload({
            "node_detail_layout": {
                "home": [
                    {"label": "Left AC", "entity": "sensor.left", "format": "num",
                     "color_dark": "#38BDF8", "color_light": "#0284C7"},
                ]
            },
            "node_details": {
                "home": [
                    {"label": "Left AC", "entity": "sensor.left", "format": "num",
                     "color_dark": "#38BDF8", "color_light": "#0284C7"},
                ]
            },
        })
        self.assertEqual(payload["node_detail_layout"]["home"][0]["color_dark"], "#38BDF8")
        self.assertEqual(payload["node_details"]["home"][0]["color_light"], "#0284C7")

        for bad in (
            {"node_detail_layout": {"home": [{"label": "x", "entity": "sensor.x", "format": "num", "color_dark": "38BDF8"}]}},
            {"node_details": {"home": [{"label": "x", "entity": "sensor.x", "format": "num", "color_light": "red"}]}},
            {"node_detail_layout": {"home": [{"label": "x", "entity": "sensor.x", "format": "num", "color_light": "#12345"}]}},
        ):
            with self.assertRaises(ValueError):
                entity_map.validate_power_flow_payload(bad)

    def test_validate_graphs_payload_rejects_bad_entity(self):
        graphs = {
            "schema_version": 1,
            "groups": [{"key":"g","label":"G","enabled":True,"charts":[{"key":"c","title":"C","unit":"W","enabled":True,"series":[{"key":"s","label":"S","entity":"bad_id","color":"#5bc0ff","enabled":True}]}]}],
        }
        with self.assertRaisesRegex(ValueError, "invalid entity id"):
            entity_map.validate_graphs_payload(graphs)

    def test_save_graphs_display_writes_only_graphs_section(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            entity_map.configure(temp_dir)
            result = entity_map.save_graphs_display({
                "schema_version": 1,
                "groups": [{"key":"g1","label":"Group 1","enabled":True,"charts":[{"key":"c1","title":"Chart 1","unit":"W","enabled":True,"series":[{"key":"s1","label":"S1","entity":"sensor.test","color":"#5bc0ff","enabled":True}]}]}],
            })
            self.assertTrue(any(g.get("label") == "Group 1" for g in result.get("groups", [])))
            override = Path(temp_dir) / "deye_energy_entity_map.json"
            with override.open("r", encoding="utf-8") as f:
                saved = json.load(f)
            self.assertIn("graphs", saved)
            self.assertEqual(saved["graphs"]["groups"][0]["charts"][0]["series"][0]["entity"], "sensor.test")


if __name__ == "__main__":
    unittest.main()


class WeatherSlopeTableTests(unittest.TestCase):
    def test_validate_weather_slope_table_normalizes_and_rejects_bad(self):
        payload = {
            "schema_version": 1,
            "layout": "cross",
            "artwork_mode": "theme",
            "entities": {},
            "node_details": {},
            "node_detail_layout": {},
            "chip_rows": {"summary": []},
            "weather_slope_table": [
                {"max_temp_c": 5, "multiplier": 1.2},
                {"max_temp_c": -5, "multiplier": 1.6},
                {"max_temp_c": 5, "multiplier": 1.1},
            ],
        }
        normalized = entity_map.validate_power_flow_payload(payload)
        self.assertEqual(normalized["weather_slope_table"], [
            {"max_temp_c": -5.0, "multiplier": 1.6},
            {"max_temp_c": 5.0, "multiplier": 1.1},
        ])

        bad = dict(payload)
        bad["weather_slope_table"] = [{"max_temp_c": 5, "multiplier": 99}]
        with self.assertRaises(ValueError):
            entity_map.validate_power_flow_payload(bad)

    def test_save_power_flow_display_accepts_forecast_fields(self):
        payload = {
            "schema_version": 1,
            "layout": "cross",
            "artwork_mode": "theme",
            "entities": {},
            "node_details": {
                "home": [{
                    "label": "Washer", "entity": "sensor.washer_power",
                    "format": "num", "weather_dependent": False,
                    "usage_mode": "point",
                }],
            },
            "node_detail_layout": {
                "home": [{
                    "label": "Washer", "entity": "sensor.washer_power",
                    "format": "num", "weather_dependent": False,
                    "usage_mode": "point",
                }],
            },
            "chip_rows": {"summary": []},
            "weather_slope_table": [{"max_temp_c": 5, "multiplier": 1.2}],
            "forecast_provider": "weather.home",
        }
        with tempfile.TemporaryDirectory(prefix="deye_forecast_fields_") as tmp:
            entity_map.configure(tmp)
            result = entity_map.save_power_flow_display(payload)
            self.assertEqual(result["forecast_provider"], "weather.home")
            self.assertEqual(result["node_detail_layout"]["home"][0]["usage_mode"], "point")
            path = entity_map.power_flow_override_path()
            assert path is not None
            saved = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(saved["power_flow"]["forecast_provider"], "weather.home")
            self.assertIn("weather_slope_table", saved["power_flow"])
            self.assertEqual(saved["power_flow"]["node_detail_layout"]["home"][0]["usage_mode"], "point")

        for bad in (
            {**payload, "forecast_provider": "sensor.wrong"},
            {**payload, "node_detail_layout": {"home": [{
                "label": "Washer", "entity": "sensor.washer_power",
                "format": "num", "usage_mode": "weekly",
            }]}},
        ):
            with self.assertRaises(ValueError):
                entity_map.validate_power_flow_payload(bad)
