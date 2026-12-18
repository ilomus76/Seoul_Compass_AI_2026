"""지도, 방위 점수와 추천 경로에 동일한 검색 결과를 사용한다."""
from . import kakao, optimizer
from .direction import analyze_directions, calculate_bearing, get_direction, haversine
from .places import find_by_keywords, search_places
from .scoring import score_directions, score_place


ACTIVITY_QUERIES = {"shower": "목욕탕", "bar": "주점", "bowling": "볼링장"}
ACTIVITY_NAMES = {"shower": "샤워 시설", "bar": "주점", "bowling": "볼링장", "hiking": "등산로 입구"}


def as_location(place):
    return {"latitude": place["lat"], "longitude": place["lng"], "name": place["name"]}


def resolve_location(name, start, live, station=False):
    if live:
        return kakao.resolve(name, station=station)
    matches = search_places(start["latitude"], start["longitude"], 40, keyword=name, limit=15)
    return next((place for place in matches if place["name"] == name), matches[0] if matches else None)


def in_seoul(place):
    return place.get("address", "").split(" ", 1)[0] in ("서울", "서울시", "서울특별시")


def analyze(data, live):
    start = data["start_location"]
    center = start
    radius = data["radius_km"]
    activities = data["activities"]
    candidates, markers, waypoints, warnings = [], {}, [], []
    interests = set()
    center_query = data.get("search_center_query")
    departure_query = data.get("departure_query")
    seoul_only = data.get("seoul_only", False)
    reference = None

    if departure_query and departure_query not in ("현재위치", "현재 위치", "여기"):
        departure = resolve_location(departure_query, start, live, station=departure_query.endswith("역"))
        if departure:
            start = dict(as_location(departure), type="custom")
            center = start
        else:
            warnings.append(f"질문에 지정한 출발지 ‘{departure_query}’의 좌표를 확인할 수 없습니다.")
    if center_query:
        reference = resolve_location(center_query, start, live, station=center_query.endswith("역"))
        if not reference:
            return {"start": start, "center": None, "radius_km": radius, "places": [],
                    "waypoints": [], "scores": {}, "routes": [], "activities": activities,
                    "candidate_routes": {}, "source": "kakao" if live else "sample",
                    "warnings": [*warnings, f"검색 기준 ‘{center_query}’의 좌표를 확인할 수 없습니다."]}
        center = dict(as_location(reference), name=center_query)

    if not activities and data["destination_query"]:
        query = data["destination_query"]
        if live:
            destination = kakao.resolve(query)
        else:
            matches = search_places(start["latitude"], start["longitude"], 40, keyword=query, limit=1)
            destination = matches[0] if matches else None
        if destination:
            activities = [{"id": 1, "category": "destination", "keywords": [query],
                           "duration_minutes": 1, "location": query, "fixed_location": True}]
            candidates.append([destination])
            markers[destination["id"]] = destination
        else:
            warnings.append("목적지 좌표를 찾을 수 없습니다.")
    else:
        for index, activity in enumerate(activities):
            name = activity.get("location")
            category = activity["category"]
            words = activity.get("keywords") or [activity["category"]]
            if name and activity.get("fixed_location") and category != "hiking":
                place = resolve_location(name, start, live, station=name.endswith("역"))
                if place:
                    if not center_query:
                        center = as_location(place)
                    waypoints.append(place)
                else:
                    warnings.append(f"{name}의 좌표를 확인할 수 없습니다.")
                candidates.append([place] if place else [])
                continue
            if category == "hiking" and name:
                mountain = reference if center_query == name else resolve_location(name, start, live)
                if not mountain:
                    warnings.append(f"질문에 나온 산 ‘{name}’의 좌표를 확인할 수 없습니다.")
                    candidates.append([])
                    continue
                if not center_query:
                    center = dict(as_location(mountain), name=name)
                query = f"{name} 등산로 입구"
                nearby = (kakao.search(query, category, center, radius) if live else
                          search_places(center["latitude"], center["longitude"], radius, category,
                                        keyword=query, limit=15))
                entrances = [place for place in nearby if not seoul_only or in_seoul(place)]
                if entrances and index == 0 and not departure_query:
                    # 등산 일정의 첫 위치는 선택한 입구로 고정해 지도와 이후 동선을 일치시킨다.
                    entrances = entrances[:1]
                    start = dict(as_location(entrances[0]), type="custom")
                    waypoints.append(entrances[0])
                found = entrances
            elif live:
                query = ACTIVITY_QUERIES.get(category, words[0])
                found = kakao.search(query, category, center, radius)
            else:
                found = find_by_keywords(words, center["latitude"], center["longitude"], radius, limit=15)
                if category in ACTIVITY_QUERIES:
                    found = [place for place in found if place["category"] == category]
            if seoul_only:
                found = [place for place in found if in_seoul(place)]
            if not found:
                warnings.append(f"반경 안에서 {ACTIVITY_NAMES.get(category, words[0])} 후보를 찾지 못했습니다.")
            interests.update(words)
            found = [dict(place, keywords=sorted(set(place.get("keywords", []) + words))) for place in found]
            markers.update((p["id"], p) for p in found)
            candidates.append(found)

    places = []
    for place in markers.values():
        distance = haversine(center["latitude"], center["longitude"], place["lat"], place["lng"])
        if distance <= radius:
            bearing = calculate_bearing(center["latitude"], center["longitude"], place["lat"], place["lng"])
            row = dict(place, distance_km=round(distance, 2), bearing=bearing, direction=get_direction(bearing))
            row["score"] = score_place(row, sorted(interests), radius, data["weights"])
            places.append(row)
    sectors = analyze_directions(center["latitude"], center["longitude"], places)["sectors"]
    scores = score_directions(sectors, sorted(interests), places, data["weights"])
    request = dict(data, activities=activities, start_location=start)
    base_candidates = [options[:optimizer.BEAM_WIDTH] for options in candidates]
    routes = optimizer.recommend_routes(request, base_candidates)
    candidate_routes = {}
    visible_ids = {place["id"] for place in places}
    for index, options in enumerate(candidates):
        for place in options:
            if place["id"] not in visible_ids or place["id"] in candidate_routes:
                continue
            matching_routes = optimizer.recommend_routes(
                request, [*base_candidates[:index], [place], *base_candidates[index + 1:]])
            if matching_routes:
                candidate_routes[place["id"]] = matching_routes[0]
    return {"start": start, "center": center, "radius_km": radius, "places": places,
            "waypoints": waypoints, "scores": scores, "routes": routes, "activities": activities,
            "candidate_routes": candidate_routes, "source": "kakao" if live else "sample",
            "warnings": warnings}
