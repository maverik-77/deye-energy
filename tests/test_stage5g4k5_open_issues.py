"""Stage 5G.4K.5 regressions for the audited open issues."""

from __future__ import annotations

import asyncio
from pathlib import Path

import pytest

from test_manager_logic import FakeState, const, make_runtime


ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize("prefix", ("deye3fm2lr", "garden_inverter"))
def test_issue_5_tou_runtime_uses_only_explicit_arbitrary_prefix_mapping(prefix):
    runtime = make_runtime()
    for idx in range(1, 7):
        for kind, domain, suffix in (
            ("start", "time", "start"),
            ("soc", "number", "soc"),
            ("grid", "switch", "grid_charge"),
        ):
            entity_id = f"{domain}.{prefix}_tou_{idx}_{suffix}"
            runtime.data[const.conf_tou_entity(idx, kind)] = entity_id
            state = (
                FakeState(f"{(idx - 1) * 4:02d}:00:00")
                if kind == "start"
                else FakeState("20", {"min": 0, "max": 100, "step": 1})
                if kind == "soc"
                else FakeState("off")
            )
            runtime.hass.states.values[entity_id] = state
            assert runtime._tou_entity(idx, kind) == entity_id
    assert len(runtime._tou_entities()) == 18
    assert all(
        row["supports_start"] and row["supports_soc"] and row["supports_grid_charge"]
        for row in runtime.tou_slot_capabilities()
    )


def test_issue_5_active_runtime_contains_no_hardcoded_tou_entity_prefix():
    source = (ROOT / "custom_components" / "deye_energy" / "manager.py").read_text(
        encoding="utf-8"
    )
    method = source[source.index("    def _tou_entity("):source.index("    @staticmethod", source.index("    def _tou_entity("))]
    assert "deye_inverter_time_of_use" not in method


def test_issue_5_tou_runtime_fails_closed_without_mapping_instead_of_guessing_prefix():
    runtime = make_runtime()
    for idx in range(1, 7):
        for kind in ("start", "soc", "grid"):
            runtime.data.pop(const.conf_tou_entity(idx, kind), None)
            assert runtime._tou_entity(idx, kind) == ""


def test_issue_7_manager_has_no_slot_or_target_current_contract():
    runtime = make_runtime()

    for attr in (
        "target_discharge_current",
        "user_schedule_discharge_current",
        "_effective_slot_discharge_current",
        "default_discharge_current",
        "normal_profile_discharge_current",
        "discharge_current_number",
        "slots",
        "set_work_mode_for_slot",
        "async_apply_slot_grid_charge",
        "async_apply_schedule_patch",
    ):
        assert not hasattr(runtime, attr)


def test_issue_7_apply_targets_never_writes_direct_current_entities():
    runtime = make_runtime()
    runtime.control_mode = "Schedule"
    runtime.scheduler_enabled = True
    runtime.hass.states.values[const.DEFAULT_DISCHARGE_CURRENT] = FakeState("80")
    runtime.hass.states.values[const.DEFAULT_CHARGE_CURRENT] = FakeState("80")
    runtime.hass.states.values[const.DEFAULT_GRID_CHARGE_CURRENT] = FakeState("60")

    async def _tou_ok():
        return True

    runtime.async_apply_time_of_use_map = _tou_ok
    asyncio.run(runtime.async_apply_targets())
    direct_current_entities = {
        const.DEFAULT_DISCHARGE_CURRENT,
        const.DEFAULT_CHARGE_CURRENT,
        const.DEFAULT_GRID_CHARGE_CURRENT,
    }
    assert not [
        call
        for call in runtime.hass.services.calls
        if call[:2] == ("number", "set_value")
        and call[2].get("entity_id") in direct_current_entities
    ]
