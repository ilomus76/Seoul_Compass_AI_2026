# 개발 진행 상황

## 2026-11-25
- AGENTS.md v1.0 확인 및 로컬 동기화
- Phase 1~5 구현 완료 (백엔드 FastAPI, 360도 분석, 경로 최적화, 리포트, SQLite 기록)
- 프론트엔드 6개 모듈 추가 (입력/지도/일정/경로/기록/컨트롤러)
- 기존 정적 데모(`index.html`, `assets/`, `server.py`)는 삭제하지 않고 유지
- 자동 테스트 14건 통과, API 및 브라우저 UI 검증 완료
- 고급 시각화 디자인 적용: 8색 부채꼴 컴패스, KPI 스파크라인, 도넛/막대/히트맵, 색상별 경로 카드
- 미검증: 외부 API 연동, 다중 사용자 동기화, 클라우드 배포

## GyuHyeon.md 요구사항 반영 (로컬 전용)
- 2~7, 10, 12~16 구현: 구조화 결과, 밀집도, 날씨 안내, 이동수단 정렬, 시간 알람, 안전 지침·위험구역, 챗봇, TOP3 경로 레이어 + 3D 시뮬레이션
- 신규 API: /api/weather, /api/density/analyze, /api/routes/options, /api/safety/guide, /api/safety/help, /api/safety/riskzones, /api/config
- 다국어 전체 텍스트 전환(KO/EN/JA/ZH) 및 자산 캐시 버전 적용
- 19개 테스트 통과, 브라우저 콘솔 오류 없음

## 2026-11-26 (로컬 전용)
- 실제 경로 제공자 선택 구조 추가: 자동/OSRM/카카오모빌리티/외부지도링크/직선추정
  - 신규 `backend/route_api.py`, `POST /api/routes/geometry`, `GET /api/routes/providers`
  - OSRM 공개 서버로 검증된 도로 좌표(285점) 조회 성공, 실패 시 추정 경로 폴백
  - 대안 경로 중 소요시간이 가장 짧은 **빠른길** 기준으로 선택, 카카오는 `priority=TIME` 적용
  - SVG·카카오맵 모두 실제 도로 폴라인 표시, 추정 구간은 점선으로 구분
  - 카카오 REST 키 형식 오류(31자, 따옴표 누락)로 카카오 경로는 401 → 자동 폴백
- AGENTS.md 8.2/8.3 반영: 일정 검증에 이동시간 반영, 시간 예산 내 도달 가능 거리로 후보 필터링
  - `reachable_km_for_activity()` 추가, 장소 상세에 "시간 내 도달" 표시
  - 테스트 25건 통과 (`tests/test_route_api.py` 추가)

## 다음 단계
- 사용자 승인 후 Phase 6(배포/보안 점검) 진행
- 카카오 REST 키 재발급 및 모빌리티 API 승인 시 카카오 제공자 재검증
