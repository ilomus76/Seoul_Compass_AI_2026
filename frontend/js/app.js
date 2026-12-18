/* 화면 컨트롤러: API 호출과 화면 렌더링을 연결한다. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const state = {
    parsed: null,
    routes: [],
    selectedRoute: null,
    startDate: null,
    tripId: null
  };
  let mapView = null;
  let mapConfig = {};
  let mapStatus = '카카오맵 설정을 확인하는 중입니다.';
  let mapData = null;
  let analysisId = 0;
  let routeId = 0;
  let locationType = 'default';
  let lastQuestion = '';

  function renderCharts(places, scores) {
    const conflicts = (state.selectedRoute && state.selectedRoute.schedule
      && state.selectedRoute.schedule.conflicts
      && state.selectedRoute.schedule.conflicts.length) || 0;
    SeoulCharts.kpis($('kpiGrid'), { places, routes: state.routes, conflicts, scores });
    SeoulCharts.donut($('categoryDonut'), places);
    SeoulCharts.bars($('scoreBars'), scores);
    SeoulCharts.heat($('crowdHeat'), state.selectedRoute);
    const routeScores = {};
    state.routes.forEach((r, i) => { routeScores[`${i + 1}위`] = r.score; });
    SeoulCharts.bars($('routeQuality'), routeScores);
  }

  async function post(path, body) {
    const res = await fetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(typeof error.detail === 'string' ? error.detail : `${path} 오류: ${res.status}`);
    }
    return res.json();
  }

  async function request(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`${path} 오류: ${res.status}`);
    return res.json();
  }

  function toast(message) {
    const el = $('toast');
    el.textContent = message;
    el.hidden = false;
    // 3초 후 자동 숨김 (테스트용으로 짧게 유지)
    setTimeout(() => { el.hidden = true; }, 3000);
  }

  function inputs() {
    return {
      text: $('question').value.trim(),
      lat: Number($('lat').value) || 37.5665,
      lng: Number($('lng').value) || 126.9780,
      radius: Number($('radius').value) || 5,
      date: $('date').value || null,
      modes: Array.from(document.querySelectorAll('.mode:checked')).map((x) => x.value),
      weights: {
        M: Number($('wM').value), D: Number($('wD').value),
        Q: Number($('wQ').value), V: Number($('wV').value)
      }
    };
  }

  function drawMap(fit = false) {
    if (!mapData) return;
    if (mapView) mapView.render(mapData, fit);
    else if (!mapData.center) $('compass').replaceChildren();
    else SeoulCompassMap.render($('compass'), mapData);
  }

  function setStart(lat, lng, name, type = 'custom') {
    $('lat').value = Number(lat).toFixed(4);
    $('lng').value = Number(lng).toFixed(4);
    $('locationName').value = name;
    locationType = type;
    if ($('question').value.trim()) analyze({useRadiusField:true});
    else renderInitialMap();
  }

  function getStart(cfg) {
    return {type:locationType, latitude:cfg.lat, longitude:cfg.lng, name:$('locationName').value};
  }

  function renderInitialMap() {
    const cfg = inputs();
    const start = getStart(cfg);
    mapData = {start, center:start, radius_km:cfg.radius, scores:{}, places:[], stops:[], segments:[]};
    drawMap(true);
  }

  function renderCandidates(plan, selectedId) {
    const container = $('mapCandidates');
    container.replaceChildren();
    plan.places.forEach((place) => {
      const button = document.createElement('button');
      const direction = SeoulMapHelper.directionNames[SeoulMapHelper.directionKeys.indexOf(place.direction)];
      button.type = 'button';
      button.className = 'ghost';
      button.textContent = `${place.name} · ${direction} ${place.distance_km}km`;
      button.setAttribute('aria-pressed', String(place.id === selectedId));
      if (place.address) button.title = place.address;
      button.addEventListener('click', () => chooseCandidate(plan, place));
      container.append(button);
    });
  }

  function chooseCandidate(plan, place) {
    const route = state.routes.find((option) => option.nodes.some((node) => node.place.id === place.id))
      || plan.candidate_routes[place.id];
    selectRoute(plan, route || null, place);
  }

  function renderSchedule(plan, route) {
    const schedule = route?.schedule || {
      timeline:plan.activities.map((activity) => ({
        category:activity.category, place:activity.location,
        planned_start:activity.start_time || activity.preferred_time,
        fixed_time:activity.fixed_time
      })),
      note:plan.activities.length ? '해석한 일정입니다. 전체 이동 경로를 아직 구성하지 못했습니다.' : ''
    };
    SeoulScheduleView.render($('scheduleTable').querySelector('tbody'), $('conflicts'), schedule);
  }

  async function selectRoute(plan, route, candidate = null) {
    const selection = ++routeId;
    const analysis = analysisId;
    const coordinates = (place) => ({latitude:place.latitude ?? place.lat, longitude:place.longitude ?? place.lng});
    state.selectedRoute = route;
    const stops = route ? route.nodes.map((node) => node.place) : plan.waypoints;
    const selected = candidate || route?.nodes.at(-1)?.place;
    mapData = {...plan, stops, segments:[], selectedId:selected?.id, onSelect:(place) => chooseCandidate(plan, place)};
    drawMap(true);
    renderCandidates(plan, selected?.id);
    $('directionScores').innerHTML = Object.entries(plan.scores)
      .sort((a, b) => b[1] - a[1])
      .map(([name, score]) => `<span>${SeoulMapHelper.directionNames[SeoulMapHelper.directionKeys.indexOf(name)]} ${score}점</span>`).join('');
    renderSchedule(plan, route);
    SeoulRouteView.renderReport($('reportBody'), awaitReport(route));
    renderCharts(plan.places, plan.scores);
    const routeStatus = $('mapRouteStatus');
    const pending = stops.length ? '직선 연결 · 이동 경로 미확인' : '';
    const candidateInfo = candidate && !route ? `${candidate.name}까지의 일정 경로를 구성하지 못했습니다. ` : '';
    const hikingNote = plan.activities.some((activity) => activity.category === 'hiking')
      ? '등산은 입구 기준이며, 등산로와 실제 하산 시간은 확인이 필요합니다. ' : '';
    routeStatus.textContent = hikingNote + candidateInfo + pending;
    if (!route || !mapConfig.live_search || plan.source !== 'kakao') return;
    try {
      const result = await post('/api/map/segments', {
        points:[plan.start, ...stops].map(coordinates), mode:route.mode
      });
      if (selection !== routeId || analysis !== analysisId) return;
      mapData.segments = result.segments;
      drawMap(result.segments.some(Boolean));
      const modeName = {walking:'도보', bus:'버스', subway:'지하철'}[route.mode];
      routeStatus.textContent = hikingNote + '조회 시점 기준 · ' + result.segments.map((segment, i) => {
        const from = i ? stops[i - 1].name : plan.start.name || '출발지';
        if (!i && coordinates(plan.start).latitude === coordinates(stops[i]).latitude
            && coordinates(plan.start).longitude === coordinates(stops[i]).longitude) return null;
        const prefix = `${from} → ${stops[i].name}`;
        if (!segment) return `${prefix} · ${pending}`;
        const distance = segment.distance_m == null ? '거리 미확인' : `${(segment.distance_m / 1000).toFixed(1)}km`;
        const duration = segment.duration_seconds == null ? '소요 시간 미확인' : `약 ${Math.ceil(segment.duration_seconds / 60)}분`;
        return `${prefix} · ${modeName} ${distance}, ${duration}`;
      }).filter(Boolean).join(' / ');
      if (result.segments.some((segment) => segment?.duration_seconds != null)) {
        const nodes = route.nodes.map((node, i) => {
          const seconds = result.segments[i]?.duration_seconds;
          return seconds == null ? node : {...node, travel_minutes:Math.ceil(seconds / 60)};
        });
        const schedule = await post('/api/schedule/validate', {activities:plan.activities, route:{...route, nodes}});
        if (selection === routeId && analysis === analysisId) {
          schedule.note = '조회된 구간의 도보·교통 시간으로 계산했습니다. 영업시간과 미확인 구간은 별도 확인이 필요합니다.';
          route.schedule = schedule;
          renderSchedule(plan, route);
          renderCharts(plan.places, plan.scores);
          SeoulRouteView.render($('routeList'), state.routes, (option) => selectRoute(plan, option));
        }
      }
    } catch {
      if (selection === routeId && analysis === analysisId && !mapData.segments.length) {
        routeStatus.textContent = hikingNote + pending;
      }
    }
  }

  async function analyze({useRadiusField = false} = {}) {
    const cfg = inputs();
    if (!cfg.text) { toast('질문을 입력해 주세요.'); return; }
    const id = ++analysisId;
    $('mapStatus').textContent = '검색 결과와 방향 점수를 불러오는 중입니다.';
    try {
      const parsed = await post('/api/parse', {text:cfg.text});
      if (id !== analysisId) return;
      const radius = !useRadiusField && cfg.text !== lastQuestion && parsed.explicit_radius
        ? parsed.radius_km : cfg.radius;
      if (radius !== cfg.radius) $('radius').value = String(radius);
      const plan = await post('/api/map/analyze', {
        start_location:getStart(cfg), activities:parsed.activities, radius_km:radius,
        transport_modes:cfg.modes, weights:cfg.weights,
        search_center_query:parsed.search_center_query, departure_query:parsed.departure_query,
        seoul_only:parsed.seoul_only,
        destination_query:cfg.text.replace(/까지(?:\s.*)?$/, '').slice(0,150)
      });
      if (id !== analysisId) return;
      lastQuestion = cfg.text;
      state.parsed = {...parsed, activities:plan.activities};
      state.startDate = cfg.date || parsed.travel_date;
      state.routes = plan.routes;
      $('parseWarnings').textContent = [state.startDate ? `여행 날짜: ${state.startDate}` : '',
        ...(parsed.warnings || [])].filter(Boolean).join(' · ');
      plan.status = [plan.center ? `검색 기준: ${plan.center.name || '선택 위치'} · 검색 반경 ${radius}km` : '',
        parsed.seoul_only && plan.center ? '서울 지역만' : '',
        plan.source === 'sample' ? '데모 장소 데이터' : '카카오 장소 검색 · 영업시간 확인 필요',
        ...plan.warnings, plan.places.length ? '' : '반경 내 후보가 없습니다.'].filter(Boolean).join(' · ');
      $('mapStatus').textContent = [plan.status, mapStatus].filter(Boolean).join(' · ');
      SeoulRouteView.render($('routeList'), state.routes, (route) => selectRoute(plan, route));
      selectRoute(plan, state.routes[0] || null);
      toast(`경로 ${state.routes.length}개를 추천했습니다.`);
    } catch (err) {
      if (id === analysisId) $('mapStatus').textContent = err.message || '분석 중 오류가 발생했습니다.';
    }
  }

  // 선택 즉시 리포트를 갱신하기 위한 동기 래퍼 (서버 호출은 analyze에서 미리 수행)
  let reportCache = new Map();
  function awaitReport(route) {
    if (!route) return null;
    const key = route.score + '-' + route.nodes.map((n) => n.place.id).join(',');
    if (!reportCache.has(key)) {
      // 분석 단계에서 미리 만든 리포트가 있으면 사용, 없으면 기본 정보
      reportCache.set(key, route.report || {
        recommended_direction: route.direction, route_score: route.score,
        interest_satisfaction: route.score, places: route.nodes.map((n) => n.place.name),
        timeline: (route.schedule || {}).timeline || [],
        total_travel_minutes: route.total_travel_minutes,
        total_activity_minutes: 0,
        estimated_transport_cost_krw: null,
        estimated_facility_cost_krw: route.estimated_cost_krw,
        reasons: [], conflicts: (route.schedule || {}).conflicts || [],
        data_confidence: route.data_confidence,
        cautions: ['직선거리 기반 추정입니다. 실제 경로는 확인이 필요합니다.'],
        alternatives: []
      });
    }
    return reportCache.get(key);
  }

  async function saveTrip() {
    if (!state.parsed || !state.selectedRoute) { toast('먼저 분석하고 경로를 선택해 주세요.'); return; }
    const payload = {
      date: state.startDate || new Date().toISOString().slice(0, 10),
      user_id: 'local_user',
      start_location: mapData.start,
      activities: state.parsed.activities,
      routes: [state.selectedRoute, ...state.routes.filter((route) => route !== state.selectedRoute)].slice(0,3)
    };
    if (state.tripId) payload.trip_id = state.tripId;
    const saved = await post('/api/trips', payload);
    state.tripId = saved.trip_id;
    toast(`일정 ${saved.trip_id}이(가) 저장되었습니다.`);
    await refreshTrips();
  }

  async function refreshTrips() {
    const data = await request('/api/trips');
    SeoulHistoryView.render($('tripList'), data.trips, {
      onReuse: (trip) => {
        $('question').value = (trip.activities || []).map((a) => a.keyword || a.category).join(' ');
        const start = trip.start_location || {};
        if (start.latitude) $('lat').value = start.latitude;
        if (start.longitude) $('lng').value = start.longitude;
        state.tripId = trip.trip_id;
        toast('이전 일정을 불러왔습니다. 분석을 다시 눌러 주세요.');
      },
      onVisit: async (tripId) => {
        const places = state.selectedRoute ? state.selectedRoute.nodes.map((n) => n.place.name) : [];
        if (!places.length) { toast('선택된 경로가 없습니다.'); return; }
        for (const name of places) {
          await post(`/api/trips/${tripId}/visits`, {
            place_name: name, status: 'visited', actual_start: new Date().toTimeString().slice(0, 5)
          });
        }
        toast('방문 기록을 저장했습니다.');
      },
      onDelete: async (tripId) => {
        await fetch(`/api/trips/${tripId}`, { method: 'DELETE' });
        toast('일정을 삭제했습니다.');
        await refreshTrips();
      }
    });
  }

  $('analyzeBtn').addEventListener('click', () => analyze());
  $('radius').addEventListener('change', () => {
    if ($('question').value.trim()) analyze({useRadiusField:true});
    else renderInitialMap();
  });
  document.querySelectorAll('.mode').forEach((mode) => mode.addEventListener('change', () => {
    if (lastQuestion && $('question').value.trim()) analyze({useRadiusField:true});
  }));
  $('geoBtn').addEventListener('click', () => SeoulMapHelper.useCurrentLocation(
    (lat, lng) => setStart(lat, lng, '현재 위치', 'current_location'),
    (msg) => toast(msg)
  ));
  $('locationSearch').addEventListener('click', async () => {
    const query = $('locationName').value.trim();
    if (!query) { toast('출발지 이름 또는 주소를 입력해 주세요.'); return; }
    try {
      const response = await fetch(`/api/map/location?query=${encodeURIComponent(query)}`);
      const place = await response.json();
      if (!response.ok) throw new Error(place.detail);
      setStart(place.lat, place.lng, place.name);
    } catch (error) {
      toast(error.message || '출발지 좌표를 찾을 수 없습니다.');
    }
  });
  $('compass').addEventListener('click', (e) => {
    const svg = $('compass').querySelector('svg');
    if (!svg || !mapData?.center) return;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 600;
    const y = ((e.clientY - rect.top) / rect.height) * 600;
    const {center, radius_km:radius} = mapData;
    const p = SeoulMapHelper.screenToLatLng(x, y, Number(svg.dataset.radiusPixels), center.latitude, center.longitude, radius);
    setStart(p.latitude, p.longitude, '지도에서 선택한 위치');
  });
  $('saveTripBtn').addEventListener('click', saveTrip);
  $('refreshTripsBtn').addEventListener('click', refreshTrips);
  $('mapStatus').textContent = mapStatus;
  renderInitialMap();
  request('/api/map/config').then(async (config) => {
    mapConfig = config;
    if (!config.javascript_key) {
      mapStatus = '카카오 JavaScript 키가 없어 360도 방향 도표를 표시합니다.';
      return;
    }
    mapView = await SeoulMapHelper.createMap($('kakaoMap'), config.javascript_key, getStart(inputs()),
      (lat, lng) => setStart(lat, lng, '지도에서 선택한 위치'));
    $('compass').hidden = true;
    $('compassLegend').hidden = true;
    mapStatus = '';
    drawMap(true);
  }).catch(() => {
    $('kakaoMap').hidden = true;
    $('compass').hidden = false;
    $('compassLegend').hidden = false;
    mapView = null;
    mapStatus = '카카오맵을 불러오지 못했습니다. 키와 웹 도메인을 확인해 주세요.';
  }).finally(() => {
    $('mapStatus').textContent = [mapData?.status, mapStatus].filter(Boolean).join(' · ');
  });
  refreshTrips().catch(() => {});
})();
