"""설정: 환경변수와 기본값을 한 곳에서 관리한다."""
import os
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# .env 파일을 간단히 읽어 환경변수로 등록 (추가 라이브러리 없음)
_env_file = ROOT / ".env"
if _env_file.exists():
    for line in _env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))
DATA_DIR = ROOT / "data"
FRONTEND_DIR = ROOT / "frontend"
DB_PATH = DATA_DIR / "travel.db"
PLACES_PATH = DATA_DIR / "sample_places.json"

# 다른 프로젝트와 포트가 겹치지 않도록 9200을 기본값으로 사용한다.
PORT = int(os.getenv("PORT", "9200"))
HOST = os.getenv("HOST", "127.0.0.1")

# 외부 API 키는 소스에 하드코딩하지 않고 환경변수로만 읽는다.
KAKAO_REST_API_KEY = os.getenv("KAKAO_REST_API_KEY", "")
KAKAO_JAVASCRIPT_KEY = os.getenv("KAKAO_JAVASCRIPT_KEY", "")
LLM_API_KEY = os.getenv("LLM_API_KEY", "")
# 기능별 키 이름을 .env에서 직접 읽는다.
SEOUL_OPEN_API_KEY = os.getenv("SEOUL_OPEN_API_KEY", "")
SEOUL_SUBWAY_API_KEY = os.getenv("SEOUL_SUBWAY_API_KEY", "")
SEOUL_BUS_API_KEY = os.getenv("SEOUL_BUS_API_KEY", "")
SEOUL_METRO_FACILITY_KEY = urllib.parse.unquote(os.getenv("SEOUL_METRO_FACILITY_KEY", ""))
SEOUL_METRO_FACILITY_PATH = os.getenv("SEOUL_METRO_FACILITY_PATH", "getFacilityInfo")
SEOUL_METRO_FASTEXIT_KEY = urllib.parse.unquote(os.getenv("SEOUL_METRO_FASTEXIT_KEY", ""))
SEOUL_METRO_FASTEXIT_PATH = os.getenv("SEOUL_METRO_FASTEXIT_PATH", "getFstExit")
EMERGENCY_MEDICAL_API_KEY = os.getenv("EMERGENCY_MEDICAL_API_KEY", "")
POLLINATIONS_API_KEY = os.getenv("POLLINATIONS_API_KEY", "")
GOOGLE_AI_API_KEY = os.getenv("GOOGLE_AI_API_KEY", "")
HF_TOKEN = os.getenv("HF_TOKEN", "")
TOGETHER_API_KEY = os.getenv("TOGETHER_API_KEY", "")
FIREWORKS_API_KEY = os.getenv("FIREWORKS_API_KEY", "")
GOOGLE_MAPS_API_KEY = os.getenv("GOOGLE_MAPS_API_KEY", "")
VWORLD_API_KEY = os.getenv("VWORLD_API_KEY", "")

# 검색 기본값 (AGENTS.md 5.2)
DEFAULT_RADIUS_KM = 5.0
RADIUS_OPTIONS_KM = [1.0, 3.0, 5.0, 10.0]
DIRECTION_COUNT = 8
DIRECTION_NAMES_KO = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"]
DIRECTION_NAMES_EN = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
