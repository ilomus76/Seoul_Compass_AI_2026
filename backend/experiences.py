"""체험 테마(K-CULTURE·TRAVEL·ART 등) 장소 안내.

실제 명소 이름을 사용하지만 좌표·시간·비용은 예시 데이터이므로 응답에 주의를 명시한다.
"""
import json
from typing import Dict, List

from .config import DATA_DIR
from .direction import haversine

PATH = DATA_DIR / "experience_themes.json"
_cache: Dict | None = None


def load() -> Dict:
    global _cache
    if _cache is None:
        with open(PATH, "r", encoding="utf-8") as f:
            _cache = json.load(f)
    return _cache


def response(latitude: float = 37.5665, longitude: float = 126.9780,
             radius_km: float = 10.0, theme_id: str | None = None) -> Dict:
    """반경 내 체험 장소를 테마별 거리순으로 반환한다."""
    data = load()
    themes: List[Dict] = []
    for t in data["themes"]:
        if theme_id and t["id"] != theme_id:
            continue
        places = []
        for p in t["places"]:
            d = round(haversine(latitude, longitude, p["lat"], p["lng"]), 2)
            if d <= radius_km:
                places.append({**p, "distance_km": d})
        places.sort(key=lambda p: p["distance_km"])
        themes.append({**t, "places": places, "count": len(places)})
    return {
        "themes": themes,
        "latitude": latitude, "longitude": longitude, "radius_km": radius_km,
        "note": data["meta"]["note"],
        "source": data["meta"]["source"],
        "updated": data["meta"].get("updated", ""),
    }


def summary(latitude: float, longitude: float, theme_id: str | None = None) -> str:
    """채팅용 요약 문자열."""
    r = response(latitude, longitude, 10.0, theme_id)
    lines = []
    for t in r["themes"]:
        names = ", ".join(f"{p['name']}({p['distance_km']}km)" for p in t["places"][:5])
        lines.append(f"{t['label']} — {t['title']}: {names or '반경 내 후보 없음'}")
    lines.append("※ " + r["note"])
    return "\n".join(lines)
