"""현재 좌표의 장소명 조회 (역 geocoding).

무료 OpenStreetMap Nominatim을 사용하며, 실패 시 샘플 장소 중 최근접 지점을
안내한다. 결과 출처를 반드시 함께 반환한다.
"""
import functools
import json
import urllib.parse
import urllib.request

from .direction import haversine
from .places import load_places

NOMINATIM = "https://nominatim.openstreetmap.org/reverse"


@functools.lru_cache(maxsize=64)
def reverse(lat: float, lng: float) -> dict:
    query = urllib.parse.urlencode({
        "format": "json", "lat": lat, "lon": lng,
        "accept-language": "ko", "zoom": 17, "addressdetails": 1,
    })
    req = urllib.request.Request(NOMINATIM + "?" + query, headers={
        "User-Agent": "SeoulCompassAI/1.0 (local demo)"})
    try:
        with urllib.request.urlopen(req, timeout=6) as res:
            data = json.load(res)
        name = data.get("display_name", "")
        addr = data.get("address", {})
        short = ", ".join(str(v) for v in [
            addr.get("road"), addr.get("neighbourhood"), addr.get("suburb"),
            addr.get("city"), addr.get("state")
        ] if v)
        return {"name": short or name, "address": name,
                "source": "OpenStreetMap Nominatim", "verified": True}
    except Exception:
        places = load_places()
        nearest = min(places, key=lambda p: haversine(lat, lng, p["lat"], p["lng"]))
        return {"name": nearest.get("name"), "address": nearest.get("address", ""),
                "source": "샘플 장소 최근접", "verified": False,
                "note": "실제 주소 조회에 실패해 가장 가까운 샘플 장소를 표시합니다."}
