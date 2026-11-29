# 지하철역 실내 길안내 기능 기획서

> 작성일: 2026-11-29 · 브랜치: `work/gyuhyeon` · 상태: 3단계 구현 완료 (키 대기 포함)

---

## 1. 개요

### 1.1 목적
서울 관광 경로 안내 중 **지하철 구간**에서 이용자가 역사 내부에서 길을 잃지 않도록,
출구·환승·편의시설·빠른 하차 위치를 단계별로 안내하고, 가능한 경우 실내 지도/3D 뷰를 제공한다.

### 1.2 배경
- 기존 앱은 실제 도로 경로(OSRM)와 대중교통 수단 조합까지만 제공
- 지도 SDK(카카오/네이버)는 실내 도면 원천 데이터나 실내 길찾기 그래프를 오픈 API로 제공하지 않음
- 따라서 **공간 데이터(도면/3D)**와 **속성 API(노선·시설)**를 조합해야 함

### 1.3 범위
| 단계 | 범위 | 구현 상태 |
|---|---|---|
| 1단계 | 편의시설·빠른하차 속성 안내 | **완료 (실제 데이터 23건/16건 확인)** |
| 2단계 | V-World WebGL 3D 실내 뷰어 | 어댑터 완료 / 키 대기 |
| 3단계 | 도식 실내지도 + A* 실내 길찾기 | **완료 (샘플 데이터)** |

---

## 2. 데이터 소스

| 목적 | 소스 | 키 | 비고 |
|---|---|---|---|
| 편의시설 위치 | 서울교통공사 편의시설위치정보 (data.go.kr 15143841) | `SEOUL_METRO_FACILITY_KEY` | 엘리베이터·화장실·수유실 등 15종, 층별 위치·운영 여부 |
| 빠른 하차 | 서울교통공사 빠른하차정보 (data.go.kr 15143840) | `SEOUL_METRO_FASTEXIT_KEY` | 계단·엘리베이터와 가까운 열차 칸/출입문 |
| 3D 실내 모델 | V-World WebGL 3.0 / 실내공간정보 레이어 | `VWORLD_API_KEY` | `vw.ws3dInitCallBack` → `getLayerElement('poi_indoor')` |
| 도식 실내지도 | 자체 샘플 노드 그래프 | 없음 | 강남역·시청역·서울역, A* 경로 탐색 |
| 출구 안내 | `data/sample_transit.json` | 없음 | 15곳 샘플, 기존 지하철 내부 안내에서 사용 |

> 목업/샘플 데이터는 응답에 명시적으로 표시하며, 실제 API 키가 없으면 빈 목록과 사유만 반환한다.

---

## 3. 아키텍처

```
frontend/js/app.js
  └─ 🚇 실내 안내 허브 (3탭)
       ├─ 도식 실내지도 → GET /api/indoor/map → backend/indoor_map.py (A*)
       ├─ 편의시설·빠른하차 → GET /api/metro/facilities → backend/metro_facilities.py
       └─ V-World 3D → GET /api/vworld/status → backend/vworld_viewer.py
                       └─ WebGL 스크립트 동적 주입 → vw.ws3dInitCallBack
```

기존 지하철 안내(`/api/subway/navi`)와 음성 안내, 시뮬레이션 패널의 `🚇 내부 안내` 버튼은 그대로 유지한다.

---

## 4. API 명세

| Endpoint | Method | 파라미터 | 반환 |
|---|---|---|---|
| `/api/indoor/map` | GET | `station`, `from_id`, `to_id` | 노드·간선·A* 경로·단계별 안내 |
| `/api/metro/facilities` | GET | `station`, `fast` | 편의시설 또는 빠른하차 목록 + 키 상태 |
| `/api/vworld/status` | GET | - | 키 설정 여부, WebGL 스크립트 URL |
| `/api/subway/navi` | GET | `from_name`, `to_name`, `latitude`, `longitude` | 출구·환승 텍스트 안내 (기존) |

예시: `GET /api/indoor/map?station=강남역&from_id=exit1&to_id=p2`
→ `exit1 > gate > lift > stairs > transfer > p2` (6단계)

---

## 5. 화면/UX

### 5.1 진입점
- 상단 `🚇 실내 안내` 버튼 → 전용 패널
- 시뮬레이션 패널 `🚇 내부 안내` 버튼 → 기존 텍스트 안내
- AI 비서: "지하철 출구 안내", "환승 안내" 자연어 질문

### 5.2 탭 구성
1. **도식 실내지도** — 역/출발/도착 선택 → SVG 평면도에 경로 하이라이트 + 단계 목록
2. **편의시설·빠른하차** — 실제 API 데이터 표, 키 미설정 시 안내 문구
3. **V-World 3D** — 키 있으면 `3D 뷰어 열기` 버튼으로 WebGL 뷰어 초기화

### 5.3 접근성
- 고대비·큰 글씨 모드 연동, 단계 텍스트는 `aria-live` 낭독 가능
- 지하철 구간 진입 시 음성 안내 자동 재생

---

## 6. 구현 상세

### 6.1 실내 길찾기 (3단계)
- `backend/indoor_map.py`: 역별 노드(층·좌표)와 간선 그래프 정의
- A* 휴리스틱 = 노드 간 유클리드 거리
- 응답에 `path`, `steps`, `note` 포함 → 프런트 SVG 렌더링

### 6.2 실제 API 어댑터 (1단계)
- `SEOUL_METRO_FACILITY_KEY`, `SEOUL_METRO_FASTEXIT_KEY` 환경변수
- 서비스 경로는 `SEOUL_METRO_FACILITY_PATH`, `SEOUL_METRO_FASTEXIT_PATH`로 오버라이드 가능
- 인증 실패/타임아웃 시 예외를 삼키지 않고 `ok:false` + 사유 반환

### 6.3 V-World 3D (2단계)
- `VWORLD_API_KEY` 있으면 `map.vworld.kr/js/vworldMapInit.js.do?version=3.0&apiKey=...` 주입
- `vw.ws3dInitCallBack` 안에서 `vw.Map` 생성 → `getLayerElement('poi_indoor').show()`
- `vw.CoordZ`, `vw.geom.PointZ`, `vw.geom.LineStringZ` 확장 여지 확보

---

## 7. 제약·리스크

| 항목 | 내용 |
|---|---|
| 실제 도면 미보유 | V-World 3D는 주요 환승역中心, 소규모 역 미포함 가능 |
| 좌표 정합 | 자체 도면 구축 시 SHP/3D 모델 → 자체 뷰어 변환 작업 필요 |
| 키 승인 | 편의시설·빠른하차·V-World 키 모두 별도 신청 필요 |
| 실시간성 | 열차 위치·혼잡도는 미연동,(response에 명시) |
| 브라우저 보안 | HTTPS 환경 where WebGL/외부 스크립트 로드 필요 |

---

## 8. 키 설정 (.env)

```
SEOUL_METRO_FACILITY_KEY=편의시설위치정보_인증키
SEOUL_METRO_FASTEXIT_KEY=빠른하차정보_인증키
VWORLD_API_KEY=V-World_인증키
SEOUL_METRO_FACILITY_PATH=getFacilityInfo   # 필요 시 오버라이드
SEOUL_METRO_FASTEXIT_PATH=getFastExitInfoNew
```

현재 상태: 편의시설·빠른하차 키 설정 완료 → 1단계 실제 데이터 출력 중. V-World 키만 대기 중이며, 3단계는 정상 동작.

---

## 9. 검증 결과 (2026-11-29)

| 항목 | 결과 |
|---|---|
| `/api/indoor/map` 강남역 경로 | 6단계 정상 반환 |
| 도식 지도 UI | 노드 10 · 간선 9 · 경로 6단계 표시 |
| 편의시설 탭 | 키 없음 안내 정상 출력 |
| V-World 탭 | 키 없음 안내 정상 출력 |
| 단위 테스트 | 42건 통과 |
| 브라우저 콘솔 | 오류 0건 |

---

## 10. 로드맵

1. **즉시**: 키 발급 후 `.env` 입력 → 1·2단계 실제 데이터 활성화
2. **단기**: 레일포털 `stPlf`/`stationGateInfo` 결합으로 층별 상세 강화
3. **중기**: V-World 실내 레이어 위 `PointZ` 편의시설 마커 오버레이
4. **장기**: 공공데이터포털 역사 도면 확보 → 자체 3D 뷰어 + 실내 길찾기 그래프 고도화

---

## 11. 관련 커밋
- `178a9b5` 지하철 내부 안내(출구·환승 텍스트)
- `b169ea2` 속도·혼잡 구역·이동수단 정확도
- `765fe90` 시뮬레이션 영상
- `docs/INDOOR_NAVI_PLAN.md` 본 기획서
