"""V-World WebGL 3D 뷰어 어댑터 (실내공간정보 레이어).

키가 없으면 실행 URL을 제공하지 않고 상태만 반환한다.
"""
from typing import Dict

from .config import VWORLD_API_KEY

PORTAL = "https://www.vworld.kr/"
DOC = "https://www.vworld.kr/dvvwa.do"


def status() -> Dict:
    configured = bool(VWORLD_API_KEY)
    return {"configured": configured,
            "script_url": (f"https://map.vworld.kr/js/vworldMapInit.js.do"
                           f"?version=3.0&apiKey={VWORLD_API_KEY}") if configured else "",
            "portal": PORTAL, "doc": DOC,
            "note": ("V-World WebGL 3.0 뷰어를 사용합니다. 실내공간정보 레이어 가시성은 "
                     "엔진 콜백 안에서 getLayerElement로 제어합니다."),
            "sample_data_used": False}
