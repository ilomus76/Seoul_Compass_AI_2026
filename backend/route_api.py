"""실제 경로 조회 공급자 추상화 (AGENTS.md 13.6).

제공자 선택지
- estimate : 직선거리 기반 추정 (기존 동작, API 호출 없음)
- osrm     : OSRM 공개 라우팅 서버에서 실제 도로 좌표 조회
- kakao    : 카카오모빌리티 길찾기 API (별도 키/승인 필요)
- external : 외부 지도 길찾기 링크만 제공 (경로 좌표는 추정)
- auto     : kakao → osrm → estimate 순으로 시도

경로 API를 쓸 수 없으면 추정 경로로 폴백하고 그 이유를 반환한다.
검증되지 않은 경로를 실제 최적 경로라고 표시하지 않는다(AGENTS.md 13.6).
"""
import functools
import json
import urllib.parse
import urllib.request

from .config import KAKAO_REST_API_KEY
from .direction import haversine
from .schedule import travel_minutes

# 카카오 키가 없거나 승인되지 않았으면 반복 호출하지 않는다.
_kakao_unavailable = False

OSRM_BASE = "https://router.project-osrm.org/route/v1"
KAKAO_DIRECTIONS = "https://apis-navi.kakaomobility.com/v1/directions"
KAKAO_MAP_LINK = "https://map.kakao.com/link/to"

PROVIDERS = [
    {"id": "auto", "label": "자동 (실제 경로 → 추정)", "needs_key": False},
    {"id": "osrm", "label": "OSRM 실제 도로 경로", "needs_key": False},
    {"id": "kakao", "label": "카카오모빌리티 실제 경로", "needs_key": True},
    {"id": "external", "label": "외부 지도 길찾기 링크", "needs_key": False},
    {"id": "estimate", "label": "직선거리 추정", "needs_key": False},
]


def _coord(point):
    """다양한 좌표 표기를 (lat, lng) 튜플로 정규화한다."""
    if isinstance(point, (list, tuple)) and len(point) >= 2:
        return float(point[0]), float(point[1])
    lat = point.get("lat", point.get("latitude"))
    lng = point.get("lng", point.get("longitude"))
    return float(lat), float(lng)


def _profile(mode: str) -> str:
    """이동수단을 라우팅 서버 프로필로 변환한다."""
    return "walking" if mode == "walking" else "driving"


def _estimate_segment(a, b, mode):
    """직선거리와 속도로 이동시간을 추정한다(폴백용)."""
    d = haversine(a[0], a[1], b[0], b[1])
    return {
        "provider": "estimate",
        "path": [[a[0], a[1]], [b[0], b[1]]],
        "distance_km": round(d, 2),
        "duration_min": travel_minutes(d, mode),
        "verified": False,
    }


@functools.lru_cache(maxsize=128)
def _osrm_segment_cached(a_lat, a_lng, b_lat, b_lng, mode):
    """OSRM 공개 서버에서 실제 도로 좌표를 가져온다(캐시 포함)."""
    coords = f"{a_lng},{a_lat};{b_lng},{b_lat}"
    # 대안 경로를 함께 받아 소요시간이 가장 짧은 길(빠른길)을 고른다.
    url = (f"{OSRM_BASE}/{_profile(mode)}/{coords}"
           "?overview=full&geometries=geojson&alternatives=true")
    req = urllib.request.Request(url, headers={"User-Agent": "SeoulCompassAI/1.0"})
    with urllib.request.urlopen(req, timeout=8) as res:
        payload = json.load(res)
    route = min(payload["routes"], key=lambda r: r["duration"])
    # GeoJSON은 [lng, lat] 순서이므로 앱에서 쓰는 [lat, lng]로 뒤집는다.
    path = [[float(c[1]), float(c[0])]
            for c in route["geometry"]["coordinates"]]
    return {
        "provider": "osrm",
        "path": path,
        "distance_km": round(float(route["distance"]) / 1000, 2),
        "duration_min": max(1, round(float(route["duration"]) / 60)),
        "verified": True,
    }


def _osrm_segment(a, b, mode):
    return _osrm_segment_cached(round(a[0], 6), round(a[1], 6),
                                round(b[0], 6), round(b[1], 6), mode)


@functools.lru_cache(maxsize=128)
def _kakao_segment_cached(a_lat, a_lng, b_lat, b_lng):
    """카카오모빌리티 길찾기 API로 실제 도로 좌표를 가져온다."""
    if not KAKAO_REST_API_KEY:
        raise RuntimeError("KAKAO_REST_API_KEY가 설정되지 않았습니다.")
    body = json.dumps({
        "origin": {"x": a_lng, "y": a_lat},
        "destination": {"x": b_lng, "y": b_lat},
        "priority": "TIME",  # 빠른길(최단 소요시간) 기준
    }).encode("utf-8")
    req = urllib.request.Request(
        KAKAO_DIRECTIONS, data=body,
        headers={"Authorization": f"KakaoAK {KAKAO_REST_API_KEY}",
                 "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=8) as res:
        payload = json.load(res)
    if payload.get("code") not in (0, None):
        raise RuntimeError(payload.get("message", "카카오 경로 API 오류"))
    summary = payload["routes"][0]["summary"]
    path = []
    for section in payload["routes"][0].get("sections", []):
        for road in section.get("roads", []):
            for vertex in road.get("vertexes", []):
                path.append([float(vertex["y"]), float(vertex["x"])])
    if not path:
        path = [[a_lat, a_lng], [b_lat, b_lng]]
    return {
        "provider": "kakao",
        "path": path,
        "distance_km": round(float(summary.get("distance", 0)) / 1000, 2),
        "duration_min": max(1, round(float(summary.get("duration", 0)) / 60)),
        "verified": True,
    }


def _kakao_segment(a, b, mode):
    global _kakao_unavailable
    if _kakao_unavailable:
        raise RuntimeError("카카오 경로 API가 사용 불가능합니다.")
    try:
        return _kakao_segment_cached(round(a[0], 6), round(a[1], 6),
                                     round(b[0], 6), round(b[1], 6))
    except Exception:
        _kakao_unavailable = True
        raise


def _segment(a, b, mode, provider):
    """한 구간을 요청한 제공자로 조회하고, 실패 시 추정으로 폴백한다."""
    order = {
        "auto": ("kakao", "osrm"),
        "osrm": ("osrm",),
        "kakao": ("kakao", "osrm"),
        "external": (),
        "estimate": (),
    }.get(provider, ("osrm",))
    last_error = None
    for name in order:
        try:
            seg = (_osrm_segment(a, b, mode) if name == "osrm"
                   else _kakao_segment(a, b, mode))
            # auto에서 kakao가 성공하면 그대로 사용한다.
            if name == "kakao" and provider != "auto":
                return seg, name, None
            if name == "kakao":
                return seg, name, None
            return seg, name, None
        except Exception as exc:  # 네트워크/키/쿼터 오류 → 다음 제공자
            last_error = str(exc)[:120]
    seg = _estimate_segment(a, b, mode)
    reason = last_error or "경로 API를 사용하지 않습니다."
    if provider == "external":
        reason = "외부 지도 링크 제공 모드라 경로 좌표는 추정입니다."
    return seg, "estimate", reason


def build_route(points, mode="walking", provider="auto",
                modes=None, crowds=None):
    """경유지 목록을 실제/추정 경로 구간으로 변환한다.

    modes/crowds를 주면 구간별 이동수단과 혼잡도(%)를 함께 반환한다.
    """
    coords = [_coord(p) for p in (points or [])]
    segment_modes = modes or []
    if len(coords) < 2:
        return {"requested_provider": provider, "provider": "estimate",
                "mode": mode, "segments": [], "total_distance_km": 0,
                "total_duration_min": 0, "verified": False,
                "fallback_reason": "경유지가 2개 미만입니다.",
                "available_providers": PROVIDERS,
                "external_link": None}

    segments, used, reason = [], [], None
    for i, (a, b) in enumerate(zip(coords, coords[1:])):
        segment_mode = segment_modes[i] if i < len(segment_modes) else mode
        seg, name, why = _segment(a, b, segment_mode, provider)
        seg["mode"] = segment_mode
        seg["crowd"] = (crowds[i] if crowds and i < len(crowds) else None)
        segments.append(seg)
        used.append(name)
        if why and reason is None:
            reason = why

    actual = "estimate" if any(p == "estimate" for p in used) else used[0]
    last = coords[-1]
    return {
        "requested_provider": provider,
        "provider": actual,
        "mode": mode,
        "segments": segments,
        "total_distance_km": round(sum(s["distance_km"] for s in segments), 2),
        "total_duration_min": sum(s["duration_min"] for s in segments),
        "verified": all(s.get("verified") for s in segments),
        "fallback_reason": reason,
        "available_providers": PROVIDERS,
        "external_link": (f"{KAKAO_MAP_LINK}/목적지,{last[0]},{last[1]}"
                          if provider == "external" else None),
    }
