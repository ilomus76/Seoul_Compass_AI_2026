"""카카오맵 장소 및 경로 조회. REST 키는 서버에서만 사용한다."""
import json
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from .config import KAKAO_REST_API_KEY
from .direction import haversine


class KakaoUnavailable(Exception):
    """카카오 응답을 사용할 수 없는 경우."""


def request(path, **params):
    url = f"https://dapi.kakao.com/v2/{path}?{urlencode(params)}"
    req = Request(url, headers={"Authorization": f"KakaoAK {KAKAO_REST_API_KEY}"})
    try:
        with urlopen(req, timeout=4) as response:
            return json.load(response)
    except (URLError, TimeoutError, ValueError) as exc:
        raise KakaoUnavailable from exc


def search(query, category, center=None, radius_km=None):
    """실제 응답 좌표만 후보에 포함하고 요청 반경을 재검증한다."""
    params = {"query": query, "size": 15}
    if center is not None:
        params.update(x=center["longitude"], y=center["latitude"],
                      radius=round(radius_km * 1000), sort="distance")
    items = request("local/search/keyword.json", **params).get("documents", [])
    places = []
    for item in items:
        category_name = item.get("category_name", "")
        expected = {"shower": "목욕탕,사우나", "bar": "음식점 > 술집", "bowling": "볼링장"}
        if category in expected and expected[category] not in category_name:
            continue
        if category == "hiking" and "등산로입구" not in item["place_name"].replace(" ", ""):
            continue
        lat, lng = float(item["y"]), float(item["x"])
        distance = haversine(center["latitude"], center["longitude"], lat, lng) if center else 0
        if center and distance > radius_km:
            continue
        places.append({
            "id": f'kakao:{item["id"]}', "name": item["place_name"],
            "lat": lat, "lng": lng, "category": category, "keywords": [query],
            "address": item.get("road_address_name") or item.get("address_name", ""),
            "distance_km": round(distance, 2),
        })
    return places


def resolve(query, station=False):
    """고정 약속의 역 이름은 동명 점포로 대체하지 않는다."""
    places = search(query, "subway_station" if station else "destination")
    if station:
        return next((p for p in places if p["name"] == query or
                     p["name"].startswith(query + " ") and "출구" not in p["name"]), None)
    if places:
        return next((place for place in places if place["name"] == query), places[0])
    addresses = request("local/search/address.json", query=query, size=1).get("documents", [])
    if addresses:
        address = addresses[0]
        return {"name": address["address_name"], "lat": float(address["y"]),
                "lng": float(address["x"]), "id": f'address:{address["address_name"]}',
                "category": "destination", "keywords": [query]}
    return None


def route_segment(start, end, mode):
    """경로 좌표가 없는 응답은 호출자가 직선 점선으로 처리한다."""
    if not KAKAO_REST_API_KEY or start == end:
        return None
    walking = mode == "walking"
    try:
        data = request("routing/walk" if walking else "routing/publictraffic",
                       start_x=start.longitude, start_y=start.latitude,
                       end_x=end.longitude, end_y=end.latitude)
    except KakaoUnavailable:
        return None
    routes = [data["route"]] if walking and data.get("route") else data.get("routes", [])
    for route in routes:
        steps = ([step for leg in route.get("legs", []) for step in leg.get("steps", [])]
                 if walking else route.get("steps", []))
        types = {step.get("properties", {}).get("type") for step in steps}
        if not walking and not types <= {"WALKING", mode.upper()}:
            continue
        paths = [step.get("path", {}).get("points", []) for step in steps]
        if any(not path for path in paths):
            continue
        paths = [path for path in paths if len(path) >= 2]
        if not paths:
            continue
        summary = route.get("properties", {})
        return {"paths": [[[lat, lng] for lng, lat in path] for path in paths],
                "distance_m": summary.get("totalDistance"),
                "duration_seconds": summary.get("totalTime"), "mode": mode}
    return None
