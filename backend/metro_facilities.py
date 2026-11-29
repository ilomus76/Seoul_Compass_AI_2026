"""서울교통공사 편의시설·빠른하차 API 어댑터.

키가 없으면 빈 목록과 사유를 반환한다. 목업 데이터로 대체하지 않는다.
"""
import json
import urllib.parse
import urllib.request
from typing import Dict, List

from .config import (SEOUL_METRO_FACILITY_KEY, SEOUL_METRO_FACILITY_PATH,
                     SEOUL_METRO_FASTEXIT_KEY, SEOUL_METRO_FASTEXIT_PATH)

FACILITY_BASE = "https://apis.data.go.kr/B553766/facility"
FASTEXIT_BASE = "https://apis.data.go.kr/B553766/inout"
# 실제 Swagger 경로 (data.go.kr 15143841 / 15143840)
FACILITY_PATHS = ["getFcElvtr", "getFcRstrm", "getFcEsctr", "getFcAtm",
                  "getFcNrsrm", "getFcCultr", "getFcLckr"]
FACILITY_LABELS = {"getFcElvtr": "엘리베이터", "getFcRstrm": "화장실",
                   "getFcEsctr": "에스컬레이터", "getFcAtm": "ATM",
                   "getFcNrsrm": "수유실", "getFcCultr": "문화시설", "getFcLckr": "물품보관함"}
FASTEXIT_PATH = "getFstExit"
_last_error = ""


def status() -> Dict:
    return {"facility_key_configured": bool(SEOUL_METRO_FACILITY_KEY),
            "fastexit_key_configured": bool(SEOUL_METRO_FASTEXIT_KEY),
            "error": _last_error, "sample_data_used": False,
            "source": "서울교통공사 편의시설위치정보 / 빠른하차정보"}


def _call(base: str, path: str, key: str, station: str) -> Dict:
    global _last_error
    if not key:
        _last_error = "API 키가 설정되지 않았습니다."
        return {"ok": False, "error": _last_error, "rows": []}
    # API의 역명은 '강남'처럼 '역'을 뺀 형태로 저장된 경우가 많다.
    query_name = station[:-1] if station.endswith("역") and len(station) > 1 else station
    params = urllib.parse.urlencode({"serviceKey": key, "dataType": "JSON",
                                     "pageNo": 1, "numOfRows": 50, "stnNm": query_name})
    url = f"{base}/{path}?{params}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "SeoulCompassAI/1.0"})
        with urllib.request.urlopen(req, timeout=10) as res:
            d = json.load(res)
        _last_error = ""
        body = ((d.get("response") or {}).get("body") or {})
        rows = body.get("items", [])
        if isinstance(rows, dict):
            rows = rows.get("item", rows)
        if isinstance(rows, dict):
            rows = [rows]
        return {"ok": True, "rows": rows if isinstance(rows, list) else [],
                "total": body.get("totalCount", len(rows))}
    except Exception as exc:
        _last_error = str(exc)[:200]
        return {"ok": False, "error": _last_error, "rows": []}


def facilities(station: str) -> Dict:
    paths = [SEOUL_METRO_FACILITY_PATH] if SEOUL_METRO_FACILITY_PATH not in ("", "getFacilityInfo") else FACILITY_PATHS
    rows, errors, ok_any = [], [], False
    for path in paths:
        r = _call(FACILITY_BASE, path, SEOUL_METRO_FACILITY_KEY, station)
        ok_any = ok_any or r["ok"]
        if not r["ok"]:
            errors.append(f"{path}: {r.get('error')}")
            continue
        for row in r["rows"]:
            if isinstance(row, dict):
                row = {**row, "_facility_type": FACILITY_LABELS.get(path, path)}
            rows.append(row)
    return {"station": station, "facilities": rows, "count": len(rows),
            "status": status(), "ok": ok_any,
            "note": ("; ".join(errors[:3]) if errors and not rows else
                     "실제 편의시설 위치 정보입니다.")}


def fastexit(station: str) -> Dict:
    path = SEOUL_METRO_FASTEXIT_PATH or FASTEXIT_PATH
    r = _call(FASTEXIT_BASE, path, SEOUL_METRO_FASTEXIT_KEY, station)
    return {"station": station, "exits": r["rows"], "count": len(r["rows"]),
            "status": status(), "ok": r["ok"],
            "note": r.get("error") or "실제 빠른하차 정보입니다."}
