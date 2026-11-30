from __future__ import annotations

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import DOMAIN, LEGACY_DASHBOARD_STATE_UNIQUE_ID


def migrate_dashboard_state_entity_id(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Rename the retained dashboard-state entity without changing its unique ID."""
    try:
        from homeassistant.helpers import entity_registry as er

        registry = er.async_get(hass)
        old_entity_id = registry.async_get_entity_id(
            "sensor",
            DOMAIN,
            f"{entry.entry_id}_{LEGACY_DASHBOARD_STATE_UNIQUE_ID}",
        )
    except (AttributeError, ImportError, TypeError):
        return
    if not old_entity_id:
        return
    legacy_suffix = "_ai_state"
    target_entity_id = (
        f"{old_entity_id[: -len(legacy_suffix)]}_dashboard_state"
        if old_entity_id.endswith(legacy_suffix)
        else "sensor.deye_energy_dashboard_state"
    )
    if old_entity_id == target_entity_id:
        return
    try:
        if registry.async_get(target_entity_id) is not None:
            return
        registry.async_update_entity(old_entity_id, new_entity_id=target_entity_id)
    except (AttributeError, TypeError, ValueError):
        return
