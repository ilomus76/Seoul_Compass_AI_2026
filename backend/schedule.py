"""시간대별 일정 계산과 충돌 검사 (AGENTS.md 8장)."""
from typing import Dict, List


def to_minutes(value: str | None) -> int | None:
    """'14:00' → 840분. 값이 없으면 None."""
    if not value:
        return None
    parts = str(value).split(":")
    if len(parts) < 2:
        return None
    try:
        return int(parts[0]) * 60 + int(parts[1])
    except ValueError:
        return None


def to_clock(minutes: int) -> str:
    """840 → '14:00'"""
    minutes = int(minutes) % (24 * 60)
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def travel_minutes(distance_km: float, mode: str = "walking") -> int:
    """직선거리 기반 이동시간 추정(실제 경로 API 값이 아니다)."""
    if mode == "walking":
        return max(1, round(distance_km / 5 * 60))     # 시속 5km
    if mode == "bus":
        return max(4, round(distance_km / 20 * 60) + 5)
    return max(4, round(distance_km / 30 * 60) + 6)    # subway


def hours_warning(place: Dict, clock: str | None) -> str | None:
    """영업시간 문자열을 단순 검사해 방문 가능 시간 경고를 반환한다."""
    hours = str(place.get("hours") or "")
    if not clock or not hours or "24" in hours:
        return None
    import re
    m = re.search(r"(\d{1,2}):(\d{2})\s*[-~]\s*(\d{1,2}):(\d{2})", hours)
    if not m:
        return None
    open_min = int(m.group(1)) * 60 + int(m.group(2))
    close_min = int(m.group(3)) * 60 + int(m.group(4))
    visit = to_minutes(clock)
    if visit is not None and not (open_min <= visit <= close_min):
        return f"영업시간({hours}) 외 방문 가능"
    return None


def validate_schedule(activities: List[Dict], route: Dict,
                      buffer_minutes: int = 0) -> Dict:
    """고정시간 준수 여부와 충돌을 검사한다."""
    nodes = route.get("nodes", [])
    mode = route.get("transport_mode", "walking")
    timeline, conflicts, warnings = [], [], []
    cursor = None

    for i, activity in enumerate(activities):
        # 고정 시간이 없으면 희망 시간(earliest/preferred)을 시작 기준으로 사용한다.
        start = (to_minutes(activity.get("start_time"))
                 or to_minutes(activity.get("earliest_start"))
                 or to_minutes(activity.get("preferred_time")))
        place = nodes[i]["place"] if i < len(nodes) else {}
        duration = int(activity.get("duration_minutes") or 60)
        # AGENTS.md 8.2: 도착시간 = 이전 활동 종료시간 + 이동시간.
        # 첫 활동은 계획된 시작시간에 이미 도착해 있다고 본다(이동은 그 전에 함).
        travel = 0
        if cursor is not None and i > 0 and i - 1 < len(nodes):
            previous = nodes[i - 1]
            travel = int(previous.get("travel_minutes") or travel_minutes(
                previous.get("distance_km", 0), mode))
        arrive = (cursor + travel) if cursor is not None else start
        if arrive is None:
            arrive = 9 * 60
        real_start = max(arrive, start) if start is not None else arrive
        end = real_start + duration

        # 고정 약속 시간만 엄격히 검증한다. 희망 시간은 늦어져도 충돌이 아니다.
        if activity.get("fixed_time") and start is not None and real_start > start + buffer_minutes:
            conflicts.append({
                "activity_id": activity.get("id"),
                "reason": "고정 시간을 이동시간 때문에 초과했습니다.",
                "shortage_minutes": real_start - start,
            })

        hours_msg = hours_warning(place, to_clock(real_start))
        if hours_msg:
            warnings.append({"activity_id": activity.get("id"), "reason": hours_msg})

        timeline.append({
            "activity_id": activity.get("id"),
            "category": activity.get("category"),
            "place": place.get("name"),
            "planned_start": to_clock(start) if start is not None else None,
            "estimated_start": to_clock(real_start),
            "estimated_end": to_clock(end),
            "duration_minutes": duration,
            "travel_minutes": travel,
            "arrive": to_clock(arrive),
            "fixed_time": bool(activity.get("fixed_time")),
        })
        cursor = end

    return {
        "timeline": timeline,
        "conflicts": conflicts,
        "warnings": warnings,
        "feasible": len(conflicts) == 0,
        "note": "직선거리 기반 추정입니다. 실제 경로/영업시간은 확인이 필요합니다.",
    }
