"""용산역 약속과 검색 반경, 카카오 경로 응답의 회귀 테스트."""
import unittest
from unittest.mock import patch

from backend import kakao, map_analysis
from backend.ai_parser import parse_user_request
from backend.schemas import MapPoint


class MapAnalysisTests(unittest.TestCase):
    def test_meeting_sets_search_center_without_fixing_bowling_time(self):
        parsed = parse_user_request("오늘 오후 2시에 용산역에서 친구를 만나서 볼링을 하고 싶어. 5키로 근방")
        meeting, bowling = parsed["activities"]
        self.assertEqual((meeting["location"], meeting["start_time"]), ("용산역", "14:00"))
        self.assertIsNone(bowling["start_time"])
        self.assertTrue(parsed["explicit_radius"])
        start = {"latitude": 37.5665, "longitude": 126.978, "name": "서울시청"}
        station = {"id": "station", "name": "용산역", "lat": 37.529, "lng": 126.964,
                   "category": "subway_station", "keywords": []}
        alley = {"id": "alley", "name": "테스트 볼링장", "lat": 37.53, "lng": 126.97,
                 "category": "bowling", "keywords": ["볼링"], "distance_km": 0.6}
        request = dict(parsed, start_location=start, weights=None)
        with patch.object(kakao, "resolve", return_value=station), patch.object(
            kakao, "search", return_value=[alley]
        ) as search:
            result = map_analysis.analyze(request, live=True)
        self.assertEqual(result["start"], start)
        self.assertEqual(result["center"]["name"], "용산역")
        search.assert_called_once_with("볼링장", "bowling", result["center"], 5)
        self.assertEqual(result["places"][0]["direction"], "동")
        self.assertEqual([n["place"]["id"] for n in result["routes"][0]["nodes"]], ["station", "alley"])
        self.assertIn("alley", result["candidate_routes"])

    def test_hiking_itinerary_uses_question_location_and_all_explicit_times(self):
        parsed = parse_user_request(
            "내일 오전 10시에 관악산을 올랐다가 12시에 샤워를 하고 오후 15시에 술을 마시고 "
            "18시에 볼링을 칠거야. 이렇게 하기에 적합한 장소를 관악산을 기준으로 서울 5키로 반경에서 알려줘"
        )
        self.assertEqual(parsed["search_center_query"], "관악산")
        self.assertEqual(parsed["radius_km"], 5)
        self.assertTrue(parsed["seoul_only"])
        self.assertEqual([(a["category"], a["start_time"]) for a in parsed["activities"]],
                         [("hiking", "10:00"), ("shower", "12:00"), ("bar", "15:00"), ("bowling", "18:00")])
        self.assertEqual(parsed["activities"][0]["location"], "관악산")
        self.assertEqual([a["category"] for a in parse_user_request("관악산을 기준으로 볼링장")["activities"]],
                         ["bowling"])

        start = {"latitude": 37.5665, "longitude": 126.978, "name": "서울시청"}
        mountain = {"name": "관악산", "lat": 37.444, "lng": 126.963}
        names = {"hiking": "관악산 등산로 입구", "shower": "샤워 시설", "bar": "주점", "bowling": "볼링장"}
        def search(query, category, center, radius):
            self.assertEqual((center["name"], radius), ("관악산", 5))
            place = {"id": category, "name": names[category], "lat": 37.45, "lng": 126.96,
                     "category": category, "keywords": [query], "address": "서울 관악구", "distance_km": 1}
            return [dict(place, id=category + "-outside", address="경기 과천시"), place]

        with patch.object(kakao, "resolve", return_value=mountain), patch.object(kakao, "search", side_effect=search):
            result = map_analysis.analyze(dict(parsed, start_location=start, weights=None), live=True)
        self.assertEqual(result["start"]["name"], names["hiking"])
        self.assertEqual(result["center"]["name"], "관악산")
        self.assertEqual([place["id"] for place in result["places"]], list(names))
        self.assertEqual([node["place"]["id"] for node in result["routes"][0]["nodes"]], list(names))

    def test_walking_route_reads_legs_and_converts_coordinate_order(self):
        start = MapPoint(latitude=37.53, longitude=126.96)
        end = MapPoint(latitude=37.54, longitude=126.97)
        step = {"path": {"points": [[126.96, 37.53], [126.97, 37.54]]}}
        response = {"route": {"properties": {"totalDistance": 2000, "totalTime": 1400},
                              "legs": [{"steps": [step]}]}}
        with patch.object(kakao, "KAKAO_REST_API_KEY", "test-key"), patch.object(
            kakao, "request", return_value=response
        ):
            segment = kakao.route_segment(start, end, "walking")
        self.assertEqual(segment["paths"], [[[37.53, 126.96], [37.54, 126.97]]])
        self.assertEqual(segment["distance_m"], 2000)
