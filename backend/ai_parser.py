"""자연어 요구사항 분석 (규칙 기반).

LLM API 키가 없어도 동작하며, 활동과 시간을 구조화된 JSON으로 만든다.
실제 LLM을 연결할 때는 이 모듈만 교체하면 된다.
"""
import re
from datetime import datetime, timedelta, timezone
from typing import Dict, List

# 키워드 → 활동 카테고리 매핑 (확장 가능한 구조)
KEYWORD_RULES = [
    ("hiking", ["등산", "산행", "관악산", "북한산", "hiking"]),
    ("shower", ["샤워", "목욕", "찜질방", "shower"]),
    ("meeting", ["만나", "약속", "미팅", "meeting"]),
    ("restaurant", ["고등어", "회", "술", "식사", "먹", "맛집", "restaurant"]),
    ("bowling", ["볼링", "bowling"]),
    ("international_tourism_area", ["외국인", "국제", "이태원", "관광객"]),
    ("subway_station", ["지하철역", "지하철", "역으로", "subway"]),
    ("return_home", ["귀가", "집으로", "집에", "home"]),
    ("shopping", ["쇼핑", "명동", "백화점", "shopping"]),
    ("cafe", ["카페", "커피", "cafe"]),
    ("night_view", ["야경", "전망", "night view"]),
    ("culture", ["박물관", "미술관", "궁궐", "한옥"]),
    ("park", ["공원", "한강", "산책", "park"]),
]

# 조사 바로 앞의 지명을 별도 요청으로 읽어 활동 키워드와 구분한다.
PLACE_TOKEN = r"[가-힣A-Za-z0-9][가-힣A-Za-z0-9·-]*?"
CENTER_PATTERN = re.compile(rf"(?P<name>{PLACE_TOKEN})(?:을|를)?\s*(?:기준|중심)(?:으로)?(?=\s|$|[,.!?])")
START_PATTERN = re.compile(rf"(?P<name>현재\s*위치|{PLACE_TOKEN})에서\s*출발")
HIKE_PATTERN = re.compile(r"(?P<name>[가-힣]+산)(?:을|에|에서)?\s*(?:오르|올라|올랐|등산|산행)")


def extract_times(text: str) -> List[Dict]:
    """질문에서 시간 표현을 순서대로 추출한다."""
    pattern = re.compile(
        r"(?<!\d)(?:(오전|오후|아침|저녁|밤)\s*)?"
        r"(\d{1,2})(?:\s*:\s*(\d{2})(?!\d)|\s*시(?:\s*(\d{1,2})\s*분)?)"
    )
    result = []
    for m in pattern.finditer(text):
        prefix, hour = m.group(1), int(m.group(2))
        minute = int(m.group(3) or m.group(4) or 0)
        if hour > 23 or minute > 59:
            continue
        if prefix in ("오후", "저녁", "밤") and hour < 12:
            hour += 12
        elif prefix in ("오전", "아침") and hour == 12:
            hour = 0
        value = f"{hour:02d}:{minute:02d}"
        approximate = bool(re.match(r"\s*(?:경(?:에)?|쯤|무렵)", text[m.end():]))
        result.append({"time": value, "position": m.start(), "approximate": approximate})
    return result


def parse_user_request(text: str) -> Dict:
    """질문을 AGENTS.md 4.2 형태의 구조화된 dict로 변환한다."""
    center = CENTER_PATTERN.search(text)
    departure = START_PATTERN.search(text)
    activity_text = text
    for match in sorted((m for m in (center, departure) if m), key=lambda m: m.start(), reverse=True):
        activity_text = activity_text[:match.start()] + " " * len(match.group()) + activity_text[match.end():]
    times = extract_times(activity_text)
    activities = []

    matches = []
    for category, keywords in KEYWORD_RULES:
        present = [keyword for keyword in keywords if keyword in activity_text]
        if present:
            matched = min(present, key=activity_text.find)
            if category == "restaurant" and present == ["술"]:
                category = "bar"
            matches.append((activity_text.find(matched), category, matched, present))
    named_hike = HIKE_PATTERN.search(activity_text)
    if named_hike and not any(category == "hiking" for _, category, _, _ in matches):
        name = named_hike.group("name")
        matches.append((named_hike.start(), "hiking", name, [name]))

    previous_position = -1
    for position, category, matched, keywords in sorted(matches):
        earlier = [t for t in times if previous_position < t["position"] < position]
        time = earlier[-1] if earlier else None

        activity = {
            "id": len(activities) + 1,
            "category": category,
            "keyword": matched,
            "keywords": keywords,
            "start_time": None,
            "earliest_start": None,
            "latest_end": None,
            "preferred_time": None,
            "fixed_time": False,
            "fixed_location": category in ("meeting", "subway_station"),
            "required": True,
            "duration_minutes": 60,
        }
        if time and not time["approximate"]:
            activity["start_time"] = time["time"]
            activity["fixed_time"] = True
        elif time:
            activity["preferred_time"] = time["time"]
        if category == "hiking":
            mountain_name = named_hike.group("name") if named_hike else next(
                (keyword for keyword in keywords if keyword.endswith("산")), None)
            if mountain_name:
                activity.update(location=mountain_name, fixed_location=True)
        if category == "meeting":
            stations = re.findall(r"([\w가-힣]+역)", activity_text[max(0, previous_position):position])
            activity["location"] = stations[-1] if stations else None
        activities.append(activity)
        previous_position = position

    warnings = []
    if not re.search(r"20\d\d-\d\d-\d\d|\d월\s*\d일|오늘|내일", text):
        warnings.append("여행 날짜가 지정되지 않아 날짜 정보는 null입니다.")
    if any(activity["category"] == "return_home" for activity in activities):
        warnings.append("귀가 목적지가 지정되지 않아 확인이 필요합니다.")

    travel_date = None
    if "오늘" in text or "내일" in text:
        today = datetime.now(timezone(timedelta(hours=9))).date()
        travel_date = (today + timedelta(days=int("내일" in text))).isoformat()
    radius = re.search(r"(?<![\d.])(1|3|5|10)\s*(?:km|킬로미터|킬로|키로)", text, re.IGNORECASE)
    seoul_only = bool(re.search(r"서울(?:시)?\s*(?:내|지역|시내|안|에서)", text)) or bool(
        radius and re.search(r"서울(?:시)?\s*$", text[:radius.start()]))
    return {
        "start_location": {"type": "current_location", "latitude": None, "longitude": None},
        "travel_date": travel_date,
        "radius_km": float(radius.group(1)) if radius else 5.0,
        "explicit_radius": bool(radius),
        "search_center_query": center.group("name") if center else "",
        "departure_query": departure.group("name") if departure else "",
        "seoul_only": seoul_only,
        "transport_modes": ["walking", "bus", "subway"],
        "activities": activities,
        "warnings": warnings,
    }
