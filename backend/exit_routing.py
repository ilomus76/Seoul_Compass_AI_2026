"""지하철 출구별 지정 경로 + 역내 이정표 안내 데이터.

출구 정보는 샘플, 출구→목적지 구간은 실제 경로 API(OSRM 등)를 사용한다.
"""
import json
import re
from typing import Dict, List

from . import route_api
from .config import DATA_DIR
from .direction import haversine

PATH = DATA_DIR / "sample_transit.json"
_cache = None


def load() -> Dict:
    global _cache
    if _cache is None:
        with open(PATH, "r", encoding="utf-8") as f:
            _cache = json.load(f)
    return _cache


def stations() -> List[str]:
    names = []
    for s in load()["stops"]:
        if s.get("type") != "subway":
            continue
        m = re.match(r"([^0-9]+)역", s.get("name", ""))
        if m and m.group(1) not in names:
            names.append(m.group(1))
    return names


def exits_for(station: str) -> List[Dict]:
    key = station[:-1] if station.endswith("역") else station
    out = []
    for s in load()["stops"]:
        if s.get("type") == "subway" and s.get("name", "").startswith(key):
            num = re.search(r"(\d+)번 출구", s.get("name", ""))
            out.append({**s, "exit_no": num.group(1) if num else "",
                        "lines": s.get("lines", []),
                        "signpost": _signpost(s, key)})
    return out


def _signpost(exit_info: Dict, station_key: str) -> str:
    """역내 이정표 문구를 출구 정보에서 생성한다."""
    name = exit_info.get("name", "")
    num = exit_info.get("exit_no") or re.search(r"(\d+)", name).group(0) if re.search(r"(\d+)", name) else ""
    lines = ", ".join(exit_info.get("lines", [])) or "노선"
    detail = exit_info.get("detail", "")
    if "버스" in detail:
        target = "버스 환승 통로"
    elif "환승" in detail:
        target = "환승 통로"
    else:
        target = f"{lines} 승강장"
    return f"'{station_key}역 {num}번 출구 / {target} 방면' 이정표를 따르세요."


def guide(station: str, dest_lat: float, dest_lng: float,
          mode: str = "walking", provider: str = "auto",
          dest_name: str = "목적지") -> Dict:
    exits = exits_for(station)
    results = []
    for e in exits:
        route = route_api.build_route(
            [{"lat": e["lat"], "lng": e["lng"]}, {"lat": dest_lat, "lng": dest_lng}],
            mode=mode, provider=provider)
        straight = round(haversine(e["lat"], e["lng"], dest_lat, dest_lng), 2)
        steps = [
            {"order": 1, "icon": "🚧", "text": e["signpost"]},
            {"order": 2, "icon": "🚪", "text": f"{e.get('exit_no') or ''}번 출구로 나가기 · {e.get('detail', '')}"},
            {"order": 3, "icon": "🚶", "text": f"출구에서 {dest_name}까지 {mode} 이동 "
             f"약 {route.get('total_duration_min', 0)}분 · {route.get('total_distance_km', 0)}km"},
        ]
        results.append({
            "id": e["id"], "exit_no": e.get("exit_no"), "name": e["name"],
            "lines": e.get("lines"), "first": e.get("first"), "last": e.get("last"),
            "interval_min": e.get("interval_min"), "signpost": e["signpost"],
            "straight_km": straight,
            "distance_km": route.get("total_distance_km"),
            "duration_min": route.get("total_duration_min"),
            "verified": route.get("verified"), "provider": route.get("provider"),
            "path": (route.get("segments") or [{}])[0].get("path", []),
            "steps": steps,
            "external_link": route.get("external_link"),
        })
    results.sort(key=lambda x: (x["duration_min"] if x["duration_min"] is not None else 9999,
                                x["straight_km"]))
    for i, r in enumerate(results):
        r["rank"] = i + 1
        r["recommended"] = i == 0
    return {"station": station, "destination": dest_name,
            "destination_lat": dest_lat, "destination_lng": dest_lng,
            "mode": mode, "routes": results, "count": len(results),
            "note": "출구·이정표는 샘플 데이터입니다. 목적지까지의 경로는 실제 경로 API 결과입니다.",
            "source": "sample_transit.json + route_api"}
