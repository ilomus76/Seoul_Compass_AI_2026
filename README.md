# Seoul_Compass_AI_2026

이곳은 서울 관광을 위한 여행 가이드 개발을 위한 사이트입니다.

**Seoul Compass AI(서울 컴파스 AI)** — 출발지 주변 360도를 스캔해 관심 장소를 찾고, 사용자의 방문 순서·고정 약속시간·이동시간·비용을 고려해 실제 방문 가능한 여행 코스를 추천합니다. 최상위 개발 지침은 [`AGENTS.md`](AGENTS.md)입니다.

> ⚠️ 샘플 데이터와 시각화 지표는 **데모용 예시**입니다. 실제 운영 정보는 공식 출처에서 확인하세요.

## 실행 방법

```powershell
# 의존성 설치 (이미 설치되어 있으면 생략)
pip install -r requirements.txt

# 서버 실행 (전용 포트 9200)
python -m uvicorn backend.main:app --host 127.0.0.1 --port 9200
# → http://127.0.0.1:9200  (Swagger UI: /docs)
```

### 카카오맵 연동

카카오디벨로퍼스 앱에서 카카오맵 API를 활성화하고 JavaScript SDK 도메인에 `http://127.0.0.1:9200`을 등록합니다. [카카오맵 설정 안내](https://developers.kakao.com/docs/ko/kakaomap/common)

서버를 시작하는 PowerShell에서 다음 환경변수를 설정한 뒤 서버를 실행합니다.

```powershell
$env:KAKAO_JAVASCRIPT_KEY = "<JavaScript 키>"
$env:KAKAO_REST_API_KEY = "<REST API 키>"
```

JavaScript 키는 카카오맵 표시용이며 REST 키는 서버의 장소 검색과 도보·대중교통 경로 조회용입니다. JavaScript 키가 없으면 360도 방향 도표를, REST 키가 없으면 데모 장소 데이터와 직선 점선 경로를 표시합니다.

실제 키는 Git에서 제외되는 `.env`나 `.env.local`에 보관할 수 있습니다. 서버는 이 파일을 자동으로 읽지 않으므로, 실행할 때 값을 환경변수에 주입해야 합니다. Git이 추적하는 `.env.example`의 키 항목은 비워 둡니다. `git ls-files -- .env .env.local`에서 출력이 없으면 두 파일은 현재 Git 추적 대상에 없습니다.

테스트:

```powershell
python -m unittest discover -s tests
```

## 주요 기능

- **자연어 일정 입력** — "오후2시부터 4시까지 쇼핑", "9시 관악산 등산, 14시 신림역 약속, 18시 볼링" 등을 활동/시간 JSON으로 구조화 (키 없이 동작하는 규칙 기반 파서)
- **360도 방향 분석** — 질문에서 지정한 기준점과 반경을 적용하고, 카카오맵에 영문 8방위·빨간색 반경 원·장소 후보·이동선을 표시. [지도 요구사항과 검증 시나리오](docs/map-routing.md)
- **시간 제약 검증** — 고정 약속 시간 유지, 도착·시작·종료 시간 계산, 충돌 정보 제공
- **경로 추천 TOP 3** — 활동별 최대 5개 후보, Beam Search, 경로 점수 `R = 0.35U + 0.25T + 0.20C + 0.20Q`
- **AI 기대치 리포트** — 추천 이유, 예상 시간/비용, 신뢰도, 주의사항, 대체 장소
- **여행 기록** — SQLite에 일정/방문 기록 저장, 조회, 수정, 삭제, 이전 일정 재사용
- **반응형 UI** — 모바일 우선 설계, PC/스마트폰 모두 지원

## 폴더 구조

```
Seoul_Compass_AI_2026/
├── AGENTS.md, README.md, requirements.txt, .env.example, .gitignore
├── frontend/        index.html, css/, js/(app·map·compass·schedule·route·history)
├── backend/         main.py, config.py, schemas.py, places.py, direction.py,
│                    scoring.py, optimizer.py, schedule.py, ai_parser.py,
│                    report.py, database.py, history.py
├── data/            sample_places.json (예시 장소 24곳), travel.db(실행 시 생성)
├── tests/           unittest 14건
├── docs/            architecture, algorithm, api, database, development_plan,
│                    test_plan, progress, SBOM
└── (기존 데모)       index.html, assets/, server.py — 삭제하지 않고 유지
```

기존 정적 데모(`index.html`, `assets/`)는 그대로 두어 이전 화면도 확인할 수 있습니다. 새 서비스는 `frontend/`와 FastAPI 백엔드로 동작합니다.

## API

| Method | Endpoint | 기능 |
|---|---|---|
| GET | `/api/health` | 상태 확인 |
| POST | `/api/parse` | 자연어 분석 |
| POST | `/api/places/search` | 주변 장소 검색 |
| POST | `/api/directions/analyze` | 8방향 점수 |
| POST | `/api/routes/recommend` | 추천 경로 TOP3 |
| POST | `/api/schedule/validate` | 일정 충돌 검사 |
| POST | `/api/report` | 기대치 리포트 |
| POST/GET/PATCH/DELETE | `/api/trips...` | 일정 저장·조회·수정·삭제 |
| POST/GET | `/api/trips/{id}/visits` | 방문 기록 |

자세한 내용은 [`docs/api.md`](docs/api.md) 참고.

## Git 작업 흐름 (GitHub 메인 / 컴퓨터 백업)

```powershell
git pull origin main
git add .
git commit -m "작업 내용"
# GitHub Push는 AGENTS.md 19.4에 따라 사용자 승인 후 진행
git push origin main
```

- 원본(메인): `https://github.com/ilomus76/Seoul_Compass_AI_2026`
- 로컬 백업: `%USERPROFILE%\OneDrive\문서\기본 프로젝트\Seoul_Compass_AI_2026`
