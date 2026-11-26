"""경로 제공자 선택과 폴백 동작 테스트."""
import unittest
from unittest.mock import patch

from backend import route_api
from backend.schedule import validate_schedule


class TestRouteProviders(unittest.TestCase):
    def test_empty_activities_return_no_routes(self):
        from backend.optimizer import recommend_routes
        self.assertEqual(recommend_routes({
            "start_location": {"latitude": 37.5, "longitude": 127.0},
            "activities": [], "radius_km": 5}), [])

    def test_all_providers_are_selectable(self):
        ids = [p["id"] for p in route_api.PROVIDERS]
        for expected in ("auto", "osrm", "kakao", "external", "estimate"):
            self.assertIn(expected, ids)

    def test_estimate_uses_straight_line(self):
        result = route_api.build_route(
            [(37.50, 127.00), (37.60, 127.10)], provider="estimate")
        self.assertEqual(result["provider"], "estimate")
        self.assertFalse(result["verified"])
        self.assertEqual(len(result["segments"][0]["path"]), 2)

    def test_osrm_picks_fastest_alternative(self):
        import json
        class FakeResponse:
            def __init__(self, payload):
                self.payload = payload
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False
            def read(self):
                return json.dumps(self.payload).encode()

        payload = {"routes": [
            {"duration": 1200, "distance": 8000,
             "geometry": {"coordinates": [[127.0, 37.5], [127.1, 37.6]]}},
            {"duration": 600, "distance": 11000,
             "geometry": {"coordinates": [[127.0, 37.5], [127.05, 37.55], [127.1, 37.6]]}},
        ]}
        route_api._osrm_segment_cached.cache_clear()
        with patch.object(route_api.urllib.request, "urlopen",
                          return_value=FakeResponse(payload)):
            seg = route_api._osrm_segment((37.5, 127.0), (37.6, 127.1), "walking")
        self.assertEqual(seg["duration_min"], 10)   # 600초 → 10분
        self.assertEqual(seg["distance_km"], 11.0)  # 더 길어도 빠른 길 선택
        self.assertEqual(len(seg["path"]), 3)

    def test_osrm_failure_falls_back_to_estimate(self):
        with patch.object(route_api, "_osrm_segment_cached",
                          side_effect=RuntimeError("API 장애")):
            result = route_api.build_route(
                [(37.50, 127.00), (37.60, 127.10)], provider="osrm")
        self.assertEqual(result["provider"], "estimate")
        self.assertIn("API 장애", result["fallback_reason"])

    def test_external_mode_returns_map_link(self):
        result = route_api.build_route(
            [(37.50, 127.00), (37.60, 127.10)], provider="external")
        self.assertIn("map.kakao.com/link/to", result["external_link"])


class TestScheduleWithTravelTime(unittest.TestCase):
    def test_arrival_includes_previous_travel_time(self):
        route = {"nodes": [
            {"place": {"name": "A"}, "distance_km": 1.0, "travel_minutes": 12},
            {"place": {"name": "B"}, "distance_km": 1.0, "travel_minutes": 12},
        ]}
        activities = [
            {"id": 1, "category": "a", "start_time": "09:00", "duration_minutes": 60},
            {"id": 2, "category": "b", "start_time": "11:00", "duration_minutes": 60},
        ]
        result = validate_schedule(activities, route)
        self.assertEqual(result["timeline"][1]["arrive"], "10:12")
        self.assertEqual(result["timeline"][1]["travel_minutes"], 12)

    def test_fixed_time_conflict_uses_travel_time(self):
        route = {"nodes": [
            {"place": {"name": "A"}, "distance_km": 1.0, "travel_minutes": 12},
            {"place": {"name": "B"}, "distance_km": 1.0, "travel_minutes": 12},
        ]}
        activities = [
            {"id": 1, "category": "a", "start_time": "09:00", "duration_minutes": 60},
            {"id": 2, "category": "b", "start_time": "10:05",
             "duration_minutes": 60, "fixed_time": True},
        ]
        result = validate_schedule(activities, route)
        self.assertFalse(result["feasible"])
        self.assertEqual(result["conflicts"][0]["shortage_minutes"], 7)


    def test_hours_warning(self):
        from backend.schedule import validate_schedule
        route = {"nodes": [{"place": {"name": "A", "hours": "10:00~18:00"}}]}
        activities = [{"id": 1, "category": "a", "start_time": "20:00",
                       "duration_minutes": 60}]
        result = validate_schedule(activities, route)
        self.assertEqual(len(result["warnings"]), 1)


if __name__ == "__main__":
    unittest.main()
