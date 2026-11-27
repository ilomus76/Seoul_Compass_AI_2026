"""서울 행사 데이터 조회 (샘플 JSON).

실제 서울 열린데이터광장 API는 승인 전이므로, 현재는 샘플 데이터만 제공하고
응답에 그 사실을 명시한다(AGENTS.md 13.6 · 22.6).
"""
import calendar as pycalendar
import json
from pathlib import Path
from typing import Dict, List

from .config import DATA_DIR

EVENTS_PATH = DATA_DIR / "sample_events.json"
_cache: Dict | None = None


def load_events() -> Dict:
    global _cache
    if _cache is None:
        with open(EVENTS_PATH, "r", encoding="utf-8") as f:
            _cache = json.load(f)
    return _cache


def events_by_date(date: str | None) -> List[Dict]:
    """YYYY-MM-DD 형식 날짜의 행사만 반환한다."""
    if not date:
        return []
    data = load_events()
    return [dict(e) for e in data["events"] if e.get("date") == date]


def response(date: str | None) -> Dict:
    events = events_by_date(date)
    return {
        "date": date,
        "events": events,
        "count": len(events),
        "note": load_events()["meta"]["note"],
        "source": load_events()["meta"]["source"],
    }


def calendar(year: int, month: int) -> Dict:
    """월별 캘린더 그리드(주 단위)와 날짜별 행사를 반환한다."""
    prefix = f"{year:04d}-{month:02d}-"
    by_day: Dict[int, List[Dict]] = {}
    all_items = load_events()["events"]
    for e in all_items:
        if e["date"].startswith(prefix):
            day = int(e["date"][8:10])
            by_day.setdefault(day, []).append(e)
    weeks = pycalendar.Calendar(firstweekday=0).monthdayscalendar(year, month)
    return {
        "year": year, "month": month,
        "weeks": [[day or 0 for day in week] for week in weeks],
        "days": [{"day": d, "date": f"{year:04d}-{month:02d}-{d:02d}",
                  "count": len(by_day.get(d, [])), "events": by_day.get(d, [])}
                 for d in sorted(by_day)],
        "month_total": sum(len(v) for v in by_day.values()),
        "note": load_events()["meta"]["note"],
        "source": load_events()["meta"]["source"],
    }


def report() -> Dict:
    """전체 행사를 날짜·카테고리·비용 기준으로 집계한 안내 리포트."""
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
    paid = len(items) - free
    fees = [e["fee_krw"] for e in items if e.get("fee_krw")]
    dates = sorted(by_date)
    return {
        "title": "서울시 행사 안내 리포트",
        "source": data["meta"]["source"],
        "note": data["meta"]["note"],
        "updated": data["meta"].get("updated", ""),
        "count": len(items),
        "date_range": [dates[0], dates[-1]] if dates else [],
        "free_count": free,
        "paid_count": paid,
        "average_fee_krw": round(sum(fees) / len(fees)) if fees else 0,
        "by_category": [{"name": k, "count": v} for k, v in
                        sorted(by_category.items(), key=lambda x: -x[1])],
        "top_tags": [{"name": k, "count": v} for k, v in
                     sorted(tags.items(), key=lambda x: -x[1])[:8]],
        "by_date": [{"date": d, "count": len(by_date[d]), "events": by_date[d]}
                    for d in dates],
    }
