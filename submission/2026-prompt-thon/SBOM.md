# SBOM (Software Bill of Materials) — 제출용 개요

## 프론트엔드
| 항목 | 용도 | 라이선스 |
|---|---|---|
| Kakao Maps JavaScript SDK | 지도·마커·거리뷰 | 상용 API 약관 |
| MapLibre GL JS 4.7.1 | 3D 지도 | BSD-3-Clause |
| OpenFreeMap tiles | OSM 벡터 타일 | 자유 이용 |
| 브라우저 내장 API | Canvas, MediaRecorder, Web Speech, Geolocation | - |

## 백엔드
| 항목 | 용도 | 라이선스 |
|---|---|---|
| Python 3.12 / FastAPI / Uvicorn | API 서버 | MIT / BSD |
| 표준 라이브러리 | JSON, XML, urllib, math, heapq | PSF |

## 외부 데이터/API
| 소스 | 용도 | 상태 |
|---|---|---|
| VisitSeoul 공식 관광 데이터 | 명소 안내 | 공개 웹 데이터 |
| 서울 열린데이터 culturalEventInfo | 문화행사 | API 키 연동 |
| 서울교통공사 편의시설/빠른하차 | 역내 시설 | API 키 연동 |
| 국립중앙의료원 응급의료 | 응급기관 | API 키 연동 |
| OSRM 공개 서버 | 실제 도로 경로 | 공개 서비스 |
| Open-Meteo | 날씨 | 키 없음 |
| Nominatim | 역 geocoding | 공개 서비스 |

## 라이선스 방침
- 허용: MIT, Apache 2.0, BSD
- 배제: GPL, AGPL (전염성 라이선스)
- API 키: 소스코드에 하드코딩 금지, `.env` 환경변수로만 관리

## 보안
- 외부 URL 화이트리스트, 응답 JSON 스키마 검증
- 위치/여행 기록 최소 수집, 로컬 저장
- 존재하지 않는 장소 생성 금지
