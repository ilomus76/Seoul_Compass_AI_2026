"""자연어 여행 비서 (규칙 기반 + 샘플 데이터 + 선택적 웹 조회).

LLM 키가 없어도 다양한 문장에 근거 있는 답을 만든다. 존재하지 않는 장소는 만들지 않는다.
"""
import html
import json
import re
import urllib.parse
import urllib.request
from typing import Dict

from .config import DATA_DIR
from . import bus_transit as bus_api
from . import emergency as emergency_api
from . import events as events_api
from . import experiences as experiences_api
from . import movies as movies_api
from . import social
from . import subway_navi
from . import today as today_api
from . import visitseoul as visitseoul_api

ALLOWED = ("data.seoul.go.kr", "english.seoul.go.kr", "api.visitkorea.or.kr",
           "www.visitkorea.or.kr", "map.kakao.com", "place.map.kakao.com")


def _load(name: str) -> list:
    with open(DATA_DIR / name, "r", encoding="utf-8") as f:
        data = json.load(f)
    if isinstance(data, list):
        return data
    for key in ("places", "facilities", "events"):
        if key in data:
            return data[key]
    return []


def nearby_facilities(lat: float, lng: float, kind: str = "restroom", limit: int = 5) -> list:
    from .direction import haversine
    items = _load("sample_facilities.json")
    matches = [f for f in items if f.get("type") == kind]
    for f in matches:
        f["distance_km"] = round(haversine(lat, lng, f["lat"], f["lng"]), 2)
    return sorted(matches, key=lambda f: f["distance_km"])[:limit]


def crawl(url: str) -> Dict:
    """허용된 도메인의 페이지 제목·본문 일부를 가져온다."""
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "http" and parsed.scheme != "https":
        return {"error": "http(s) URL만 지원합니다."}
    if not any(parsed.netloc.endswith(d) for d in ALLOWED):
        return {"error": "허용되지 않은 도메인입니다.", "allowed": list(ALLOWED)}
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "SeoulCompassAI/1.0"})
        with urllib.request.urlopen(req, timeout=8) as res:
            raw = res.read(200000).decode("utf-8", "ignore")
        title = re.search(r"<title[^>]*>(.*?)</title>", raw, re.S | re.I)
        text = re.sub(r"<script.*?</script>|<style.*?</style>", " ", raw, flags=re.S | re.I)
        text = html.unescape(re.sub(r"<[^>]+>", " ", text))
        text = re.sub(r"\s+", " ", text).strip()
        return {"title": html.unescape(title.group(1).strip()) if title else parsed.netloc,
                "text": text[:600], "source": url}
    except Exception as exc:
        return {"error": str(exc)[:160]}


# 외국어 질문의 핵심 키워드를 한국어 의도로 매핑 (규칙 기반 폴백 개선)
FOREIGN_KEYWORDS = {
    "weather": "날씨", "forecast": "날씨", "天気": "날씨", "天气": "날씨",
    "restroom": "화장실", "toilet": "화장실", "washroom": "화장실", "トイレ": "화장실", "厕所": "화장실",
    "event": "행사", "events": "행사", "festival": "축제", "フェス": "축제", "活动": "행사",
    "subway": "지하철", "metro": "지하철", "地下鉄": "지하철", "地铁": "지하철",
    "station": "역", "exit": "출구", "出口": "출구",
    "route": "경로", "directions": "경로", "路线": "경로",
    "emergency": "응급", "ambulance": "응급", "救急": "응급", "急救": "응급",
    "attraction": "명소", "sightseeing": "관광", "景点": "명소", "観光": "관광",
    "cafe": "카페", "coffee": "카페", "咖啡": "카페",
    "restaurant": "식사", "food": "식사", "餐厅": "식사", "美食": "맛집",
    "recommend": "추천", "おすすめ": "추천", "推荐": "추천",
    "near me": "내위치 주변", "nearby": "주변", "近く": "주변", "附近": "주변",
    "where is": "어디", "how to": "어떻게",
}


def _translate_query(text: str) -> str:
    result = text
    for word, replacement in FOREIGN_KEYWORDS.items():
        if not replacement:
            continue
        result = re.sub(re.escape(word), replacement, result, flags=re.I)
    return result


def answer(question: str, context: Dict | None = None) -> Dict:
    q = _translate_query((question or "").strip())
    if not q:
        return {"text": "궁금한 여행 질문을 적어 주세요.", "source": "rule"}

    # 웹 조회 요청
    url_match = re.search(r"https?://\S+", q)
    if url_match or "웹" in q and ("찾" in q or "크롤" in q):
        if url_match:
            result = crawl(url_match.group(0))
            if "error" in result:
                return {"text": f"웹 조회를 할 수 없습니다: {result['error']}", "source": "crawl"}
            return {"text": f"'{result['title']}' 페이지에서 가져온 내용입니다. {result['text'][:320]}",
                    "source": "crawl", "data": result}

    places = _load("sample_places.json")
    events = events_api.load_events()["events"]
    ctx = context or {}

    # 주변 응급의료기관 (실제 API 우선)
    if any(w in q for w in ("응급실", "응급의료", "가까운 병원", "근처 병원", "응급 병원")):
        lat = float(ctx.get("latitude") or 37.5665)
        lng = float(ctx.get("longitude") or 126.9780)
        return {"text": emergency_api.summary(lat, lng), "source": "emergency_official",
                "data": emergency_api.nearby(lat, lng, 5.0)}

    # 사회 문제(안전·차별·접근성·응급·주거·환경·정치·일반) 인식
    social_result = social.response(q)
    if social_result:
        return social_result

    # 내 위치 확인 요청
    if any(w in q for w in ("내 위치", "현재 위치", "지금 어디", "어디 있어", "내가 어디", "현위치")):
        lat = float(ctx.get("latitude") or 37.5665)
        lng = float(ctx.get("longitude") or 126.9780)
        src = ctx.get("location_source") or "설정된 위치"
        acc = ctx.get("accuracy")
        detail = f" · 오차 약 {acc}m" if acc else ""
        name = ctx.get("location_name")
        where = f" ({name})" if name else ""
        return {"text": f"현재 기준 위치는 위도 {lat:.4f}, 경도 {lng:.4f}{where}입니다. "
                f"위치 출처: {src}{detail}. 이 좌표를 기준으로 주변 장소와 경로를 안내합니다.",
                "source": "context"}

    # 화장실·편의시설
    if any(w in q for w in ("화장실", "화장실위치", "toilet", "restroom", "용변")):
        lat = float(ctx.get("latitude") or 37.5665)
        lng = float(ctx.get("longitude") or 126.9780)
        found = nearby_facilities(lat, lng, "restroom")
        if not found:
            return {"text": "주변 샘플 화장실 데이터가 없습니다.", "source": "sample_facilities"}
        src = ctx.get("location_source") or "내 위치"
        text = f"{src} 기준 주변 화장실: " + ", ".join(
            f"{f['name']}({f['distance_km']}km, {f['hours']}{', 휠체어 가능' if f.get('accessible') else ''})"
            for f in found)
        return {"text": text, "source": "sample_facilities", "data": found}

    # 날씨
    if any(w in q for w in ("날씨", "기온", "비 오", "weather")):
        w = ctx.get("weather") or {}
        if w:
            return {"text": f"현재 기온은 {w.get('temperature')}도 {w.get('condition')}입니다. "
                    f"{'실내 중심을 권장합니다.' if w.get('indoor_recommended') else '야외 일정도 가능합니다.'}",
                    "source": "weather"}
        return {"text": "위치를 설정하면 실시간 날씨를 알려 드릴 수 있어요. 지도에서 출발지를 지정해 주세요.",
                "source": "rule"}

    # 서울관광재단 공식 데이터셋
    if any(w in q for w in ("서울관광재단", "비짓서울", "visitseoul", "공식 관광 데이터", "관광 재단")):
        lat = float(ctx.get("latitude") or 37.5665)
        lng = float(ctx.get("longitude") or 126.9780)
        return {"text": visitseoul_api.summary(lat, lng), "source": "visitseoul_official",
                "data": visitseoul_api.nearby(lat, lng, 10.0)}

    # 오늘의 추천 코스
    if any(w in q for w in ("오늘의 코스", "오늘 코스", "오늘 추천", "오늘 뭐", "추천 코스")):
        lat = float(ctx.get("latitude") or 37.5665)
        lng = float(ctx.get("longitude") or 126.9780)
        data = today_api.course(lat, lng, ctx.get("date") or "")
        return {"text": today_api.summary(data), "source": "today_course", "data": data}

    # 지하철역 내부 안내
    if any(w in q for w in ("지하철 내부", "출구 안내", "환승 안내", "지하철 안내", "지하철 출구")):
        lat = float(ctx.get("latitude") or 37.5665)
        lng = float(ctx.get("longitude") or 126.9780)
        return {"text": subway_navi.summary("", q, lat, lng), "source": "subway_navi_sample",
                "data": subway_navi.guide("", q, lat, lng)}

    # 영화관 상영 목록
    if any(w in q for w in ("영화", "상영", "영화관", "극장")):
        date = ctx.get("date") or ""
        return {"text": "영화관 상영 목록(샘플):\n" + movies_api.summary(date),
                "source": "sample_movies", "data": movies_api.response(date)}

    # 체험 테마(K-CULTURE·TRAVEL·ART·K-POP·FOOD) 안내
    theme_words = ("k컬처", "k-culture", "kculture", "한류", "체험", "아트", "예술",
                   "미술관", "kpop", "k-pop", "공예", "전통문화", "전통 문화")
    if any(w in q.lower() for w in theme_words):
        theme = None
        for t in ("kculture", "travel", "art", "kpopsolid", "foodmarket"):
            if t in q.lower() or {"kculture": "전통", "travel": "여행", "art": "미술",
                                  "kpopsolid": "음악", "foodmarket": "시장"}[t] in q:
                theme = t
                break
        lat = float(ctx.get("latitude") or 37.5665)
        lng = float(ctx.get("longitude") or 126.9780)
        text = experiences_api.summary(lat, lng, theme)
        return {"text": "체험 테마 안내:\n" + text, "source": "experience_themes",
                "data": experiences_api.response(lat, lng, 10.0, theme)}

    # 행사 안내 리포트 (전체 집계)
    if "행사" in q and any(w in q for w in ("리포트", "전체", "모아", "집계", "요약", "정리")):
        r = events_api.report()
        date_range = r["date_range"]
        period = f"{date_range[0]} ~ {date_range[1]}" if date_range else "-"
        lines = [f"{r['title']} · {period}",
                 f"전체 {r['count']}건 · 무료 {r['free_count']}건 / 유료 {r['paid_count']}건 · 평균 {r['average_fee_krw']}원",
                 "카테고리: " + ", ".join(f"{c['name']} {c['count']}건" for c in r["by_category"])]
        for day in r["by_date"]:
            detail = ", ".join(f"{e['name']}({e['venue']} {e['start']}~{e['end']}, "
                               f"{'무료' if not e['fee_krw'] else str(e['fee_krw']) + '원'})"
                               for e in day["events"])
            lines.append(f"{day['date']} [{day['count']}건] {detail}")
        lines.append("※ " + r["note"])
        return {"text": "\n".join(lines), "source": "seoul_open_api_report", "data": r}

    # 행사 (실제 API 데이터만 사용, 샘플 폴백 없음)
    if any(w in q for w in ("행사", "전시", "공연", "축제", "이벤트")):
        date = (ctx.get("date") or "")
        found = [e for e in events if not date or e["date"] == date]
        if not found:
            st = events_api.status()
            reason = st.get("error") or "SEOUL_OPEN_API_KEY가 설정되지 않았습니다."
            return {"text": f"실제 서울시 행사 데이터를 출력할 수 없습니다. {reason} "
                    "목업 데이터는 표시하지 않습니다.", "source": "seoul_open_api_unavailable",
                    "data": {"status": st}}
        text = "서울시 실제 행사: " + ", ".join(
            f"{e['name']}({e['date']} {e['start']}, {e['venue']})" for e in found[:4])
        return {"text": text, "source": "seoul_open_api", "data": found[:4]}

    # 장소 추천 / 카테고리
    cat_words = {"카페": "cafe", "커피": "cafe", "등산": "hiking", "산": "hiking",
                 "쇼핑": "shopping", "명동": "shopping", "공원": "park", "한강": "park",
                 "박물관": "culture", "미술관": "culture", "야경": "night_view",
                 "볼링": "bowling", "샤워": "shower", "식사": "restaurant", "맛집": "restaurant"}
    matched = [cat for word, cat in cat_words.items() if word in q]
    if matched or any(w in q for w in ("장소", "추천", "어디", "places")):
        pool = [p for p in places if not matched or p["category"] in matched]
        pool = sorted(pool, key=lambda p: p.get("rating", 0), reverse=True)[:5]
        if pool:
            text = "샘플 장소 기준 추천: " + ", ".join(
                f"{p['name']}({p['category']}, 평점 {p['rating']}, {p.get('fee_krw', 0)}원)" for p in pool)
            return {"text": text, "source": "sample_places", "data": pool}

    # 예산
    if any(w in q for w in ("예산", "돈", "비용", "가격")):
        priced = [p for p in places if p.get("products")][:5]
        text = "제품 가격이 있는 장소: " + ", ".join(
            f"{p['name']} " + "/".join(f"{x['name']} {x['price_krw']}원" for x in p["products"][:2])
            for p in priced)
        return {"text": text, "source": "sample_places"}

    # 실제 버스 정류소·노선
    if any(w in q for w in ("버스정류장", "정류장", "근처 버스", "버스 노선", "실제 버스")):
        lat = float(ctx.get("latitude") or 37.5665)
        lng = float(ctx.get("longitude") or 126.9780)
        return {"text": bus_api.summary(lat, lng), "source": "seoul_bus_api",
                "data": bus_api.nearby_stops(lat, lng, 1.0)}

    # 이동수단
    if any(w in q for w in ("지하철", "버스", "택시", "이동", "교통")):
        return {"text": "도보·버스·전철·택시·KTX 조합을 구간별로 비교해 표시합니다. 경로 분석을 실행하면 구간별 최적 수단이 리스트로 나옵니다.",
                "source": "rule"}

    # 일반 안내
    return {"text": f"'{q}'에 대해 도와드릴 수 있어요. 장소 추천, 행사, 날씨, 예산, 이동수단 중 원하시는 내용을 말씀해 주세요. "
            "예: '조용한 카페 추천해 줘', '이번 주 행사 알려줘', '서울 날씨 어때?'.",
            "source": "rule"}
