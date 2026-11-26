# API 명세

서버: `http://127.0.0.1:9200` · Swagger UI: `/docs`

| Method | Endpoint | 기능 |
|---|---|---|
| GET | `/api/health` | 상태 확인 |
| POST | `/api/parse` | 자연어 → 활동/시간 JSON |
| POST | `/api/places/search` | 반경 내 장소 검색 |
| POST | `/api/places/budget` | 예산 내 장소 구성 |
| POST | `/api/plans/candidates` | 활동별 후보 장소(최대 5개, 수동 선택용) |
| POST | `/api/directions/analyze` | 8방향 점수 분석 |
| POST | `/api/routes/recommend` | 경로 TOP3 (시간 예산 기반 후보 필터 적용) |
| POST | `/api/routes/geometry` | 구간별 실제 경로 좌표·이동수단·혼잡도 (제공자 선택) |
| GET | `/api/routes/providers` | 선택 가능한 경로 제공자 목록 |
| POST | `/api/schedule/validate` | 일정 충돌 검사 |
| POST | `/api/report` | 기대치 리포트 |
| POST | `/api/trips` | 일정 저장 |
| GET | `/api/trips` | 일정 목록 |
| GET | `/api/trips/{id}` | 상세 조회 |
| PATCH | `/api/trips/{id}` | 수정 |
| DELETE | `/api/trips/{id}` | 삭제 |
| POST | `/api/trips/{id}/visits` | 방문 기록 저장 |
| GET | `/api/trips/{id}/visits` | 방문 기록 조회 |

## 경로 제공자 (`POST /api/routes/geometry`)

```json
{
  "points": [{"lat": 37.4783, "lng": 126.9514}, {"lat": 37.5665, "lng": 126.9780}],
  "mode": "walking",
  "provider": "osrm",
  "modes": ["bus"],
  "crowds": [55]
}
```

- `provider`: `auto` · `osrm` · `kakao` · `external` · `estimate`
- 응답: `segments[].path`( lat/lng 좌표 ), `mode`, `crowd`, `distance_km`, `duration_min`, `verified`
- 대안 경로 중 **소요시간이 가장 짧은 빠른길**을 선택하며, 실패 시 추정 경로로 폴백하고 `fallback_reason`을 반환
- `kakao` 제공자는 `KAKAO_REST_API_KEY` 및 카카오모빌리티 길찾기 API 승인이 필요

요청/응답 스키마는 `backend/schemas.py`에 정의되어 있습니다.
실제 경로 API 미연동 상태에서는 이동시간이 추정치임을 응답에 명시합니다.
