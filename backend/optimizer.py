"""경로 최적화: 후보 선정 → Beam Search → TOP 3 경로 (AGENTS.md 9장)."""
from typing import Dict, List

from .direction import calculate_bearing, get_direction, haversine
from .places import find_by_keywords, search_places
from .schedule import to_minutes, travel_minutes, validate_schedule
from .scoring import normalize_weights, score_place

BEAM_WIDTH = 5
TOP_N = 3


def route_score(nodes: List[Dict], interests: List[str], weights: Dict) -> float:
    """R = 0.35U + 0.25T + 0.20C + 0.20Q"""
    if not nodes:
        return 0.0
    satisfaction = sum(n.get("score", 0) for n in nodes) / len(nodes)
    minutes = sum(n.get("travel_minutes", 0) for n in nodes)
    cost = sum(n.get("place", {}).get("fee_krw", 0) for n in nodes)
    time_eff = max(0.0, 100 - minutes / 6)
    cost_eff = max(0.0, 100 - cost / 500)
    quality = sum(n.get("place", {}).get("confidence", 0) * 100 for n in nodes) / len(nodes)
    return round(0.35 * satisfaction + 0.25 * time_eff + 0.20 * cost_eff + 0.20 * quality, 1)


def reachable_km_for_activity(activities: List[Dict], index: int,
                              mode: str = "walking",
                              budget_minutes: int | None = None) -> float | None:
    """계획된 시간 창 안에서 이동 가능한 직선거리 상한을 계산한다.

    마감은 활동의 end_time/latest_end이고, 그보다 이른 다음 고정 약속이
    있으면 그 시작시간을 마감으로 쓴다. 직선거리는 실제 도로보다 짧으므로
    75%만 허용해 보수적으로 필터링한다(AGENTS.md 7.1).
    """
    current = activities[index]
    start = (to_minutes(current.get("start_time"))
             or to_minutes(current.get("earliest_start"))
             or to_minutes(current.get("preferred_time")))
    deadline = (to_minutes(current.get("end_time"))
                or to_minutes(current.get("latest_end")))
    for later in activities[index + 1:]:
        fixed_start = to_minutes(later.get("start_time"))
        if later.get("fixed_time") and fixed_start is not None:
            deadline = fixed_start if deadline is None else min(deadline, fixed_start)
            break
    if start is None or deadline is None:
        return None
    gap = deadline - start
    if budget_minutes:
        gap = min(gap, int(budget_minutes))  # 사용자가 지정한 구간 시간예산으로 상한 적용
    if gap <= 0:
        return None
    speed = {"walking": 5.0, "bus": 20.0, "subway": 30.0}.get(mode, 5.0)
    return round(speed * gap / 60 * 0.75, 2)


def mood_adjust(place: Dict, score: float, mood: str | None,
                energy: str | None) -> float:
    """기분·에너지 조건으로 장소 점수를 보정한다(실제 데이터에만 적용)."""
    if not mood:
        return score
    crowd = place.get("crowd_by_hour") or {}
    avg = sum(crowd.values()) / len(crowd) if crowd else 50
    distance = float(place.get("distance_km") or 0)
    category = place.get("category", "")
    adj = 0.0
    if mood in ("calm", "stressed"):
        adj -= max(0, avg - 40) * 0.15
        if place.get("indoor") or category in ("cafe", "park", "culture"):
            adj += 6
    elif mood == "tired":
        adj -= distance * 3
        if category in ("cafe", "restaurant"):
            adj += 5
    elif mood == "happy":
        if category in ("attraction", "bar", "night_view"):
            adj += 6
    if energy == "low":
        adj -= distance * 2
    elif energy == "high":
        adj += 2
    return round(max(0, min(100, score + adj)), 1)


PREF_RULES = {
    "park": {"park"}, "quiet": set(), "cafe": {"cafe", "restaurant"},
    "attraction": {"attraction", "international_tourism_area"},
    "event": {"culture", "attraction"}, "night": {"night_view", "bar"},
    "short": set(), "indoor": set(), "transit": set(), "walk": set(),
    "book": {"culture", "cafe"}, "movie": {"culture", "attraction"},
}
NOTE_KEYWORDS = {
    "조용": ("quiet", 5), "한적": ("quiet", 5), "사람": ("quiet", -4),
    "카페": ("cafe", 8), "커피": ("cafe", 8), "휴식": ("cafe", 6),
    "야경": ("night", 8), "전망": ("night", 6),
    "쇼핑": ("attraction", 7), "명동": ("attraction", 7),
    "등산": ("park", 7), "공원": ("park", 7), "산책": ("park", 6),
    "실내": ("indoor", 6), "짧": ("short", 6), "가까": ("short", 6),
    "대중교통": ("transit", 6), "택시": ("transit", 6), "도보": ("walk", 5),
    "독서": ("book", 9), "도서": ("book", 7), "도서관": ("book", 9), "서점": ("book", 7), "책방": ("book", 7),
    "영화": ("movie", 9), "영화관": ("movie", 9), "극장": ("movie", 8), "상영": ("movie", 7),
}


def pref_adjust(place: Dict, score: float, prefs: List[str], note: str) -> float:
    """선택한 안내 항목과 자유 입력 요청을 장소 점수에 반영한다."""
    if not prefs and not note:
        return score
    category = place.get("category", "")
    crowd = place.get("crowd_by_hour") or {}
    avg = sum(crowd.values()) / len(crowd) if crowd else 50
    distance = float(place.get("distance_km") or 0)
    adj = 0.0
    active = set(prefs or [])
    if note:
        for word, (pid, weight) in NOTE_KEYWORDS.items():
            if word in note:
                active.add(pid)
                adj += weight * 0.4
    for pid in active:
        if pid in PREF_RULES and category in PREF_RULES[pid]:
            adj += 6
        if pid == "quiet":
            adj -= max(0, avg - 40) * 0.2
        if pid == "short":
            adj -= distance * 3
        if pid == "indoor" and not place.get("indoor"):
            adj -= 4
        if pid == "transit":
            adj += 2
        if pid == "walk" and distance <= 3:
            adj += 3
    return round(max(0, min(100, score + adj)), 1)


def recommend_routes(request: Dict) -> List[Dict]:
    """활동 순서를 유지하며 상위 3개 경로를 반환한다."""
    start = request.get("start_location", {})
    lat = start.get("latitude") or 37.5665
    lng = start.get("longitude") or 126.9780
    radius = float(request.get("radius_km") or 5.0)
    activities = request.get("activities", [])
    # 활동이 없으면 경로를 만들지 않는다(빈 노드 접근으로 500이 나지 않게).
    if not activities:
        return []
    weights = normalize_weights(request.get("weights"))
    budget = request.get("time_budget_minutes")
    modes = request.get("transport_modes") or ["walking"]
    mode = modes[0]
    mood = request.get("mood")
    energy = request.get("energy")
    prefs = request.get("prefs") or []
    note = request.get("request_note") or ""
    interests = []
    for act in activities:
        interests += act.get("keywords", [])
        if act.get("keyword"):
            interests.append(act["keyword"])

    # 활동별 후보 장소(최대 5개). 없으면 존재하지 않는 장소를 만들지 않는다.
    candidates_per_activity = []
    for act_index, act in enumerate(activities):
        max_km = reachable_km_for_activity(activities, act_index, mode, budget)
        words = act.get("keywords", []) + [act.get("category", "")]
        places = find_by_keywords(words, lat, lng, radius, limit=BEAM_WIDTH)
        # 업종(category)으로도 검색해 다국어 키워드 누락을 보완한다.
        by_category = search_places(lat, lng, radius, category=act.get("category"), limit=BEAM_WIDTH)
        merged = {p["id"]: p for p in places}
        for p in by_category:
            merged.setdefault(p["id"], p)
        places = sorted(merged.values(), key=lambda p: p["distance_km"])[:BEAM_WIDTH]
        if not places and act.get("location"):
            places = search_places(lat, lng, radius, keyword=act["location"], limit=BEAM_WIDTH)
        # AGENTS.md 9.4: 필수 활동 후보가 없으면 탐색 반경을 확장한다.
        # 존재하지 않는 장소를 새로 만들지 않고 실제 데이터만 사용한다.
        if not places and act.get("required", True):
            for expanded in (radius * 2, radius * 4, 20.0):
                places = find_by_keywords(words, lat, lng, expanded, limit=BEAM_WIDTH)
                if not places:
                    places = search_places(lat, lng, expanded,
                                           category=act.get("category"), limit=BEAM_WIDTH)
                if places:
                    break
        # 시간 예산 내 도달 가능한 장소만 후보로 남긴다(AGENTS.md 8.3).
        # 예산 내 후보가 하나도 없으면 실제 데이터를 유지하고 제약 없음으로 표시한다.
        time_limited = False
        if max_km is not None:
            within = [p for p in places if p["distance_km"] <= max_km]
            if within:
                places = within
                time_limited = True
        scored = []
        for place in places:
            bearing = calculate_bearing(lat, lng, place["lat"], place["lng"])
            row = dict(place)
            row["direction"] = get_direction(bearing)
            row["bearing"] = round(bearing, 1)
            base_score = score_place(row, interests, radius, weights)
            row["score"] = pref_adjust(
                row, mood_adjust(row, base_score, mood, energy), prefs, note)
            row["reachable_km"] = max_km
            row["time_limited"] = time_limited
            scored.append(row)
        candidates_per_activity.append(sorted(scored, key=lambda p: -p["score"]))

    # Beam Search: 앞 활동의 후보와 거리·점수를 조합해 상위 후보만 유지
    beams: List[Dict] = [{"nodes": [], "score": 0.0, "last": {"lat": lat, "lng": lng}}]
    for options in candidates_per_activity:
        next_beams = []
        for beam in beams:
            for place in options:
                distance = haversine(beam["last"]["lat"], beam["last"]["lng"],
                                     place["lat"], place["lng"])
                node = {
                    "place": place,
                    "distance_km": round(distance, 2),
                    "travel_minutes": travel_minutes(distance, mode),
                }
                nodes = beam["nodes"] + [node]
                next_beams.append({
                    "nodes": nodes,
                    "score": route_score(nodes, interests, weights),
                    "last": place,
                })
        next_beams.sort(key=lambda b: b["score"], reverse=True)
        beams = next_beams[:BEAM_WIDTH]

    routes = []
    # 시간 제약을 위반한 경로는 뒤로 보내고, 가능한 경로를 우선 반환한다(AGENTS.md 9.2).
    for beam in beams[:TOP_N * 4]:
        route = {
            "nodes": beam["nodes"],
            "score": beam["score"],
            "total_distance_km": round(sum(n["distance_km"] for n in beam["nodes"]), 2),
            "total_travel_minutes": sum(n["travel_minutes"] for n in beam["nodes"]),
            "transport_mode": mode,
            "estimated_cost_krw": sum(n["place"].get("fee_krw", 0) for n in beam["nodes"]),
            "direction": beam["nodes"][0]["place"]["direction"],
            "data_confidence": round(
                sum(n["place"].get("confidence", 0) for n in beam["nodes"])
                / max(1, len(beam["nodes"])), 2),
        }
        route["schedule"] = validate_schedule(activities, route)
        routes.append(route)
    routes.sort(key=lambda r: (len(r["schedule"]["conflicts"]), -r["score"]))
    return routes[:TOP_N]
