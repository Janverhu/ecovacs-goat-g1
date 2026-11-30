"""ECOVACS GOAT mower sensors."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import (
    CONF_DESCRIPTION,
    PERCENTAGE,
    EntityCategory,
    UnitOfArea,
    UnitOfTime,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.typing import StateType
from homeassistant.util import dt as dt_util

from . import EcovacsConfigEntry
from .const import DOMAIN
from .entity import EcovacsMowerEntity, entity_unique_id
from .goat_g1_models import variant_label
from .mower_models import MowerState, next_schedule_start
from .mower_profiles import CapabilityProfile, MowerFamily, profile_for_family

TASK_NAMES = {
    "auto": "mowing",
    "border": "edge_mowing",
    "borderrotate": "trimming",
    "spotArea": "zone_mowing",
}


@dataclass(kw_only=True, frozen=True)
class MowerSensorDescription(SensorEntityDescription):
    """Mower sensor description."""

    value_fn: Callable[[MowerState], StateType | datetime]
    attr_fn: Callable[[MowerState], dict[str, Any] | None] | None = None
    profile_attr_fn: Callable[[CapabilityProfile], dict[str, Any]] | None = None
    exists_fn: Callable[[CapabilityProfile], bool] = lambda _profile: True


SENSORS: tuple[MowerSensorDescription, ...] = (
    MowerSensorDescription(
        key="battery_level",
        name="Battery level",
        value_fn=lambda state: state.battery,
        native_unit_of_measurement=PERCENTAGE,
        device_class=SensorDeviceClass.BATTERY,
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
    MowerSensorDescription(
        key="error",
        name="Error",
        value_fn=lambda state: state.error_code,
        attr_fn=lambda state: {CONF_DESCRIPTION: state.error_description},
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
    MowerSensorDescription(
        key="network_ip",
        name="IP address",
        value_fn=lambda state: state.network.ip,
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
    MowerSensorDescription(
        key="network_rssi",
        name="Wi-Fi RSSI",
        value_fn=lambda state: state.network.rssi,
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
    MowerSensorDescription(
        key="network_ssid",
        name="Wi-Fi SSID",
        value_fn=lambda state: state.network.ssid,
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
    MowerSensorDescription(
        key="current_task",
        name="Current task",
        value_fn=lambda state: TASK_NAMES.get(state.task_type, state.task_type),
    ),
    MowerSensorDescription(
        key="next_scheduled_mow",
        name="Next scheduled mow",
        value_fn=lambda state: next_schedule_start(
            state.upcoming_schedule, dt_util.now()
        ),
        device_class=SensorDeviceClass.TIMESTAMP,
        exists_fn=lambda profile: profile.family is MowerFamily.GOAT_O_SERIES,
    ),
    MowerSensorDescription(
        key="stats_area",
        name="Area mowed",
        value_fn=lambda state: _area_square_meters(state.stats.area),
        native_unit_of_measurement=UnitOfArea.SQUARE_METERS,
        device_class=SensorDeviceClass.AREA,
    ),
    MowerSensorDescription(
        key="stats_job_area",
        name="Mowing area",
        value_fn=lambda state: _area_square_meters(state.stats.job_area),
        native_unit_of_measurement=UnitOfArea.SQUARE_METERS,
        device_class=SensorDeviceClass.AREA,
    ),
    MowerSensorDescription(
        key="stats_progress",
        name="Mowing progress",
        value_fn=lambda state: state.stats.progress,
        native_unit_of_measurement=PERCENTAGE,
    ),
    MowerSensorDescription(
        key="stats_time",
        name="Mowing duration",
        value_fn=lambda state: state.stats.duration,
        native_unit_of_measurement=UnitOfTime.SECONDS,
        suggested_unit_of_measurement=UnitOfTime.MINUTES,
        device_class=SensorDeviceClass.DURATION,
    ),
    MowerSensorDescription(
        key="live_map",
        name="Live map",
        value_fn=lambda state: "live"
        if state.map.current_position or state.map.trace.chunks
        else None,
        attr_fn=lambda state: state.map.as_dict(),
        # The card caps zoom and turns the marker by this.
        profile_attr_fn=lambda profile: {"millimetres": profile.millimetre_map},
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
    MowerSensorDescription(
        key="total_stats_area",
        name="Total area mowed",
        value_fn=lambda state: _area_square_meters(state.stats.total_area),
        native_unit_of_measurement=UnitOfArea.SQUARE_METERS,
        state_class=SensorStateClass.TOTAL_INCREASING,
        device_class=SensorDeviceClass.AREA,
    ),
    MowerSensorDescription(
        key="total_stats_time",
        name="Total mowing duration",
        value_fn=lambda state: state.stats.total_duration,
        native_unit_of_measurement=UnitOfTime.SECONDS,
        suggested_unit_of_measurement=UnitOfTime.HOURS,
        state_class=SensorStateClass.TOTAL_INCREASING,
        device_class=SensorDeviceClass.DURATION,
    ),
    MowerSensorDescription(
        key="total_stats_cleanings",
        name="Total mowings",
        value_fn=lambda state: state.stats.total_count,
        state_class=SensorStateClass.TOTAL_INCREASING,
    ),
    MowerSensorDescription(
        key="lifespan_blade",
        name="Blade lifespan",
        value_fn=lambda state: state.lifespans.get("blade"),
        native_unit_of_measurement=PERCENTAGE,
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
    MowerSensorDescription(
        key="lifespan_lens_brush",
        name="Lens brush lifespan",
        value_fn=lambda state: state.lifespans.get("lensBrush"),
        native_unit_of_measurement=PERCENTAGE,
        entity_category=EntityCategory.DIAGNOSTIC,
        exists_fn=lambda profile: profile.has_lens_brush,
    ),
    MowerSensorDescription(
        key="lifespan_trimmer_line",
        name="Trimmer line lifespan",
        value_fn=lambda state: state.lifespans.get("weedRope"),
        native_unit_of_measurement=PERCENTAGE,
        entity_category=EntityCategory.DIAGNOSTIC,
        exists_fn=lambda profile: profile.edge_trim,
    ),
    MowerSensorDescription(
        key="lifespan_trimmer_brush",
        name="Trimmer brush lifespan",
        value_fn=lambda state: state.lifespans.get("trimmerBrush"),
        native_unit_of_measurement=PERCENTAGE,
        entity_category=EntityCategory.DIAGNOSTIC,
        exists_fn=lambda profile: profile.edge_trim,
    ),
    MowerSensorDescription(
        key="firmware_version",
        name="Firmware version",
        value_fn=lambda state: state.firmware_version,
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
    MowerSensorDescription(
        key="goat_g1_model_line",
        name="GOAT model line",
        value_fn=lambda state: variant_label(state.goat_g1_variant),
        attr_fn=lambda state: {
            "variant_id": state.goat_g1_variant,
            "family": state.mower_family,
            "map_dialect": str(profile_for_family(state.mower_family).map_dialect),
            "experimental": profile_for_family(state.mower_family).experimental,
            "robot_features": state.robot_features or {},
        },
        entity_category=EntityCategory.DIAGNOSTIC,
    ),
)


def _area_square_meters(value: int | None) -> float | None:
    """Convert ECOVACS area values from cm2 to m2 for HA unit conversion."""
    return None if value is None else value / 10000


async def async_setup_entry(
    hass: HomeAssistant,
    config_entry: EcovacsConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Add mower sensors."""
    registry = er.async_get(hass)
    entities: list[SensorEntity] = []
    for coordinator in config_entry.runtime_data.coordinators:
        for description in SENSORS:
            if description.exists_fn(coordinator.capability):
                entities.append(MowerSensor(coordinator, description))
            elif entity_id := registry.async_get_entity_id(
                "sensor", DOMAIN, entity_unique_id(coordinator, description.key)
            ):
                registry.async_remove(entity_id)
    entities.extend(
        DebugCaptureSensor(coordinator)
        for coordinator in config_entry.runtime_data.coordinators
    )
    async_add_entities(entities)


class MowerSensor(EcovacsMowerEntity, SensorEntity):
    """Mower sensor."""

    entity_description: MowerSensorDescription

    def __init__(
        self, coordinator, entity_description: MowerSensorDescription
    ) -> None:
        """Initialize sensor."""
        self.entity_description = entity_description
        super().__init__(coordinator, entity_description.key)

    @property
    def native_value(self) -> StateType | datetime:
        """Return native value."""
        return self.entity_description.value_fn(self.coordinator.data)

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        """Return extra state attributes."""
        description = self.entity_description
        if description.attr_fn is None:
            return None
        attributes = description.attr_fn(self.coordinator.data)
        if description.profile_attr_fn is not None:
            attributes = {
                **(attributes or {}),
                **description.profile_attr_fn(self.coordinator.capability),
            }
        return attributes


class DebugCaptureSensor(EcovacsMowerEntity, SensorEntity):
    """Expose debug capture status and download URL."""

    entity_description = SensorEntityDescription(
        key="debug_capture",
        name="Debug capture",
        entity_category=EntityCategory.DIAGNOSTIC,
    )

    def __init__(self, coordinator) -> None:
        """Initialize debug capture sensor."""
        super().__init__(coordinator, "debug_capture")

    @property
    def native_value(self) -> str:
        """Return capture status."""
        return "active" if self.coordinator.debug_capture.is_active else "inactive"

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return capture summary and latest download URL."""
        summary = self.coordinator.debug_capture.summary()
        last_export = summary.get("last_export") or {}
        return {
            "active_session": summary.get("active"),
            "retained_sessions": summary.get("sessions", []),
            "latest_download_url": last_export.get("url"),
            "latest_export_session": last_export.get("session_id"),
        }
