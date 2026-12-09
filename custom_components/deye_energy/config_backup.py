"""Export and restore the non-secret configuration-entry wiring.

The Lovelace card already exports every editable ``deye_energy_*`` setting
entity, the tariff block, the six physical TOU rows and the card theme.  What
it could not capture was the part of the configuration that lives in the
config entry itself: which Home Assistant entities the integration reads and
writes, the inverter provider, the mapping mode and the work-mode option
labels.  Losing that meant re-running the whole config flow after an uninstall
or a move to another installation.

This module is deliberately narrow:

* Only keys that describe *wiring* are included.  Tariff values are owned by
  ``save_tariff_settings`` and are exported separately, so they are excluded
  here to keep a single authority for each value.
* Nothing in a config entry is a secret, so no redaction is required.
* A restore never guesses.  An entity mapping is applied only when the target
  entity actually exists; anything else is reported back as skipped instead of
  silently pointing the integration at a missing entity.
"""

from __future__ import annotations

import math
from typing import Any, Callable

from .const import (
    ABSOLUTE_INVERTER_MAX_POWER_W,
    CONF_BATTERY_BMS_VOLTAGE_SENSOR,
    CONF_BATTERY_CURRENT_SENSOR,
    CONF_BATTERY_POWER_SENSOR,
    CONF_BATTERY_SOC_SENSOR,
    CONF_BATTERY_SOH_SENSOR,
    CONF_BATTERY_TEMPERATURE_SENSOR,
    CONF_BUY_PRICE_CONTRACT,
    CONF_BUY_PRICE_TODAY_SENSOR,
    CONF_BUY_PRICE_TOMORROW_SENSOR,
    CONF_BUY_SELLER_ID,
    CONF_BUY_SELLER_TARIFF_ID,
    CONF_CHARGE_CURRENT_NUMBER,
    CONF_DAILY_BATTERY_CHARGE_SENSOR,
    CONF_DAILY_BATTERY_DISCHARGE_SENSOR,
    CONF_DAILY_ENERGY_BOUGHT_SENSOR,
    CONF_DAILY_ENERGY_SOLD_SENSOR,
    CONF_DAILY_LOAD_CONSUMPTION_SENSOR,
    CONF_DAILY_PV_PRODUCTION_SENSOR,
    CONF_DISCHARGE_CURRENT_NUMBER,
    CONF_GRID_CHARGE_CURRENT_NUMBER,
    CONF_GRID_L1_POWER_SENSOR,
    CONF_GRID_L1_VOLTAGE_SENSOR,
    CONF_GRID_L2_POWER_SENSOR,
    CONF_GRID_L2_VOLTAGE_SENSOR,
    CONF_GRID_L3_POWER_SENSOR,
    CONF_GRID_L3_VOLTAGE_SENSOR,
    CONF_GRID_POWER_SENSOR,
    CONF_INVERTER_AC_TEMPERATURE_SENSOR,
    CONF_INVERTER_DATETIME_ENTITY,
    CONF_INVERTER_MAX_POWER_W,
    CONF_INVERTER_PROVIDER,
    CONF_LOAD_FREQUENCY_SENSOR,
    CONF_LOAD_L1_POWER_SENSOR,
    CONF_LOAD_L2_POWER_SENSOR,
    CONF_LOAD_L3_POWER_SENSOR,
    CONF_LOAD_POWER_SENSOR,
    CONF_MAPPING_MODE,
    CONF_MAX_SELL_POWER_NUMBER,
    CONF_PRICE_SENSOR,
    CONF_PRICE_SOURCE,
    CONF_PV1_CURRENT_SENSOR,
    CONF_PV1_POWER_SENSOR,
    CONF_PV1_VOLTAGE_SENSOR,
    CONF_PV2_CURRENT_SENSOR,
    CONF_PV2_POWER_SENSOR,
    CONF_PV2_VOLTAGE_SENSOR,
    CONF_PV3_POWER_SENSOR,
    CONF_PV_POWER_SENSOR,
    CONF_SELL_PRICE_CONTRACT,
    CONF_SELL_PRICE_TOMORROW_SENSOR,
    CONF_SOLCAST_CURRENT_POWER_SENSOR,
    CONF_SOLCAST_FORECAST_DAY_3_SENSOR,
    CONF_SOLCAST_FORECAST_DAY_4_SENSOR,
    CONF_SOLCAST_FORECAST_DAY_5_SENSOR,
    CONF_SOLCAST_FORECAST_DAY_6_SENSOR,
    CONF_SOLCAST_FORECAST_DAY_7_SENSOR,
    CONF_SOLCAST_FORECAST_TODAY_SENSOR,
    CONF_SOLCAST_FORECAST_TOMORROW_SENSOR,
    CONF_SOLCAST_PEAK_POWER_TODAY_SENSOR,
    CONF_SOLCAST_PEAK_TIME_TODAY_SENSOR,
    CONF_SOLCAST_REMAINING_TODAY_SENSOR,
    CONF_TARIFF_CATALOG_URL,
    CONF_TOU_GRID_BOTH_OPTION,
    CONF_TOU_GRID_DISABLE_OPTION,
    CONF_TOU_GRID_ENABLE_OPTION,
    CONF_TOU_GRID_GENERATOR_OPTION,
    CONF_WEATHER_ENTITY,
    CONF_WORK_MODE_AUX_ENTITY,
    CONF_WORK_MODE_SELL_OPTION,
    CONF_WORK_MODE_SELECT,
    CONF_WORK_MODE_ZERO_CT_OPTION,
    CONF_WORK_MODE_ZERO_LOAD_OPTION,
    INVERTER_PROVIDERS,
    conf_tou_entity,
)

_TOU_ENTITY_KEYS = frozenset(
    conf_tou_entity(index, kind)
    for index in range(1, 7)
    for kind in ("start", "soc", "grid", "charge", "mode", "sell", "power", "voltage")
)

# Keys whose value is the entity_id of a Home Assistant entity.
ENTITY_KEYS = _TOU_ENTITY_KEYS | frozenset({
    CONF_WORK_MODE_SELECT,
    CONF_MAX_SELL_POWER_NUMBER,
    CONF_DISCHARGE_CURRENT_NUMBER,
    CONF_CHARGE_CURRENT_NUMBER,
    CONF_GRID_CHARGE_CURRENT_NUMBER,
    CONF_BATTERY_SOC_SENSOR,
    CONF_PRICE_SENSOR,
    CONF_SELL_PRICE_TOMORROW_SENSOR,
    CONF_BUY_PRICE_TODAY_SENSOR,
    CONF_BUY_PRICE_TOMORROW_SENSOR,
    CONF_GRID_POWER_SENSOR,
    CONF_PV_POWER_SENSOR,
    CONF_LOAD_POWER_SENSOR,
    CONF_BATTERY_POWER_SENSOR,
    CONF_SOLCAST_CURRENT_POWER_SENSOR,
    CONF_SOLCAST_FORECAST_TODAY_SENSOR,
    CONF_SOLCAST_FORECAST_TOMORROW_SENSOR,
    CONF_SOLCAST_FORECAST_DAY_3_SENSOR,
    CONF_SOLCAST_FORECAST_DAY_4_SENSOR,
    CONF_SOLCAST_FORECAST_DAY_5_SENSOR,
    CONF_SOLCAST_FORECAST_DAY_6_SENSOR,
    CONF_SOLCAST_FORECAST_DAY_7_SENSOR,
    CONF_SOLCAST_REMAINING_TODAY_SENSOR,
    CONF_SOLCAST_PEAK_POWER_TODAY_SENSOR,
    CONF_SOLCAST_PEAK_TIME_TODAY_SENSOR,
    CONF_DAILY_PV_PRODUCTION_SENSOR,
    CONF_WEATHER_ENTITY,
    CONF_INVERTER_DATETIME_ENTITY,
    CONF_WORK_MODE_AUX_ENTITY,
    CONF_PV1_POWER_SENSOR,
    CONF_PV1_VOLTAGE_SENSOR,
    CONF_PV1_CURRENT_SENSOR,
    CONF_PV2_POWER_SENSOR,
    CONF_PV2_VOLTAGE_SENSOR,
    CONF_PV2_CURRENT_SENSOR,
    CONF_PV3_POWER_SENSOR,
    CONF_BATTERY_BMS_VOLTAGE_SENSOR,
    CONF_BATTERY_CURRENT_SENSOR,
    CONF_BATTERY_TEMPERATURE_SENSOR,
    CONF_BATTERY_SOH_SENSOR,
    CONF_DAILY_BATTERY_CHARGE_SENSOR,
    CONF_DAILY_BATTERY_DISCHARGE_SENSOR,
    CONF_DAILY_ENERGY_BOUGHT_SENSOR,
    CONF_DAILY_ENERGY_SOLD_SENSOR,
    CONF_GRID_L1_POWER_SENSOR,
    CONF_GRID_L2_POWER_SENSOR,
    CONF_GRID_L3_POWER_SENSOR,
    CONF_GRID_L1_VOLTAGE_SENSOR,
    CONF_GRID_L2_VOLTAGE_SENSOR,
    CONF_GRID_L3_VOLTAGE_SENSOR,
    CONF_LOAD_FREQUENCY_SENSOR,
    CONF_DAILY_LOAD_CONSUMPTION_SENSOR,
    CONF_LOAD_L1_POWER_SENSOR,
    CONF_LOAD_L2_POWER_SENSOR,
    CONF_LOAD_L3_POWER_SENSOR,
    CONF_INVERTER_AC_TEMPERATURE_SENSOR,
})

ENUM_KEYS: dict[str, tuple[str, ...]] = {
    CONF_INVERTER_PROVIDER: tuple(INVERTER_PROVIDERS),
    CONF_MAPPING_MODE: ("automatic", "manual", "existing"),
}

NUMBER_KEYS = frozenset({CONF_INVERTER_MAX_POWER_W})

BOOL_KEYS: frozenset[str] = frozenset()

DICT_KEYS = frozenset({CONF_BUY_PRICE_CONTRACT, CONF_SELL_PRICE_CONTRACT})

TEXT_KEYS = frozenset({
    CONF_WORK_MODE_SELL_OPTION,
    CONF_WORK_MODE_ZERO_LOAD_OPTION,
    CONF_WORK_MODE_ZERO_CT_OPTION,
    CONF_TOU_GRID_ENABLE_OPTION,
    CONF_TOU_GRID_DISABLE_OPTION,
    CONF_TOU_GRID_GENERATOR_OPTION,
    CONF_TOU_GRID_BOTH_OPTION,
    CONF_TARIFF_CATALOG_URL,
    CONF_BUY_SELLER_ID,
    CONF_BUY_SELLER_TARIFF_ID,
    CONF_PRICE_SOURCE,
})

ALL_KEYS = (
    ENTITY_KEYS
    | frozenset(ENUM_KEYS)
    | NUMBER_KEYS
    | BOOL_KEYS
    | DICT_KEYS
    | TEXT_KEYS
)

_MAX_TEXT_LENGTH = 512


def configuration_snapshot(data: dict[str, Any]) -> dict[str, Any]:
    """Return every wiring key that is actually set in a config entry.

    Unset (missing, ``None`` or empty string) keys are omitted so a snapshot
    stays compact and a restore never clears a value that was never present.
    """
    snapshot: dict[str, Any] = {}
    for key in sorted(ALL_KEYS):
        if key not in data:
            continue
        value = data[key]
        if value is None or value == "" or value == {}:
            continue
        snapshot[key] = value
    return snapshot


def _normalize_entity_value(value: Any, entity_exists: Callable[[str], bool]) -> str:
    if not isinstance(value, str):
        raise ValueError("expected an entity_id string")
    entity_id = value.strip()
    if not entity_id:
        return ""
    domain, _, object_id = entity_id.partition(".")
    if not domain or not object_id:
        raise ValueError(f"invalid entity_id: {entity_id}")
    if not entity_exists(entity_id):
        raise ValueError(f"entity not found: {entity_id}")
    return entity_id


def _normalize_number(key: str, value: Any) -> float | int:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError("expected a number")
    if not math.isfinite(float(value)):
        raise ValueError("expected a finite number")
    if float(value) < 0:
        raise ValueError("must not be negative")
    if key == CONF_INVERTER_MAX_POWER_W and float(value) > ABSOLUTE_INVERTER_MAX_POWER_W:
        raise ValueError(f"must not exceed {ABSOLUTE_INVERTER_MAX_POWER_W} W")
    return value


def _normalize_value(
    key: str,
    value: Any,
    entity_exists: Callable[[str], bool],
) -> Any:
    if key in ENTITY_KEYS:
        return _normalize_entity_value(value, entity_exists)
    if key in ENUM_KEYS:
        text = str(value).strip()
        if text not in ENUM_KEYS[key]:
            raise ValueError(f"unsupported value: {text}")
        return text
    if key in NUMBER_KEYS:
        return _normalize_number(key, value)
    if key in BOOL_KEYS:
        if not isinstance(value, bool):
            raise ValueError("expected true or false")
        return value
    if key in DICT_KEYS:
        if not isinstance(value, dict):
            raise ValueError("expected an object")
        return dict(value)
    if key in TEXT_KEYS:
        if not isinstance(value, str):
            raise ValueError("expected a string")
        text = value.strip()
        if len(text) > _MAX_TEXT_LENGTH:
            raise ValueError("value is too long")
        return text
    raise ValueError("not an exported configuration key")


def apply_configuration(
    payload: Any,
    *,
    data: dict[str, Any],
    entity_exists: Callable[[str], bool],
) -> tuple[dict[str, Any], list[dict[str, str]]]:
    """Return the subset of ``payload`` that can be safely applied.

    The caller merges the returned mapping into the config entry options.  A
    key that cannot be validated is reported in ``skipped`` with a reason
    instead of aborting the whole restore, so one stale entity mapping cannot
    block the rest of the configuration.
    """
    if not isinstance(payload, dict):
        raise ValueError("Configuration must be an object")
    updates: dict[str, Any] = {}
    skipped: list[dict[str, str]] = []
    for key, value in payload.items():
        if key not in ALL_KEYS:
            skipped.append({"key": key, "reason": "unknown configuration key"})
            continue
        try:
            normalized = _normalize_value(key, value, entity_exists)
        except ValueError as err:
            skipped.append({"key": key, "reason": str(err)})
            continue
        if key in data and data[key] == normalized:
            continue
        updates[key] = normalized
    return updates, skipped
