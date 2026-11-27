"""오늘의 추천 코스: 현재 날짜·위치 기준으로 시간대별 코스를 구성한다.

실제 API 승인 전이므로 장소·행사·상영은 샘플 데이터이며 응답에 그 사실을 명시한다.
"""
from datetime import datetime
from typing import Dict, List

from . import events, movies
from .places import search_places

SLOTS = [
    {"label": "오전", "start": "10:00", "categories": ["culture", "park", "attraction"],
     "why": "가볍게 둘러보기 좋은 시간대"},
    {"label": "오후", "start": "14:00", "categories": ["cafe", "attraction", "shopping"],
     "why": "이동과 휴식을 함께 구성"},
    {"label": "저녁", "start": "18:30", "categories": ["restaurant", "night_view", "bar"],
     "why": "식사 후 야경까지 이어지는 시간대"},
]


def course(latitude: float = 37.5665, longitude: float = 126.9780,
           date: str | None = None) -> Dict:
    """시간대별 추천 코스와 오늘의 행사·상영 옵션을 반환한다."""
    day = date or datetime.now().strftime("%Y-%m-%d")
    pool = search_places(latitude, longitude, 10.0, limit=100)
    used = set()
    stops: List[Dict] = []
    for slot in SLOTS:
        pick = None
        for cat in slot["categories"]:
            candidates = [p for p in pool
                          if p["category"] == cat and p["id"] not in used]
            if candidates:
                pick = candidates[0]
                break
        if not pick:
            continue
        used.add(pick["id"])
        stops.append({
            "time": slot["start"], "slot": slot["label"],
            "name": pick["name"], "id": pick["id"], "category": pick["category"],
            "lat": pick["lat"], "lng": pick["lng"],
            "distance_km": pick.get("distance_km"),
            "fee_krw": pick.get("fee_krw", 0),
            "hours": pick.get("hours", ""),
            "why": slot["why"],
            "source": "sample_places.json",
        })
    today_events = events.events_by_date(day)[:2]
    today_movies = []
    try:
        groups = movies.response(day)["cinemas"]
        for g in groups[:2]:
            if g["screenings"]:
                s = g["screenings"][0]
                today_movies.append({"title": s["title"], "time": s["time"],
                                     "cinema": g["name"], "lat": g["lat"], "lng": g["lng"],
                                     "price_krw": s["price_krw"]})
    except Exception:
        today_movies = []
    return {
        "date": day,
        "latitude": latitude, "longitude": longitude,
        "stops": stops,
        "events": [{"name": e["name"], "venue": e["venue"], "start": e["start"],
                    "category": e["category"], "lat": e["lat"], "lng": e["lng"]}
                   for e in today_events],
        "movies": today_movies,
        "note": "샘플 데이터 기반 코스입니다. 실제 영업·상영·행사 정보는 공식 기관에서 확인하세요.",
        "source": "sample_places.json + sample_events.json + sample_movies.json",
    }


def summary(data: Dict) -> str:
    """채팅용 텍스트 요약."""
    lines = [f"{data['date']} 오늘의 추천 코스"]
    for s in data["stops"]:
        fee = "무료" if not s["fee_krw"] else f"{s['fee_krw']}원"
        lines.append(f"{s['time']} {s['slot']} — {s['name']}({s['distance_km']}km, {fee}) · {s['why']}")
    if data["events"]:
        lines.append("오늘 행사: " + ", ".join(
            f"{e['name']}({e['venue']} {e['start']})" for e in data["events"]))
    if data["movies"]:
        lines.append("영화(샘플): " + ", ".join(
            f"{m['time']} {m['title']} @ {m['cinema']}" for m in data["movies"]))
    lines.append("※ " + data["note"])
    return "\n".join(lines)
