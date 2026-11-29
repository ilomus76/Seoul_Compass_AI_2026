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
FASTEXIT_BASE = "https://apis.data.go.kr/B553766/fastExit"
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
    params = urllib.parse.urlencode({"serviceKey": key, "dataType": "JSON",
                                     "pageNo": 1, "numOfRows": 50, "stnNm": station})
    url = f"{base}/{path}?{params}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "SeoulCompassAI/1.0"})
        with urllib.request.urlopen(req, timeout=10) as res:
            d = json.load(res)
        _last_error = ""
        body = ((d.get("response") or {}).get("body") or {})
        rows = body.get("items", [])
        if isinstance(rows, dict):
            rows = list(rows.values())
        return {"ok": True, "rows": rows if isinstance(rows, list) else [],
                "total": body.get("totalCount", len(rows))}
    except Exception as exc:
        _last_error = str(exc)[:200]
        return {"ok": False, "error": _last_error, "rows": []}


def facilities(station: str) -> Dict:
    r = _call(FACILITY_BASE, SEOUL_METRO_FACILITY_PATH, SEOUL_METRO_FACILITY_KEY, station)
    return {"station": station, "facilities": r["rows"], "count": len(r["rows"]),
            "status": status(), "ok": r["ok"],
            "note": r.get("error") or "실제 편의시설 위치 정보입니다."}


def fastexit(station: str) -> Dict:
    r = _call(FASTEXIT_BASE, SEOUL_METRO_FASTEXIT_PATH, SEOUL_METRO_FASTEXIT_KEY, station)
    return {"station": station, "exits": r["rows"], "count": len(r["rows"]),
            "status": status(), "ok": r["ok"],
            "note": r.get("error") or "실제 빠른하차 정보입니다."}
