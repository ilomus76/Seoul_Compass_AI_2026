"""서울시 문화행사 정보 (실제 열린데이터광장 API 전용).

AGENTS.md 22.6에 따라 목업/샘플 행사 데이터는 출력하지 않는다.
SEOUL_OPEN_API_KEY가 없거나 API 호출이 실패하면 빈 목록과 사유를 반환한다.
"""
import calendar as pycalendar
import html
import json
import re
import time
import urllib.parse
import urllib.request
from typing import Dict, List

from .config import DATA_DIR, SEOUL_OPEN_API_KEY

API_BASE = "http://openapi.seoul.go.kr:8088/{key}/json/culturalEventInfo/1/1000/"
CACHE_TTL = 3600
_cache: List[Dict] | None = None
_cache_time = 0.0
_last_error = ""

CATEGORY_MAP = {
    "뮤지컬/오페라": "공연", "연극": "공연", "클래식": "공연", "콘서트": "공연",
    "무용": "공연", "국악": "공연", "독주/독창회": "공연",
    "전시/미술": "전시", "문화교양/강좌": "전시",
    "영화": "영화", "기타": "기타",
}
for _name in ("축제-문화/예술", "축제-전통/역사", "축제-시민화합", "축제-기타", "축제-자연/경관"):
    CATEGORY_MAP[_name] = "축제"


def status() -> Dict:
    """실제 데이터 연동 상태."""
    return {
        "configured": bool(SEOUL_OPEN_API_KEY),
        "source": "서울 열린데이터광장 · 문화행사 정보 (culturalEventInfo)",
        "source_url": "https://data.seoul.go.kr/dataList/OA-15486/S/1/datasetView.do",
        "error": _last_error,
        "sample_data_used": False,
    }


def _clean(text: str) -> str:
    text = html.unescape(re.sub(r"<[^>]+>", " ", str(text or "")))
    return re.sub(r"\s+", " ", text).strip()


def _to_date(value: str) -> str:
    digits = re.sub(r"[^0-9]", "", str(value or ""))[:8]
    if len(digits) != 8:
        return ""
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _to_int(value) -> int:
    digits = re.sub(r"[^0-9]", "", str(value or ""))
    return int(digits) if digits else 0


def _fetch_real() -> List[Dict]:
    """서울시 Open API에서 실제 문화행사를 가져온다(1시간 캐시)."""
    global _cache, _cache_time, _last_error
    if not SEOUL_OPEN_API_KEY:
        _last_error = "SEOUL_OPEN_API_KEY가 설정되지 않았습니다."
        return []
    now = time.time()
    if _cache is not None and now - _cache_time < CACHE_TTL:
        return _cache
    url = API_BASE.format(key=urllib.parse.quote(SEOUL_OPEN_API_KEY, safe=""))
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "SeoulCompassAI/1.0"})
        with urllib.request.urlopen(req, timeout=10) as res:
            data = json.load(res)
        rows = (data.get("culturalEventInfo") or {}).get("row", [])
        if isinstance(rows, dict):
            rows = [rows]
        items = []
        for i, row in enumerate(rows):
            date = _to_date(row.get("STDATE") or row.get("DATE"))
            if not date:
                continue
            lat = row.get("LAT") or row.get("Y")
            lng = row.get("LON") or row.get("X")
            try:
                lat = float(lat) if lat else 37.5665
                lng = float(lng) if lng else 126.9780
            except (TypeError, ValueError):
                lat, lng = 37.5665, 126.9780
            code = str(row.get("CODENAME") or "기타")
            items.append({
                "id": f"real-{date}-{i:04d}",
                "date": date,
                "name": _clean(row.get("EVENTNAME") or row.get("TITLE") or "제목 없음"),
                "category": CATEGORY_MAP.get(code, "기타"),
                "venue": _clean(row.get("PLACE") or "장소 미정"),
                "address": _clean(row.get("GUGUN") or "") + " " + _clean(row.get("PLACE") or ""),
                "lat": lat, "lng": lng,
                "start": _clean(row.get("STRTIME") or "시간 미정"),
                "end": "",
                "fee_krw": _to_int(row.get("USE_FEE")) if row.get("FREE") != "무료" else 0,
                "organizer": _clean(row.get("ORGNAME") or "서울시"),
                "description": _clean(row.get("PROGRAM") or row.get("ETC_DESC") or "")[:300],
                "tags": [code],
                "source": "seoul_open_api",
            })
        _cache = items
        _cache_time = now
        _last_error = ""
        return items
    except Exception as exc:
        _last_error = str(exc)[:200]
        _cache = []
        _cache_time = now
        return []


def load_events() -> Dict:
    """실제 데이터만 반환한다. 키 없음/실패 시 빈 목록 + 사유."""
    items = _fetch_real()
    return {
        "events": items,
        "meta": {
            "note": ("실제 서울시 문화행사 데이터입니다." if items else
                     "실제 서울시 행사 데이터를 가져오지 못했습니다. 샘플 데이터는 출력하지 않습니다. "
                     + (_last_error or "")),
            "source": "seoul_open_api",
            "updated": "",
        },
    }


def events_by_date(date: str | None) -> List[Dict]:
    if not date:
        return []
    return [dict(e) for e in load_events()["events"] if e.get("date") == date]


def response(date: str | None) -> Dict:
    events = events_by_date(date)
    data = load_events()
    return {"date": date, "events": events, "count": len(events),
            "note": data["meta"]["note"], "source": data["meta"]["source"],
            "status": status()}


def report() -> Dict:
    data = load_events()
    items = data["events"]
    by_date: Dict[str, List[Dict]] = {}
    by_category: Dict[str, int] = {}
    tags: Dict[str, int] = {}
    for e in items:
        by_date.setdefault(e["date"], []).append(e)
        by_category[e["category"]] = by_category.get(e["category"], 0) + 1
        for t in e.get("tags", []):
            tags[t] = tags.get(t, 0) + 1
    free = sum(1 for e in items if not e.get("fee_krw"))
    fees = [e["fee_krw"] for e in items if e.get("fee_krw")]
    dates = sorted(by_date)
    return {
        "title": "서울시 행사 안내 리포트",
        "source": data["meta"]["source"], "note": data["meta"]["note"],
        "status": status(),
        "count": len(items),
        "date_range": [dates[0], dates[-1]] if dates else [],
        "free_count": free, "paid_count": len(items) - free,
        "average_fee_krw": round(sum(fees) / len(fees)) if fees else 0,
        "by_category": [{"name": k, "count": v} for k, v in
                        sorted(by_category.items(), key=lambda x: -x[1])],
        "top_tags": [{"name": k, "count": v} for k, v in
                     sorted(tags.items(), key=lambda x: -x[1])[:8]],
        "by_date": [{"date": d, "count": len(by_date[d]), "events": by_date[d]}
                    for d in dates],
    }


def calendar(year: int, month: int) -> Dict:
    prefix = f"{year:04d}-{month:02d}-"
    by_day: Dict[int, List[Dict]] = {}
    for e in load_events()["events"]:
        if e["date"].startswith(prefix):
            by_day.setdefault(int(e["date"][8:10]), []).append(e)
    weeks = pycalendar.Calendar(firstweekday=0).monthdayscalendar(year, month)
    data = load_events()
    return {
        "year": year, "month": month,
        "weeks": [[day or 0 for day in week] for week in weeks],
        "days": [{"day": d, "date": f"{year:04d}-{month:02d}-{d:02d}",
                  "count": len(by_day.get(d, [])), "events": by_day.get(d, [])}
                 for d in sorted(by_day)],
        "month_total": sum(len(v) for v in by_day.values()),
        "note": data["meta"]["note"], "source": data["meta"]["source"],
        "status": status(),
    }
