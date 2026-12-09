"""Coverage for the config-entry export/restore surface.

``config_backup`` is deliberately free of Home Assistant imports so the
validation rules can be exercised directly.  The remaining assertions are
source-level: the service must stay registered, documented and exposed by
diagnostics or the card silently loses the ability to restore wiring.
"""

from __future__ import annotations

import importlib.util
from pathlib import Path
import sys
import types
import unittest

import yaml


ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "custom_components" / "deye_energy"


def _load_package_modules():
    package = types.ModuleType("deye_test_config_backup")
    package.__path__ = [str(PACKAGE)]
    sys.modules[package.__name__] = package

    def load(name: str):
        spec = importlib.util.spec_from_file_location(f"{package.__name__}.{name}", PACKAGE / f"{name}.py")
        module = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = module
        assert spec.loader is not None
        spec.loader.exec_module(module)
        return module

    load("entity_map")
    const = load("const")
    config_backup = load("config_backup")
    return const, config_backup


const, config_backup = _load_package_modules()


class ConfigurationSnapshotTests(unittest.TestCase):
    def test_snapshot_keeps_only_set_wiring_keys(self):
        data = {
            const.CONF_BATTERY_SOC_SENSOR: "sensor.battery_soc",
            const.CONF_PV_POWER_SENSOR: "",
            const.CONF_MAX_SELL_POWER_NUMBER: None,
            const.CONF_INVERTER_PROVIDER: const.PROVIDER_DEYE_ADDON,
            const.CONF_WORK_MODE_SELL_OPTION: "Selling First",
            "unrelated_key": "ignored",
        }
        snapshot = config_backup.configuration_snapshot(data)
        self.assertEqual(
            snapshot,
            {
                const.CONF_BATTERY_SOC_SENSOR: "sensor.battery_soc",
                const.CONF_INVERTER_PROVIDER: const.PROVIDER_DEYE_ADDON,
                const.CONF_WORK_MODE_SELL_OPTION: "Selling First",
            },
        )

    def test_snapshot_excludes_tariff_owned_values(self):
        snapshot = config_backup.configuration_snapshot(
            {
                const.CONF_PRICE_SOURCE: "octopus_energy",
                "tariff_plan": "intelligent_go",
                "distribution_peak_rate": 25.0,
            }
        )
        self.assertIn(const.CONF_PRICE_SOURCE, snapshot)
        self.assertNotIn("tariff_plan", snapshot)
        self.assertNotIn("distribution_peak_rate", snapshot)

    def test_every_tou_row_is_exportable(self):
        snapshot = config_backup.configuration_snapshot(
            {const.conf_tou_entity(2, "start"): "time.tou_2_start"}
        )
        self.assertEqual(snapshot, {const.conf_tou_entity(2, "start"): "time.tou_2_start"})
        self.assertEqual(len(config_backup._TOU_ENTITY_KEYS), 48)


class ApplyConfigurationTests(unittest.TestCase):
    def setUp(self):
        self.existing = {"sensor.battery_soc", "sensor.pv_power"}

    def _exists(self, entity_id: str) -> bool:
        return entity_id in self.existing

    def test_valid_values_are_applied(self):
        updates, skipped = config_backup.apply_configuration(
            {
                const.CONF_BATTERY_SOC_SENSOR: "sensor.battery_soc",
                const.CONF_INVERTER_PROVIDER: const.PROVIDER_SUNSYNK,
                const.CONF_MAPPING_MODE: "existing",
                const.CONF_INVERTER_MAX_POWER_W: 16000,
            },
            data={},
            entity_exists=self._exists,
        )
        self.assertEqual(skipped, [])
        self.assertEqual(
            updates,
            {
                const.CONF_BATTERY_SOC_SENSOR: "sensor.battery_soc",
                const.CONF_INVERTER_PROVIDER: const.PROVIDER_SUNSYNK,
                const.CONF_MAPPING_MODE: "existing",
                const.CONF_INVERTER_MAX_POWER_W: 16000,
            },
        )

    def test_missing_entity_is_skipped_not_applied(self):
        updates, skipped = config_backup.apply_configuration(
            {const.CONF_PV_POWER_SENSOR: "sensor.does_not_exist"},
            data={},
            entity_exists=self._exists,
        )
        self.assertEqual(updates, {})
        self.assertEqual(len(skipped), 1)
        self.assertEqual(skipped[0]["key"], const.CONF_PV_POWER_SENSOR)
        self.assertIn("entity not found", skipped[0]["reason"])

    def test_one_bad_mapping_does_not_block_the_rest(self):
        updates, skipped = config_backup.apply_configuration(
            {
                const.CONF_PV_POWER_SENSOR: "sensor.missing",
                const.CONF_BATTERY_SOC_SENSOR: "sensor.battery_soc",
            },
            data={},
            entity_exists=self._exists,
        )
        self.assertEqual(updates, {const.CONF_BATTERY_SOC_SENSOR: "sensor.battery_soc"})
        self.assertEqual([item["key"] for item in skipped], [const.CONF_PV_POWER_SENSOR])

    def test_unknown_key_is_reported(self):
        updates, skipped = config_backup.apply_configuration(
            {"not_a_setting": 1}, data={}, entity_exists=self._exists
        )
        self.assertEqual(updates, {})
        self.assertEqual(skipped, [{"key": "not_a_setting", "reason": "unknown configuration key"}])

    def test_invalid_entity_id_shape_is_rejected(self):
        updates, skipped = config_backup.apply_configuration(
            {const.CONF_BATTERY_SOC_SENSOR: "not-an-entity-id"},
            data={},
            entity_exists=lambda _entity_id: True,
        )
        self.assertEqual(updates, {})
        self.assertIn("invalid entity_id", skipped[0]["reason"])

    def test_invalid_enum_and_out_of_range_number_are_rejected(self):
        updates, skipped = config_backup.apply_configuration(
            {
                const.CONF_INVERTER_PROVIDER: "not-a-provider",
                const.CONF_INVERTER_MAX_POWER_W: 10_000_000,
            },
            data={},
            entity_exists=self._exists,
        )
        self.assertEqual(updates, {})
        self.assertEqual(len(skipped), 2)

    def test_unchanged_values_are_not_rewritten(self):
        updates, skipped = config_backup.apply_configuration(
            {const.CONF_INVERTER_MAX_POWER_W: 16000},
            data={const.CONF_INVERTER_MAX_POWER_W: 16000},
            entity_exists=self._exists,
        )
        self.assertEqual(updates, {})
        self.assertEqual(skipped, [])

    def test_payload_must_be_an_object(self):
        with self.assertRaises(ValueError):
            config_backup.apply_configuration([], data={}, entity_exists=self._exists)


class SettingsSurfaceTests(unittest.TestCase):
    def test_save_configuration_service_is_registered_with_its_schema(self):
        init_source = (PACKAGE / "__init__.py").read_text(encoding="utf-8")
        self.assertIn('"save_configuration"', init_source)
        self.assertIn("CONFIGURATION_DATA_SCHEMA", init_source)
        self.assertIn("handle_save_configuration", init_source)
        self.assertIn("apply_configuration(", init_source)

    def test_services_yaml_documents_save_configuration(self):
        services = yaml.safe_load((PACKAGE / "services.yaml").read_text(encoding="utf-8"))
        self.assertIn("save_configuration", services)
        entry = services["save_configuration"]
        self.assertIn("data", entry["fields"])
        self.assertTrue(entry["fields"]["data"]["required"])

    def test_diagnostics_expose_the_configuration_block(self):
        manager_source = (PACKAGE / "manager.py").read_text(encoding="utf-8")
        self.assertIn("from .config_backup import configuration_snapshot", manager_source)
        self.assertIn('"configuration": configuration_snapshot(self.data)', manager_source)


if __name__ == "__main__":
    unittest.main()
