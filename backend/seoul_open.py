"""서울 열린데이터광장 Open API 범용 어댑터.

기본 형식: http://openapi.seoul.go.kr:8088/{KEY}/json/{SERVICE}/{START}/{END}/...
키가 없으면 어떤 데이터도 목업으로 대체하지 않고 상태만 반환한다.
"""
import json
import re
import time
import urllib.parse
import urllib.request
from typing import Dict, List, Optional

from .config import SEOUL_OPEN_API_KEY, SEOUL_SUBWAY_API_KEY

API_BASE = "http://openapi.seoul.go.kr:8088"
PORTAL_URL = "https://data.seoul.go.kr/"
SERVICE_NAME_RE = re.compile(r"^[A-Za-z0-9_]+$")
_cache: Dict[str, tuple] = {}
CACHE_TTL = 600
_last_error = ""

# 앱과 연관성 높은 서울 열린데이터광장 서비스 카탈로그
SERVICES: List[Dict] = [
    {"id": "culturalEventInfo", "label": "문화행사 정보", "category": "문화관광",
     "note": "공연·전시·축제. 앱 행사 캘린더에 사용"},
    {"id": "ListPublicReservationCulture", "label": "공공서비스예약(문화)", "category": "문화관광",
     "note": "서울 공공 문화시설 예약 정보"},
    {"id": "ListPublicReservationEducation", "label": "공공서비스예약(교육)", "category": "교육",
     "note": "서울 공공 교육·강좌 예약 정보"},
    {"id": "tbseoulRouteInfo", "label": "서울 버스 노선 정보", "category": "교통",
     "note": "버스 노선·정류장 정보 (서비스명 확인 필요)"},
    {"id": "tbisSubwayStationMaster", "label": "지하철역 마스터", "category": "교통",
     "note": "서울 지하철역 기본 정보"},
]


def _is_subway(service: str) -> bool:
    return any(w in (service or "").lower() for w in ("subway", "station", "tbseoul"))


def _key_for(service: str) -> str:
    """지하철 계열 서비스는 전용 키를 우선 사용하고, 없으면 일반 키로 폴백한다."""
    if _is_subway(service):
        return SEOUL_SUBWAY_API_KEY or SEOUL_OPEN_API_KEY
    return SEOUL_OPEN_API_KEY


def status() -> Dict:
    return {"configured": bool(SEOUL_OPEN_API_KEY or SEOUL_SUBWAY_API_KEY),
            "general_key_configured": bool(SEOUL_OPEN_API_KEY),
            "subway_key_configured": bool(SEOUL_SUBWAY_API_KEY),
            "portal_url": PORTAL_URL, "api_base": API_BASE, "error": _last_error,
            "sample_data_used": False, "services": SERVICES}


def request(service: str, start: int = 1, end: int = 10,
            extra: str = "", use_cache: bool = True) -> Dict:
    """서비스명/구간/추가경로로 서울 Open API를 호출하고 JSON을 반환한다."""
    global _last_error
    key = _key_for(service)
    if not key:
        _last_error = ("SEOUL_SUBWAY_API_KEY / SEOUL_OPEN_API_KEY가 모두 설정되지 않았습니다."
                       if _is_subway(service) else "SEOUL_OPEN_API_KEY가 설정되지 않았습니다.")
        return {"ok": False, "error": _last_error, "status": status(), "service": service}
    if not SERVICE_NAME_RE.match(service or ""):
        return {"ok": False, "error": "서비스명이 올바르지 않습니다.", "service": service}
    extra = re.sub(r"[^0-9A-Za-z_/\-%.가-힣 ]", "", extra or "").strip("/")
    cache_key = f"{service}/{start}/{end}/{extra}"
    if use_cache and cache_key in _cache and time.time() - _cache[cache_key][0] < CACHE_TTL:
        return _cache[cache_key][1]
    url = (f"{API_BASE}/{urllib.parse.quote(key, safe='')}/json/"
           f"{service}/{start}/{end}/" + (urllib.parse.quote(extra) + "/" if extra else ""))
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "SeoulCompassAI/1.0"})
        with urllib.request.urlopen(req, timeout=10) as res:
            data = json.load(res)
        result = {"ok": True, "service": service, "url": url, "data": data,
                  "status": status()}
        _last_error = ""
        _cache[cache_key] = (time.time(), result)
        return result
    except Exception as exc:
        _last_error = str(exc)[:200]
        return {"ok": False, "error": _last_error, "service": service,
                "status": status()}


def summary(service: str = "culturalEventInfo") -> str:
    r = request(service, 1, 5)
    if not r.get("ok"):
        return f"서울 열린데이터광장 연결 실패: {r.get('error')} 목업 데이터는 사용하지 않습니다."
    data = r.get("data") or {}
    body = next((v for k, v in data.items() if isinstance(v, dict)), {})
    total = body.get("list_total_count", "?")
    rows = body.get("row", [])
    if isinstance(rows, dict):
        rows = [rows]
    names = []
    for row in rows[:5]:
        names.append(str(row.get("EVENTNAME") or row.get("TITLE")
                         or row.get("SVCNM") or row.get("name") or "항목"))
    return (f"서울 열린데이터광장 '{service}' 연동 성공 · 총 {total}건\n"
            + "· " + ", ".join(names) + "\n출처: " + PORTAL_URL)
