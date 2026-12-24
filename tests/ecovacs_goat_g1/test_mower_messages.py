"""Tests for ECOVACS mower message parsing."""

from datetime import UTC, datetime
from pathlib import Path
import sys
import types

import pytest

PACKAGE_PATH = Path(__file__).parents[2] / "custom_components" / "ecovacs_goat_g1"

custom_components = types.ModuleType("custom_components")
custom_components.__path__ = [str(PACKAGE_PATH.parent)]
sys.modules.setdefault("custom_components", custom_components)

ecovacs_goat_g1 = types.ModuleType("custom_components.ecovacs_goat_g1")
ecovacs_goat_g1.__path__ = [str(PACKAGE_PATH)]
sys.modules.setdefault("custom_components.ecovacs_goat_g1", ecovacs_goat_g1)

from custom_components.ecovacs_goat_g1.mower_messages import (
    apply_command_data,
    apply_mqtt_payload,
    apply_response,
    map_geometry_health,
)
from custom_components.ecovacs_goat_g1.mower_models import (
    MapPosition,
    MowerActivity,
    MowerMap,
    MowerMapInfo,
    MowerMapTrace,
    MowerState,
    ScheduleSlot,
    next_schedule_start,
)
from custom_components.ecovacs_goat_g1.mower_api import (
    EcovacsApiError,
    _raise_for_control_error,
)


def test_grouped_get_info_updates_core_state() -> None:
    """Grouped app getInfo responses update core state in one pass."""
    state = apply_response(
        MowerState(),
        "getInfo",
        {
            "body": {
                "data": {
                    "getBattery": {"data": {"value": 95, "isLow": 0}},
                    "getCleanInfo_V2": {"data": {"trigger": "none", "state": "idle"}},
                    "getChargeState": {
                        "data": {"isCharging": 1, "mode": "slot"},
                    },
                    "getError": {"data": {"code": [0]}},
                }
            }
        },
    )

    assert state.battery == 95
    assert state.activity is MowerActivity.DOCKED
    assert state.charging is True
    assert state.charge_mode == "slot"
    assert state.error_code == 0


def test_grouped_get_info_keeps_docked_when_idle_follows_charging() -> None:
    """Captured getInfo ordering reports charge state before idle clean state."""
    state = apply_response(
        MowerState(),
        "getInfo",
        {
            "body": {
                "data": {
                    "getChargeState": {
                        "data": {"isCharging": 1, "mode": "slot"},
                    },
                    "getCleanInfo_V2": {"data": {"trigger": "none", "state": "idle"}},
                }
            }
        },
    )

    assert state.activity is MowerActivity.DOCKED
    assert state.charging is True


def test_grouped_get_info_reports_paused_when_clean_task_is_charging() -> None:
    """A charging pause during a clean task should not report as mowing."""
    state = apply_response(
        MowerState(),
        "getInfo",
        {
            "body": {
                "data": {
                    "getChargeState": {
                        "data": {"isCharging": 1, "mode": "slot"},
                    },
                    "getCleanInfo_V2": {
                        "data": {
                            "trigger": "none",
                            "state": "clean",
                            "cleanState": {"motionState": "pause"},
                        }
                    },
                }
            }
        },
    )

    assert state.activity is MowerActivity.PAUSED
    assert state.charging is True


def test_grouped_get_info_caches_task_id_for_app_style_writes() -> None:
    """Captured write payloads reuse the current task id from stats readbacks."""
    state = apply_response(
        MowerState(),
        "getInfo",
        {
            "body": {
                "data": {
                    "getStats": {
                        "data": {
                            "mowid": "12345",
                            "time": 1,
                            "area": 2538175,
                            "mowedArea": 1269088,
                        }
                    },
                    "getLastTimeStats": {"data": {"cid": "12345", "stop": 1}},
                }
            }
        },
    )

    assert state.task_id == "12345"
    assert state.stats.area == 1269088
    assert state.stats.job_area == 2538175
    assert state.stats.progress == 50.0


def test_stats_prefers_reported_progress_when_available() -> None:
    """The app may report progress separately from mowed-area ratio."""
    state = apply_command_data(
        MowerState(),
        "getStats",
        {
            "area": 2538175,
            "mowedArea": 1269088,
            "progress": 93,
        },
    )

    assert state.stats.area == 1269088
    assert state.stats.job_area == 2538175
    assert state.stats.progress == 93


def test_mqtt_setting_push_updates_cache() -> None:
    """Mower-specific MQTT pushes update settings without polling."""
    state = apply_mqtt_payload(
        MowerState(),
        "iot/atr/onAnimProtect/endpoint/77atlz/ONb7/j",
        b'{"body":{"data":{"enable":1,"start":"20:0","end":"8:0"}}}',
    )

    assert state.settings.animal_enabled is True
    assert state.settings.animal_start == "20:00"
    assert state.settings.animal_end == "08:00"


def test_mqtt_cut_efficiency_push_updates_cache() -> None:
    """Captured mowing efficiency pushes update settings without polling."""
    state = apply_mqtt_payload(
        MowerState(),
        "iot/atr/onCutEfficiency/endpoint/77atlz/ONb7/j",
        b'{"header":{"ver":"0.0.1"},"body":{"data":{"level":2},"code":0,"msg":"ok"}}',
    )

    assert state.settings.mowing_efficiency == "delicate"


def test_captured_mqtt_setting_burst_updates_cache() -> None:
    """Captured settings changed in the app update the cache from pushes."""
    state = MowerState()
    for topic, payload in (
        (
            "iot/atr/onCutDirection/endpoint/77atlz/ONb7/j",
            b'{"body":{"data":{"angle":90,"set":1}}}',
        ),
        (
            "iot/atr/onRainDelay/endpoint/77atlz/ONb7/j",
            b'{"body":{"data":{"enable":0,"delay":180}}}',
        ),
        (
            "iot/atr/onAnimProtect/endpoint/77atlz/ONb7/j",
            b'{"body":{"data":{"enable":0,"start":"21:00","end":"08:00"}}}',
        ),
        (
            "iot/atr/onBorderSwitch/endpoint/77atlz/ONb7/j",
            b'{"body":{"data":{"enable":0,"mode":0}}}',
        ),
        (
            "iot/atr/onObstacleHeight/endpoint/77atlz/ONb7/j",
            b'{"body":{"data":{"level":3}}}',
        ),
        (
            "iot/atr/onRecognization/endpoint/77atlz/ONb7/j",
            b'{"body":{"data":{"state":1,"update":0,"items":[]}}}',
        ),
        (
            "iot/atr/onChildLock/endpoint/77atlz/ONb7/j",
            b'{"body":{"data":{"on":1}}}',
        ),
    ):
        state = apply_mqtt_payload(state, topic, payload)

    assert state.settings.cut_direction == 90
    assert state.settings.rain_enabled is False
    assert state.settings.rain_delay == 180
    assert state.settings.animal_enabled is False
    assert state.settings.animal_start == "21:00"
    assert state.settings.animal_end == "08:00"
    assert state.settings.border_switch is False
    assert state.settings.border_mode == 0
    assert state.settings.obstacle_avoidance == "bumpy_tall_grass"
    assert state.settings.ai_recognition is True
    assert state.settings.safer_mode is True


def test_captured_lifecycle_and_battery_pushes_update_cache() -> None:
    """Captured mower command pushes update activity and battery without polling."""
    state = MowerState()
    for topic, payload in (
        (
            "iot/atr/onCleanInfo_V2/endpoint/77atlz/ONb7/j",
            b'{"body":{"data":{"trigger":"none","state":"clean","cleanState":{"motionState":"working"}}}}',
        ),
        (
            "iot/atr/onBattery/endpoint/77atlz/ONb7/j",
            b'{"body":{"data":{"value":94,"isLow":0}}}',
        ),
        (
            "iot/atr/onCleanInfo_V2/endpoint/77atlz/ONb7/j",
            b'{"body":{"data":{"trigger":"none","state":"clean","cleanState":{"motionState":"pause"}}}}',
        ),
        (
            "iot/atr/onCleanInfo_V2/endpoint/77atlz/ONb7/j",
            b'{"body":{"data":{"trigger":"none","state":"goCharging","cleanState":{"motionState":"goCharging"}}}}',
        ),
    ):
        state = apply_mqtt_payload(state, topic, payload)

    assert state.battery == 94
    assert state.activity is MowerActivity.RETURNING


def test_clean_pause_push_reports_paused_even_when_state_is_clean() -> None:
    """The app can report state=clean while motionState carries the pause."""
    state = apply_mqtt_payload(
        MowerState(activity=MowerActivity.MOWING),
        "iot/atr/onCleanInfo_V2/endpoint/77atlz/ONb7/j",
        b'{"body":{"data":{"trigger":"none","state":"clean","cleanState":{"motionState":"pause"}}}}',
    )

    assert state.activity is MowerActivity.PAUSED


def test_clean_working_clears_stale_charging_state() -> None:
    """A resumed working payload should win over stale charging state."""
    state = apply_mqtt_payload(
        MowerState(charging=True, activity=MowerActivity.DOCKED),
        "iot/atr/onCleanInfo_V2/endpoint/77atlz/ONb7/j",
        b'{"body":{"data":{"trigger":"none","state":"clean","cleanState":{"motionState":"working"}}}}',
    )

    assert state.activity is MowerActivity.MOWING
    assert state.charging is False


def test_protect_state_does_not_overwrite_rain_delay_setting() -> None:
    """Protection-state pushes are not the same as the rain-sensor setting."""
    state = apply_command_data(
        MowerState(),
        "getRainDelay",
        {"enable": 1, "delay": 180},
    )
    state = apply_command_data(
        state,
        "onProtectState",
        {"isAnimProtect": 0, "isRainProtect": 1, "isRainDelay": 0, "isLocked": 0},
    )

    assert state.settings.rain_enabled is True
    assert state.settings.rain_delay == 180


def test_stats_network_and_lifespan_parsing() -> None:
    """Direct app readbacks update diagnostics."""
    state = apply_command_data(
        MowerState(),
        "getWifiList",
        {
            "mac": "02:00:00:00:00:01",
            "list": [{"ssid": "Example WiFi", "rssi": 64, "ip": "192.0.2.10"}],
        },
    )
    state = apply_command_data(
        state,
        "getLifeSpan",
        [
            {"type": "blade", "left": 3367, "total": 4800},
            {"type": "lensBrush", "left": 1000, "total": 1000},
        ],
    )
    state = apply_command_data(
        state,
        "getTotalStats",
        {"area": 26067, "time": 647760, "count": 131},
    )

    assert state.network.ip == "192.0.2.10"
    assert state.network.rssi == 64
    assert state.lifespans["blade"] == 70.15
    assert state.lifespans["lensBrush"] == 100.0
    assert state.stats.total_count == 131


def test_get_robot_feature_populates_state() -> None:
    """getRobotFeature from grouped getInfo is merged into robot_features."""
    state = apply_response(
        MowerState(),
        "getInfo",
        {
            "body": {
                "data": {
                    "getRobotFeature": {
                        "data": {"4g": 1, "gps": 0, "station": 0},
                        "code": 0,
                        "msg": "ok",
                    },
                }
            }
        },
    )
    assert state.robot_features == {"4g": 1, "gps": 0, "station": 0}


def test_ngiot_body_code_failure_raises_api_error() -> None:
    """N-GIoT responses report command failures in body.code."""
    with pytest.raises(EcovacsApiError):
        _raise_for_control_error(
            "clean_V2",
            {"body": {"code": 500, "msg": "Request Timeout"}},
        )


def test_clean_v2_code_1_ok_is_rejected_with_raw_body() -> None:
    """body.code 1 with msg ok is a rejected start, and the body stays visible."""
    response = {"body": {"code": 1, "msg": "ok"}}
    with pytest.raises(EcovacsApiError, match="code 1") as caught:
        _raise_for_control_error("clean_V2", response)
    assert "body={'code': 1, 'msg': 'ok'}" in str(caught.value)


def test_ngiot_null_json_body_is_not_an_error() -> None:
    """Some models return JSON null on successful control (no structured payload)."""
    _raise_for_control_error("clean_V2", None)
    _raise_for_control_error("appping", None)


def test_scheduled_clean_info_reports_mowing() -> None:
    """A scheduled job that fires on the mower should report as mowing (issue #7)."""
    state = apply_mqtt_payload(
        MowerState(activity=MowerActivity.IDLE),
        "iot/atr/onCleanInfo_V2/endpoint/77atlz/ONb7/j",
        b'{"body":{"data":{"trigger":"schedule","state":"working"}}}',
    )

    assert state.activity is MowerActivity.MOWING


def test_scheduled_trigger_does_not_override_returning() -> None:
    """A scheduled trigger reporting goCharging must not be forced to mowing."""
    state = apply_command_data(
        MowerState(),
        "getCleanInfo_V2",
        {"trigger": "schedule", "state": "goCharging"},
    )

    assert state.activity is MowerActivity.RETURNING


def test_o_series_clean_info_uses_shared_parser() -> None:
    """The O800 RTK getCleanInfo payload has the same fields as G1 getCleanInfo_V2."""
    state = apply_command_data(
        MowerState(),
        "getCleanInfo",
        {
            "trigger": "app",
            "other": "0",
            "state": "clean",
            "cleanState": {
                "motionState": "working",
                "cid": "122",
                "content": {"type": "auto", "subContent": {"type": "auto"}},
            },
        },
    )

    assert state.activity is MowerActivity.MOWING
    assert state.task_id == "122"


def test_o_series_rtk_position_drives_live_marker() -> None:
    """O-series getPos reports rtkPos instead of uwbPos; the marker still works."""
    state = apply_command_data(
        MowerState(activity=MowerActivity.MOWING),
        "getPos",
        {
            "deebotPos": {"x": 120, "y": -45, "a": 30, "invalid": 0},
            "chargePos": [{"x": 0, "y": 0, "a": 0, "t": 1, "invalid": 0}],
            "rtkPos": [{"x": 10, "y": 20, "invalid": 0}],
            "mid": "1",
        },
    )

    assert state.map.current_position is not None
    assert state.map.current_position.x == 120
    assert state.map.uwb_positions and state.map.uwb_positions[0].x == 10
    assert state.map.mid == "1"


def _state_with_decoded_map(mid: str) -> MowerState:
    """Build a state that already has decoded base map geometry for ``mid``."""
    outline = (MapPosition(x=0, y=0), MapPosition(x=10, y=0), MapPosition(x=10, y=10))
    return MowerState(
        map=MowerMap(
            mid=mid,
            current_position=MapPosition(x=5, y=5),
            charge_positions=(MapPosition(x=0, y=0),),
            uwb_positions=(MapPosition(x=1, y=1),),
            position_history=(MapPosition(x=2, y=2), MapPosition(x=3, y=3)),
            info=MowerMapInfo(batch_id="old", outline=outline),
            trace=MowerMapTrace(batch_id="old", path=(MapPosition(x=4, y=4),)),
            revision=7,
        )
    )


def test_remap_new_map_id_clears_stale_geometry() -> None:
    """A new map id (mower reset + remap) drops geometry from the old map frame."""
    state = _state_with_decoded_map("100")

    state = apply_command_data(
        state,
        "getPos",
        {
            "deebotPos": {"x": 50, "y": 60, "a": 90, "invalid": 0},
            "mid": "200",
        },
    )

    assert state.map.mid == "200"
    assert state.map.info.outline == ()
    assert state.map.info.batch_id is None
    assert state.map.trace.path == ()
    assert state.map.position_history == ()
    assert state.map.charge_positions == ()
    assert state.map.uwb_positions == ()
    assert state.map.revision > 7
    assert state.map.current_position is not None
    assert state.map.current_position.x == 50


def test_same_map_id_keeps_existing_geometry() -> None:
    """Repeated payloads for the same map id never discard decoded geometry."""
    state = _state_with_decoded_map("100")

    state = apply_command_data(
        state,
        "getPos",
        {
            "deebotPos": {"x": 50, "y": 60, "a": 90, "invalid": 0},
            "mid": "100",
        },
    )

    assert state.map.mid == "100"
    assert state.map.info.outline != ()
    assert state.map.trace.path != ()


def test_base_map_reply_does_not_re_own_active_map_id() -> None:
    """Base-map replies feed geometry but never re-own the active map id.

    The G1 position stream and the ``getMapInfo_V2`` geometry reply can report
    ``mid`` values from different namespaces, so a base-map reply must be
    applied for the active map (not discarded) while leaving the active map id
    owned by the live position stream. Discarding it was the regression that
    made the mowed-area outline disappear.
    """
    state = _state_with_decoded_map("100")

    state = apply_command_data(
        state,
        "onMapInfo_V2",
        {"mid": "200", "batid": "fresh", "serial": "0", "type": "0", "index": 0,
         "info": "ignored"},
    )

    assert state.map.mid == "100"
    assert state.map.info.batch_id == "fresh"


def test_trace_reply_does_not_re_own_active_map_id() -> None:
    """Trace replies advance the trace but never re-own the active map id.

    Letting a trace reply rewrite the active map id made the next position push
    look like a remap, which reset the trace and left the live segment growing
    into a continuous trace. The trace reply is applied while the position
    stream keeps ownership of the active map id.
    """
    state = _state_with_decoded_map("100")

    state = apply_command_data(
        state,
        "onMapTrace_V2",
        {"mid": "200", "batid": "fresh", "serial": "0", "type": "0", "index": 0,
         "info": "ignored"},
    )

    assert state.map.mid == "100"
    assert state.map.trace.batch_id == "fresh"


def test_trace_reply_for_active_map_is_applied() -> None:
    """A trace reply for the active map id is accepted and updates trace metadata."""
    state = _state_with_decoded_map("100")

    state = apply_command_data(
        state,
        "onMapTrace_V2",
        {"mid": "100", "batid": "fresh", "serial": "0", "type": "0", "index": 0,
         "info": "ignored"},
    )

    assert state.map.mid == "100"
    assert state.map.trace.batch_id == "fresh"


def test_base_map_reply_never_switches_active_map() -> None:
    """Only the position stream switches maps; geometry replies cannot flip it."""
    state = _state_with_decoded_map("100")

    state = apply_command_data(
        state,
        "onMapInfo_V2",
        {"mid": "200", "batid": "other", "serial": "0", "type": "0", "index": 0,
         "info": "ignored"},
    )

    assert state.map.mid == "100"


def test_o_series_rtk_station_position_parsed() -> None:
    """getRTK exposes the single fixed base station shown in place of beacons."""
    state = apply_command_data(
        MowerState(),
        "getRTK",
        {
            "result": 0,
            "rtks": [
                {"x": 1234, "y": 5678, "sn": "RTKSN0001", "state": 0, "mode": 0}
            ],
            "observations": {"solStat": 0, "roverSvs": 33},
        },
    )

    assert state.map.rtk_station is not None
    assert state.map.rtk_station.x == 1234
    assert state.map.rtk_station.y == 5678
    assert state.map.as_dict()["rtk_station"] == {
        "x": 1234,
        "y": 5678,
        "sn": "RTKSN0001",
    }


def test_o_series_rtk_empty_list_keeps_no_station() -> None:
    """An empty rtks list must not invent a station marker."""
    state = apply_command_data(MowerState(), "getRTK", {"result": 0, "rtks": []})
    assert state.map.rtk_station is None


def _make_subset(obj) -> str:
    """Build an O-series ``subsets`` blob (base64 + compact LZMA wrapper)."""
    import base64
    import json as _json
    import lzma

    raw = _json.dumps(obj, separators=(",", ":")).encode()
    comp = lzma.compress(
        raw,
        format=lzma.FORMAT_RAW,
        filters=[{"id": lzma.FILTER_LZMA1, "dict_size": 0x40000, "lc": 3, "lp": 0, "pb": 2}],
    )
    header = bytes([0x5D]) + (0x40000).to_bytes(4, "little") + len(raw).to_bytes(4, "little")
    return base64.b64encode(header + comp).decode()


def test_o_series_area_set_decodes_to_anchor_points() -> None:
    """getAreaSet 'ar' subsets decode (shared LZMA) to area anchor points."""
    subset = _make_subset([["1", "1", "Lawn", "", "100", "200", "0-0"]])
    state = apply_command_data(
        MowerState(),
        "getAreaSet",
        {"mid": "1", "aid": "0", "type": "ar", "subsets": subset, "infoSize": 1},
    )

    assert [p.as_dict() for p in state.map.areas] == [{"x": 100, "y": 200}]
    assert state.map.mid == "1"


def test_o_series_empty_virtual_walls_decode_to_no_zones() -> None:
    """The real captured empty 'vw' subset decodes to no no-go zones."""
    state = apply_command_data(
        MowerState(),
        "getMapTrack",
        {
            "mid": "1",
            "aid": "0",
            "type": "vw",
            "subsets": "XQAABAACAAAAAC2XPAAAAA==",
            "infoSize": 2,
        },
    )

    assert state.map.no_go_zones == ()
    assert state.map.mid == "1"


def test_o_series_virtual_wall_polygon_best_effort_decode() -> None:
    """A 'vw' record carrying a coordinate string yields a no-go polygon."""
    subset = _make_subset([["1", "1", "", "", "3;10,20;30,40;50,60"]])
    state = apply_command_data(
        MowerState(), "getMapTrack", {"mid": "1", "type": "vw", "subsets": subset}
    )

    assert len(state.map.no_go_zones) == 1
    assert [p.as_dict() for p in state.map.no_go_zones[0]] == [
        {"x": 10, "y": 20},
        {"x": 30, "y": 40},
        {"x": 50, "y": 60},
    ]


def test_o_series_map_state_learns_mid_without_decoding() -> None:
    """O-series map payloads only contribute the map id, never bogus geometry."""
    state = apply_command_data(
        MowerState(),
        "getMapTrack",
        {"mid": "987654", "totalCount": 400, "value": "<binary-blob>"},
    )

    assert state.map.mid == "987654"
    assert state.map.info.outline == ()
    assert state.map.trace.path == ()


def test_lidar_telemetry_robot_pos_moves_the_marker() -> None:
    """O1200 LiDAR Pro publishes the live point as a robotPos string."""
    state = apply_command_data(
        MowerState(activity=MowerActivity.MOWING),
        "onFwBuryPoint-bd_basicinfo",
        {"robotPos": "10.4, -3.6, 0.1, 0", "workState": 1},
    )

    assert state.map.current_position is not None
    assert state.map.current_position.as_dict() == {"x": 10, "y": -4}
    assert [point.as_dict() for point in state.map.position_history] == [
        {"x": 10, "y": -4}
    ]


def test_lidar_origin_getpos_does_not_replace_telemetry() -> None:
    """A getPos stuck at the origin must not wipe a telemetry fix."""
    state = apply_command_data(
        MowerState(activity=MowerActivity.MOWING),
        "onFwBuryPoint-bd_locationjump",
        {"prev": "1.2, 2.2, 0", "curr": "4.6, 8.2, 0"},
    )
    state = apply_command_data(
        state,
        "getPos",
        {
            "deebotPos": {"x": 0, "y": 0, "a": 0, "invalid": 0},
            "chargePos": [{"x": 0, "y": 0, "invalid": 1}],
            "rtkPos": [],
            "mid": "1",
        },
    )

    assert state.map.current_position is not None
    assert state.map.current_position.as_dict() == {"x": 4600, "y": 8200}
    assert [point.as_dict() for point in state.map.position_history] == [
        {"x": 1200, "y": 2200},
        {"x": 4600, "y": 8200},
    ]


def test_zero_robot_pos_is_ignored() -> None:
    """The stationary robotPos placeholder is not a map point."""
    state = apply_command_data(
        MowerState(),
        "onFwBuryPoint-bd_basicinfo",
        {"robotPos": "0.000000,0.000000,0.000000,0"},
    )

    assert state.map.current_position is None


def test_lidar_charge_stop_places_dock_at_origin() -> None:
    """The LiDAR map is built from the dock, so chargerPos 0,0 is the dock."""
    state = apply_command_data(
        MowerState(),
        "onFwBuryPoint-bd_task-charge-stop",
        {"battery": 100, "chargerPos": "0,0"},
    )

    assert [point.as_dict() for point in state.map.charge_positions] == [
        {"x": 0, "y": 0}
    ]
    assert state.map.current_position is None


def test_lidar_signal_poses_extend_path_and_place_dock() -> None:
    """bd_sysinfo samples give mowing poses, and a charger sample the dock."""
    state = apply_command_data(
        MowerState(activity=MowerActivity.MOWING),
        "onFwBuryPoint-bd_sysinfo",
        {
            "signalInfos": [
                {"charger": 0, "pose": "-737.2,-362.1,1.6,0", "workState": 1},
                {"charger": 0, "pose": "0.000000,0.000000,0.000000,0"},
                {"charger": 0, "pose": "-302.2,-1827.2,-1.4,0", "workState": 1},
            ]
        },
    )

    assert [point.as_dict() for point in state.map.position_history] == [
        {"x": -737, "y": -362},
        {"x": -302, "y": -1827},
    ]
    assert state.map.current_position is not None
    assert state.map.current_position.as_dict() == {"x": -302, "y": -1827}

    docked = apply_command_data(
        MowerState(activity=MowerActivity.DOCKED),
        "onFwBuryPoint-bd_sysinfo",
        {"signalInfos": [{"charger": 1, "pose": "0.000000,0.000000,0.000000,0"}]},
    )

    assert [point.as_dict() for point in docked.map.charge_positions] == [
        {"x": 0, "y": 0}
    ]
    assert docked.map.position_history == ()


def _o_series_map_info(chain: str) -> dict:
    """Return one onMI piece holding a single boundary chain."""
    return {
        "mid": "1",
        "batid": "batch",
        "serial": "1",
        "index": "0",
        "using": 1,
        "type": "0",
        "info": _make_subset([["1", f"s1;1;0,0;{chain}"], ["2", "1"]]),
    }


def test_o_series_map_info_decodes_chain_outline() -> None:
    """onMI is a start point plus a direction chain in 50-unit steps."""
    state = apply_command_data(
        MowerState(),
        "onMI",
        _o_series_map_info("4(2)6(2)8(2)2(2)"),
    )

    assert [point.as_dict() for point in state.map.info.outline] == [
        {"x": 0, "y": 0},
        {"x": 100, "y": 0},
        {"x": 100, "y": -100},
        {"x": 0, "y": -100},
        {"x": 0, "y": 0},
    ]
    assert state.map.mid is None


def test_o800_map_info_decodes_point_list_outline() -> None:
    """The O800 RTK lists every boundary point instead of a direction chain."""
    data = {
        **_o_series_map_info(""),
        "info": _make_subset(
            [["1", "s1;-100,50;-50,0;0,0;0,-49"], ["2", "1"]]
        ),
    }

    state = apply_command_data(MowerState(), "onMI", data)

    assert [point.as_dict() for point in state.map.info.outline] == [
        {"x": -100, "y": 50},
        {"x": -50, "y": 0},
        {"x": 0, "y": 0},
        {"x": 0, "y": -49},
    ]


def test_o_series_lawn_survives_position_with_other_map_id() -> None:
    """onMI says mid 1 and onPos mid 0 on the same mower; neither wipes the lawn."""
    position = {
        "deebotPos": {"x": -62, "y": -56, "a": -1, "invalid": 0},
        "chargePos": [{"x": 0, "y": 0, "a": 0, "t": 1, "invalid": 1}],
        "mid": "0",
    }
    state = apply_command_data(MowerState(), "onPos", position)
    state = apply_command_data(state, "onMI", _o_series_map_info("4(2)6(2)8(2)2(2)"))
    state = apply_command_data(state, "onPos", position)
    state = apply_command_data(
        state,
        "onMI",
        {
            **_o_series_map_info(""),
            "batid": "empty",
            "type": "-1",
            "info": _make_subset([["1", "s1;0;"], ["2", "0"]]),
        },
    )

    assert state.map.mid == "0"
    assert len(state.map.info.outline) == 5


def test_o800_map_trace_decodes_layer_three_path() -> None:
    """O800 onMapTrace holds the mowed path as a point list in layer 3."""
    state = apply_command_data(
        MowerState(map=MowerMap(mid="0")),
        "onMapTrace",
        {
            "mid": "123456789",
            "batid": "trace",
            "serial": "1",
            "index": "0",
            "type": "0",
            "info": _make_subset(
                [["1", "-1662072064;"], ["2"], ["3", "0;-1250,-950;-1200,-900;0,-600"]]
            ),
        },
    )

    assert [point.as_dict() for point in state.map.trace.path] == [
        {"x": -1250, "y": -950},
        {"x": -1200, "y": -900},
        {"x": 0, "y": -600},
    ]
    assert state.map.mid == "0"


def test_clean_info_records_running_task_type() -> None:
    """A TrueEdge trim reports content type borderrotate; idle clears it."""
    state = apply_command_data(
        MowerState(),
        "onCleanInfo",
        {
            "trigger": "app",
            "state": "clean",
            "cleanState": {
                "motionState": "working",
                "cid": "122",
                "content": {
                    "type": "borderrotate",
                    "value": "reid:1;",
                    "subContent": {"type": "borderrotate"},
                },
            },
        },
    )

    assert state.activity is MowerActivity.MOWING
    assert state.task_type == "borderrotate"

    state = apply_command_data(
        state, "onCleanInfo", {"trigger": "app", "other": "", "state": "idle"}
    )

    assert state.activity is MowerActivity.IDLE
    assert state.task_type is None


_SCHEDULED_MOW = {
    "trigger": "schedule",
    "other": "",
    "rotationPause": 0,
    "ssid": "8",
    "state": "clean",
    "cleanState": {
        "motionState": "working",
        "content": {"type": "spotArea", "value": "1", "subContent": {"type": "spotArea"}},
    },
}


def test_idle_readback_keeps_a_job_reported_by_on_clean_info() -> None:
    """The O1200 answers getCleanInfo with idle while onCleanInfo says it is mowing."""
    state = apply_command_data(
        MowerState(activity=MowerActivity.DOCKED),
        "onCleanInfo",
        {
            "trigger": "app",
            "state": "clean",
            "cleanState": {
                "motionState": "working",
                "cid": "122",
                "content": {"type": "auto", "subContent": {"type": "idle"}},
            },
        },
    )

    assert state.activity is MowerActivity.MOWING
    assert state.task_type == "auto"
    assert state.reported_job_running is True

    state = apply_command_data(
        state,
        "getInfo",
        {"getCleanInfo": {"data": {"state": "idle"}, "code": 0, "msg": "ok"}},
    )

    assert state.activity is MowerActivity.MOWING
    assert state.task_type == "auto"

    state = apply_command_data(state, "onCleanInfo", {"trigger": "app", "state": "idle"})
    state = apply_command_data(state, "getCleanInfo", {"state": "idle"})

    assert state.activity is MowerActivity.IDLE
    assert state.task_type is None
    assert state.reported_job_running is False


def test_charging_clears_a_job_reported_by_on_clean_info() -> None:
    """The O1200 ends a mow with onChargeState, not an idle onCleanInfo."""
    state = apply_command_data(
        MowerState(activity=MowerActivity.PAUSED, reported_job_running=True),
        "onChargeState",
        {"isCharging": 1, "mode": "slot"},
    )
    state = apply_command_data(state, "getCleanInfo", {"state": "idle"})

    assert state.reported_job_running is False
    assert state.activity is MowerActivity.DOCKED


def test_o_series_scheduled_mow_reports_through_schedule_task_info() -> None:
    """The O1200 LiDAR Pro keeps getCleanInfo idle during a scheduled mow."""
    state = apply_command_data(
        MowerState(activity=MowerActivity.DOCKED),
        "onScheduleTaskInfo",
        _SCHEDULED_MOW,
    )

    assert state.activity is MowerActivity.MOWING
    assert state.task_type == "spotArea"

    state = apply_command_data(
        state,
        "getInfo",
        {
            "getCleanInfo": {"data": {"state": "idle"}, "code": 0, "msg": "ok"},
            "getChargeState": {"code": 0, "msg": "ok", "data": {"isCharging": 0}},
            "getScheduleTaskInfo": {"code": 10000, "msg": "fail"},
        },
    )

    assert state.activity is MowerActivity.MOWING
    assert state.task_type == "spotArea"

    state = apply_command_data(
        state, "onScheduleTaskInfo", {"trigger": "schedule", "state": "idle"}
    )
    state = apply_command_data(state, "getCleanInfo", {"state": "idle"})

    assert state.activity is MowerActivity.IDLE
    assert state.task_type is None
    assert state.schedule_task_running is False


def test_charging_or_an_app_job_ends_a_scheduled_mow() -> None:
    """A missed schedule end must not hide later getCleanInfo idle replies."""
    scheduled = apply_command_data(
        MowerState(activity=MowerActivity.DOCKED), "onScheduleTaskInfo", _SCHEDULED_MOW
    )

    docked = apply_command_data(scheduled, "onChargeState", {"isCharging": 1})
    docked = apply_command_data(docked, "getCleanInfo", {"state": "idle"})

    assert docked.activity is MowerActivity.DOCKED
    assert docked.schedule_task_running is False

    app_job = apply_command_data(
        scheduled,
        "onCleanInfo",
        {
            "trigger": "app",
            "state": "clean",
            "cleanState": {"motionState": "working", "content": {"type": "auto"}},
        },
    )
    app_job = apply_command_data(app_job, "onCleanInfo", {"trigger": "app", "state": "idle"})

    assert app_job.activity is MowerActivity.IDLE
    assert app_job.task_type is None


# getScheduleTaskInfo from an O1200 LiDAR Pro days after rain stopped its
# scheduled mow. It says this while charging and during an app-started mow.
_RAIN_STOPPED_SCHEDULE = {
    "trigger": "rain",
    "other": "rotation",
    "rotationPause": 1,
    "ssid": "6",
    "state": "clean",
    "cleanState": {
        "motionState": "pause",
        "content": {"type": "spotArea", "value": "1", "subContent": {"type": "spotArea"}},
    },
}


def _o1200_readback(state: MowerState, *, charging: int) -> MowerState:
    return apply_command_data(
        state,
        "getInfo",
        {
            "getChargeState": {"data": {"isCharging": charging, "mode": "slot"}},
            "getCleanInfo": {"data": {"trigger": "app", "other": "", "state": "idle"}},
            "getScheduleTaskInfo": {"data": _RAIN_STOPPED_SCHEDULE},
        },
    )


def test_rain_stopped_schedule_does_not_hide_the_dock() -> None:
    state = _o1200_readback(MowerState(), charging=1)
    state = _o1200_readback(state, charging=1)

    assert state.activity is MowerActivity.DOCKED
    assert state.task_type is None
    assert state.schedule_task_running is False
    assert state.schedule_task_open is True


def test_rain_stopped_schedule_does_not_pause_an_app_mow() -> None:
    state = _o1200_readback(MowerState(), charging=1)
    state = apply_command_data(
        state,
        "onCleanInfo",
        {
            "trigger": "app",
            "state": "clean",
            "cleanState": {"motionState": "working", "content": {"type": "auto"}},
        },
    )
    for x in (1000, 2000):
        state = apply_command_data(
            state, "onPos", {"mid": "0", "deebotPos": {"x": x, "y": 100, "a": 0}}
        )
        state = _o1200_readback(state, charging=0)

    assert state.activity is MowerActivity.MOWING
    assert state.task_type == "auto"
    assert [position.x for position in state.map.position_history] == [1000, 2000]


def test_a_running_schedule_can_still_be_paused_on_the_lawn() -> None:
    """A leftover app job flag must not hide a real pause of a scheduled mow."""
    state = apply_command_data(
        MowerState(activity=MowerActivity.DOCKED, reported_job_running=True),
        "onScheduleTaskInfo",
        _SCHEDULED_MOW,
    )
    state = apply_command_data(state, "onScheduleTaskInfo", _RAIN_STOPPED_SCHEDULE)

    assert state.activity is MowerActivity.PAUSED

    state = apply_command_data(state, "onScheduleTaskInfo", {"state": "idle"})

    assert state.schedule_task_open is False


def test_error_codes_carry_the_app_alert_text() -> None:
    blocked = apply_command_data(MowerState(), "onError", {"code": [406]})
    sensor = apply_command_data(MowerState(), "onError", {"code": [433]})

    assert blocked.error_description == "Cutting system blocked. Please check."
    assert sensor.error_description == "Sensor fault (433). Please check."
    assert blocked.activity is MowerActivity.ERROR


def test_o_series_schedule_lists_the_upcoming_mows() -> None:
    """getScheduleLatestTask sDay is the weekday with Monday 1."""
    state = apply_command_data(
        MowerState(),
        "getInfo",
        {
            "getScheduleLatestTask": {
                "code": 0,
                "msg": "ok",
                "data": {
                    "task": [
                        {"ssid": "8", "sDay": 5, "eDay": 5, "sTime": "17:00", "eTime": "19:00"},
                        {"ssid": "9", "sDay": 0, "sTime": "9:5"},
                        {"ssid": "x", "sDay": 9, "sTime": "10:00"},
                    ]
                },
            }
        },
    )

    assert state.upcoming_schedule == (
        ScheduleSlot(weekday=5, start="17:00"),
        ScheduleSlot(weekday=7, start="09:05"),
    )

    g1 = apply_command_data(
        state,
        "onScheduleLatestTask",
        {"channel": "get", "workType": "", "status": 0, "mow": []},
    )

    assert g1.upcoming_schedule == state.upcoming_schedule


def test_next_schedule_start_picks_the_nearest_weekly_slot() -> None:
    slots = (ScheduleSlot(weekday=5, start="17:00"), ScheduleSlot(weekday=3, start="16:00"))
    friday_afternoon = datetime(2026, 11, 6, 16, 56, tzinfo=UTC)

    assert next_schedule_start(slots, friday_afternoon) == datetime(
        2026, 11, 6, 17, 0, tzinfo=UTC
    )
    assert next_schedule_start(slots, friday_afternoon.replace(hour=17, minute=0)) == (
        datetime(2026, 11, 11, 16, 0, tzinfo=UTC)
    )
    assert next_schedule_start((), friday_afternoon) is None


def test_get_ota_reports_the_firmware_version() -> None:
    state = apply_command_data(
        MowerState(),
        "getInfo",
        {
            "getOta": {
                "code": 0,
                "msg": "ok",
                "data": {"status": "idle", "progress": 0, "ver": "1.36.208"},
            }
        },
    )

    assert state.firmware_version == "1.36.208"


def test_o800_charge_start_places_the_dock() -> None:
    """The O800 RTK marks getPos chargePos invalid but sends chargerPos on docking."""
    state = apply_command_data(
        MowerState(activity=MowerActivity.RETURNING),
        "onFwBuryPoint-bd_task-charge-start",
        {"battery": 94, "chargerPos": "0,0", "voltage": 19610},
    )

    assert [point.as_dict() for point in state.map.charge_positions] == [
        {"x": 0, "y": 0}
    ]
    assert state.map.current_position is None


def test_o_series_map_info_diagonal_steps() -> None:
    """Odd digits are the diagonals, clockwise from north-west."""
    state = apply_command_data(
        MowerState(),
        "onMI",
        _o_series_map_info("357"),
    )

    assert [point.as_dict() for point in state.map.info.outline] == [
        {"x": 0, "y": 0},
        {"x": 50, "y": 50},
        {"x": 100, "y": 0},
        {"x": 50, "y": -50},
    ]


def test_o_series_malformed_chain_keeps_existing_outline() -> None:
    """A chain with an unknown digit must not replace a decoded lawn."""
    outline = (
        MapPosition(x=0, y=0),
        MapPosition(x=10, y=0),
        MapPosition(x=10, y=10),
    )
    state = MowerState(map=MowerMap(info=MowerMapInfo(batch_id="batch", outline=outline)))

    state = apply_command_data(state, "onMI", _o_series_map_info("4(2)9"))

    assert state.map.info.outline == outline


def test_incomplete_map_chunk_keeps_existing_outline() -> None:
    """A partial base-map update must not erase a lawn that already decoded."""
    outline = (
        MapPosition(x=0, y=0),
        MapPosition(x=10, y=0),
        MapPosition(x=10, y=10),
    )
    state = MowerState(map=MowerMap(info=MowerMapInfo(batch_id="old", outline=outline)))

    state = apply_command_data(
        state,
        "onMapInfo_V2",
        {
            "batid": "new",
            "serial": "1",
            "type": "0",
            "index": 1,
            "info": "not-a-complete-map",
        },
    )

    assert state.map.info.outline == outline


def test_map_geometry_health_hides_incomplete_chunk_payload(caplog: pytest.LogCaptureFixture) -> None:
    """A chunk set that does not start at 0 is reported without its contents."""
    secret = "this-map-chunk-must-not-appear-in-diagnostics"
    state = apply_command_data(
        MowerState(),
        "onMapInfo_V2",
        {
            "batid": "secret-batch",
            "serial": "1",
            "type": "0",
            "index": 1,
            "infoSize": 10043,
            "info": secret,
        },
    )

    health = map_geometry_health(state.map)
    rendered = str(health)
    assert health["info"]["chunk_indexes"] == [1]
    assert health["info"]["chunk_chars"] == [len(secret)]
    assert health["info"]["info_size"] == 10043
    assert health["info"]["outline_points"] == 0
    assert health["info"]["decode"] == "ValueError: Incomplete chunks"
    assert "decode" in health["info"]["reindexed"]
    assert secret not in rendered
    assert "secret-batch" not in rendered
    assert secret not in caplog.text
    assert "secret-batch" not in caplog.text
    assert "produced no lawn outline" not in caplog.text


def test_map_geometry_health_accepts_a_complete_zero_based_chunk() -> None:
    """Index 0 still decodes to a lawn outline and reports success."""
    payload = [["1", ";0,0;10,0;10,10"]]
    state = apply_command_data(
        MowerState(),
        "onMapInfo_V2",
        {
            "batid": "batch",
            "serial": "0",
            "type": "0",
            "index": 0,
            "info": _make_subset(payload),
        },
    )

    health = map_geometry_health(state.map)
    assert health["info"]["chunk_indexes"] == [0]
    assert health["info"]["decode"] == "ok"
    assert health["info"]["outline_points"] == 3


def test_map_info_ignores_inactive_using_flag() -> None:
    """A piece with using other than 1 is not part of the active lawn."""
    state = apply_command_data(
        MowerState(),
        "onMapInfo_V2",
        {
            "batid": "batch",
            "serial": 1,
            "type": "0",
            "index": 0,
            "using": 0,
            "info": _make_subset([["1", ";0,0;10,0;10,10"]]),
        },
    )

    assert state.map.info.chunks == {}
    assert state.map.info.outline == ()


def test_map_info_decodes_only_after_serial_pieces_are_joined() -> None:
    """Info strings are joined, then base64-decoded once, when serial is met."""
    blob = _make_subset([["1", ";0,0;4,0;4,4"]])
    first, second = blob[:1], blob[1:]
    piece = {
        "batid": "batch",
        "serial": 2,
        "type": "0",
        "using": 1,
    }

    state = apply_command_data(
        MowerState(),
        "onMapInfo_V2",
        {**piece, "index": 0, "info": first},
    )
    assert state.map.info.outline == ()

    state = apply_command_data(
        state,
        "onMapInfo_V2",
        {**piece, "index": 1, "info": second},
    )
    assert [point.as_dict() for point in state.map.info.outline] == [
        {"x": 0, "y": 0},
        {"x": 4, "y": 0},
        {"x": 4, "y": 4},
    ]


def test_map_info_accepts_separately_encoded_pieces() -> None:
    """Each piece may be its own base64 string of one slice of the LZMA blob."""
    import base64
    import json as _json
    import lzma

    raw = _json.dumps([["1", ";1,2;3,4;5,6"]], separators=(",", ":")).encode()
    compressed = lzma.compress(
        raw,
        format=lzma.FORMAT_RAW,
        filters=[
            {
                "id": lzma.FILTER_LZMA1,
                "dict_size": 0x40000,
                "lc": 3,
                "lp": 0,
                "pb": 2,
            }
        ],
    )
    blob = bytes([0x5D]) + (0x40000).to_bytes(4, "little") + len(raw).to_bytes(4, "little")
    blob += compressed
    midpoint = max(1, len(blob) // 2)
    pieces = (
        base64.b64encode(blob[:midpoint]).decode(),
        base64.b64encode(blob[midpoint:]).decode(),
    )
    state = MowerState()
    for index, info in enumerate(pieces):
        state = apply_command_data(
            state,
            "onMapInfo_V2",
            {
                "batid": "batch",
                "serial": 2,
                "type": "0",
                "using": 1,
                "index": index,
                "info": info,
            },
        )

    assert [point.as_dict() for point in state.map.info.outline] == [
        {"x": 1, "y": 2},
        {"x": 3, "y": 4},
        {"x": 5, "y": 6},
    ]
