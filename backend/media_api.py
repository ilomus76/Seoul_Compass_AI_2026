"""무료/프리티어 AI 이미지·영상 생성 어댑터.

- pollinations : 이미지 키 없이 URL 생성, 영상은 선택적 키
- google       : Google AI Studio (Imagen / Veo) — API 키 필요
- huggingface  : HF Inference API (FLUX / Wan 등) — 토큰 필요
- together     : Together AI (FLUX schnell 등) — API 키 필요
- fireworks    : Fireworks AI (FLUX 등) — API 키 필요

키가 없으면 해당 제공자를 사용할 수 없음을 명시하고, pollinations 이미지로 폴백한다.
"""
import json
import urllib.parse
import urllib.request
from typing import Dict, Optional

from .config import (FIREWORKS_API_KEY, GOOGLE_AI_API_KEY, HF_TOKEN,
                     POLLINATIONS_API_KEY, TOGETHER_API_KEY)

PROVIDERS = [
    {"id": "pollinations", "label": "Pollinations (키 없이 이미지)", "kind": "image+video",
     "key": "POLLINATIONS_API_KEY", "free": "이미지 키 불필요 / 영상은 무료 티어 키"},
    {"id": "google", "label": "Google AI Studio (Imagen·Veo)", "kind": "image+video",
     "key": "GOOGLE_AI_API_KEY", "free": "구글 계정 무료 티어 (일일 한도)"},
    {"id": "huggingface", "label": "Hugging Face Inference", "kind": "image+video",
     "key": "HF_TOKEN", "free": "무료 Inference API 한도"},
    {"id": "together", "label": "Together AI (FLUX)", "kind": "image",
     "key": "TOGETHER_API_KEY", "free": "가입 시 무료 크레딧"},
    {"id": "fireworks", "label": "Fireworks AI (FLUX)", "kind": "image",
     "key": "FIREWORKS_API_KEY", "free": "가입 시 무료 크레딧"},
]


def status() -> Dict:
    keys = {"pollinations": POLLINATIONS_API_KEY, "google": GOOGLE_AI_API_KEY,
            "huggingface": HF_TOKEN, "together": TOGETHER_API_KEY,
            "fireworks": FIREWORKS_API_KEY}
    return {"providers": PROVIDERS,
            "available": {p["id"]: bool(keys[p["id"]]) for p in PROVIDERS},
            "keyless_image": "pollinations"}


def _key(name: str) -> str:
    return {"pollinations": POLLINATIONS_API_KEY, "google": GOOGLE_AI_API_KEY,
            "huggingface": HF_TOKEN, "together": TOGETHER_API_KEY,
            "fireworks": FIREWORKS_API_KEY}.get(name, "")


def _get(url: str, headers: Optional[Dict] = None, timeout: int = 30) -> bytes:
    req = urllib.request.Request(url, headers=headers or {"User-Agent": "SeoulCompassAI/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return res.read()


def image_url(prompt: str, provider: str = "pollinations",
              width: int = 768, height: int = 768) -> Dict:
    """이미지 생성. pollinations는 키 없이 URL만 반환한다."""
    if provider == "pollinations":
        q = urllib.parse.urlencode({"model": "black-forest-labs/flux.1-schnell",
                                    "width": width, "height": height,
                                    "seed": -1, "nologo": "true"})
        return {"provider": "pollinations",
                "url": f"https://gen.pollinations.ai/image/{urllib.parse.quote(prompt)}?{q}",
                "keyless": True, "note": "키 없이 호출 가능한 이미지 URL입니다."}
    if provider == "google":
        if not GOOGLE_AI_API_KEY:
            return {"error": "GOOGLE_AI_API_KEY가 없습니다.", "fallback": "pollinations"}
        # Google AI Studio Imagen (predict)
        url = ("https://generativelanguage.googleapis.com/v1beta/models/"
               f"imagen-3.0-generate-002:predict?key={GOOGLE_AI_API_KEY}")
        body = json.dumps({"instances": [{"prompt": prompt}],
                           "parameters": {"sampleCount": 1}}).encode()
        req = urllib.request.Request(url, data=body,
                                     headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=60) as res:
                data = json.load(res)
            b64 = data["predictions"][0].get("bytesBase64Encoded")
            return {"provider": "google", "base64": b64, "mime": "image/png"}
        except Exception as exc:
            return {"error": str(exc)[:160], "fallback": "pollinations"}
    if provider == "huggingface":
        if not HF_TOKEN:
            return {"error": "HF_TOKEN이 없습니다.", "fallback": "pollinations"}
        url = "https://api-inference.huggingface.co/models/black-forest-labs/FLUX.1-schnell"
        try:
            raw = _get(url, {"Authorization": f"Bearer {HF_TOKEN}"}, timeout=60)
            import base64
            return {"provider": "huggingface",
                    "base64": base64.b64encode(raw).decode(), "mime": "image/jpeg"}
        except Exception as exc:
            return {"error": str(exc)[:160], "fallback": "pollinations"}
    if provider in ("together", "fireworks"):
        key = _key(provider)
        if not key:
            return {"error": f"{provider.upper()}_API_KEY가 없습니다.", "fallback": "pollinations"}
        url = ("https://api.together.xyz/v1/images/generations" if provider == "together"
               else "https://api.fireworks.ai/inference/v1/image_generations/"
                    "accounts/fireworks/models/flux-1-dev")
        model = "black-forest-labs/FLUX.1-schnell" if provider == "together" else None
        payload = {"prompt": prompt, "model": model, "width": width, "height": height,
                   "response_format": "url"} if model else {"prompt": prompt}
        req = urllib.request.Request(url, data=json.dumps(payload).encode(),
                                     headers={"Authorization": f"Bearer {key}",
                                              "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=60) as res:
                data = json.load(res)
            return {"provider": provider,
                    "url": (data.get("data") or [{}])[0].get("url") or data.get("uri")}
        except Exception as exc:
            return {"error": str(exc)[:160], "fallback": "pollinations"}
    return {"error": f"알 수 없는 제공자: {provider}", "fallback": "pollinations"}


def video_url(prompt: str, provider: str = "pollinations",
              duration: int = 6, aspect: str = "16:9") -> Dict:
    """영상 생성 URL. Pollinations는 유료 키가 필요할 수 있다."""
    if provider == "pollinations":
        q = urllib.parse.urlencode({"model": "google/veo-3.1-fast", "duration": duration,
                                    "aspectRatio": aspect})
        headers = {"User-Agent": "SeoulCompassAI/1.0"}
        if POLLINATIONS_API_KEY:
            headers["Authorization"] = f"Bearer {POLLINATIONS_API_KEY}"
        return {"provider": "pollinations",
                "url": f"https://gen.pollinations.ai/video/{urllib.parse.quote(prompt)}?{q}",
                "requires_key": not bool(POLLINATIONS_API_KEY),
                "note": "영상 생성은 무료 티어 키(또는 Pollen 크레딧)가 필요할 수 있습니다."}
    if provider == "google":
        if not GOOGLE_AI_API_KEY:
            return {"error": "GOOGLE_AI_API_KEY가 없습니다.", "fallback": "pollinations"}
        return {"provider": "google", "error": "Veo는 비동기 작업입니다. 콘솔에서 작업 ID를 확인하세요.",
                "endpoint": "https://generativelanguage.googleapis.com/v1beta/models/veo-2.0-generate-001"}
    if provider == "huggingface":
        if not HF_TOKEN:
            return {"error": "HF_TOKEN이 없습니다.", "fallback": "pollinations"}
        return {"provider": "huggingface",
                "url": "https://api-inference.huggingface.co/models/Wan-AI/Wan2.1-T2V-1.3B",
                "note": "HF Inference API로 프롬프트를 전달하세요."}
    return {"error": f"{provider} 영상은 지원하지 않습니다.", "fallback": "pollinations"}
