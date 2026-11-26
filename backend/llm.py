"""LLM 어댑터 (AGENTS.md 13.7).

LLM은 자연어 설명·다국어 번역에만 쓰고, 거리·시간·점수 계산은 Python이 담당한다.
키가 없거나 호출이 실패하면 프론트의 규칙 기반 응답으로 폴백한다.
"""
import json
import os
import urllib.request

from .config import LLM_API_KEY

BASE_URL = os.getenv("LLM_BASE_URL", "https://api.openai.com/v1")
MODEL = os.getenv("LLM_MODEL", "gpt-4o-mini")

SYSTEM = ("너는 서울 관광 가이드다. 주어진 여행 플랜과 장소 데이터만 근거로 답하고, "
          "존재하지 않는 장소를 만들지 않는다. 거리·시간·비용 수치는 임의로 바꾸지 말고 "
          "확인 필요로 표시한다. 답변은 한국어 기본, 질문 언어를 따라가며 3문장 이내로 한다.")


def reply(question: str, context: dict | None = None) -> dict:
    """LLM 응답을 반환한다. 실패 시 text=None으로 폴백 신호를 준다."""
    if not LLM_API_KEY or not question:
        return {"text": None, "source": "fallback", "reason": "LLM_API_KEY가 없습니다."}
    user_text = question
    if context:
        user_text += "\n\n[플랜 컨텍스트]\n" + json.dumps(context, ensure_ascii=False)[:1500]
    body = json.dumps({
        "model": MODEL,
        "messages": [{"role": "system", "content": SYSTEM},
                     {"role": "user", "content": user_text}],
        "max_tokens": 400,
        "temperature": 0.3,
    }).encode("utf-8")
    req = urllib.request.Request(
        BASE_URL.rstrip("/") + "/chat/completions", data=body,
        headers={"Authorization": f"Bearer {LLM_API_KEY}",
                 "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=12) as res:
            payload = json.load(res)
        return {"text": payload["choices"][0]["message"]["content"].strip(),
                "source": "llm", "model": MODEL}
    except Exception as exc:
        return {"text": None, "source": "fallback", "reason": str(exc)[:120]}
