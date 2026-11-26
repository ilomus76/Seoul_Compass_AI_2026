"""구간별 이동수단 조합 최적화 (도보·버스·전철·택시·KTX)."""
from typing import Dict, List

# speed: km/h, wait: 대기/환승 분, access: 정류장까지 도보 분,
# fare: 기본 요금, per_km: km당 추가 요금, min_km: 최소 이용 거리
MODES = {
    "walking": {"label": "도보", "speed": 5.0, "wait": 0, "access": 0,
                "fare": 0, "per_km": 0, "min_km": 0},
    "bus": {"label": "버스", "speed": 20.0, "wait": 5, "access": 3,
            "fare": 1200, "per_km": 0, "min_km": 0},
    "subway": {"label": "전철", "speed": 30.0, "wait": 6, "access": 4,
               "fare": 1400, "per_km": 0, "min_km": 0},
    "taxi": {"label": "택시", "speed": 25.0, "wait": 2, "access": 1,
             "fare": 4800, "per_km": 1000, "min_km": 0},
    "ktx": {"label": "KTX", "speed": 180.0, "wait": 12, "access": 8,
            "fare": 25000, "per_km": 300, "min_km": 30},
}


def option_for(distance_km: float, mode: str, crowd: int) -> Dict | None:
    """한 구간에서 해당 수단을 썼을 때의 시간·비용·점을 계산한다."""
    spec = MODES[mode]
    d = float(distance_km or 0)
    if d < spec["min_km"]:
        return None
    ride = round(d / spec["speed"] * 60)
    access = spec["access"] if d > 0.5 else 0
    wait = spec["wait"] if d > 0.5 else 0
    minutes = max(1, access + wait + ride)
    fare = int(spec["fare"] + spec["per_km"] * d)
    score = round(100 - minutes * 0.55 - fare * 0.012 - crowd * 0.12, 1)
    return {"mode": mode, "label": spec["label"], "minutes": minutes,
            "access_min": access, "wait_min": wait, "ride_min": ride,
            "fare_krw": fare, "crowd": crowd, "score": score}


def build_itinerary(places: List[Dict], crowd_by_place=None) -> Dict:
    """구간별 후보를 만들고 점수가 가장 높은 수단으로 조합한다."""
    options, chosen = [], []
    crowd_map = crowd_by_place or {}
    for i, place in enumerate(places):
        d = float(place.get("distance_km") or 0)
        crowd = int(crowd_map.get(place.get("id"), 50) or 50)
        candidates = [o for name in MODES
                      if (o := option_for(d, name, crowd)) is not None]
        candidates.sort(key=lambda o: -o["score"])
        options.append({"order": i + 1, "place": place.get("name"),
                        "distance_km": d, "modes": candidates})
        chosen.append(candidates[0] if candidates else option_for(d, "walking", crowd))

    return {
        "options": options,
        "itinerary": {
            "steps": [{"order": i + 1, "place": p.get("name"),
                       "distance_km": p.get("distance_km"),
                       **mode} for i, (p, mode) in enumerate(zip(places, chosen))],
            "total_minutes": sum(m["minutes"] for m in chosen),
            "total_fare_krw": sum(m["fare_krw"] for m in chosen),
            "mode_counts": {name: sum(1 for m in chosen if m["mode"] == name)
                            for name in MODES},
            "modes_used": list(dict.fromkeys(m["mode"] for m in chosen)),
        },
        "note": "샘플 거리·요금 기준 추정치입니다. 실제 운행 정보는 확인이 필요합니다.",
    }
