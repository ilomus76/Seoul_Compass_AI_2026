"""서울시 버스 정류소·노선 실제 데이터 (서울특별시 정류소/노선정보조회 서비스).

키가 없으면 빈 목록과 사유만 반환한다. 샘플 데이터로 대체하지 않는다.
"""
import json
import time
import urllib.parse
import urllib.request
from typing import Dict, List

from .config import SEOUL_BUS_API_KEY
from .direction import haversine

# HTTPS는 이 환경에서 연결이 지연되므로 공식 문서의 HTTP 주소를 사용한다.
BASE_STATION = "http://ws.bus.go.kr/api/rest/stationinfo"
BASE_ROUTE = "http://ws.bus.go.kr/api/rest/busRouteInfo"
SOURCE_URLS = {
    "station": "https://www.data.go.kr/data/15000303/openapi.do",
    "route": "https://www.data.go.kr/data/15000193/openapi.do",
}
_cache: Dict[str, tuple] = {}
CACHE_TTL = 300
_last_error = ""


def status() -> Dict:
    return {"configured": bool(SEOUL_BUS_API_KEY), "source_urls": SOURCE_URLS,
            "error": _last_error, "sample_data_used": False}


def _get(base: str, path: str, params: Dict) -> Dict:
    global _last_error
    query = urllib.parse.urlencode({"serviceKey": SEOUL_BUS_API_KEY, **params})
    cache_key = f"{path}?{query}"
    if cache_key in _cache and time.time() - _cache[cache_key][0] < CACHE_TTL:
        return _cache[cache_key][1]
    try:
        req = urllib.request.Request(f"{base}/{path}?{query}",
                                     headers={"User-Agent": "SeoulCompassAI/1.0"})
        with urllib.request.urlopen(req, timeout=10) as res:
            data = json.load(res)
        _last_error = ""
        _cache[cache_key] = (time.time(), data)
        return data
    except Exception as exc:
        _last_error = str(exc)[:200]
        return {}


def _items(data: Dict) -> List[Dict]:
    body = ((data.get("ServiceResult") or {}).get("MsgBody") or {})
    items = body.get("itemList") or body.get("item") or []
    if isinstance(items, dict):
        items = [items]
    return items if isinstance(items, list) else []


def nearby_stops(latitude: float = 37.5665, longitude: float = 126.9780,
                 radius_km: float = 1.0) -> Dict:
    """좌표 기반 근접 정류소(실제). tmX/tmY는 경도/위도(GRS80)라 WGS84와 거의 동일."""
    global _last_error
    if not SEOUL_BUS_API_KEY:
        _last_error = "SEOUL_BUS_API_KEY가 설정되지 않았습니다."
        return {"stops": [], "count": 0, "status": status(),
                "note": "실제 버스 정류소 데이터를 가져오지 못했습니다. " + _last_error}
    radius_m = max(100, int(radius_km * 1000))
    data = _get(BASE_STATION, "getStationByPos",
                {"tmX": longitude, "tmY": latitude, "radius": radius_m})
    stops = []
    for it in _items(data):
        try:
            lat = float(it.get("gpsY") or it.get("posY") or latitude)
            lng = float(it.get("gpsX") or it.get("posX") or longitude)
        except (TypeError, ValueError):
            continue
        d = round(haversine(latitude, longitude, lat, lng), 3)
        if d > radius_km:
            continue
        stops.append({
            "id": str(it.get("stationId") or it.get("arsId") or ""),
            "arsId": str(it.get("arsId") or ""),
            "name": it.get("stationNm") or "정류소",
            "type": "bus", "lat": lat, "lng": lng,
            "distance_km": d,
            "first": it.get("firstTm") or "", "last": it.get("lastTm") or "",
            "lines": [], "source": "서울시 버스정보시스템",
        })
    stops.sort(key=lambda s: s["distance_km"])
    return {"stops": stops, "count": len(stops), "status": status(),
            "latitude": latitude, "longitude": longitude, "radius_km": radius_km,
            "note": "실제 버스 정류소 데이터입니다." if stops else
                    "주변 정류소가 없거나 API 응답이 없습니다. " + _last_error}


def routes_for_stop(ars_id: str) -> Dict:
    """정류소별 경유 노선·첫차/막차(실제)."""
    if not SEOUL_BUS_API_KEY:
        return {"routes": [], "count": 0, "status": status(),
                "note": "SEOUL_BUS_API_KEY가 설정되지 않았습니다."}
    data = _get(BASE_STATION, "getRouteByStation", {"arsId": ars_id})
    routes = []
    for it in _items(data):
        routes.append({
            "id": str(it.get("busRouteId") or ""),
            "name": it.get("busRouteNm") or it.get("routeNm") or "",
            "type": it.get("routeType") or "",
            "first": it.get("firstTm") or "", "last": it.get("lastTm") or "",
            "interval": it.get("term") or "",
            "direction": it.get("direction") or "",
        })
    return {"routes": routes, "count": len(routes), "status": status(),
            "arsId": ars_id,
            "note": "실제 경유 노선 데이터입니다." if routes else "경유 노선 정보가 없습니다."}


def route_info(bus_route_id: str) -> Dict:
    """노선 기본정보(첫차·막차·배차간격·기종점)."""
    if not SEOUL_BUS_API_KEY:
        return {"route": {}, "status": status(),
                "note": "SEOUL_BUS_API_KEY가 설정되지 않았습니다."}
    data = _get(BASE_ROUTE, "getRouteInfo", {"busRouteId": bus_route_id})
    items = _items(data)
    row = items[0] if items else {}
    return {"route": {"id": bus_route_id, "name": row.get("busRouteNm") or "",
                      "type": row.get("routeType") or "", "term": row.get("term") or "",
                      "first": row.get("firstBusTm") or "", "last": row.get("lastBusTm") or "",
                      "start": row.get("stStationNm") or "", "end": row.get("edStationNm") or "",
                      "company": row.get("corpNm") or ""},
            "status": status(), "note": "실제 노선 정보입니다." if row else "노선 정보가 없습니다."}


def summary(latitude: float, longitude: float) -> str:
    r = nearby_stops(latitude, longitude, 1.0)
    lines = [f"주변 실제 버스 정류소 {r['count']}곳"]
    for s in r["stops"][:5]:
        lines.append(f"· {s['name']}({s['distance_km']}km, {s['arsId']})")
    lines.append("※ " + r["note"] + " 출처: " + SOURCE_URLS["station"])
    return "\n".join(lines)
