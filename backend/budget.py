"""장소별 판매제품 가격으로 예산 내 장소 구성 (AGENTS.md 10장)."""
from typing import Dict, List


def cheapest_product(place: Dict) -> Dict | None:
    """해당 장소에서 살 수 있는 가장 저렴한 제품을 반환한다."""
    products = place.get("products") or []
    if not products:
        return None
    return min(products, key=lambda p: p.get("price_krw", 0))


def place_cost(place: Dict) -> int:
    """장소 기본 이용료와 제품 가격 중 사용자가 실제로 지불할 최소 비용."""
    product = cheapest_product(place)
    fee = int(place.get("fee_krw") or 0)
    price = int(product.get("price_krw") or 0) if product else 0
    return min([v for v in (fee, price) if v > 0] or [0])


def plan_with_budget(places: List[Dict], budget_krw: int) -> Dict:
    """예산을 넘지 않도록 점수가 높은 장소부터 담는다."""
    remaining = int(budget_krw or 0)
    selected, skipped = [], []
    for place in sorted(places or [], key=lambda p: -(p.get("score") or 0)):
        product = cheapest_product(place)
        cost = place_cost(place)
        if cost <= remaining:
            row = dict(place)
            row["chosen_product"] = product["name"] if product else "이용료"
            row["chosen_price_krw"] = cost
            selected.append(row)
            remaining -= cost
        else:
            skipped.append({"id": place.get("id"), "name": place.get("name"),
                            "price_krw": cost})
    return {
        "selected": selected,
        "skipped": skipped,
        "budget_krw": int(budget_krw or 0),
        "spent_krw": int(budget_krw or 0) - remaining,
        "remaining_krw": remaining,
        "note": "샘플 제품 가격 기준입니다. 실제 가격은 확인이 필요합니다.",
    }
