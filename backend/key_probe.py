"""API 키 진단: 한 개의 키를 여러 후보 서비스에 시험 호출해 등록 여부를 확인한다.

입력한 키는 요청 처리에만 사용하며 저장하거나 로그에 남기지 않는다.
"""
import json
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from typing import Dict, List

from .config import (EMERGENCY_MEDICAL_API_KEY, KAKAO_REST_API_KEY,
                     SEOUL_BUS_API_KEY, SEOUL_OPEN_API_KEY)

TARGETS = [
    {"id": "kakao_rest", "label": "Kakao Local REST (장소검색·길찾기)"},
    {"id": "seoul_open", "label": "서울 열린데이터광장 (문화행사 등)"},
    {"id": "seoul_bus", "label": "서울 버스정보시스템 (정류소·노선)"},
    {"id": "emergency", "label": "국립중앙의료원 (응급의료기관)"},
]


def mask(key: str) -> str:
    k = str(key or "")
    if len(k) <= 8:
        return f"{k[:2]}…(len={len(k)})"
    return f"{k[:4]}…{k[-4:]} (len={len(k)})"


def _fetch(url: str, headers: Dict | None = None, timeout: int = 8):
    req = urllib.request.Request(url, headers=headers or {"User-Agent": "SeoulCompassAI/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return res.status, res.read(20000)


def _probe_kakao(key: str) -> Dict:
    url = "https://dapi.kakao.com/v2/local/search/keyword.json?query=%EC%84%9C%EC%9A%B8%EC%97%AD&size=1"
    try:
        status, raw = _fetch(url, {"Authorization": f"KakaoAK {key}",
                                   "User-Agent": "SeoulCompassAI/1.0"})
        d = json.loads(raw)
        docs = d.get("documents", [])
        return {"ok": True, "status": status, "detail": f"장소검색 {d.get('meta', {}).get('total_count', 0)}건",
                "sample": docs[0].get("place_name") if docs else ""}
    except urllib.error.HTTPError as e:
        body = e.read(300).decode("utf-8", "ignore")
        return {"ok": False, "status": e.code, "detail": body[:160]}
    except Exception as e:
        return {"ok": False, "status": None, "detail": str(e)[:160]}


def _probe_seoul_open(key: str) -> Dict:
    url = f"http://openapi.seoul.go.kr:8088/{urllib.parse.quote(key, safe='')}/json/culturalEventInfo/1/3/"
    try:
        status, raw = _fetch(url)
        try:
            d = json.loads(raw)
        except Exception:
            return {"ok": False, "status": status,
                    "detail": raw.decode("utf-8", "ignore")[:160]}
        if "RESULT" in d:
            return {"ok": False, "status": status, "detail": str(d["RESULT"])[:160]}
        body = next((v for k, v in d.items() if isinstance(v, dict)), {})
        rows = body.get("row", [])
        name = rows[0].get("EVENTNAME") if rows and isinstance(rows[0], dict) else ""
        return {"ok": True, "status": status,
                "detail": f"문화행사 총 {body.get('list_total_count', '?')}건", "sample": name or ""}
    except urllib.error.HTTPError as e:
        return {"ok": False, "status": e.code, "detail": e.read(200).decode("utf-8", "ignore")[:160]}
    except Exception as e:
        return {"ok": False, "status": None, "detail": str(e)[:160]}


def _probe_seoul_bus(key: str) -> Dict:
    q = urllib.parse.urlencode({"serviceKey": key, "tmX": 126.978, "tmY": 37.5665, "radius": 1000})
    url = f"http://ws.bus.go.kr/api/rest/stationinfo/getStationByPos?{q}"
    try:
        status, raw = _fetch(url)
        d = json.loads(raw)
        if d.get("error") or d.get("message"):
            return {"ok": False, "status": status, "detail": str(d)[:160]}
        items = (((d.get("ServiceResult") or {}).get("MsgBody") or {}).get("itemList")) or []
        if isinstance(items, dict):
            items = [items]
        return {"ok": True, "status": status, "detail": f"근접 정류소 {len(items)}건",
                "sample": items[0].get("stationNm", "") if items else ""}
    except urllib.error.HTTPError as e:
        body = e.read(300).decode("utf-8", "ignore")
        return {"ok": False, "status": e.code, "detail": body[:160]}
    except Exception as e:
        return {"ok": False, "status": None, "detail": str(e)[:160]}


def _probe_emergency(key: str) -> Dict:
    q = urllib.parse.urlencode({"serviceKey": key, "WGS84_LON": 126.978,
                                "WGS84_LAT": 37.5665, "pageNo": 1, "numOfRows": 3})
    url = f"https://apis.data.go.kr/B552657/ErmctInfoInqireService/getEgytLcinfoInqire?{q}"
    try:
        status, raw = _fetch(url)
        root = ET.fromstring(raw)
        err = root.findtext(".//errMsg") or ""
        if err:
            return {"ok": False, "status": status, "detail": err[:160]}
        items = root.findall(".//item")
        name = items[0].findtext("dutyName") if items else ""
        return {"ok": True, "status": status, "detail": f"응급의료기관 {len(items)}건",
                "sample": name or ""}
    except urllib.error.HTTPError as e:
        body = e.read(300).decode("utf-8", "ignore")
        err = ""
        try:
            err = ET.fromstring(body).findtext(".//errMsg") or ""
        except Exception:
            pass
        return {"ok": False, "status": e.code, "detail": (err or body)[:160]}
    except Exception as e:
        return {"ok": False, "status": None, "detail": str(e)[:160]}


PROBES = {"kakao_rest": _probe_kakao, "seoul_open": _probe_seoul_open,
          "seoul_bus": _probe_seoul_bus, "emergency": _probe_emergency}


def probe(key: str | None, check_configured: bool = False) -> Dict:
    """단일 키를 모든 후보에 시험하거나, 설정된 키들을 각각 진단한다."""
    results: List[Dict] = []
    if key and key.strip():
        k = key.strip()
        for target in TARGETS:
            r = PROBES[target["id"]](k)
            r.update({"id": target["id"], "label": target["label"]})
            results.append(r)
        return {"mode": "single", "key": mask(k), "results": results,
                "conclusion": _conclusion(results)}
    if check_configured:
        configured = {"kakao_rest": KAKAO_REST_API_KEY, "seoul_open": SEOUL_OPEN_API_KEY,
                      "seoul_bus": SEOUL_BUS_API_KEY, "emergency": EMERGENCY_MEDICAL_API_KEY}
        for target in TARGETS:
            k = configured.get(target["id"], "")
            if not k:
                r = {"ok": False, "status": None, "detail": "키가 설정되지 않았습니다."}
            else:
                r = PROBES[target["id"]](k)
            r.update({"id": target["id"], "label": target["label"], "key": mask(k)})
            results.append(r)
        return {"mode": "configured", "results": results, "conclusion": _conclusion(results)}
    return {"mode": "none", "results": [], "conclusion": "키를 입력하거나 설정된 키 검사를 요청하세요."}


def _conclusion(results: List[Dict]) -> str:
    ok = [r["label"] for r in results if r.get("ok")]
    if ok:
        return "등록 확인: " + ", ".join(ok)
    return "어떤 서비스에도 등록되지 않았거나 키 형식/권한이 올바르지 않습니다."
