"""예산 기반 장소 구성 테스트."""
import unittest

from backend.budget import plan_with_budget, place_cost


class TestBudgetPlan(unittest.TestCase):
    def test_place_cost_uses_sample_product(self):
        place = {"fee_krw": 0, "products": [{"name": "커피", "price_krw": 4500},
                                            {"name": "디저트", "price_krw": 7000}]}
        self.assertEqual(place_cost(place), 4500)

    def test_budget_selects_highest_score_within_budget(self):
        places = [
            {"id": "a", "name": "A", "score": 90, "products": [{"name": "p", "price_krw": 12000}]},
            {"id": "b", "name": "B", "score": 80, "products": [{"name": "p", "price_krw": 5000}]},
        ]
        result = plan_with_budget(places, 10000)
        self.assertEqual([p["id"] for p in result["selected"]], ["b"])
        self.assertEqual(result["spent_krw"], 5000)
        self.assertEqual(result["remaining_krw"], 5000)

    def test_no_fabricated_places(self):
        result = plan_with_budget([], 50000)
        self.assertEqual(result["selected"], [])
        self.assertEqual(result["spent_krw"], 0)


if __name__ == "__main__":
    unittest.main()
