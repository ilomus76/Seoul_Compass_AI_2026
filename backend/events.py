"""서울 행사 데이터 조회 (샘플 JSON).

실제 서울 열린데이터광장 API는 승인 전이므로, 현재는 샘플 데이터만 제공하고
응답에 그 사실을 명시한다(AGENTS.md 13.6 · 22.6).
"""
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
