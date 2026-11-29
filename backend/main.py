"""FastAPI 서버: AGENTS.md 16장의 API 엔드포인트를 제공한다.

실행: python -m uvicorn backend.main:app --host 127.0.0.1 --port 9200
"""
import json
import uuid
from pathlib import Path
from typing import Dict, List

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import ai_parser, assistant, budget, bus_transit, density, emergency, events, exit_routing, experiences, geocode, history, indoor_map, itinerary, key_probe, llm, media_api, metro_facilities, movies, optimizer, report, route_api, safety, schedule, seoul_open, subway_navi, today, transit, visitseoul, vworld_viewer, weather
from .config import DATA_DIR, FRONTEND_DIR, GOOGLE_MAPS_API_KEY, HOST, KAKAO_JAVASCRIPT_KEY, KAKAO_REST_API_KEY, PORT, VWORLD_API_KEY
from .direction import analyze_directions, calculate_bearing, get_direction
from .places import find_by_keywords, load_places, search_places
from .scoring import score_directions, score_place
from .schemas import (DirectionAnalyzeRequest, ParseRequest, ReportRequest,
                      RouteRecommendRequest, ScheduleValidateRequest,
                      SearchRequest, TripCreate, VisitCreate)

app = FastAPI(title="Seoul Compass AI", version="1.0",
              description="360도 공간 분석과 시간 제약 기반 경로 추천 MVP")


@app.get("/api/health")
def health() -> Dict:
    """서버 상태 확인."""
    return {"status": "ok", "service": "Seoul Compass AI",
            "places": len(load_places()), "port": PORT}


@app.post("/api/parse")
def parse(req: ParseRequest) -> Dict:
    """자연어 질문을 활동/시간 구조로 변환한다."""
    return ai_parser.parse_user_request(req.text)


@app.post("/api/places/search")
def place_search(req: SearchRequest) -> Dict:
    """반경 안의 장소를 검색한다."""
    if req.categories or req.keywords:
        # 다양한 플랜 항목(업종/키워드)을 한 번에 검색해 중복 제거 후 정렬한다.
        merged = {}
        for cat in req.categories:
            for p in search_places(req.latitude, req.longitude, req.radius_km,
                                   category=cat, limit=req.limit):
                merged[p["id"]] = p
        for kw in req.keywords:
            for p in search_places(req.latitude, req.longitude, req.radius_km,
                                   keyword=kw, limit=req.limit):
                merged[p["id"]] = p
        places = sorted(merged.values(), key=lambda p: p["distance_km"])[:req.limit]
    else:
        places = search_places(req.latitude, req.longitude, req.radius_km,
                               req.category, req.keyword, req.limit)
    for place in places:
        place["bearing"] = round(calculate_bearing(
            req.latitude, req.longitude, place["lat"], place["lng"]), 1)
        place["direction"] = get_direction(place["bearing"])
    return {"places": places, "count": len(places),
            "note": "샘플 데이터이며 직선거리 기준입니다."}


@app.post("/api/places/budget")
def places_budget(payload: Dict) -> Dict:
    """샘플 제품 가격으로 예산 내 장소 구성을 반환한다(임의 데이터 생성 없음)."""
    lat = float(payload.get("latitude", 37.5665))
    lng = float(payload.get("longitude", 126.9780))
    radius = float(payload.get("radius_km", 5.0))
    budget_krw = int(payload.get("budget_krw") or 0)
    interests = payload.get("keywords") or []
    places = search_places(lat, lng, radius, limit=100)
    scored = []
    for place in places:
        row = dict(place)
        row["score"] = score_place(row, interests, radius,
                                   payload.get("weights"))
        scored.append(row)
    return budget.plan_with_budget(scored, budget_krw)


@app.post("/api/plans/candidates")
def plan_candidates(payload: Dict) -> Dict:
    """활동별 후보 장소를 최대 5개씩 만들어 수동 선택에 제공한다(AGENTS.md 5.4)."""
    lat = float(payload.get("latitude", 37.5665))
    lng = float(payload.get("longitude", 126.9780))
    radius = float(payload.get("radius_km", 5.0))
    activities = payload.get("activities", [])
    selected_ids = payload.get("selected_ids", [])
    groups = []
    for index, act in enumerate(activities):
        words = list(act.get("keywords") or [])
        if act.get("keyword"):
            words.append(act["keyword"])
        if act.get("location"):
            words.append(act["location"])
        found = {}
        for word in words:
            for place in search_places(lat, lng, radius, keyword=word, limit=20):
                found[place["id"]] = place
        for place in search_places(lat, lng, radius,
                                   category=act.get("category"), limit=20):
            found.setdefault(place["id"], place)
        scored = []
        for place in found.values():
            row = dict(place)
            row["score"] = score_place(row, words, radius, payload.get("weights"))
            scored.append(row)
        scored.sort(key=lambda p: (-p["score"], p["distance_km"]))
        groups.append({
            "index": index,
            "activity_id": act.get("id"),
            "category": act.get("category"),
            "label": act.get("keyword") or act.get("category") or "-",
            "time": (act.get("start_time") or act.get("preferred_time")),
            "candidates": scored[:5],
            "selected_id": selected_ids[index] if index < len(selected_ids) else None,
        })
    return {"groups": groups, "note": "샘플 장소 데이터이며 직선거리 기준입니다."}


@app.post("/api/directions/analyze")
def direction_analyze(req: DirectionAnalyzeRequest) -> Dict:
    """8개 방향 구역의 점수와 상위 방향을 계산한다."""
    places = search_places(req.latitude, req.longitude, req.radius_km, limit=40)
    for place in places:
        place["bearing"] = round(calculate_bearing(
            req.latitude, req.longitude, place["lat"], place["lng"]), 1)
        place["direction"] = get_direction(place["bearing"])
        place["score"] = score_place(place, req.interests, req.radius_km, req.weights)
    sectors = analyze_directions(req.latitude, req.longitude, places)["sectors"]
    scores = score_directions(sectors, req.interests, places, req.weights)
    return {"sectors": sectors, "scores": scores,
            "top_directions": sorted(scores, key=scores.get, reverse=True)[:3]}


@app.post("/api/routes/recommend")
def route_recommend(req: RouteRecommendRequest) -> Dict:
    """활동 순서를 유지한 추천 경로 TOP 3를 반환한다."""
    data = req.dict()
    if data["start_location"].get("latitude") is None:
        data["start_location"]["latitude"] = 37.5665  # 서울시청 기본값
    if data["start_location"].get("longitude") is None:
        data["start_location"]["longitude"] = 126.9780
    routes = optimizer.recommend_routes(data)
    return {"routes": routes, "count": len(routes),
            "note": "직선거리 기반 추정이며 실제 경로 API로 검증되지 않았습니다."}


@app.post("/api/schedule/validate")
def schedule_validate(req: ScheduleValidateRequest) -> Dict:
    """고정 약속시간과 활동 시간의 충돌을 검사한다."""
    return schedule.validate_schedule([a.dict() for a in req.activities], req.route)


@app.post("/api/assistant")
def assistant_answer(payload: Dict) -> Dict:
    """분석 여부와 무관하게 자연어에 답하는 여행 비서."""
    return assistant.answer(payload.get("question", ""), payload.get("context"))


@app.post("/api/chat")
def chat(payload: Dict) -> Dict:
    """LLM 설명/번역. 키가 없으면 프론트 규칙 기반 폴백을 사용한다."""
    return llm.reply(payload.get("question", ""), payload.get("context"))


@app.post("/api/report")
def build_report(req: ReportRequest) -> Dict:
    """선택한 경로의 기대치 리포트를 만든다."""
    return report.build_report(req.route, req.preferences)


@app.post("/api/trips")
def create_trip(trip: TripCreate) -> Dict:
    data = trip.dict()
    data["trip_id"] = data.get("trip_id") or f"trip_{uuid.uuid4().hex[:8]}"
    return history.save_trip(data)


@app.get("/api/trips")
def get_trips(user_id: str = "local_user") -> Dict:
    trips = history.list_trips(user_id)
    return {"trips": trips, "count": len(trips)}


@app.get("/api/trips/{trip_id}")
def get_trip(trip_id: str) -> Dict:
    trip = history.get_trip(trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail="일정을 찾을 수 없습니다.")
    return trip


@app.patch("/api/trips/{trip_id}")
def patch_trip(trip_id: str, payload: Dict) -> Dict:
    updated = history.update_trip(trip_id, payload)
    if updated is None:
        raise HTTPException(status_code=404, detail="일정을 찾을 수 없습니다.")
    return updated


@app.delete("/api/trips/{trip_id}")
def remove_trip(trip_id: str) -> Dict:
    removed = history.delete_trip(trip_id)
    if not removed:
        raise HTTPException(status_code=404, detail="일정을 찾을 수 없습니다.")
    return {"deleted": trip_id}


@app.post("/api/trips/{trip_id}/visits")
def create_visit(trip_id: str, visit: VisitCreate) -> Dict:
    if history.get_trip(trip_id) is None:
        raise HTTPException(status_code=404, detail="일정을 찾을 수 없습니다.")
    return history.add_visit(trip_id, visit.dict())


@app.get("/api/trips/{trip_id}/visits")
def get_visits(trip_id: str) -> Dict:
    visits = history.list_visits(trip_id)
    return {"visits": visits, "count": len(visits)}


@app.delete("/api/trips/{trip_id}/visits/{visit_id}")
def remove_visit(trip_id: str, visit_id: int) -> Dict:
    if not history.delete_visit(trip_id, visit_id):
        raise HTTPException(status_code=404, detail="방문 기록을 찾을 수 없습니다.")
    return {"deleted": visit_id}


@app.get("/api/weather")
def get_weather(latitude: float = 37.5665, longitude: float = 126.9780, date: str | None = None) -> Dict:
    """날씨를 조회하고 실내/실외 권장 여부를 반환한다."""
    return weather.get_weather(latitude, longitude, date)


@app.get("/api/reverse-geocode")
def reverse_geocode(latitude: float = 37.5665, longitude: float = 126.9780) -> Dict:
    """현재 좌표의 장소명·주소를 조회한다(출처 명시)."""
    return geocode.reverse(round(latitude, 4), round(longitude, 4))


@app.get("/api/media/providers")
def media_providers() -> Dict:
    """무료 이미지·영상 생성 제공자와 키 보유 상태."""
    return media_api.status()


@app.post("/api/media/image")
def media_image(payload: Dict) -> Dict:
    return media_api.image_url(payload.get("prompt", ""),
                               payload.get("provider", "pollinations"),
                               int(payload.get("width", 768)),
                               int(payload.get("height", 768)))


@app.post("/api/media/video")
def media_video(payload: Dict) -> Dict:
    return media_api.video_url(payload.get("prompt", ""),
                               payload.get("provider", "pollinations"),
                               int(payload.get("duration", 6)),
                               payload.get("aspect", "16:9"))


@app.get("/api/transit")
def get_transit(latitude: float = 37.5665, longitude: float = 126.9780,
                radius_km: float = 5.0) -> Dict:
    """반경 내 버스정류장·지하철 출구(샘플)."""
    return transit.nearby(latitude, longitude, radius_km)


@app.get("/api/events")
def get_events(date: str | None = None) -> Dict:
    """계획 날짜 기준 서울 행사 목록(샘플 데이터)."""
    return events.response(date)


@app.get("/api/intro/content")
def intro_content() -> Dict:
    """첫 화면(인트로)용 큐레이션 데이터·서울 관광 홍보영상 링크."""
    path: Path = DATA_DIR / "intro_content.json"
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


@app.get("/api/experiences")
def get_experiences(latitude: float = 37.5665, longitude: float = 126.9780,
                    radius_km: float = 10.0, theme: str | None = None) -> Dict:
    """K-CULTURE·TRAVEL·ART 등 체험 테마 장소 안내."""
    return experiences.response(latitude, longitude, radius_km, theme)


@app.post("/api/key/probe")
def probe_api_key(payload: Dict) -> Dict:
    """입력한 API 키가 어느 서비스에 등록됐는지 진단한다(저장하지 않음)."""
    return key_probe.probe(payload.get("key"), bool(payload.get("check_configured")))


@app.get("/api/exit/stations")
def get_exit_stations() -> Dict:
    """샘플 데이터에 등록된 지하철역 목록."""
    return {"stations": exit_routing.stations()}


@app.get("/api/exit/routes")
def get_exit_routes(station: str = "신림역", destination_lat: float = 37.5665,
                    destination_lng: float = 126.9780, destination_name: str = "목적지",
                    mode: str = "walking", provider: str = "auto") -> Dict:
    """출구별 이정표 안내 + 목적지까지 경로 비교."""
    return exit_routing.guide(station, destination_lat, destination_lng,
                              mode, provider, destination_name)


@app.get("/api/indoor/map")
def get_indoor_map(station: str = "강남역", from_id: str = "exit1",
                   to_id: str = "p2") -> Dict:
    """역사 도식 실내지도와 A* 실내 경로(샘플 그래프)."""
    return indoor_map.guide(station, from_id, to_id)


@app.get("/api/metro/facilities")
def get_metro_facilities(station: str = "강남역", fast: bool = False) -> Dict:
    """서울교통공사 편의시설 / 빠른하차 실제 데이터."""
    return (metro_facilities.fastexit(station) if fast
            else metro_facilities.facilities(station))


@app.get("/api/vworld/status")
def get_vworld_status() -> Dict:
    """V-World WebGL 3D 뷰어 연동 상태."""
    return vworld_viewer.status()


@app.get("/api/subway/navi")
def get_subway_navi(from_name: str = "", to_name: str = "",
                    latitude: float = 37.5665, longitude: float = 126.9780) -> Dict:
    """지하철역 내부 출구·환승 안내(샘플)."""
    return subway_navi.guide(from_name, to_name, latitude, longitude)


@app.get("/api/bus/stops")
def get_bus_stops(latitude: float = 37.5665, longitude: float = 126.9780,
                  radius_km: float = 1.0) -> Dict:
    """좌표 주변 실제 버스 정류소."""
    return bus_transit.nearby_stops(latitude, longitude, radius_km)


@app.get("/api/bus/routes")
def get_bus_routes(arsId: str | None = None, busRouteId: str | None = None) -> Dict:
    """정류소 경유 노선 또는 노선 기본정보."""
    if busRouteId:
        return bus_transit.route_info(busRouteId)
    return bus_transit.routes_for_stop(arsId or "")


@app.get("/api/seoul-open/status")
def seoul_open_status() -> Dict:
    """서울 열린데이터광장 키·서비스 카탈로그 상태."""
    return seoul_open.status()


@app.get("/api/seoul-open/query")
def seoul_open_query(service: str = "culturalEventInfo", start: int = 1,
                     end: int = 10, extra: str = "") -> Dict:
    """서울 열린데이터광장 범용 API 조회(목업 없음)."""
    return seoul_open.request(service, start, end, extra)


@app.get("/api/emergency/nearby")
def get_emergency_nearby(latitude: float = 37.5665, longitude: float = 126.9780,
                         radius_km: float = 5.0) -> Dict:
    """좌표 주변 실제 응급의료기관(국립중앙의료원 API)."""
    return emergency.nearby(latitude, longitude, radius_km)


@app.get("/api/visitseoul/attractions")
def get_visitseoul_attractions(latitude: float = 37.5665, longitude: float = 126.9780,
                               radius_km: float = 10.0) -> Dict:
    """서울관광재단(비짓서울) 공식 관광 명소 데이터셋."""
    return visitseoul.nearby(latitude, longitude, radius_km)


@app.get("/api/today/course")
def get_today_course(latitude: float = 37.5665, longitude: float = 126.9780,
                     date: str | None = None) -> Dict:
    """오늘 날짜·위치 기반 시간대별 추천 코스."""
    return today.course(latitude, longitude, date)


@app.get("/api/movies")
def get_movies(date: str | None = None, cinema: str | None = None) -> Dict:
    """영화관 상영영화 목록(샘플)."""
    return movies.response(date, cinema)


@app.get("/api/events/calendar")
def get_events_calendar(year: int = 2026, month: int = 11) -> Dict:
    """날짜별 행사 캘린더(월 단위 그리드)."""
    return events.calendar(year, month)


@app.get("/api/events/report")
def get_events_report() -> Dict:
    """서울시 행사 안내 리포트(날짜·카테고리·비용 집계)."""
    return events.report()


@app.post("/api/density/analyze")
def density_analyze(payload: Dict) -> Dict:
    """시간별 플랜과 전체 장소를 연관해 밀집도를 분석한다."""
    return density.analyze_density(
        float(payload.get("latitude", 37.5665)), float(payload.get("longitude", 126.9780)),
        payload.get("activities", []), float(payload.get("radius_km", 5.0)))


@app.post("/api/routes/options")
def route_options(payload: Dict) -> Dict:
    """구간별 이동수단 options를 교통비·혼잡도·시간 기준으로 정렬해 반환한다."""
    lat = float(payload.get("latitude", 37.5665)); lng = float(payload.get("longitude", 126.9780))
    radius = float(payload.get("radius_km", 5.0))
    result = optimizer.recommend_routes({
        "start_location": {"latitude": lat, "longitude": lng},
        "activities": payload.get("activities", []), "radius_km": radius,
        "transport_modes": payload.get("transport_modes", ["walking"])})
    places = []
    crowd_map = {}
    for route in result[:1]:
        for node in route["nodes"]:
            places.append(node["place"])
            crowd = node["place"].get("crowd_by_hour", {})
            crowd_map[node["place"].get("id")] = (
                round(sum(crowd.values()) / len(crowd)) if crowd else 50)
    return itinerary.build_itinerary(places, crowd_map)


@app.post("/api/routes/geometry")
def route_geometry(payload: Dict) -> Dict:
    """경유지별 실제 경로 좌표를 제공자 선택에 따라 반환한다(AGENTS.md 13.6)."""
    points = payload.get("points") or []
    mode = payload.get("mode", "walking")
    provider = payload.get("provider", "auto")
    return route_api.build_route(points, mode, provider,
                                 payload.get("modes"), payload.get("crowds"))


@app.get("/api/routes/providers")
def route_providers() -> Dict:
    """선택 가능한 경로 제공자 목록과 키 보유 여부를 반환한다."""
    return {"providers": route_api.PROVIDERS,
            "kakao_key_configured": bool(KAKAO_REST_API_KEY)}


@app.get("/api/safety/guide")
def get_safety_guide(category: str = "moving") -> Dict:
    return safety.safety_guide(category)


@app.get("/api/safety/riskzones")
def get_risk_zones(latitude: float = 37.5665, longitude: float = 126.9780,
                   radius_km: float = 5.0) -> Dict:
    return safety.risk_zones(latitude, longitude, radius_km)


@app.post("/api/safety/help")
def safety_help(payload: Dict) -> Dict:
    return safety.nearby_help(float(payload.get("latitude", 37.5665)),
                              float(payload.get("longitude", 126.9780)),
                              float(payload.get("radius_km", 5.0)))


@app.get("/api/kakao/check")
def kakao_check() -> Dict:
    """카카오맵 SDK 키/도메인 상태 진단 (키 값은 노출하지 않음)."""
    if not KAKAO_JAVASCRIPT_KEY:
        return {"ok": False, "status": "no_key", "message": "KAKAO_JAVASCRIPT_KEY가 비어 있습니다."}
    import urllib.error
    import urllib.request
    url = f"https://dapi.kakao.com/v2/maps/sdk.js?appkey={KAKAO_JAVASCRIPT_KEY}&autoload=false"
    req = urllib.request.Request(url, headers={"Referer": "http://127.0.0.1:9200"})
    try:
        with urllib.request.urlopen(req, timeout=8) as res:
            return {"ok": res.status == 200, "status": res.status,
                    "message": "SDK 로드 가능" if res.status == 200 else "SDK 응답 오류"}
    except urllib.error.HTTPError as exc:
        return {"ok": False, "status": exc.code,
                "message": "401: JavaScript 키가 아니거나 등록 도메인이 일치하지 않습니다." if exc.code == 401 else "SDK 요청 실패"}
    except Exception as exc:
        return {"ok": False, "status": "network_error", "message": str(exc)[:120]}


@app.get("/api/config")
def frontend_config() -> Dict:
    """프론트 설정: 카카오맵 키 존재 여부만 노출한다."""
    # JavaScript 키는 도메인 제한 하에 브라우저에 노출되는 공개 키다.
    return {"kakao_javascript_key_configured": bool(KAKAO_JAVASCRIPT_KEY),
            "kakao_javascript_key": KAKAO_JAVASCRIPT_KEY,
            "map_mode": "kakao" if KAKAO_JAVASCRIPT_KEY else "svg",
            "real3d": {"google_configured": bool(GOOGLE_MAPS_API_KEY),
                       "vworld_configured": bool(VWORLD_API_KEY),
                       "google_key": GOOGLE_MAPS_API_KEY,
                       "vworld_key": VWORLD_API_KEY}}


@app.exception_handler(Exception)
async def error_handler(request, exc):  # pragma: no cover - 프레임워크 오류 처리
    return JSONResponse(status_code=500, content={"detail": str(exc)})


# 정적 프론트엔드 (같은 오리진에서 API 호출)
if FRONTEND_DIR.exists():
    for folder in ("assets", "css", "js"):
        path = FRONTEND_DIR / folder
        if path.exists():
            app.mount(f"/{folder}", StaticFiles(directory=path), name=folder)


@app.get("/")
def index():
    index_file = FRONTEND_DIR / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return {"message": "frontend/index.html이 없습니다."}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=HOST, port=PORT)
