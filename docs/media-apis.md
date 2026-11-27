# 무료 AI 이미지·영상 생성 API 구성

## 제공자 현황 (2026-11 기준)

| 제공자 | 이미지 | 영상 | 인증 | 무료 방식 |
|---|---|---|---|---|
| Pollinations | `gen.pollinations.ai/image/{prompt}` | `gen.pollinations.ai/video/{prompt}` | 이미지 **키 불필요**, 영상은 선택적 `sk_` 키 | 이미지 URL 즉시 생성, 영상은 무료 티어/Pollen 크레딧 |
| Google AI Studio | Imagen 3 | Veo | `GOOGLE_AI_API_KEY` | 구글 계정 무료 티어, 일일 호출 한도 |
| Hugging Face | FLUX.1-schnell 등 | Wan / CogVideo 등 | `HF_TOKEN` | 무료 Inference API 한도 |
| Together AI | FLUX schnell | - | `TOGETHER_API_KEY` | 가입 무료 크레딧 |
| Fireworks AI | FLUX | - | `FIREWORKS_API_KEY` | 가입 무료 크레딧 |

> 영상 생성은 무료 티어라도 대기 시간이 길고 크레딧이 소모될 수 있습니다. 생성 전 제공자 이용약관을 확인하세요.

## API 엔드포인트

- `GET /api/media/providers` — 제공자 목록과 키 보유 상태
- `POST /api/media/image` — `{prompt, provider, width, height}`
- `POST /api/media/video` — `{prompt, provider, duration, aspect}`

키가 없는 제공자를 선택하면 오류와 함께 `fallback: pollinations`를 반환합니다.

## 화면
`설정 → 무료 AI 미디어 생성`에서 제공자를 선택하고 프롬프트를 입력해 이미지/영상을 생성합니다.
Pollinations 이미지는 키 없이 바로 URL이 생성됩니다.
