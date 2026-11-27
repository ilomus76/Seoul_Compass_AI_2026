"""사회 문제 인식·안내 테스트 (민감 주제 안전장치 포함)."""
import unittest

from backend import assistant, social


class SocialRecognitionTests(unittest.TestCase):
    def test_travel_safety(self):
        cat = social.recognize("길에서 사기를 당했어요 어떻게 신고하나요?")
        self.assertIsNotNone(cat)
        self.assertEqual(cat["id"], "travel_safety")
        self.assertIn("112", " ".join(cat["solutions"]))

    def test_discrimination(self):
        cat = social.recognize("외국인 차별을 당했어요 도와주세요")
        self.assertIsNotNone(cat)
        self.assertEqual(cat["id"], "discrimination")

    def test_accessibility(self):
        cat = social.recognize("휠체어로 이동할 수 있는 place가 있을까요?")
        self.assertIsNotNone(cat)
        self.assertEqual(cat["id"], "accessibility")

    def test_emergency(self):
        cat = social.recognize("친구가 쓰러졌어요 응급 상황이에요")
        self.assertIsNotNone(cat)
        self.assertEqual(cat["id"], "emergency_health")

    def test_environment_not_safety(self):
        cat = social.recognize("미세먼지가 심한데 신고할 곳 있나요?")
        self.assertIsNotNone(cat)
        self.assertEqual(cat["id"], "environment")

    def test_politics_neutral(self):
        result = social.response("정치 문제 어떻게 해결해야 하나요?")
        self.assertEqual(result["source"], "social_rules")
        self.assertIn("편향", result["data"]["caution"])
        self.assertIn("110", " ".join(result["data"]["solutions"]))

    def test_weather_not_hijacked(self):
        self.assertIsNone(social.recognize("오늘 날씨 어때요?"))

    def test_unrelated_question(self):
        self.assertIsNone(social.recognize("조용한 카페 추천해 주세요"))

    def test_assistant_integration(self):
        result = assistant.answer("주변에서 소매치기를 당했어요 신고 어떻게 하나요?")
        self.assertEqual(result["source"], "social_rules")
        self.assertIn("해결 방법", result["text"])


class LocationContextTests(unittest.TestCase):
    def test_my_location_answer(self):
        ctx = {"latitude": 37.5205, "longitude": 126.9617,
               "location_source": "실시간 GPS", "accuracy": 12}
        result = assistant.answer("내 위치 알려줘", ctx)
        self.assertEqual(result["source"], "context")
        self.assertIn("37.5205", result["text"])
        self.assertIn("실시간 GPS", result["text"])

    def test_facility_source_label(self):
        ctx = {"latitude": 37.5205, "longitude": 126.9617,
               "location_source": "실시간 GPS"}
        result = assistant.answer("내위치 주변 화장실 검색해줘", ctx)
        self.assertIn("실시간 GPS 기준", result["text"])


if __name__ == "__main__":
    unittest.main()
