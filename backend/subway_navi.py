"""지하철역 내부 안내(출구·환승·승강장) — 샘플 출구 데이터 기반.

실시간 열차 위치·혼잡도는 연동 전이므로 결과에 샘플임을 명시한다.
"""
import json
from typing import Dict, List

from .config import DATA_DIR
from .direction import haversine

PATH = DATA_DIR / "sample_transit.json"
_cache: Dict | None = None


def load() -> Dict:
    global _cache
    if _cache is None:
        with open(PATH, "r", encoding="utf-8") as f:
            _cache = json.load(f)
    return _cache


def guide(from_name: str = "", to_name: str = "",
          latitude: float = 37.5665, longitude: float = 126.9780) -> Dict:
    data = load()
    exits = [s for s in data["stops"] if s.get("type") == "subway"]
    for e in exits:
        e["distance_km"] = round(haversine(latitude, longitude, e["lat"], e["lng"]), 2)
    exits.sort(key=lambda e: e["distance_km"])
    near = [e for e in exits if e["distance_km"] <= 2][:4]
    lines = sorted({line for e in near for line in e.get("lines", [])})
    steps: List[Dict] = [
        {"icon": "🚶", "title": "역까지 이동", "detail": f"출발지({from_name or '현재 위치'})에서 가까운 지하철역까지 도보 이동"},
        {"icon": "🎫", "title": "노선 확인", "detail": ("이용 가능 노선: " + ", ".join(lines)) if lines else "역 안내판에서 노선을 확인하세요."},
        {"icon": "🚇", "title": "승강장 이동", "detail": f"{to_name or '목적지'} 방면 승강장으로 이동 · 열차 탑승"},
    ]
    for e in near[:2]:
        steps.append({"icon": "🚪", "title": f"출구 안내 · {e['name']}",
                      "detail": f"{e.get('detail', '')} · {e['distance_km']}km · 첫차 {e.get('first', '-')} / 막차 {e.get('last', '-')}"})
    steps.append({"icon": "↗", "title": "목적지까지 도보",
                  "detail": f"{to_name or '목적지'} 방면 출구로 나가 도보 이동"})
    return {"from": from_name, "to": to_name,
            "steps": steps, "exits": near,
            "lines": lines,
            "note": data["meta"]["note"] + " 지하철 내부 동선은 샘플 안내이며 실제 역 구조와 다를 수 있습니다.",
            "source": "sample_transit.json"}


def summary(from_name: str, to_name: str, lat: float, lng: float) -> str:
    r = guide(from_name, to_name, lat, lng)
    lines = ["지하철 내부 안내 (샘플)"]
    for i, s in enumerate(r["steps"], 1):
        lines.append(f"{i}. {s['icon']} {s['title']} — {s['detail']}")
    lines.append("※ " + r["note"])
    return "\n".join(lines)
