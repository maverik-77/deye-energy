"""URL-scheme hardening for TariffCatalogManager construction."""

from __future__ import annotations

import importlib.util
from pathlib import Path
import sys
import types
import unittest


ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "custom_components" / "deye_energy"


def _load_package_modules():
    # Minimal Home Assistant storage stub: TariffCatalogManager only stores
    # the Store object at construction time.
    homeassistant = types.ModuleType("homeassistant")
    helpers = types.ModuleType("homeassistant.helpers")
    storage = types.ModuleType("homeassistant.helpers.storage")

    class Store:  # noqa: D401 - test stub
        def __init__(self, *args, **kwargs):
            pass

    storage.Store = Store
    homeassistant.__path__ = []
    helpers.__path__ = []
    sys.modules.setdefault("homeassistant", homeassistant)
    sys.modules["homeassistant.helpers"] = helpers
    sys.modules["homeassistant.helpers.storage"] = storage

    package = types.ModuleType("deye_test_tariff_catalog_manager")
    package.__path__ = [str(PACKAGE)]
    sys.modules[package.__name__] = package

    def load(name: str):
        spec = importlib.util.spec_from_file_location(f"{package.__name__}.{name}", PACKAGE / f"{name}.py")
        module = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = module
        assert spec.loader is not None
        spec.loader.exec_module(module)
        return module

    const = load("const")
    load("entity_map")
    tariffs = load("tariffs")
    manager_module = load("tariff_catalog")
    return const, tariffs, manager_module


class TariffCatalogManagerUrlTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.const, cls.tariffs, cls.manager_module = _load_package_modules()

    def test_https_url_is_kept(self):
        manager = self.manager_module.TariffCatalogManager(None, "entry-1", "https://example.test/catalog.json")
        self.assertEqual(manager.url, "https://example.test/catalog.json")

    def test_http_url_falls_back_to_default(self):
        manager = self.manager_module.TariffCatalogManager(None, "entry-1", "http://example.test/catalog.json")
        self.assertEqual(manager.url, self.const.DEFAULT_TARIFF_CATALOG_URL)

    def test_missing_url_uses_default(self):
        manager = self.manager_module.TariffCatalogManager(None, "entry-1")
        self.assertEqual(manager.url, self.const.DEFAULT_TARIFF_CATALOG_URL)

    def test_blank_url_uses_default(self):
        manager = self.manager_module.TariffCatalogManager(None, "entry-1", "   ")
        self.assertEqual(manager.url, self.const.DEFAULT_TARIFF_CATALOG_URL)


if __name__ == "__main__":
    unittest.main()
