"""역사 도식 실내지도 + 실내 길찾기 (샘플 노드 그래프, A*).

실제 도면이 아닌 도식화된 안내이며, 데이터 출처와 한계를 응답에 명시한다.
"""
import heapq
import math
from typing import Dict, List, Optional

STATIONS: Dict[str, Dict] = {
    "강남역": {
        "lines": ["2호선", "신분당선"],
        "note": "샘플 도식입니다. 실제 역 구조와 다를 수 있습니다.",
        "nodes": [
            {"id": "exit1", "name": "1번 출구", "floor": "B1", "x": 8, "y": 82},
            {"id": "exit2", "name": "2번 출구", "floor": "B1", "x": 30, "y": 88},
            {"id": "gate", "name": "개찰구", "floor": "B1", "x": 50, "y": 74},
            {"id": "rest", "name": "화장실", "floor": "B1", "x": 68, "y": 82},
            {"id": "conv", "name": "편의점", "floor": "B1", "x": 84, "y": 70},
            {"id": "lift", "name": "엘리베이터", "floor": "B1", "x": 50, "y": 52},
            {"id": "stairs", "name": "계단", "floor": "B2", "x": 30, "y": 46},
            {"id": "transfer", "name": "환승 통로", "floor": "B2", "x": 50, "y": 34},
            {"id": "p2", "name": "2호선 승강장", "floor": "B2", "x": 22, "y": 14},
            {"id": "p_shin", "name": "신분당선 승강장", "floor": "B3", "x": 78, "y": 14},
        ],
        "edges": [["exit1", "gate"], ["exit2", "gate"], ["gate", "rest"], ["rest", "conv"],
                  ["gate", "lift"], ["lift", "stairs"], ["stairs", "transfer"],
                  ["transfer", "p2"], ["transfer", "p_shin"]],
    },
    "시청역": {
        "lines": ["1호선", "2호선"],
        "note": "샘플 도식입니다. 실제 역 구조와 다를 수 있습니다.",
        "nodes": [
            {"id": "exit3", "name": "3번 출구", "floor": "B1", "x": 10, "y": 84},
            {"id": "exit6", "name": "6번 출구", "floor": "B1", "x": 86, "y": 84},
            {"id": "gate", "name": "개찰구", "floor": "B1", "x": 50, "y": 72},
            {"id": "rest", "name": "화장실", "floor": "B1", "x": 72, "y": 62},
            {"id": "lift", "name": "엘리베이터", "floor": "B1", "x": 34, "y": 54},
            {"id": "transfer", "name": "환승 통로", "floor": "B2", "x": 50, "y": 36},
            {"id": "p1", "name": "1호선 승강장", "floor": "B2", "x": 20, "y": 14},
            {"id": "p2", "name": "2호선 승강장", "floor": "B3", "x": 80, "y": 14},
        ],
        "edges": [["exit3", "gate"], ["exit6", "gate"], ["gate", "rest"], ["gate", "lift"],
                  ["lift", "transfer"], ["transfer", "p1"], ["transfer", "p2"]],
    },
    "서울역": {
        "lines": ["1호선", "4호선", "공항철도"],
        "note": "샘플 도식입니다. 실제 역 구조와 다를 수 있습니다.",
        "nodes": [
            {"id": "exit1", "name": "1번 출구", "floor": "B1", "x": 8, "y": 86},
            {"id": "gate", "name": "개찰구", "floor": "B1", "x": 48, "y": 74},
            {"id": "rest", "name": "화장실", "floor": "B1", "x": 74, "y": 78},
            {"id": "lift", "name": "엘리베이터", "floor": "B1", "x": 48, "y": 52},
            {"id": "transfer", "name": "환승 통로", "floor": "B2", "x": 48, "y": 36},
            {"id": "p1", "name": "1호선 승강장", "floor": "B2", "x": 18, "y": 14},
            {"id": "p4", "name": "4호선 승강장", "floor": "B3", "x": 50, "y": 14},
            {"id": "p_air", "name": "공항철도 승강장", "floor": "B4", "x": 84, "y": 14},
        ],
        "edges": [["exit1", "gate"], ["gate", "rest"], ["gate", "lift"],
                  ["lift", "transfer"], ["transfer", "p1"], ["transfer", "p4"], ["p4", "p_air"]],
    },
}


def _astar(station: Dict, start: str, goal: str) -> List[str]:
    nodes = {n["id"]: n for n in station["nodes"]}
    if start not in nodes or goal not in nodes:
        return []
    adj: Dict[str, List[str]] = {}
    for a, b in station["edges"]:
        adj.setdefault(a, []).append(b)
        adj.setdefault(b, []).append(a)
    def h(a, b):
        n1, n2 = nodes[a], nodes[b]
        return math.hypot(n1["x"] - n2["x"], n1["y"] - n2["y"])
    open_set = [(h(start, goal), 0.0, start)]
    came: Dict[str, str] = {}
    g = {start: 0.0}
    while open_set:
        _, cost, cur = heapq.heappop(open_set)
        if cur == goal:
            path = [cur]
            while cur in came:
                cur = came[cur]
                path.append(cur)
            return list(reversed(path))
        for nxt in adj.get(cur, []):
            ng = cost + h(cur, nxt)
            if ng < g.get(nxt, float("inf")):
                g[nxt] = ng; came[nxt] = cur
                heapq.heappush(open_set, (ng + h(nxt, goal), ng, nxt))
    return []


def guide(station_name: str, from_id: str, to_id: str) -> Dict:
    st = STATIONS.get(station_name)
    if not st:
        return {"error": f"지원하지 않는 역입니다: {station_name}",
                "stations": list(STATIONS)}
    path = _astar(st, from_id, to_id)
    steps = []
    for i, nid in enumerate(path):
        n = next(x for x in st["nodes"] if x["id"] == nid)
        action = "출발" if i == 0 else ("도착" if i == len(path) - 1 else "경유")
        steps.append({"order": i + 1, "name": n["name"], "floor": n["floor"],
                      "action": action, "x": n["x"], "y": n["y"]})
    return {"station": station_name, "lines": st["lines"],
            "nodes": st["nodes"], "edges": st["edges"],
            "path": path, "steps": steps,
            "note": st["note"] + " 실제 도면/실시간 정보가 아닙니다.",
            "source": "sample_indoor_graph"}
