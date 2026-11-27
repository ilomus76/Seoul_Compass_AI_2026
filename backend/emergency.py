"""응급의료기관 실제 데이터 어댑터 (국립중앙의료원 Open API).

키가 없거나 호출 실패 시 빈 목록과 사유를 반환한다. 목업 데이터는 사용하지 않는다.
"""
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from typing import Dict, List

from .config import EMERGENCY_MEDICAL_API_KEY
from .direction import haversine

API_URL = "https://apis.data.go.kr/B552657/ErmctInfoInqireService/getEgytLcinfoInqire"
SOURCE_URL = "https://www.data.go.kr/data/15000563/openapi.do"
CACHE_TTL = 600
_cache: Dict[tuple, List[Dict]] = {}
_last_error = ""


def status() -> Dict:
    return {
        "configured": bool(EMERGENCY_MEDICAL_API_KEY),
        "source": "국립중앙의료원 · 전국 응급의료기관 정보 조회 서비스",
        "source_url": SOURCE_URL,
        "error": _last_error,
        "sample_data_used": False,
    }


def _text(node, tag: str, default: str = "") -> str:
    el = node.find(tag)
    return (el.text or "").strip() if el is not None and el.text else default


def nearby(latitude: float = 37.5665, longitude: float = 126.9780,
           radius_km: float = 5.0) -> Dict:
    """좌표 기준 가까운 응급의료기관을 실제 API로 조회한다."""
    global _last_error
    if not EMERGENCY_MEDICAL_API_KEY:
        _last_error = "EMERGENCY_MEDICAL_API_KEY가 설정되지 않았습니다."
        return {"facilities": [], "count": 0, "status": status(),
                "note": "실제 응급의료기관 데이터를 가져오지 못했습니다. " + _last_error}
    key = (round(latitude, 3), round(longitude, 3), radius_km)
    cached = _cache.get(key)
    if cached is not None and time.time() - cached[0] < CACHE_TTL:
        items = cached[1]
    else:
        params = urllib.parse.urlencode({
            "serviceKey": EMERGENCY_MEDICAL_API_KEY,
            "WGS84_LON": longitude, "WGS84_LAT": latitude,
            "pageNo": 1, "numOfRows": 50,
        })
        try:
            req = urllib.request.Request(f"{API_URL}?{params}",
                                         headers={"User-Agent": "SeoulCompassAI/1.0"})
            with urllib.request.urlopen(req, timeout=10) as res:
                root = ET.fromstring(res.read())
            items = []
            for node in root.findall(".//item"):
                try:
                    lat = float(_text(node, "wgs84Lat") or latitude)
                    lng = float(_text(node, "wgs84Lon") or longitude)
                except ValueError:
                    continue
                d = round(haversine(latitude, longitude, lat, lng), 2)
                if d > radius_km:
                    continue
                items.append({
                    "id": _text(node, "hpid"),
                    "name": _text(node, "dutyName", "이름 없음"),
                    "type": _text(node, "dutyEmclsName", "응급의료기관"),
                    "address": _text(node, "dutyAddr"),
                    "tel": _text(node, "dutyTel3") or _text(node, "dutyTel1"),
                    "emergency_tel": _text(node, "dutyTel1"),
                    "lat": lat, "lng": lng, "distance_km": d,
                    "source": "국립중앙의료원",
                })
            items.sort(key=lambda x: x["distance_km"])
            _cache[key] = (time.time(), items)
            _last_error = ""
        except Exception as exc:
            _last_error = str(exc)[:200]
            items = []
            _cache[key] = (time.time(), items)
    return {"facilities": items, "count": len(items), "status": status(),
            "latitude": latitude, "longitude": longitude, "radius_km": radius_km,
            "note": ("실제 응급의료기관 데이터입니다." if items else
                     "실제 응급의료기관 데이터를 가져오지 못했습니다. " + (_last_error or "결과 없음"))}


def summary(latitude: float, longitude: float) -> str:
    r = nearby(latitude, longitude, 5.0)
    lines = ["응급 상황에서는 먼저 119(구급·재난) 또는 112(범죄)에 신고하세요."]
    if r["count"]:
        for f in r["facilities"][:5]:
            lines.append(f"· {f['name']}({f['distance_km']}km, {f['type']}) · {f['tel'] or '전화 정보 없음'}")
    else:
        lines.append(r["note"])
    lines.append(f"출처: {r['status']['source_url']}")
    return "\n".join(lines)
