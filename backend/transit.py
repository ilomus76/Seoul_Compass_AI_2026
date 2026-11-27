"""샘플 버스정류장·지하철 출구 조회."""
import json
from pathlib import Path
from typing import Dict

from .config import DATA_DIR
from .direction import calculate_bearing, get_direction, haversine

PATH = DATA_DIR / "sample_transit.json"


def nearby(latitude: float, longitude: float, radius_km: float = 5.0) -> Dict:
    with open(PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
    out = []
    for s in data["stops"]:
        d = haversine(latitude, longitude, s["lat"], s["lng"])
        if d > radius_km:
            continue
        row = dict(s)
        row["distance_km"] = round(d, 2)
        row["bearing"] = round(calculate_bearing(latitude, longitude, s["lat"], s["lng"]), 1)
        row["direction"] = get_direction(row["bearing"])
        out.append(row)
    out.sort(key=lambda s: s["distance_km"])
    return {"stops": out, "count": len(out), "note": data["meta"]["note"]}
