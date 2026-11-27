# 전체 작업 과정 — Seoul Compass AI

> 작성일: 2026-11-27 · 브랜치: `work/gyuhyeon` · 원격보다 41개 커밋 앞 (푸시 없음)

---

## 1. 프로젝트 개요

서울 관광용 여행 가이드 웹앱. 자연어로 일정을 입력하면 출발지 주변 360도 분석 → 후보 장소 → 시간 제약 기반 경로 → 지도·일정표·시각화로 출력한다.

- 실행: `python -m uvicorn backend.main:app --host 127.0.0.1 --port 9200`
- 접속: `http://127.0.0.1:9200`
- 테스트: `python -m unittest discover -s tests` → **31건 통과**
- 지침: `AGENTS.md` (19.4 외부 API/라이브러리 승인, GitHub 푸시 금지)

---

## 2. 작업 타임라인

### Phase A. 기반 안정화 (초기 커밋 ~ 12a7d56)
| 커밋 | 내용 |
|---|---|
| `e783e54` | 카카오 SDK 로드 실패 시 SVG 지도 폴백 |
| `def176c` | `/api/kakao/check` 진단 엔드포인트 |
| `eea9546` | 실행 스크립트 `run.ps1`, `run.bat` |
| `d0aec3c` | CI/CD·데이터 정규화 파이프라인 |
| `3a51732` | 줌인/줌아웃/초기화/드래그 팬 |
| `0c32fd4` | viewBox 기반 줌아웃 레이아웃, 임의 반경 입력 |
| `ebe50b4` | 초기 로드 시 GPS 자동 적용 |
| `db3c249` | 가격 분포·평점 순위·혼잡 곡선·구간 시간 스택 |
| `4f84e97` | 라벨 배치 개선, 한강 좌표 경고 |
| `7fd008f` | 지도 클릭 출발지 변경을 명시적 모드로 제한 |
| `11ad6db` | 반경 입력 좌측↔지도 패널 양방향 동기화 |
| `12a7d56` | 밀집도 상위 1개 구역만 표시 → 전체 구역 표시 |

### Phase B. 경로·시간 엔진 정확도 (2aa8e25 ~ f5dba41)
| 커밋 | 내용 |
|---|---|
| `2aa8e25` | 지도 모드 전환 시 빈 화면, SVG 라벨 검은 박스 수정 |
| `e379d78` | 다크/라이트 테마별 SVG 색상 전달 |
| `8b5c346` | 고급 시각화 9종, 다중 플랜 검색, 카카오 지도 전환 안정화 |
| `5fc8813` | **일정 검증에 이동시간 반영**, 충돌 없는 경로 우선 반환 |
| `26a384f` | 경로 제공자 선택(OSRM/카카오/외부링크/추정), 시간예산 후보 필터 |
| `41822c9` | 활동 0개일 때 500 오류 방지 |
| `f5dba41` | 대안 경로 중 **빠른길(최단 시간)** 선택 |

### Phase C. 시각화·데이터 출력 고도화 (c5e90f8 ~ 4907288)
- 전체 플랜 장소 목록, 실시간 날씨(1분 갱신), 모든 경유지 시간 라벨
- 시뮬레이션이 **실제 도로 좌표를 따라 이동**, 경로 0개 시 자동 선택
- 이동수단별 색상(도보/버스/전철/택시/KTX), 혼잡도 선 굵기·점선 구분
- LLM 어댑터 + `/api/chat` (키 없으면 규칙 폴백), 설문·예산 제품가격
- 활동별 후보 장소 수동 선택(`/api/plans/candidates`)
- 파이프라인·데이터 출처 화면, 분석 결과 기반 정확한 챗봇 답변

### Phase D. 인터랙션·레이아웃 실험 (67aa714 ~ c421b08)
- 통합 인사이트 맵, 차트 카테고리 필터, 빈 경로 크래시 수정
- 3D 내비게이션(MapLibre + Canvas 폴백), 다중 수단 조합, 모바일 모듈 레이아웃
- 지도 위 실시간 마커·텍스트, 장소 클릭 시 상세 11필드 + 제품가격
- 스튜디오 레이아웃, 산키/원형타임라인/스트림 차트, 목록→팝업 교차필터
- **코크피트 디자인**(네이비·틸) 전면 교체, 전체화면 시각화 스튜디오, 몰입형 HUD

### Phase E. 서비스 기능 확장 (a8d9c62 ~ dadfa53)
- 날짜별 서울 행사 샘플 데이터 + 지도 마커 + 상세 팝업
- 플랜 워크플로 단계형 카드 UI, 역 geocoding(`/api/reverse-geocode`)
- 정렬 리스트 팝업(거리/점수/방향/이름), 컴패스 라벨 겹침 정리
- 내 위치 마커 드래그 이동, 저장 경로 실행 관리자, 안내 모드 3종
- 기분 설문·자유 입력 요청사항 → 경로 점수 반영, 시각화 챗봇
- 음성 명령, 접근성 모드, 경로 이탈 감지 팝업+TTS
- 무료 AI 미디어 API 5종 어댑터, 온보딩 인트로 + 서울 안내 모션
- 지도 AI 캐릭터, 업로드 사진 3D 틸트 아바타
- 버스정류장·지하철 출구, 화장실 편의시설 챗봇 응답
- 지도 내 대화창, 장소/경로 선택기, 실행 중 편집·재계산
- **네이버 스타일 3D 내비게이션 HUD** (다음 회전·제한속도·차로·잔여거리)

---

## 3. 현재 아키텍처

### 백엔드 (`backend/`)
| 모듈 | 역할 |
|---|---|
| `main.py` | FastAPI 엔드포인트 (아래 4장) |
| `optimizer.py` | Beam Search, 시간예산 반경, 기분/선호 점수 보정 |
| `schedule.py` | 이동시간 반영 일정 계산, 충돌·영업시간 경고 |
| `route_api.py` | 경로 제공자 추상화, 빠른길 선택, 실패 폴백 |
| `itinerary.py` | 도보·버스·전철·택시·KTX 최적 조합 |
| `density.py`, `scoring.py`, `direction.py` | 360도 분석·점수 |
| `events.py`, `transit.py`, `geocode.py` | 행사·교통·주소 조회 |
| `assistant.py` | 자연어 비서(샘플 데이터 + 선택적 웹 크롤링) |
| `budget.py`, `geocode.py`, `llm.py`, `media_api.py` | 예산·역 geocoding·LLM·미디어 API |
| `history.py`, `database.py` | 여행 기록/SQLite |

### 프론트 (`frontend/`)
- `js/app.js` — 컨트롤러(API 호출, 지도, 시뮬레이션, 챗봇, 설문, 접근성)
- `js/compass.js` — SVG 360도 지도, 마커·라벨·교통·행사
- `js/map.js` — 카카오맵 어댑터, GPS, 마커, 오버레이
- `js/map3d.js` — MapLibre 3D + Canvas 폴백
- `js/roadview.js` — 카카오 로드뷰
- `js/charts.js` — 32종 시각화
- `js/schedule.js`, `route.js`, `history.js`, `i18n.js`
- `css/style.css` — 코크피트·라이트·다크·접근성·모바일 스타일

### 데이터 (`data/`)
`sample_places.json`(28곳+제품가격), `sample_events.json`(12건), `sample_transit.json`(15곳), `sample_facilities.json`(화장실 10곳), `travel.db`, `.env`(키, Git 제외)

---

## 4. API 목록

| Method | Endpoint | 기능 |
|---|---|---|
| GET | `/api/health` | 상태 |
| POST | `/api/parse` | 자연어 구조화 |
| POST | `/api/places/search` | 반경·다중 조건 장소 검색 |
| POST | `/api/places/budget` | 예산 내 장소 구성 |
| POST | `/api/plans/candidates` | 활동별 후보 5곳 |
| POST | `/api/directions/analyze` | 8방향 점수 |
| POST | `/api/routes/recommend` | TOP3 경로(기분·예산·시간예산 반영) |
| POST | `/api/routes/options` | 구간별 수단 조합 |
| POST | `/api/routes/geometry` | 제공자별 실제 경로 좌표 |
| GET | `/api/routes/providers` | 제공자 목록 |
| POST | `/api/schedule/validate` | 충돌·영업시간 검증 |
| POST | `/api/report` | 기대치 리포트 |
| GET | `/api/weather` | 실시간 날씨 |
| GET | `/api/events`, `/api/transit` | 행사·대중교통 |
| GET | `/api/reverse-geocode` | 현재 좌표 장소명 |
| POST | `/api/assistant`, `/api/chat` | 자연어 비서 |
| GET/POST | `/api/media/providers`, `/api/media/image`, `/api/media/video` | 무료 AI 미디어 |
| GET | `/api/kakao/check` | 카카오 SDK 진단 |
| GET/POST/PATCH/DELETE | `/api/trips...` | 여행 기록 CRUD |

---

## 5. 화면 구조 & 모드

1. **표준 코크피트**: 3열(입력 레일 / 지도 / 인사이트)
2. **◫ 스튜디오**: 지도 확장 + 입력 플로팅
3. **◎ 몰입형 HUD**: 지도 전체화면 + 플로팅 패널
4. **⇄ 분할**: 지도 + 안내 패널 2분할
5. **📱 모바일**: 모듈 칩 토글, 지도 상단 고정
6. **▦ 시각화 스튜디오**: 차트 26개 전체화면 그리드, 카테고리 탭, 확대
7. **3D 내비게이션**: MapLibre 3D 건물·도로 + 회전/속도/차로 HUD
8. 첫 진입: AI 가이드 인트로 → 서울 안내 모션 → 기분 설문

---

## 6. 외부 연동 상태

| 서비스 | 상태 |
|---|---|
| Kakao JavaScript SDK | ✅ 정상 (32자, 도메인 등록 완료) |
| Kakao REST API 키 | ❌ 31자 형식 오류 → 401 `wrong appKey format` (교체 필요) |
| OSRM 공개 라우팅 | ✅ 실제 도로 좌표·빠른길 |
| OpenFreeMap / MapLibre | ✅ OSM 벡터 타일 3D 건물·도로 |
| Open-Meteo | ✅ 실시간 날씨 |
| Nominatim | ✅ 역 geocoding |
| Pollinations | ✅ 이미지 키 없이 URL 생성 / 영상은 키 가능 |
| Google AI / HF / Together / Fireworks | 키 설정 시 사용 (무료 티어) |
| 스마트서울맵·카카오모빌리티·LLM | 승인/키 대기 |

---

## 7. 알려진 제약
- 실제 사진 수준(Photorealistic) 3D는 Google 3D Tiles/카카오·네이버 API 키 필요. 현재는 OSM 기반 형상 3D
- 대중교통 길찾기는 샘플/추정 기반 (ODsay·카카오모빌리티 승인 전)
- AI 영상 생성 도구는 이 환경에 키가 없어 `Missing API key` → 인앱 모션 영상으로 대체
- 화장실·행사·교통 데이터는 샘플이며 실제와 다를 수 있음 (UI에 명시)
- 배포·모바일 실기기 테스트 미실시

---

## 8. 현재 상태
- 브랜치 `work/gyuhyeon`, 헤드 `dadfa53`, 작업 트리 clean
- 테스트 31건 통과, 브라우저 콘솔 오류 0건
- GitHub **푸시 없음** (로컬 전용 지시 준수)
- 서버: `http://127.0.0.1:9200` (독립 프로세스로 실행 중)

---

## 9. 다음 단계(승인 시)
1. 카카오 REST API 키 교체 후 Local 검색·길찾기 재검증
2. 스마트서울맵 / 카카오모빌리티 / ODsay 승인 연동
3. LLM API 키 연결 및 그라운딩 가드 강화
4. 모바일 실기기 테스트·보안 점검·배포(AGENTS.md Phase 6)
5. GitHub 푸시 여부 결정
