"""서울관광재단(비짓서울) 공식 관광 데이터 로더.

공식 웹사이트에서 가져온 명소 목록을 앱 지도·검색에서 쓸 수 있는 형태로 변환한다.
"""
import json
from typing import Dict, List

from .config import DATA_DIR
from .direction import haversine

PATH = DATA_DIR / "visitseoul_attractions.json"
_cache: Dict | None = None


def load() -> Dict:
    global _cache
    if _cache is None:
        with open(PATH, "r", encoding="utf-8") as f:
            _cache = json.load(f)
    return _cache


def nearby(latitude: float = 37.5665, longitude: float = 126.9780,
           radius_km: float = 10.0) -> Dict:
    data = load()
    items = []
    for a in data["attractions"]:
        d = round(haversine(latitude, longitude, a["lat"], a["lng"]), 2)
        if d <= radius_km:
            items.append({**a, "distance_km": d})
    items.sort(key=lambda a: a["distance_km"])
    return {"attractions": items, "count": len(items),
            "source_name": data["meta"]["source_name"],
            "source_url": data["meta"]["source_url"],
            "note": data["meta"]["note"],
            "updated": data["meta"]["updated"]}


def as_places() -> List[Dict]:
    """기존 장소 스키마로 변환해 지도 마커에 그릴 수 있게 한다."""
    category_map = {"고궁": "attraction", "랜드마크": "night_view",
                    "역사적 장소": "culture", "미술관&박물관": "culture"}
    result = []
    for a in load()["attractions"]:
        result.append({
            "id": a["id"], "name": a["name"], "name_en": a["name"],
            "category": category_map.get(a["category"], "attraction"),
            "keywords": [a["category"], "서울관광재단", "비짓서울"],
            "lat": a["lat"], "lng": a["lng"], "district": a.get("area", ""),
            "address": a.get("area", ""), "hours": "확인 필요", "fee_krw": 0,
            "rating": 0, "confidence": 0.7, "indoor": False,
            "description": a["description"],
            "source": "visitseoul.net",
        })
    return result


def summary(latitude: float = 37.5665, longitude: float = 126.9780) -> str:
    r = nearby(latitude, longitude, 10.0)
    lines = [f"서울관광재단 공식 명소 {r['count']}곳 (출처: {r['source_url']})"]
    for a in r["attractions"][:6]:
        lines.append(f"· {a['name']}({a['distance_km']}km, {a['category']}) — {a['description']}")
    lines.append("※ " + r["note"])
    return "\n".join(lines)
