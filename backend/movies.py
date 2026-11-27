"""영화관 상영 목록(샘플) 조회."""
import json
from typing import Dict, List

from .config import DATA_DIR

PATH = DATA_DIR / "sample_movies.json"
_cache: Dict | None = None


def load() -> Dict:
    global _cache
    if _cache is None:
        with open(PATH, "r", encoding="utf-8") as f:
            _cache = json.load(f)
    return _cache


def response(date: str | None = None, cinema_id: str | None = None) -> Dict:
    """날짜·영화관별 상영 목록을 극장 단위로 묶어 반환한다."""
    data = load()
    cinemas = {c["id"]: c for c in data["cinemas"]}
    by_cinema: Dict[str, List[Dict]] = {}
    for s in data["screenings"]:
        if date and s["date"] != date:
            continue
        if cinema_id and s["cinema"] != cinema_id:
            continue
        info = cinemas.get(s["cinema"], {})
        by_cinema.setdefault(s["cinema"], []).append({
            **s, "cinema_name": info.get("name", ""), "area": info.get("area", ""),
            "address": info.get("address", ""),
            "lat": info.get("lat"), "lng": info.get("lng")})
    groups = [{"cinema": cid, "name": cinemas[cid]["name"], "area": cinemas[cid]["area"],
               "address": cinemas[cid]["address"], "lat": cinemas[cid]["lat"],
               "lng": cinemas[cid]["lng"], "screenings": sorted(items, key=lambda x: x["time"]),
               "count": len(items)}
              for cid, items in by_cinema.items() if cid in cinemas]
    groups.sort(key=lambda g: -g["count"])
    return {"date": date, "cinemas": groups,
            "count": sum(g["count"] for g in groups),
            "note": data["meta"]["note"], "source": data["meta"]["source"],
            "updated": data["meta"].get("updated", "")}


def summary(date: str) -> str:
    r = response(date)
    if not r["count"]:
        return f"{date} 샘플 상영 정보가 없습니다."
    lines = []
    for g in r["cinemas"]:
        films = ", ".join(f"{s['time']} {s['title']}({s['screen']}, {s['price_krw']}원)"
                          for s in g["screenings"][:4])
        lines.append(f"{g['name']}: {films}")
    lines.append("※ " + r["note"])
    return "\n".join(lines)
