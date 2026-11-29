/* 관측 데스크 컨트롤러: API 호출, 지도, 시각화, GPS, 음성입력, 타임라인 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  // 기본값은 켜짐: 새로고침마다 첫 화면을 다시 보여준다. 설정에서 끌 수 있다.
  const INTRO_REPEAT_KEY = 'sc-intro-repeat';
  const repeatIntro = () => localStorage.getItem(INTRO_REPEAT_KEY) !== '0';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]);

  // 기능별 안내 문구 (툴팁 · 전체 안내 팝업에서 공용)
  const FEATURE_HELP = {
    mapModeGeo: ['지도 모드', '카카오맵 위에 장소·경로·GPS 마커와 실제 도로 경로를 표시합니다.'],
    mapModePolar: ['컴패스 모드', '출발지 중심 360도 8방향 점수와 부채꼴을 SVG로 보여줍니다.'],
    sim3dBtn: ['3D 시뮬레이션', 'MapLibre 3D 건물·도로 위에서 경로를 따라 카메라가 이동합니다. GPS 캐릭터는 실제 위치에 고정됩니다.'],
    a11yBtn: ['접근성 모드', '고대비·큰 글씨·화면 낭독·키보드 단축키를 활성화합니다.'],
    splitBtn: ['분할 내비게이션', '지도와 안내 패널을 2분할로 나눠 경로와 정보를 동시에 봅니다.'],
    hudBtn: ['몰입형 HUD', '지도 전체화면에 회전·속도·차로·잔여거리 안내를 겹쳐 표시합니다.'],
    vizStudioBtn: ['프리미엄 시각화', '차트 카드를 전체화면 그리드로 재구성해 KPI·공간·시간·비용을 한눈에 비교합니다.'],
    assistantRestore: ['AI 여행 비서', '전역 플로팅 챗봇입니다. 장소·날씨·행사·화장실·경로를 자연어로 물어볼 수 있습니다.'],
    routeManagerBtn: ['저장 경로', 'SQLite에 저장한 여행 일정과 경로를 불러와 다시 실행합니다.'],
    indoorHubBtn: ['지하철 실내 안내', '도식 실내지도+A* 길찾기, 편의시설·빠른하차 실제 데이터, V-World 3D 뷰어를 제공합니다.'],
    busDataBtn: ['정류장', '서울시 버스정보시스템의 실제 정류소·경유 노선·첫차/막차를 조회합니다.'],
    seoulOpenBtn: ['열린데이터', '서울 열린데이터광장 API 키 상태와 서비스별 원본 JSON을 조회합니다.'],
    emergencyBtn: ['응급의료', '국립중앙의료원 API로 주변 응급의료기관과 전화번호를 안내합니다.'],
    officialDataBtn: ['공식 데이터', '서울관광재단 비짓서울의 실제 관광 명소 데이터를 지도에 표시합니다.'],
    todayCourseBtn: ['오늘의 코스', '오늘 날짜·위치·행사·상영 정보를 조합해 시간대별 추천 코스를 만듭니다.'],
    experienceBtn: ['체험 테마', 'K-CULTURE·TRAVEL·ART·K-POP·FOOD 테마별 실제 체험 장소를 안내합니다.'],
    eventReportBtn: ['행사 리포트', '실제 서울시 문화행사를 날짜별 캘린더와 요약 리포트로 출력합니다.'],
    layoutBtn: ['스튜디오 레이아웃', '입력 레일을 플로팅시켜 지도와 시각화 영역을 넓힙니다.'],
    mobileBtn: ['모바일 뷰', '모바일 모듈 레이아웃으로 전환합니다.'],
    simLaunch: ['시뮬레이션', '추천 경로를 시간 순서대로 재생하며 지도·캐릭터·음성 안내를 제공합니다.'],
    themeBtn: ['라이트/다크', '화면 테마를 전환합니다.'],
    featureHelpBtn: ['기능 안내', '이 창에서 각 기능의 역할과 사용법을 확인할 수 있습니다.'],
    gameModeBtn: ['게임 HUD', '배경 그리드·스캔라인·네온 글로우로 3D 게임 같은 시각화 화면을 만듭니다.'],
    theme: ['체험 테마', 'K-CULTURE·TRAVEL·ART 등 테마 장소 목록입니다.'],
  };

  // 공통 프리미엄 데이터 카드 렌더러
  function dataCard(o) {
    return `<article class="data-card ${o.best ? 'best' : ''}">
      <div class="dc-head"><span class="dc-badge">${esc(o.badge || '•')}</span>
        <div class="dc-title"><b>${esc(o.title || '')}</b><small>${esc(o.sub || '')}</small></div></div>
      ${o.quote ? `<div class="dc-quote">${esc(o.quote)}</div>` : ''}
      ${o.metrics && o.metrics.length ? `<div class="dc-metrics">${o.metrics.map(m => `<span>${esc(m)}</span>`).join('')}</div>` : ''}
      ${o.chips && o.chips.length ? `<div class="dc-chips">${o.chips.map(c => `<span>${esc(c)}</span>`).join('')}</div>` : ''}
      ${o.actions ? `<div class="dc-actions">${o.actions}</div>` : ''}
    </article>`;
  }

  // 사용자 기본값 설정 (localStorage 영구 저장)
  const PREF_KEY = 'sc-prefs';
  function applySavedPrefs() {
    let p = {};
    try { p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); } catch (err) { p = {}; }
    if (p.radius != null && $('radius')) $('radius').value = p.radius;
    if (p.radius != null && $('radiusMap')) $('radiusMap').value = p.radius;
    if (p.provider && $('routeProvider')) $('routeProvider').value = p.provider;
    if (p.mapMode) state.mapMode = p.mapMode;
    if (p.voice != null) state.voiceGuide = p.voice === 'on';
    if (p.speed != null) { state.sim.speed = Number(p.speed) || 1; }
    if (p.lang && $('uiLang')) $('uiLang').value = p.lang;
    if (p.crowd != null) state.showCrowd = !!p.crowd;
  }
  function savePrefs() {
    const p = {
      radius: Number($('prefRadius').value) || 5,
      provider: $('prefProvider').value,
      mapMode: $('prefMapMode').value,
      voice: $('prefVoice').value,
      speed: Number($('prefSpeed').value) || 1,
      lang: $('prefLang').value,
      crowd: $('prefCrowd').checked,
    };
    localStorage.setItem(PREF_KEY, JSON.stringify(p));
    if (window.SeoulI18n && SeoulI18n.lang !== p.lang) SeoulI18n.setLang(p.lang);
    applySavedPrefs();
    if ($('scrubSpeed')) $('scrubSpeed').value = String(p.speed);
    if ($('simSpeed')) $('simSpeed').value = String(p.speed);
    if ($('voiceGuide')) $('voiceGuide').classList.toggle('active', state.voiceGuide);
    $('prefStatus').textContent = `저장됨 · 반경 ${p.radius}km · ${p.provider} · ${p.mapMode} · 음성 ${p.voice} · ${p.speed}x`;
    toast('설정을 저장했습니다.');
    renderCurrentMap();
  }
  $('prefSave').addEventListener('click', savePrefs);
  (function initPrefInputs() {
    let p = {};
    try { p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); } catch (err) { p = {}; }
    if (p.radius != null) $('prefRadius').value = p.radius;
    if (p.provider) $('prefProvider').value = p.provider;
    if (p.mapMode) $('prefMapMode').value = p.mapMode;
    if (p.voice) $('prefVoice').value = p.voice;
    if (p.speed) $('prefSpeed').value = p.speed;
    if (p.lang) $('prefLang').value = p.lang;
    if (p.crowd != null) $('prefCrowd').checked = !!p.crowd;
  })();

  // 도구 버튼 호출 도움말 + 전체 기능 안내 팝업
  function showFeatureTip(el) {
    const help = FEATURE_HELP[el.id]; if (!help) return;
    const tip = $('featureTip'); if (!tip) return;
    tip.innerHTML = `<b>${esc(help[0])}</b>${esc(help[1])}`;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const x = Math.max(10, Math.min(window.innerWidth - 290, r.left));
    tip.style.left = `${x}px`;
    tip.style.top = `${r.bottom + 8}px`;
  }
  function openFeatureHelp() {
    const body = $('featureHelpBody'); if (!body) return;
    $('featureHelpModal').hidden = false;
    $('featureHelpTitle').textContent = '기능 안내';
    body.innerHTML = Object.entries(FEATURE_HELP).map(([id, h]) =>
      `<button type="button" class="feature-help-item" data-feature="${esc(id)}">
        <b>${esc(h[0])}</b> — ${esc(h[1].slice(0, 90))}</button>`).join('');
    body.querySelectorAll('[data-feature]').forEach(b => b.addEventListener('click', () => {
      const h = FEATURE_HELP[b.dataset.feature];
      $('featureHelpTitle').textContent = h[0];
      body.innerHTML = `<p>${esc(h[1])}</p>
        <button type="button" class="feature-help-item" id="featureHelpBack">← 전체 기능 목록</button>`;
      $('featureHelpBack').addEventListener('click', openFeatureHelp);
    }));
  }
  document.addEventListener('mouseover', (e) => {
    const b = e.target.closest && e.target.closest('button[id]');
    if (b && FEATURE_HELP[b.id]) showFeatureTip(b);
  });
  document.addEventListener('mouseout', (e) => {
    const b = e.target.closest && e.target.closest('button[id]');
    if (b && FEATURE_HELP[b.id]) { const t = $('featureTip'); if (t) t.hidden = true; }
  });
  // 3D 게임 HUD 모드
  (function initGameHud() {
    const enabled = localStorage.getItem('sc-game-hud') !== '0';
    document.body.classList.toggle('game-hud', enabled);
    $('gameModeBtn').classList.toggle('active', enabled);
  })();
  $('gameModeBtn').addEventListener('click', () => {
    const on = !document.body.classList.contains('game-hud');
    document.body.classList.toggle('game-hud', on);
    $('gameModeBtn').classList.toggle('active', on);
    localStorage.setItem('sc-game-hud', on ? '1' : '0');
    toast(on ? '게임 HUD 시각화 모드를 켰습니다.' : '게임 HUD 모드를 껐습니다.');
  });
  $('featureHelpBtn').addEventListener('click', openFeatureHelp);
  $('featureHelpClose').addEventListener('click', () => { $('featureHelpModal').hidden = true; });
  $('topMoreBtn').addEventListener('click', () => {
    const m = $('topMoreMenu'); m.hidden = !m.hidden;
    $('topMoreBtn').classList.toggle('active', !m.hidden);
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#topMoreBtn') && !e.target.closest('#topMoreMenu')) {
      const m = $('topMoreMenu'); if (m) { m.hidden = true; $('topMoreBtn').classList.remove('active'); }
    }
  });

  const state = {
    parsed: null, routes: [], selectedRoute: null, startDate: null, tripId: null,
    mapMode: 'geo', gps: { used: false, source: null, accuracy: null },
    watchId: null, scrubTimer: null, voice: null, listening: false,
    density: null, transport: null, alarms: [], chat: [], weather: null, planPlaces: [], planCandidates: [], budgetPlan: null, events: [],
    sim: { playing:false, progress:0, speed:1, mode:'walking', modeOverride:null, timer:null, logged:-1 },
    deviation: { lastAlert: 0, nearest: 0 }, routeWizard: null, catFilter: new Set(), transitStops: [],
    kakaoKey: null, kakaoFailed: false, routeProvider: 'auto', routeGeometry: null, voiceGuide: false, map3dOn: false,
    mapZoom: 1, mapPan: { x: 0, y: 0 }, mapDragged: false, pickStart: false, planOnly: false,
    showCrowd: false, crowdHour: null
  };
  let lastPlaces = [], lastScores = [];
  let reportCache = {};
  let introContent = null, promoSetIndex = 0;
  let ytPlayer = null, ytApiPromise = null, promoAutoStart = false, currentPromoVideo = null;

  async function post(path, body) {
    const res = await fetch(path, { method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`${path} 오류: ${res.status}`);
    return res.json();
  }
  async function request(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`${path} 오류: ${res.status}`);
    return res.json();
  }
  function toast(msg) {
    const el = $('toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toast.timer); toast.timer = setTimeout(() => { el.hidden = true; }, 3200);
  }
  function setGpsStatus(text, kind) {
    const el = $('gpsStatus');
    el.innerHTML = `<span class="gps-pulse"></span>${esc(text)}`;
    el.className = 'gps-status' + (kind ? ' ' + kind : '');
  }

  /* ---------- 지도 ---------- */
  // 줌/팬: CSS 변환 대신 viewBox를 조정해 레이아웃이 깨지지 않게 한다.
  function applyMapTransform() {
    const svg = document.querySelector('#compass svg');
    if (!svg) return;
    const size = 600 / state.mapZoom;
    const vx = 300 - size / 2 + state.mapPan.x / state.mapZoom;
    const vy = 300 - size / 2 + state.mapPan.y / state.mapZoom;
    svg.setAttribute('viewBox', `${vx.toFixed(1)} ${vy.toFixed(1)} ${size.toFixed(1)} ${size.toFixed(1)}`);
    state.viewBox = { x: vx, y: vy, w: size, h: size };
    const label = $('zoomLabel');
    if (label) label.textContent = Math.round(state.mapZoom * 100) + '%';
    if (state.map3dOn) SeoulMap3D.follow(state.sim.progress);
    if ($('me3dCharacter')) updateMe3D();
  }
  function setZoom(next) {
    state.mapZoom = Math.min(3, Math.max(0.5, Number(next.toFixed(2))));
    applyMapTransform();
    if (lastPlaces.length) renderCurrentMap();  // 줌 수준에 따라 라벨/클러스터 재배치
  }

  // GPS 기준 실시간 거리·방위 계산 (Haversine)
  function geoDistance(lat1, lng1, lat2, lng2) {
    const R = 6371, rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
    const a = Math.sin(dLat / 2) ** 2
      + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  function geoBearing(lat1, lng1, lat2, lng2) {
    const rad = Math.PI / 180;
    const dLng = (lng2 - lng1) * rad;
    const y = Math.sin(dLng) * Math.cos(lat2 * rad);
    const x = Math.cos(lat1 * rad) * Math.sin(lat2 * rad)
      - Math.sin(lat1 * rad) * Math.cos(lat2 * rad) * Math.cos(dLng);
    return (Math.atan2(y, x) / rad + 360) % 360;
  }
  const DIRECTION_NAMES = ['북','북동','동','남동','남','남서','서','북서'];
  function directionOf(bearing) { return DIRECTION_NAMES[Math.round(bearing / 45) % 8]; }

  function renderCurrentMap() {
    // 입력값이 없으면 분석용 기본값만 사용하고 화면에는 비워둔다.
    const lat = Number($('lat').value) || 37.5665;
    const lng = Number($('lng').value) || 126.9780;
    const payload = {
      start: { latitude: lat, longitude: lng },
      radius_km: Number($('radius').value) || 5,
      places: (() => {
        const ids = new Set((state.planPlaces || []).map(p => p.id));
        ((state.density && state.density.sectors) || []).forEach(s =>
          (s.clusters || []).forEach(c => (c.places || []).forEach(p => ids.add(p.id))));
        return lastPlaces.filter(p => (!state.planOnly || ids.has(p.id))
          && (!state.catFilter.size || state.catFilter.has(p.category)))
          .map(p => {
            const d = geoDistance(lat, lng, p.lat, p.lng);
            const b = geoBearing(lat, lng, p.lat, p.lng);
            return { ...p, distance_km: Math.round(d * 100) / 100,
                     bearing: Math.round(b), direction: directionOf(b),
                     planMatched: ids.has(p.id) };
          })
          .sort((a, b) => a.distance_km - b.distance_km)
          .map((p, i) => ({ ...p, order: i + 1 }));
      })(), scores: lastScores, route: state.selectedRoute, routes: state.routes,
      zoom: state.mapZoom, accuracy: state.gps.accuracy, theme: document.body.dataset.theme,
      gps: state.gps, events: state.events, transit: state.transitStops,
      pathSegments: (state.routeGeometry && state.routeGeometry.segments) || [],
      scheduleTimeline: ((state.selectedRoute && state.selectedRoute.schedule || {}).timeline) || [],
      chunkLabels: (state.parsed && state.parsed.activities || []).reduce((acc, a) => {
        const key = a.location || a.place || a.keyword;
        if (key) acc[key] = a.keyword || a.category;
        return acc;
      }, {})
    };
    // 지도 컨트롤의 장소 선택기를 거리순으로 채운다.
    const selector = $('mapPlaceSelect');
    if (selector) {
      const current = selector.value;
      selector.innerHTML = '<option value="">장소 선택…</option>' + payload.places.map(p =>
        `<option value="${esc(p.id)}">${p.order}. ${esc(p.name)} · ${p.distance_km}km</option>`).join('');
      if (current && payload.places.some(p => p.id === current)) selector.value = current;
    }

    const routeSel = $('mapRouteSelect');
    if (routeSel) {
      routeSel.innerHTML = '<option value="">경로 선택…</option>' + (state.routes || []).map((r, i) =>
        `<option value="${i}"${r === state.selectedRoute ? ' selected' : ''}>${i + 1}위 · ${r.score}점 · ${r.total_distance_km}km</option>`).join('');
      if (state.selectedRoute) routeSel.value = String(Math.max(0, state.routes.indexOf(state.selectedRoute)));
    }

    state.currentPlaces = payload.places;
    renderRadiusList(payload.places);
    updateMe3D();

    // 경로 구간별 시간·이동수단·혼잡도를 지도 위 정보 스트립에 표시한다.
    const strip = $('routeInfoStrip');
    if (strip) {
      const modeNames = { walking: '도보', bus: '버스', subway: '지하철' };
      const segs = payload.pathSegments;
      strip.innerHTML = segs.length
        ? segs.map((s, i) => {
            const t = payload.scheduleTimeline[i];
            const crowd = Number(s.crowd);
            return `<span class="mode-${esc(s.mode || 'walking')}">${esc((t && t.estimated_start) || '')} ${esc(modeNames[s.mode] || s.mode || '도보')}${Number.isFinite(crowd) ? ` · 혼잡${crowd}%` : ''}</span>`;
          }).join('')
        : '';
    }
    if (state.kakaoKey && state.mapMode === 'geo' && !state.kakaoFailed) {
      SeoulMapHelper.useKakaoMap($('compass'), state.kakaoKey, payload.start, payload, (msg) => {
        state.kakaoFailed = true;
        SeoulCompassMap.renderGeo($('compass'), payload);
        applySimMarker();
        const badge = document.getElementById('mapProviderBadge');
        if (badge) badge.textContent = '카카오 로드 실패 → SVG';
        toast(msg);
      });
    } else if (state.mapMode === 'geo') SeoulCompassMap.renderGeo($('compass'), payload);
    else SeoulCompassMap.render($('compass'), payload);
    applySimMarker();
    applyMapTransform();
    $('mapModeGeo').classList.toggle('active', state.mapMode === 'geo');
    $('mapModePolar').classList.toggle('active', state.mapMode === 'polar');
    const name = $('locationName').value;
    $('mapCaption').textContent = name
      ? `${name} 기준 · 360도 스캔${state.gps.used ? ' · GPS' : ''}`
      : '출발지 미설정 · GPS 또는 지도 선택';
    updateMetrics();
  }

  function updateMetrics() {
    const set = (id, v) => { const e = $(id); if (e) e.textContent = v; };
    const w = state.weather || {};
    set('metricWeather', w.temperature != null ? `${w.temperature}° ${w.condition || ''}` : '--');
    const g = state.gps || {};
    set('metricGps', g.used ? `${Number(g.latitude).toFixed(3)}, ${Number(g.longitude).toFixed(3)}`
      : ($('lat').value ? '지도 지정' : '미설정'));
    set('metricRoutes', `${(state.routes || []).length}건`);
    const badge = $('routeProviderBadge');
    set('metricProvider', badge && badge.textContent ? badge.textContent.split(' · ')[0] : '-');
    set('metricPlaces', `${(state.currentPlaces || []).length}곳`);
    set('metricTime', new Date().toLocaleTimeString('ko-KR', { hour:'2-digit', minute:'2-digit', hour12:false }));
  }

  /* ---------- 일정표 ---------- */
  function renderSchedule() {
    SeoulScheduleView.render($('scheduleTable').querySelector('tbody'), $('conflicts'),
      state.selectedRoute && state.selectedRoute.schedule, {
        onSelect: (index) => {
          if (!state.selectedRoute || !state.parsed) return;
          const node = state.selectedRoute.nodes[index];
          SeoulScheduleView.renderDetail($('scheduleDetail'), {
            activity: state.parsed.activities[index], place: node.place, node, candidates: lastPlaces
          }, { onPlaceChange: (place) => {
            node.place = place; node.distance_km = place.distance_km;
            node.travel_minutes = place.distance_km ? Math.max(1, Math.round(place.distance_km / 5 * 60)) : 0;
            revalidate(); renderCurrentMap(); toast(`장소를 ${place.name}(으)로 변경했습니다.`);
          }});
        },
        onTimeChange: (index, value) => {
          if (!state.parsed || !state.parsed.activities[index]) return;
          state.parsed.activities[index].start_time = value;
          state.parsed.activities[index].fixed_time = true;
          revalidate(); toast('시간을 수정하고 일정을 다시 검증했습니다.');
        }
      });
    renderScrubber();
  }

  async function revalidate() {
    if (!state.selectedRoute) return;
    try {
      const result = await post('/api/schedule/validate', {
        activities: state.parsed.activities, route: state.selectedRoute });
      state.selectedRoute.schedule = result;
      renderSchedule();
      SeoulRouteView.renderReport($('reportBody'), reportFor(state.selectedRoute));
      renderCharts(lastPlaces, lastScores);
    } catch (err) { toast(err.message || '일정 검증에 실패했습니다.'); }
  }

  /* ---------- 타임라인 스크러버 ---------- */
  function toMinutes(v) { if (!v) return null; const p = String(v).split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
  function fromMinutes(m) { return `${String(Math.floor(m / 60) % 24).padStart(2,'0')}:${String(m % 60).padStart(2,'0')}`; }

  function renderScrubber() {
    const rows = (state.selectedRoute && state.selectedRoute.schedule
      && state.selectedRoute.schedule.timeline) || [];
    if (!rows.length) {
      $('scrubSlider').max = 100; $('scrubSlider').value = 0;
      $('scrubTime').textContent = '09:00';
      $('scrubLabel').textContent = '일정을 분석하면 타임라인이 생성됩니다.';
      return;
    }
    const start = rows.map(r => toMinutes(r.estimated_start)).filter(v => v != null);
    const end = rows.map(r => toMinutes(r.estimated_end)).filter(v => v != null);
    const lo = Math.min(...start), hi = Math.max(...end);
    $('scrubSlider').min = lo; $('scrubSlider').max = Math.max(lo + 1, hi);
    $('scrubSlider').value = lo;
    updateScrub(lo, rows);
  }

  function updateScrub(minute, rows) {
    rows = rows || (state.selectedRoute && state.selectedRoute.schedule
      && state.selectedRoute.schedule.timeline) || [];
    $('scrubTime').textContent = fromMinutes(minute);
    let active = -1;
    rows.forEach((r, i) => {
      const s = toMinutes(r.estimated_start), e = toMinutes(r.estimated_end);
      if (s != null && e != null && minute >= s && minute < e) active = i;
    });
    const current = rows[active];
    $('scrubLabel').textContent = current
      ? `${current.category} · ${current.place || ''} · ${current.estimated_start}~${current.estimated_end}`
      : '이동 또는 대기 구간';
    document.querySelectorAll('#compass .route-node').forEach((n, i) => n.classList.toggle('active', i === active));
    state.crowdHour = Math.floor(minute / 60) % 24;
    renderCrowdLayer();
  }

  // 시간별 혼잡 구역 오버레이 (지도 종류와 무관하게 좌표를 투영한다)
  function crowdProject(lat, lng, rect) {
    if (SeoulMapHelper.isKakao && SeoulMapHelper.isKakao() && SeoulMapHelper.getMap()) {
      const map = SeoulMapHelper.getMap(), b = map.getBounds && map.getBounds();
      const mapEl = document.querySelector('#compass .kakao-map');
      if (b && mapEl) {
        const ne = b.getNorthEast(), sw = b.getSouthWest();
        const neLat = ne.getLat ? ne.getLat() : ne.lat();
        const neLng = ne.getLng ? ne.getLng() : ne.lng();
        const swLat = sw.getLat ? sw.getLat() : sw.lat();
        const swLng = sw.getLng ? sw.getLng() : sw.lng();
        const mr = mapEl.getBoundingClientRect();
        return { x: mr.left - rect.left + (lng - swLng) / Math.max(1e-9, neLng - swLng) * mr.width,
                 y: mr.top - rect.top + (neLat - lat) / Math.max(1e-9, neLat - swLat) * mr.height };
      }
    }
    const cfg = inputs();
    const p = SeoulCompassMap.projectForSim({ lat, lng },
      { latitude: cfg.lat, longitude: cfg.lng }, cfg.radius);
    const vb = state.viewBox || { x: 0, y: 0, w: 600, h: 600 };
    return { x: (p.x - vb.x) / vb.w * rect.width, y: (p.y - vb.y) / vb.h * rect.height };
  }
  function renderCrowdLayer() {
    const layer = $('crowdLayer'); if (!layer) return;
    layer.hidden = !state.showCrowd;
    if (!state.showCrowd) return;
    const hour = state.crowdHour != null ? state.crowdHour : new Date().getHours();
    const rect = $('map').getBoundingClientRect();
    const circles = (state.currentPlaces || []).filter(p =>
      p.crowd_by_hour && p.crowd_by_hour[hour] != null).map(p => {
      const pt = crowdProject(p.lat, p.lng, rect);
      if (pt.x < 0 || pt.x > rect.width || pt.y < 0 || pt.y > rect.height) return '';
      const c = Number(p.crowd_by_hour[hour]);
      const color = c >= 70 ? '#c4665a' : c >= 40 ? '#d9a441' : '#3ba58e';
      const r = 10 + c * 0.32;
      return `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${r.toFixed(1)}"
        fill="${color}" fill-opacity=".2" stroke="${color}" stroke-opacity=".7" stroke-width="1.5"/>
        <text x="${pt.x.toFixed(1)}" y="${(pt.y + 3).toFixed(1)}">${c}%</text>`;
    }).join('');
    layer.innerHTML = `<svg viewBox="0 0 ${Math.max(1, rect.width)} ${Math.max(1, rect.height)}">${circles}</svg>`;
  }
  $('crowdBtn').addEventListener('click', () => {
    state.showCrowd = !state.showCrowd;
    $('crowdBtn').classList.toggle('active', state.showCrowd);
    renderCrowdLayer();
    mapGuideSay(state.showCrowd ? '시간별 혼잡 구역을 지도에 표시했습니다.'
      : '혼잡 구역 표시를 끄겠습니다.');
  });

  $('simHelpBtn').addEventListener('click', () => {
    const pop = $('simHelpPop'); pop.hidden = !pop.hidden;
    $('simHelpBtn').classList.toggle('active', !pop.hidden);
  });
  // 타임라인 시간을 경로 진행률로 바꿔 지도 마커·캐릭터를 실제로 움직인다.
  function applyScrubToSim(minute) {
    const lo = Number($('scrubSlider').min), hi = Number($('scrubSlider').max);
    if (hi > lo) state.sim.progress = Math.max(0, Math.min(1, (minute - lo) / (hi - lo)));
    state.sim.playing = true;
    updateSimUI();
  }
  $('scrubSlider').addEventListener('input', () => {
    const v = Number($('scrubSlider').value);
    updateScrub(v);
    applyScrubToSim(v);
  });
  $('scrubPlay').addEventListener('click', () => {
    if (state.scrubTimer) {
      clearInterval(state.scrubTimer); state.scrubTimer = null;
      state.sim.playing = false;
      $('scrubPlay').textContent = '▶ 재생';
      updateSimUI();
      return;
    }
    const lo = Number($('scrubSlider').min), hi = Number($('scrubSlider').max);
    if (lo >= hi) { toast('재생할 일정이 없습니다.'); return; }
    simPause();  // 독립 시뮬레이션 타이머와 충돌하지 않게 정지
    $('scrubPlay').textContent = '❚❚ 정지';
    state.sim.playing = true;
    state.scrubTimer = setInterval(() => {
      let v = Number($('scrubSlider').value) + 5 * (state.sim.speed || 1);
      if (v > hi) v = lo;
      $('scrubSlider').value = v;
      updateScrub(v);
      applyScrubToSim(v);
    }, 120);
  });

  /* ---------- 시각화 ---------- */
  function renderPlaceList(places) {
    const box = $('placeListPanel');
    if (!box) return;
    $('placeCount').textContent = `${places.length}곳`;
    box.innerHTML = places.length
      ? `<table class="place-table"><thead><tr><th>장소</th><th>업종</th><th>거리</th><th>평점</th><th>영업</th><th>요금</th><th>혼잡</th></tr></thead><tbody>
        ${places.map(p => {
          const crowd = p.crowd_by_hour ? Math.round(Object.values(p.crowd_by_hour).reduce((a,b)=>a+b,0) / Object.values(p.crowd_by_hour).length) : '-';
          return `<tr data-place="${esc(p.id)}"><td><b>${esc(p.name)}</b><br><small>${esc(p.address || '')}</small></td><td>${esc(p.category)}</td>
            <td>${p.distance_km}km</td><td>★ ${p.rating}</td><td>${esc(p.hours || '-')}</td>
            <td>${p.fee_krw || 0}원</td><td>${crowd}%</td></tr>`;
        }).join('')}</tbody></table>`
      : '<p class="hint">검색 결과가 없습니다.</p>';
    // 목록 행을 누르면 해당 장소를 지도에서 강조하고 상세를 연다.
    box.querySelectorAll('tr[data-place]').forEach(row => row.addEventListener('click', () => {
      box.querySelectorAll('tr.spotlight').forEach(r => r.classList.remove('spotlight'));
      row.classList.add('spotlight');
      const place = places.find(p => p.id === row.dataset.place);
      if (place) showPlacePopover(place);
    }));
  }

  // 통합 인사이트 맵: 8방향 점수 + 장소 분포 + 추천 경로를 하나의 SVG로 합성한다.
  function renderVizHero(places, scores) {
    const host = $('vizHeroMap'); if (!host) return;
    const R = 96, cx = 120, cy = 120;
    const maxD = Math.max(1, ...places.map(p => Number(p.distance_km) || 0));
    const colors = ['#b45f54','#c08a4a','#b8914e','#6f9b6a','#2f8f83','#5479b0','#6b5ba8','#9b6aa0'];
    const names = ['북','북동','동','남동','남','남서','서','북서'];
    const sectors = names.map((n, i) => {
      const a0 = (i * 45 - 22.5 - 90) * Math.PI / 180;
      const a1 = (i * 45 + 22.5 - 90) * Math.PI / 180;
      const x0 = cx + R * Math.cos(a0), y0 = cy + R * Math.sin(a0);
      const x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1);
      const score = Number(scores[n] || 0);
      const op = 0.07 + Math.min(0.4, score / 180);
      return `<path d="M${cx} ${cy} L${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z"
        fill="${colors[i]}" opacity="${op.toFixed(2)}"><title>${n} ${score}점</title></path>`;
    }).join('');
    const pos = (p) => {
      const a = ((Number(p.bearing) || 0) - 90) * Math.PI / 180;
      const r = 16 + (Number(p.distance_km) || 0) / maxD * (R - 22);
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    const dots = places.slice(0, 60).map(p => {
      const [x, y] = pos(p);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="${colors[Math.floor(((p.bearing||0)+22.5)%360/45)%8]}" opacity=".85"><title>${esc(p.name)} · ${p.distance_km}km</title></circle>`;
    }).join('');
    const routeNodes = (state.selectedRoute && state.selectedRoute.nodes) || [];
    const line = routeNodes.length > 1
      ? `<polyline points="${routeNodes.map(n => pos(n.place).map(v=>v.toFixed(1)).join(',')).join(' ')}"
           fill="none" stroke="#b5893f" stroke-width="2" stroke-dasharray="5 3" opacity=".95"/>`
      : '';
    host.innerHTML = `<svg viewBox="0 0 240 240" role="img" aria-label="방향·장소·경로 통합 인사이트 맵">
      <circle cx="${cx}" cy="${cy}" r="${R + 8}" fill="none" stroke="var(--line)" stroke-dasharray="2 6"/>
      ${sectors}${dots}${line}
      <circle cx="${cx}" cy="${cy}" r="14" fill="var(--solid)" stroke="var(--gold)" stroke-width="1.5"/>
      <text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="9" font-weight="800" fill="var(--gold)">${places.length}</text>
      ${names.map((n,i) => { const a = (i*45-90)*Math.PI/180;
        return `<text x="${(cx+(R+18)*Math.cos(a)).toFixed(1)}" y="${(cy+(R+18)*Math.sin(a)).toFixed(1)}"
          text-anchor="middle" font-size="8" fill="${colors[i]}">${n}</text>`; }).join('')}
    </svg>`;
  }

  function renderCharts(places, scores) {
    const conflicts = (state.selectedRoute && state.selectedRoute.schedule
      && state.selectedRoute.schedule.conflicts
      && state.selectedRoute.schedule.conflicts.length) || 0;
    SeoulCharts.kpis($('kpiGrid'), { places, routes: state.routes, conflicts, scores });
    renderVizHero(places, scores);
    renderPlaceList(places);
    SeoulCharts.donut($('categoryDonut'), places);
    SeoulCharts.orbit($('directionOrbit'), scores);
    SeoulCharts.rose($('directionRose'), scores);
    SeoulCharts.bars($('scoreBars'), scores);
    $('directionScores').innerHTML = Object.entries(scores).sort((a,b)=>b[1]-a[1])
      .map(([n,v]) => `<span>${esc(n)} ${v}점</span>`).join('');
    SeoulCharts.routeRadar($('routeRadar'), state.routes);
    SeoulCharts.flowRibbon($('flowRibbon'), state.selectedRoute);
    SeoulCharts.routeProfile($('routeProfile'), state.selectedRoute);
    SeoulCharts.horizon($('crowdHorizon'), state.selectedRoute);
    SeoulCharts.heat($('crowdHeat'), state.selectedRoute);
    SeoulCharts.timelineRibbon($('timelineRibbon'), state.selectedRoute && state.selectedRoute.schedule);
    const routeScores = {}; state.routes.forEach((r,i)=>{ routeScores[`${i+1}위`] = r.score; });
    SeoulCharts.bars($('routeQuality'), routeScores);
    SeoulCharts.gauge($('scoreGauge'), state.selectedRoute && state.selectedRoute.score);
    SeoulCharts.priceDistribution($('priceDistribution'), places);
    SeoulCharts.ratingRanking($('ratingRanking'), places);
    SeoulCharts.congestionCurve($('congestionCurve'), places);
    SeoulCharts.segmentTimeStack($('segmentTimeStack'), state.selectedRoute);
    SeoulCharts.treemap($('treemap'), places);
    SeoulCharts.sunburst($('sunburst'), places);
    SeoulCharts.networkGraph($('networkGraph'), state.selectedRoute);
    SeoulCharts.parallelCoords($('parallelCoords'), state.routes);
    SeoulCharts.waterfall($('waterfall'), state.selectedRoute);
    SeoulCharts.calendarHeat($('calendarHeat'), state.weather);
    SeoulCharts.gantt($('gantt'), state.selectedRoute);
    SeoulCharts.boxplot($('boxplot'), places);
    SeoulCharts.slopegraph($('slopegraph'), state.routes);
    SeoulCharts.sankeyFlow($('sankeyFlow'), state.selectedRoute);
    SeoulCharts.radialTimeline($('radialTimeline'), state.selectedRoute);
    SeoulCharts.streamProfile($('streamProfile'), places);
  }

  function reportFor(route) {
    if (!route) return null;
    const key = route.score + '-' + route.nodes.map(n => n.place.id).join(',');
    if (!reportCache[key]) reportCache[key] = route.report || {
      recommended_direction: route.direction, route_score: route.score,
      interest_satisfaction: route.score, places: route.nodes.map(n => n.place.name),
      timeline: (route.schedule || {}).timeline || [], total_travel_minutes: route.total_travel_minutes,
      total_activity_minutes: 0, estimated_transport_cost_krw: null,
      estimated_facility_cost_krw: route.estimated_cost_krw, reasons: [],
      conflicts: (route.schedule || {}).conflicts || [], data_confidence: route.data_confidence,
      cautions: ['직선거리 기반 추정입니다. 실제 경로는 확인이 필요합니다.'], alternatives: []
    };
    return reportCache[key];
  }

  /* ---------- 전문가용 플랜 패널 ---------- */
  // 플랜 구조 화면에서 활동별 후보 장소를 수동으로 선택한다.
  async function selectPlanPlace(groupIndex, placeId) {
    const group = (state.planCandidates || [])[groupIndex];
    const place = group && (group.candidates || []).find(p => p.id === placeId);
    if (!place || !state.selectedRoute || !state.selectedRoute.nodes[groupIndex]) return;
    group.selected_id = placeId;
    const node = state.selectedRoute.nodes[groupIndex];
    node.place = place;
    node.distance_km = place.distance_km;
    const mode = (state.selectedRoute.transport_mode || 'walking');
    const speed = ({ walking: 5, bus: 20, subway: 30 })[mode] || 5;
    node.travel_minutes = Math.max(1, Math.round(place.distance_km / speed * 60));
    await revalidate();
    await loadRouteGeometry();
    renderParsedPlan();
    toast(`${group.label} 장소를 ${place.name}(으)로 변경했습니다.`);
  }

  function renderParsedPlan() {
    const box = $('parsedPlan');
    const p = state.parsed;
    if (!p) { box.innerHTML = '<p class="hint">분석 후 구조화 결과가 표시됩니다.</p>'; return; }
    const item = (label, value) => `<div><b>${esc(label)}</b><span>${esc(value || '-')}</span></div>`;
    const planRows = (p.activities || []).map((a, i) => {
      const start = a.start_time || a.earliest_start || a.preferred_time || '-';
      let end = '-';
      if (start !== '-') {
        const [h, m] = start.split(':').map(Number);
        const total = h * 60 + m + (a.duration_minutes || 60);
        end = `${String(Math.floor(total / 60) % 24).padStart(2,'0')}:${String(total % 60).padStart(2,'0')}`;
      }
      return `<tr><td>${i + 1}</td><td>${esc(a.keyword || a.category)}</td>
        <td>${esc(p.travel_date || '-')}</td><td>${esc(start)} ~ ${esc(end)}</td>
        <td>${esc(a.location || a.place || '-')}</td><td>${esc(a.category)}</td>
        <td>${esc((p.special_notes || []).join(' · ') || '-')}</td>
        <td>${a.fixed_time ? '고정' : '추정'}</td></tr>`;
    }).join('');
    box.innerHTML = `<div class="detail-grid">
      ${item('날짜', p.travel_date || '미지정')}
      ${item('예산', p.budget_krw ? `${p.budget_krw}원` : '미지정')}
      ${item('목적', (p.purpose || []).join(' · '))}
      ${item('특이사항', (p.special_notes || []).join(' · '))}
    </div>
    <div class="chunk-title">플랜 구조 데이터 <span>${(p.activities || []).length}개 항목</span></div>
    <div class="table-wrap"><table class="plan-table"><thead><tr><th>#</th><th>활동</th><th>날짜</th><th>시간</th><th>장소</th><th>목적</th><th>특이사항</th><th>구분</th></tr></thead>
      <tbody>${planRows}</tbody></table></div>
    <div class="chunk-title">활동별 장소 선택 <span>후보를 클릭하면 일정·경로에 반영됩니다</span></div>
    <div id="planPlaceChoices" class="plan-choices"></div>
    <div class="chunk-title">입력 청크 <span>${(p.chunks || []).length}개 · 클릭하여 편집</span></div>
    <div class="chunk-row">${(p.chunks || []).map((c, i) => `<button class="chunk chunk-${esc(c.type)} chunk-edit" type="button" data-chunk="${i}" title="${esc(c.type)}">
      <b>${esc(c.type)}</b>${esc(c.text)}<i>→ ${esc(c.value)}</i></button>`).join('') || '<span class="hint">청크 없음</span>'}</div>
    <div class="chunk-editor" hidden>
      <div class="grid-form">
        <div><label>타입</label><select class="ce-type"><option value="date">date</option><option value="time">time</option><option value="place">place</option><option value="activity">activity</option><option value="note">note</option></select></div>
        <div><label>원문</label><input class="ce-text" /></div>
        <div><label>정규값</label><input class="ce-value" /></div>
      </div>
      <div class="detail-actions"><button class="primary ce-apply" type="button">적용</button>
        <button class="danger ce-delete" type="button">삭제</button><button class="ghost ce-close" type="button">닫기</button></div>
    </div>
    <div class="detail-actions"><button class="ghost chunk-add" type="button">+ 청크 추가</button>
      <button class="ghost json-toggle" type="button">원본 JSON 보기</button></div>
    <pre class="json-view" hidden>${esc(JSON.stringify(p, null, 2))}</pre>`;

    // 활동별 후보 장소 목록과 수동 선택 버튼을 채운다.
    const choiceBox = box.querySelector('#planPlaceChoices');
    if (choiceBox) {
      choiceBox.innerHTML = (state.planCandidates || []).map(group => {
        const list = (group.candidates || []).map(place => `
          <button type="button" class="place-choice${place.id === group.selected_id ? ' selected' : ''}"
            data-group="${group.index}" data-id="${esc(place.id)}"
            title="${esc(place.category)} · ${place.distance_km}km · ${place.score || 0}점">
            ${esc(place.name)} <small>${place.distance_km}km · ${place.score || 0}점</small>
          </button>`).join('');
        return `<div class="choice-group">
          <div class="choice-head">${group.index + 1}. ${esc(group.label)} <span>${esc(group.time || '시간 미지정')}</span></div>
          <div class="choice-list">${list || '<span class="hint">후보 장소가 없습니다.</span>'}</div>
        </div>`;
      }).join('');
      choiceBox.querySelectorAll('.place-choice').forEach(button =>
        button.addEventListener('click', () => selectPlanPlace(Number(button.dataset.group), button.dataset.id)));
    }

    const btn = box.querySelector('.json-toggle');
    const view = box.querySelector('.json-view');
    btn.addEventListener('click', () => {
      view.hidden = !view.hidden;
      btn.textContent = view.hidden ? '원본 JSON 보기' : '원본 JSON 숨기기';
    });

    // 청크 편집기
    const editor = box.querySelector('.chunk-editor');
    const typeSel = box.querySelector('.ce-type');
    const textInput = box.querySelector('.ce-text');
    const valueInput = box.querySelector('.ce-value');
    let editing = null;

    function openChunk(i) {
      editing = i;
      const chunk = (p.chunks || [])[i];
      if (!chunk) return;
      typeSel.value = chunk.type; textInput.value = chunk.text; valueInput.value = chunk.value;
      editor.hidden = false;
    }
    box.querySelectorAll('.chunk-edit').forEach(chip => chip.addEventListener('click', () => openChunk(Number(chip.dataset.chunk))));
    box.querySelector('.ce-close').addEventListener('click', () => { editor.hidden = true; editing = null; });
    box.querySelector('.chunk-add').addEventListener('click', () => {
      p.chunks = p.chunks || [];
      p.chunks.push({ type:'note', start:9999, text:'새 청크', value:'확인 필요' });
      renderParsedPlan();
      toast('청크를 추가했습니다. 내용을 편집해 주세요.');
    });
    box.querySelector('.ce-delete').addEventListener('click', () => {
      if (editing == null) return;
      p.chunks.splice(editing, 1);
      editor.hidden = true; editing = null;
      renderParsedPlan(); toast('청크를 삭제했습니다.');
    });
    box.querySelector('.ce-apply').addEventListener('click', () => {
      if (editing == null) return;
      const chunk = p.chunks[editing];
      const oldValue = chunk.value, oldType = chunk.type;
      chunk.type = typeSel.value; chunk.text = textInput.value.trim(); chunk.value = valueInput.value.trim();
      applyChunkToPlan(p, chunk, oldType, oldValue);
      editor.hidden = true; editing = null;
      renderParsedPlan();
      if (state.selectedRoute) revalidate();
      toast('청크를 반영했습니다.');
    });
  }

  // 편집된 청크 값을 플랜 구조 데이터에 반영한다.
  function applyChunkToPlan(plan, chunk, oldType, oldValue) {
    if (oldType === 'date') plan.travel_date = chunk.value;
    if (oldType === 'time') {
      (plan.activities || []).forEach(a => {
        ['start_time', 'earliest_start', 'preferred_time'].forEach(k => {
          if (a[k] === oldValue) a[k] = chunk.value;
        });
      });
    }
    if (oldType === 'place') {
      (plan.activities || []).forEach(a => { if (a.place === oldValue) a.place = chunk.value; });
    }
    if (oldType === 'note') {
      plan.special_notes = (plan.special_notes || []).map(n => n === oldValue ? chunk.value : n);
      if (!plan.special_notes.includes(chunk.value)) plan.special_notes.push(chunk.value);
    }
    if (oldType === 'activity') {
      (plan.activities || []).forEach(a => {
        if (a.keyword === oldValue || a.category === oldValue) a.keyword = chunk.value;
      });
    }
    state.startDate = plan.travel_date || state.startDate;
  }

  function renderDensity(data) {
    state.density = data;
    renderPlanPlaces(data);
    const box = $('densityList');
    const sectors = (data && data.sectors) || [];
    if (!sectors.length) { box.innerHTML = '<p class="hint">분석 후 밀집도가 표시됩니다.</p>'; return; }
    box.innerHTML = sectors.map((s, i) => {
      const clusters = s.clusters || [];
      const maxCount = Math.max(...clusters.map(c => c.count), 1);
      return `<article class="route-card" data-density="${i}" style="--card-accent:${['#b8914e','#2f8f83','#b45f54'][i%3]}">
        <h3>${esc(s.time || '시간 미정')} · ${esc(s.category || '')} · 총 ${s.total_places}곳</h3>
        ${clusters.map((c, j) => `<div class="density-row">
          <span>${esc(c.direction)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${(c.count / maxCount * 100).toFixed(0)}%;--bar-color:${['#b8914e','#2f8f83','#b45f54','#6f9b6a','#b45f54','#8a76ad','#5479b0','#9b6aa0'][j%8]}"></div></div>
          <span>${c.count}곳 · ${c.avg_score}점</span>
          <button class="ghost select-density" type="button" data-density="${i}" data-cluster="${j}">선택</button>
        </div>`).join('') || '<p class="hint">구역 데이터 없음</p>'}
        <p class="hint">${(s.top_places || []).slice(0,3).map(p => esc(p.name)).join(' · ')}</p>
      </article>`;
    }).join('');
    box.querySelectorAll('.select-density').forEach(btn => btn.addEventListener('click', async () => {
      const i = Number(btn.dataset.density);
      const j = Number(btn.dataset.cluster);
      await analyzeTransport(sectors[i]);
      toast(`${sectors[i].clusters[j].direction} 방향 경로를 분석했습니다.`);
    }));
  }

  function renderPlanPlaces(data) {
    const box = $('planPlaceList'); if (!box) return;
    const all = new Map();
    // 우선 다중 조건 검색 결과를 쓰고, 없으면 밀집도 결과에서 모은다.
    (state.planPlaces || []).forEach(p => all.set(p.id, p));
    if (!all.size) {
      const sectors = (data && data.sectors) || [];
      sectors.forEach(s => (s.clusters || []).forEach(c => (c.places || []).forEach(p => all.set(p.id, p))));
    }
    const places = Array.from(all.values()).sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
    $('planPlaceCount').textContent = `전체 ${places.length}곳`;
    box.innerHTML = places.length
      ? `<table class="place-table"><thead><tr><th>장소</th><th>업종</th><th>방향</th><th>거리</th><th>점수</th></tr></thead><tbody>
        ${places.map(p => `<tr><td><b>${esc(p.name)}</b></td><td>${esc(p.category)}</td><td>${esc(p.direction)}</td>
          <td>${p.distance_km}km</td><td>${p.score != null ? `${p.score}점` : '-'}</td></tr>`).join('')}</tbody></table>`
      : '<p class="hint">플랜 관련 장소가 없습니다.</p>';
  }

  // 예산(제품 가격) 기준 장소 구성 결과를 출력한다. 샘플 데이터만 사용한다.
  function renderBudgetPlan(data) {
    const box = $('budgetPlan'), summary = $('budgetSummary');
    if (!box) return;
    if (!data) { box.innerHTML = '<p class="hint">예산을 입력하면 장소를 구성합니다.</p>'; return; }
    summary.textContent = `${data.spent_krw}/${data.budget_krw}원 · 잔여 ${data.remaining_krw}원`;
    box.innerHTML = data.selected.length
      ? `<table class="place-table"><thead><tr><th>장소</th><th>제품</th><th>가격</th><th>점수</th></tr></thead><tbody>
          ${data.selected.map(p => `<tr><td><b>${esc(p.name)}</b></td><td>${esc(p.chosen_product)}</td>
            <td>${p.chosen_price_krw}원</td><td>${p.score || 0}점</td></tr>`).join('')}</tbody></table>
          ${(data.skipped || []).length ? `<p class="hint">예산 초과로 제외: ${data.skipped.map(p => `${esc(p.name)} ${p.price_krw}원`).join(', ')}</p>` : ''}
          <p class="hint">${esc(data.note)}</p>`
      : '<p class="hint">예산 내에 구성 가능한 장소가 없습니다.</p>';
  }

  async function analyzeTransport(sector) {
    const cfg = inputs();
    const activities = (state.parsed && state.parsed.activities) || [];
    try {
      const data = await post('/api/routes/options', {
        latitude: cfg.lat, longitude: cfg.lng, radius_km: cfg.radius,
        transport_modes: cfg.modes, activities });
      state.transport = data;
      const it = data.itinerary || {};
      const summary = $('itinerarySummary');
      if (summary) summary.innerHTML = it.steps && it.steps.length
        ? `<div class="itinerary-title">최적 이동수단 조합</div>
           <div class="itinerary-chips">${it.steps.map(s =>
             `<span class="mode-${esc(s.mode)}">${s.order}. ${esc(s.label)} ${s.minutes}분</span>`).join('')}</div>
           <div class="itinerary-total">총 ${it.total_minutes}분 · ${it.total_fare_krw}원 · 사용 수단 ${(it.modes_used || []).join(' → ')}</div>`
        : '';
      const chosen = (it.steps || []).map(s => s.mode);
      const box = $('transportList');
      box.innerHTML = (data.options || []).map(o => `<article class="route-card">
        <h3>${o.order}순서 · ${esc(o.place)} · ${o.distance_km}km</h3>
        ${o.modes.map(m => `<div class="bar-row${chosen[o.order - 1] === m.mode ? ' chosen' : ''}"><span>${esc(m.label || m.mode)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100,m.score).toFixed(0)}%;--bar-color:${chosen[o.order - 1] === m.mode ? '#b8914e' : '#2f8f83'}"></div></div>
          <span>${m.minutes}분 · ${m.fare_krw}원 · 혼잡 ${m.crowd}%</span></div>`).join('')}
      </article>`).join('');
    } catch (err) { toast(err.message || '이동수단 분석 실패'); }
  }

  async function renderWeather() {
    const cfg = inputs();
    const targetDate = state.startDate || cfg.date;
    try {
      const w = await request(`/api/weather?latitude=${cfg.lat}&longitude=${cfg.lng}${targetDate ? '&date='+targetDate : ''}&_=${Date.now()}`);
      state.weather = w;
      $('weatherBox').innerHTML = `<div class="detail-grid">
        <div><b>기온</b><span>${w.temperature}°C</span></div>
        <div><b>상태</b><span>${esc(w.condition)}</span></div>
        <div><b>출처</b><span>${esc(w.source)} · 실시간</span></div>
        <div><b>갱신</b><span>${new Date().toLocaleTimeString('ko-KR', { hour12: false })}</span></div>
        <div><b>권장</b><span>${w.indoor_recommended ? '실내 중심' : '실외 가능'}</span></div>
      </div><p class="hint">${w.indoor_recommended ? '실내 장소를 우선 적용했습니다.' : '야외 일정 유지가 가능합니다.'}</p>
      <ul>${(w.advice || []).map(a => `<li>${esc(a)}</li>`).join('')}</ul>`;
    } catch (err) { $('weatherBox').textContent = err.message; }
  }

  function renderAlarms() {
    const rows = (state.selectedRoute && state.selectedRoute.schedule && state.selectedRoute.schedule.timeline) || [];
    const box = $('alarmList');
    if (!rows.length) { box.innerHTML = '<p class="hint">일정 분석 후 알람이 생성됩니다.</p>'; return; }
    state.alarms = rows.map(r => ({ ...r, remaining: (r.duration_minutes || 60) * 60, running: false, timer: null, warned: false }));
    box.innerHTML = state.alarms.map((a, i) => `<article class="route-card" data-alarm="${i}">
      <h3>${esc(a.category)} · ${esc(a.place)}</h3>
      <p>${esc(a.estimated_start)} ~ ${esc(a.estimated_end)} · ${a.duration_minutes}분</p>
      <div class="bar-track"><div class="bar-fill alarm-bar" style="width:100%;--bar-color:#b8914e"></div></div>
      <p class="alarm-time">남은 시간 ${Math.floor(a.remaining/60)}분</p>
      <div class="detail-actions"><button class="primary alarm-start" type="button">시작</button>
      <button class="ghost alarm-return" type="button">복귀/완료</button></div>
    </article>`).join('');
    box.querySelectorAll('.alarm-start').forEach(btn => btn.addEventListener('click', () => {
      const i = Number(btn.closest('[data-alarm]').dataset.alarm);
      startAlarm(i);
    }));
    box.querySelectorAll('.alarm-return').forEach(btn => btn.addEventListener('click', () => {
      const i = Number(btn.closest('[data-alarm]').dataset.alarm);
      stopAlarm(i);
    }));
  }

  function startAlarm(i) {
    const a = state.alarms[i];
    if (!a || a.running) return;
    a.running = true; a.warned = false;
    toast(`${a.place} 알람을 시작했습니다.`);
    a.timer = setInterval(() => {
      a.remaining -= 1;
      const half = (a.duration_minutes || 60) * 30;
      if (!a.warned && a.remaining <= half) {
        a.warned = true;
        toast(`⏰ ${a.place} 왕복 시간의 절반이 지났습니다. 원위치로 복귀하세요.`);
        beep();
      }
      const card = document.querySelector(`[data-alarm="${i}"]`);
      if (card) {
        const pct = Math.max(0, a.remaining / ((a.duration_minutes || 60) * 60) * 100);
        card.querySelector('.alarm-bar').style.width = pct + '%';
        card.querySelector('.alarm-time').textContent = `남은 시간 ${Math.floor(a.remaining/60)}분`;
      }
      if (a.remaining <= 0) { stopAlarm(i); toast(`${a.place} 일정이 종료되었습니다.`); }
    }, 1000);
  }
  function stopAlarm(i) {
    const a = state.alarms[i];
    if (!a) return;
    clearInterval(a.timer); a.timer = null; a.running = false;
    const card = document.querySelector(`[data-alarm="${i}"]`);
    if (card) card.querySelector('.alarm-time').textContent = '알람 완료';
  }
  function beep() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx(), osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.value = 880; gain.gain.value = .08;
      osc.start(); osc.stop(ctx.currentTime + .3);
    } catch (_) { /* 소리 미지원 시 무시 */ }
  }

  async function renderSafety() {
    const cfg = inputs();
    try {
      const [guide, help, risks] = await Promise.all([
        request('/api/safety/guide?category=hiking'),
        post('/api/safety/help', { latitude: cfg.lat, longitude: cfg.lng, radius_km: cfg.radius }),
        request(`/api/safety/riskzones?latitude=${cfg.lat}&longitude=${cfg.lng}&radius_km=${cfg.radius}`)
      ]);
      const places = [...(help.police || []), ...(help.fire || [])];
      $('safetyBox').innerHTML = `<div class="detail-grid"><div><b>지침</b><span>${esc(guide.title)}</span></div>
        <div><b>긴급번호</b><span>
          <a href="tel:112">경찰 112</a> · <a href="tel:119">소방 119</a> · <a href="tel:8829">산악안전 8829</a>
        </span></div></div>
        <ul>${(guide.items || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        <div class="detail-actions">
          <a class="danger" href="tel:112">경찰 112</a><a class="danger" href="tel:119">소방 119</a>
        </div>
        <p class="hint">주변 도움 지점: ${places.slice(0,3).map(p=>esc(p.name)).join(' · ') || '데이터 없음'}</p>
        <p class="caption">위험구역 ${risks.count}곳 (목업 데이터)</p>
        <ul>${(risks.zones || []).map(z => `<li><b>${esc(z.name)}</b> · ${esc(z.level)} · ${z.distance_km}km · ${esc(z.note)}</li>`).join('') || '<li>주변 위험구역 없음</li>'}</ul>`;
    } catch (err) { $('safetyBox').textContent = err.message; }
  }

  /* ---------- AI 챗봇 ---------- */
  // 규칙 기반 폴백: 분석 결과(상태)에 근거해서만 답한다. 없는 데이터는 만들지 않는다.
  function chatReply(text) {
    const q = String(text || '').trim();
    const lower = q.toLowerCase();
    const has = (...words) => words.some(w => lower.includes(w));
    const analyzed = !!state.parsed && !!state.selectedRoute;
    const need = '아직 분석 결과가 없습니다. 여행 계획을 입력하고 분석을 먼저 실행해 주세요.';
    const route = state.selectedRoute;

    if (has('날씨', 'weather', '天气', '天気', '기온')) {
      const w = state.weather;
      return w ? `현재 날씨는 ${w.temperature}°C ${w.condition}입니다. 출처는 ${w.source}이며, ${w.indoor_recommended ? '실내 중심 일정을 권장합니다.' : '야외 일정 유지가 가능합니다.'}`
        : '날씨 정보를 불러오지 못했습니다. 분석을 다시 실행해 주세요.';
    }

    if (has('방향', 'direction', '方位', '方向')) {
      const scores = lastScores || {};
      const ranked = Object.entries(scores).sort((a, b) => Number(b[1]) - Number(a[1]));
      return ranked.length
        ? `반경 내 장소 점수를 방향별로 평균한 결과, 상위 방향은 ${ranked.slice(0, 3).map(([k, v]) => `${k} ${Math.round(v)}점`).join(', ')}입니다. 가장 높은 방향은 ${ranked[0][0]}입니다.`
        : need;
    }

    if (has('혼잡', 'crowd', '拥挤', '混雑', '붐빔')) {
      const segs = (state.routeGeometry && state.routeGeometry.segments) || [];
      const crowds = segs.map(s => Number(s.crowd)).filter(v => Number.isFinite(v));
      if (!crowds.length) return need;
      const peak = Math.max(...crowds);
      return `선택 경로의 구간별 예상 혼잡도는 ${crowds.map((c, i) => `${i + 1}번 ${c}%`).join(', ')}입니다. 가장 붐비는 구간은 ${peak}%입니다.`;
    }

    if (has('경로', '코스', 'route', '路径', 'ルート')) {
      if (!analyzed) return need;
      const nodes = (route.nodes || []).map(n => n.place.name);
      return `추천 경로는 ${nodes.join(' → ')} 순서입니다. 총 ${route.total_distance_km}km, 이동 ${route.total_travel_minutes}분, 예상 비용 ${route.estimated_cost_krw}원이며 ${route.score}점입니다.`;
    }

    if (has('장소', 'place', '地点', '場所', '어디')) {
      if (!analyzed) return need;
      const list = (route.nodes || []).map((n, i) => `${i + 1}. ${n.place.name}(${n.distance_km}km)`).join(', ');
      return `현재 경로에 포함된 장소는 ${list}입니다. 플랜 분석 화면에서 활동별 후보를 직접 선택할 수도 있습니다.`;
    }

    if (has('시간', '약속', '일정', 'time', 'schedule', '时间')) {
      const tl = ((route || {}).schedule || {}).timeline || [];
      if (!tl.length) return need;
      return `일정은 ${tl.map(t => `${t.category} ${t.estimated_start}~${t.estimated_end}`).join(', ')}입니다.${((route || {}).schedule || {}).conflicts.length ? ' 충돌이 있으니 시간 조정이 필요합니다.' : ' 고정 약속 충돌은 없습니다.'}`;
    }

    if (has('예산', '비용', '돈', 'budget', 'cost', '预算')) {
      const b = state.budgetPlan;
      return b ? `예산 ${b.budget_krw}원 중 ${b.spent_krw}원을 사용해 장소 ${b.selected.length}곳을 구성했습니다. 잔여 ${b.remaining_krw}원입니다. 가격은 샘플 데이터 기준입니다.`
        : '예산(원)을 입력하고 분석하면 제품 가격 기준으로 장소를 구성해 드립니다.';
    }

    if (has('이동수단', '교통', '버스', '지하철', 'transport', 'subway', 'bus')) {
      const opts = (state.transport && state.transport.options) || [];
      return opts.length
        ? `구간별 추천 이동수단은 ${opts.slice(0, 3).map((o, i) => `${i + 1}구간 ${(o.modes[0] || {}).mode} ${(o.modes[0] || {}).minutes}분`).join(', ')}입니다.`
        : need;
    }

    if (has('밀집도', 'density', '集客', '密集')) {
      const sectors = (state.density && state.density.sectors) || [];
      return sectors.length
        ? `시간별 밀집도는 ${sectors.map(s => `${s.time || '시간 미지정'} ${s.category} ${s.total_places}곳`).join(', ')}입니다.`
        : need;
    }

    if (has('안전', '신고', '112', '119', 'safety')) return '위급 상황에는 경찰 112, 소방 119, 산악안전 8829로 연결됩니다. 안전 지침 패널에서 활동별 주의사항도 확인할 수 있습니다.';
    if (has('알람', 'alarm', '提醒')) return '일정 패널의 시간 알람에서 시작을 누르면 왕복 절반 시점에 복귀 알림을 보냅니다.';
    if (has('시뮬레이션', 'simulation', '음성')) return '시뮬레이션 패널에서 재생을 누르면 실제 도로 경로를 따라 이동하며, 🔊 안내 버튼으로 구간별 음성 설명을 켤 수 있습니다.';
    if (has('안녕', 'hello', 'hi', '你好', 'こんにちは')) return '안녕하세요! 날씨, 방향, 경로, 장소, 시간, 혼잡도, 예산, 이동수단, 안전에 대해 물어보세요.';

    return analyzed
      ? '질문을 인식하지 못했습니다. 날씨·방향·경로·장소·시간·혼잡도·예산·이동수단·안전 중 하나를 말씀해 주세요.'
      : need;
  }
  // 챗봇 시각화 블록: intent별 미니 차트를 말풍선에 함께 출력
  function chatViz(q) {
    const lower = q.toLowerCase();
    if (/날씨|weather/.test(lower) && state.weather) {
      const w = state.weather;
      return `<div class="chat-viz"><div class="viz-title">현재 날씨</div>
        <div class="viz-chips"><span>${w.temperature}°C</span><span>${esc(w.condition)}</span>
        <span>${esc(w.source)}</span></div>
        <div class="viz-bars"><i style="height:${Math.min(100, w.temperature * 2)}%"></i>
        <i style="height:${w.indoor_recommended ? 80 : 25}%;opacity:.45"></i></div></div>`;
    }
    if (/방향|direction/.test(lower) && Object.keys(lastScores).length) {
      const entries = Object.entries(lastScores).sort((a,b) => b[1]-a[1]);
      return `<div class="chat-viz"><div class="viz-title">방향 점수 TOP3</div>
        <div class="viz-chips">${entries.slice(0,3).map(([n,v]) =>
          `<span>${esc(n)} ${Math.round(v)}점</span>`).join('')}</div></div>`;
    }
    if (/혼잡|crowd/.test(lower)) {
      const segs = (state.routeGeometry && state.routeGeometry.segments) || [];
      const crowds = segs.map(s => Number(s.crowd)).filter(v => Number.isFinite(v));
      return crowds.length ? `<div class="chat-viz"><div class="viz-title">구간별 혼잡도</div>
        <div class="viz-bars">${crowds.map(c => `<i style="height:${c}%;opacity:${0.5 + c/200}"></i>`).join('')}</div></div>` : '';
    }
    if (/예산|budget/.test(lower) && state.budgetPlan) {
      const b = state.budgetPlan;
      return `<div class="chat-viz"><div class="viz-title">예산 사용</div>
        <div class="viz-chips"><span>${b.spent_krw}원 사용</span><span>${b.remaining_krw}원 잔여</span>
        <span>${b.selected.length}곳</span></div></div>`;
    }
    if (/경로|코스|route/.test(lower) && state.selectedRoute) {
      const nodes = state.selectedRoute.nodes || [];
      return `<div class="chat-viz"><div class="viz-title">추천 경로</div>
        <svg viewBox="0 0 200 48"><polyline points="${nodes.map((n,i) =>
          `${10+i*(180/Math.max(1,nodes.length-1))},${24+(i%2)*8}`).join(' ')}"
          fill="none" stroke="#0d8f86" stroke-width="3"/>
          ${nodes.map((n,i) => `<circle cx="${10+i*(180/Math.max(1,nodes.length-1))}"
            cy="${24+(i%2)*8}" r="5" fill="#fff" stroke="#0d8f86" stroke-width="2"/>`).join('')}</svg>
        <div class="viz-chips"><span>${state.selectedRoute.total_distance_km}km</span>
        <span>${state.selectedRoute.total_travel_minutes}분</span>
        <span>${state.selectedRoute.estimated_cost_krw}원</span></div></div>`;
    }
    return '';
  }
  // AI 가이드가 상황을 설명하고 시각화를 함께 출력
  function aiGuideSay(text, viz) {
    state.chat.push({ role:'bot', text, viz: viz || '' });
    renderChat();
    const guide = document.querySelector('.chat-guide');
    if (guide) {
      guide.classList.add('speaking');
      setTimeout(() => guide.classList.remove('speaking'), 900);
    }
  }
  function eventViz(kind, data) {
    if (kind === 'voice') return `<div class="chat-viz"><div class="viz-title">음성 명령 인식</div>
      <div class="viz-chips"><span>${esc((data && data.command) || '명령')}</span>
      <span>실행 완료</span></div></div>`;
    if (kind === 'a11y') return `<div class="chat-viz"><div class="viz-title">접근성 안내</div>
      <div class="viz-chips"><span>고대비</span><span>큰 글씨</span><span>화면 낭독</span>
      <span>키보드 단축키</span></div></div>`;
    if (kind === 'deviation') return `<div class="chat-viz"><div class="viz-title">이탈 거리</div>
      <div class="viz-bars"><i style="height:${Math.min(100, ((data && data.meters) || 0) / 10)}%;opacity:.9;background:#c4665a"></i>
      <i style="height:30%;opacity:.35"></i></div>
      <div class="viz-chips"><span>${(data && data.meters) || 0}m 이탈</span>
      <span>복귀 권장</span></div></div>`;
    return '';
  }

  function renderChat() {
    const log = $('chatLog'); if (!log) return;
    log.innerHTML = (state.chat.length ? state.chat : [{ role:'bot', text:'여행 플랜에 대해 무엇이든 물어보세요. 여러 언어를 지원합니다.' }])
      .map(m => `<div class="chat-row ${m.role}"><div class="avatar">${m.role==='bot'?'✦':'🙂'}</div>
        <div class="bubble">${esc(m.text)}${m.viz || ''}</div></div>`).join('');
    log.scrollTop = log.scrollHeight;
  }
  // 우측 패널·지도·전역 비서에 같은 대화를 동기화한다.
  function chatBroadcast(role, text, viz) {
    ['mapChatLog', 'globalChatLog'].forEach(id => {
      const log = $(id); if (!log) return;
      const div = document.createElement('div');
      div.className = `chat-row ${role}`;
      div.innerHTML = `<div class="avatar">${role === 'bot' ? '✦' : '🙂'}</div>
        <div class="bubble">${esc(text)}${viz || ''}</div>`;
      log.appendChild(div); log.scrollTop = log.scrollHeight;
    });
  }
  // 질문-답변형 경로 만들기 (AI가 단계별로 묻고 답을 모아 경로 생성)
  const WIZARD_STEPS = [
    { key:'place', q:'어디에서 출발할까요?', chips:['현재 위치', '서울시청', '직접 입력'] },
    { key:'time', q:'언제, 몇 시에 시작할까요?', chips:['오늘 오후 2시', '내일 오전 9시', '직접 입력'] },
    { key:'activity', q:'하고 싶은 활동을 알려 주세요.', chips:['등산 후 카페', '쇼핑과 식사', '야경 투어', '직접 입력'] },
    { key:'transport', q:'이동수단은 어떻게 할까요?', chips:['도보 중심', '대중교통', '택시 포함'] },
    { key:'budget', q:'예산과 기분을 알려 주세요.', chips:['5만원 · 차분', '3만원 · 피곤', '10만원 · 기쁨'] },
  ];
  function wizardViz(step) {
    return `<div class="chat-viz"><div class="viz-title">경로 만들기 ${step + 1}/${WIZARD_STEPS.length}</div>
      <div class="viz-bars">${WIZARD_STEPS.map((_, i) =>
        `<i style="height:${i <= step ? 100 : 25}%;opacity:${i <= step ? .9 : .3}"></i>`).join('')}</div>
      <div class="viz-chips">${WIZARD_STEPS.map((s, i) =>
        `<span${i === step ? ' style="font-weight:800;text-decoration:underline"' : ''}>${esc(s.key)}</span>`).join('')}</div>
      <div class="viz-chips">${WIZARD_STEPS[step].chips.map(c =>
        `<button type="button" class="wizard-chip" data-answer="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>`;
  }
  function startWizard() {
    state.routeWizard = { active:true, step:0, answers:{} };
    aiGuideSay('좋아요! 다섯 가지 질문에 답하면 맞춤 경로를 만들게요. 먼저 ' + WIZARD_STEPS[0].q,
      wizardViz(0));
  }
  function wizardAdvance(answer) {
    const w = state.routeWizard;
    if (!w || !w.active) return false;
    const step = WIZARD_STEPS[w.step];
    w.answers[step.key] = answer;
    state.chat.push({ role:'user', text: answer });
    w.step++;
    if (w.step >= WIZARD_STEPS.length) {
      w.active = false;
      const a = w.answers;
      const place = a.place === '현재 위치' ? '' : (a.place === '서울시청' ? '서울시청' : a.place);
      if (place) $('locationName').value = place;
      if (a.place === '현재 위치') $('geoBtn').click();
      if (a.time === '오늘 오후 2시') { $('date').value = new Date().toISOString().slice(0,10); }
      else if (a.time === '내일 오전 9시') {
        const d = new Date(); d.setDate(d.getDate() + 1); $('date').value = d.toISOString().slice(0,10);
      }
      const activity = a.activity === '직접 입력' ? '하고 싶은 활동' : a.activity;
      $('question').value = `${a.time === '직접 입력' ? '' : a.time + ' '}${activity}`;
      const budgetMatch = String(a.budget).match(/(\d+)만원/);
      if (budgetMatch) $('budget').value = String(Number(budgetMatch[1]) * 10000);
      const moodMap = { '차분':'calm', '피곤':'tired', '기쁨':'happy' };
      const moodKey = Object.keys(moodMap).find(k => String(a.budget).includes(k));
      if (moodKey) { state.mood = { mood: moodMap[moodKey], energy:'mid' };
        localStorage.setItem('sc-mood', JSON.stringify(state.mood)); renderMoodAdvice(); }
      const modes = a.transport === '대중교통' ? ['bus','subway']
        : a.transport === '택시 포함' ? ['taxi','subway','walking'] : ['walking'];
      document.querySelectorAll('.mode').forEach(x => { x.checked = modes.includes(x.value); });
      aiGuideSay('답변을 모두 반영했어요. 이제 경로를 만들게요!',
        `<div class="chat-viz"><div class="viz-title">선택한 조건</div>
          <div class="viz-chips">${Object.entries(a).map(([k,v]) =>
            `<span>${esc(k)}: ${esc(v)}</span>`).join('')}</div></div>`);
      analyze();
      return true;
    }
    aiGuideSay(WIZARD_STEPS[w.step].q, wizardViz(w.step));
    return true;
  }

  // AI 비서가 사용할 위치 컨텍스트: 실제 GPS > 지도 출발지 > 기본값 순으로 우선한다.
  function chatContext() {
    const g = state.gps || {};
    const useGps = g.used && g.latitude != null && g.longitude != null;
    const lat = useGps ? g.latitude : (Number($('lat').value) || 37.5665);
    const lng = useGps ? g.longitude : (Number($('lng').value) || 126.9780);
    let source = '기본값(서울시청)';
    if (useGps) source = g.source === 'gps' ? '실시간 GPS'
      : (g.source === 'ip' ? 'IP 추정 위치' : '현재 위치');
    else if ($('lat').value && $('lng').value) source = '지도에서 지정한 출발지';
    return { weather: state.weather, date: state.startDate || $('date').value,
      latitude: lat, longitude: lng, location_source: source,
      location_name: $('locationName') ? $('locationName').value : '',
      accuracy: g.accuracy || null,
      places: (state.selectedRoute && state.selectedRoute.nodes || []).map(n => n.place.name) };
  }

  async function sendChat(text) {
    text = (text || '').trim(); if (!text) return;
    if (state.routeWizard && state.routeWizard.active) { wizardAdvance(text); return; }
    if (/경로 만들기|질문으로/.test(text)) { startWizard(); return; }
    ['chatInput', 'mapChatInput', 'globalChatInput'].forEach(id => { if ($(id)) $(id).value = ''; });
    state.chat.push({ role:'user', text });
    chatBroadcast('user', text);
    $('chatThinking').hidden = false;
    let answer = chatReply(text);
    const ctx = chatContext();
    try {
      const r = await post('/api/assistant', { question: text, context: ctx });
      if (r.text) answer = r.text;
      else {
        const result = await post('/api/chat', { question: text, context: ctx });
        if (result.text) answer = result.text;
      }
    } catch (err) { /* 규칙 기반 폴백 유지 */ }
    $('chatThinking').hidden = true;
    state.chat.push({ role:'bot', text: answer, viz: chatViz(text) });
    renderChat();
    chatBroadcast('bot', answer, chatViz(text));
    mapGuideSay(answer.slice(0, 90));
  }
  $('chatForm').addEventListener('submit', (e) => { e.preventDefault(); sendChat($('chatInput').value); });
  document.querySelectorAll('#chatSuggest button').forEach(b =>
    b.addEventListener('click', () => sendChat(b.dataset.q)));
  $('chatLog').addEventListener('click', (e) => {
    const chip = e.target.closest('.wizard-chip');
    if (chip) sendChat(chip.dataset.answer);
  });

  /* ---------- 경로 시뮬레이션 ---------- */
  function simNodes() { return (state.selectedRoute && state.selectedRoute.nodes) || []; }

  function simPosition() {
    const nodes = simNodes();
    if (!nodes.length) return null;
    const cfg = inputs();
    const start = { latitude: cfg.lat, longitude: cfg.lng };
    const seg = Math.min(nodes.length - 1, Math.floor(state.sim.progress * (nodes.length - 1)));
    const frac = state.sim.progress * (nodes.length - 1) - seg;

    // 실제 경로(도로 좌표)가 있으면 직선이 아니라 그 선을 따라 이동한다.
    const segments = (state.routeGeometry && state.routeGeometry.segments) || [];
    if (segments.length) {
      const pts = [], geo = [];
      segments.forEach(s => (s.path || []).forEach(c => {
        geo.push({ lat: c[0], lng: c[1] });
        pts.push(SeoulCompassMap.projectForSim({ lat: c[0], lng: c[1] }, start, cfg.radius));
      }));
      if (pts.length >= 2) {
        const cum = [0];
        for (let i = 1; i < pts.length; i++)
          cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
        const total = cum[cum.length - 1] || 1;
        const target = state.sim.progress * total;
        let i = 1;
        while (i < cum.length - 1 && cum[i] < target) i++;
        const t = (target - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
        return { seg, frac, x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t,
                 y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t,
                 lat: geo[i - 1].lat + (geo[i].lat - geo[i - 1].lat) * t,
                 lng: geo[i - 1].lng + (geo[i].lng - geo[i - 1].lng) * t,
                 pathPoints: pts, pathIndex: i };
      }
    }

    const pa = nodes[seg].place, pb = nodes[seg + 1] ? nodes[seg + 1].place : pa;
    const a = SeoulCompassMap.projectForSim(pa, start, cfg.radius);
    const b = nodes[seg + 1] ? SeoulCompassMap.projectForSim(pb, start, cfg.radius) : a;
    return { seg, frac, x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac,
      lat: (pa.lat || 0) + ((pb.lat || pa.lat || 0) - (pa.lat || 0)) * frac,
      lng: (pa.lng || 0) + ((pb.lng || pa.lng || 0) - (pa.lng || 0)) * frac };
  }

  function simLog(message) {
    const box = $('simLog'); if (!box) return;
    const time = new Date().toTimeString().slice(0, 8);
    box.insertAdjacentHTML('afterbegin', `<div>[${time}] ${esc(message)}</div>`);
    while (box.children.length > 12) box.lastElementChild.remove();
  }

  // 시뮬레이션 구간 음성 안내 (브라우저 기본 TTS, 추가 API 키 불필요).
  function speakGuide(message) {
    if (!state.voiceGuide || !('speechSynthesis' in window)) return;
    const lang = ($('uiLang') && $('uiLang').value) || 'ko';
    const utter = new SpeechSynthesisUtterance(message);
    utter.lang = ({ ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', zh: 'zh-CN' })[lang] || 'ko-KR';
    utter.rate = 1.05;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  }

  function applySimMarker() {
    const marker = document.querySelector('#compass #simMarker');
    const trail = document.querySelector('#compass #simTrail');
    const pos = simPosition();
    if (!marker || !pos) return;
    marker.hidden = false;
    const live = document.querySelector('#compass #simLiveLabel');
    if (live) live.hidden = false;
    marker.setAttribute('cx', pos.x.toFixed(1));
    marker.setAttribute('cy', pos.y.toFixed(1));
    if (trail) {
      const pts = pos.pathPoints
        ? pos.pathPoints.slice(0, pos.pathIndex + 1)
        : simNodes().slice(0, pos.seg + 1).map(n => {
            const cfg = inputs();
            return SeoulCompassMap.projectForSim(n.place,
              { latitude: cfg.lat, longitude: cfg.lng }, cfg.radius);
          });
      const trailPts = pts.slice();
      trailPts.push({ x: pos.x, y: pos.y });
      trail.setAttribute('points', trailPts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
    }
  }

  function updateSimUI() {
    const nodes = simNodes();
    if (!nodes.length) return;
    const timeline = (state.selectedRoute.schedule || {}).timeline || [];
    const pos = simPosition();
    state.simPos = pos;
    const from = nodes[pos.seg].place.name;
    const to = nodes[pos.seg + 1] ? nodes[pos.seg + 1].place.name : from;
    const itSteps = (((state.transport || {}).itinerary || {}).steps) || [];
    const geoSeg = (((state.routeGeometry || {}).segments) || [])[pos.seg] || {};
    const planStep = itSteps[pos.seg] || {};
    const rawMode = state.sim.modeOverride || geoSeg.mode || planStep.mode || state.sim.mode || 'walking';
    const simMode = ({ car:'taxi', driving:'taxi', automobile:'taxi' })[rawMode] || rawMode;
    const modeWord = ({ walking:'도보', bus:'버스', subway:'전철',
      taxi:'택시·자가용', ktx:'KTX' })[simMode] || planStep.label || simMode;
    state.sim.currentMode = simMode;
    const meEl = $('me3dCharacter');
    if (meEl) {
      ['walking','bus','subway','taxi','ktx'].forEach(m => meEl.classList.remove('mode-' + m));
      meEl.classList.add('mode-' + simMode);
      meEl.classList.toggle('walking', !!state.sim.playing);
      const lbl = meEl.querySelector('.me3d-vehicle-label') || meEl.querySelector('.me3d-vehicle span');
      if (lbl) lbl.textContent = modeWord;
    }
    const remaining = nodes.slice(pos.seg).reduce((s, n) => s + (n.distance_km || 0), 0) * (1 - pos.frac);
    const speed = ({ walking:5, bus:20, subway:30, taxi:25, ktx:180 })[simMode] || 5;
    const mins = Math.max(1, Math.round(remaining / speed * 60));
    const crowd = nodes[pos.seg].place.crowd_by_hour
      ? Math.round(Object.values(nodes[pos.seg].place.crowd_by_hour).reduce((a,b)=>a+b,0) / Object.values(nodes[pos.seg].place.crowd_by_hour).length)
      : 0;
    $('simStatus').innerHTML = `${state.sim.playing ? '▶ 이동 중' : '❚❚ 일시정지'} · ${esc(from)} → ${esc(to)}<br>
      남은 거리 ${remaining.toFixed(1)}km · 예상 ${mins}분 · 혼잡 ${crowd}% · ${esc(modeWord)}`;
    $('simProgress').style.width = (state.sim.progress * 100).toFixed(1) + '%';
    $('simBadge').textContent = state.sim.playing ? '재생 중' : (state.sim.progress > 0 ? '일시정지' : '대기');
    const hud = $('simHud');
    if (hud) {
      hud.hidden = false;
      const first = timeline[0] && toMinutes(timeline[0].estimated_start);
      const last = timeline.length && toMinutes(timeline[timeline.length - 1].estimated_end);
      const now = first != null && last != null
        ? fromMinutes(first + (last - first) * state.sim.progress) : '--:--';
      const step = timeline[pos.seg];
      $('simHudTime').textContent = step
        ? `${step.estimated_start}~${step.estimated_end}` : now;
      $('simHudPlace').textContent = `${from} → ${to} · ${esc(modeWord)} ${state.sim.speed}x`;
      $('simHudBadge').textContent = state.sim.playing ? '이동 중' : '일시정지';
      $('simHudBar').style.width = (state.sim.progress * 100).toFixed(1) + '%';
    }
    document.querySelectorAll('#compass .route-node').forEach((n, i) => n.classList.toggle('active', i === pos.seg));
    document.querySelectorAll('#compass .route-time').forEach((n, i) =>
      n.classList.toggle('active', state.sim.progress > 0 && i === pos.seg));
    if (pos.seg !== state.sim.logged) {
      state.sim.logged = pos.seg;
      simLog(`도착 예정: ${from}`);
      if (pos.seg > 0) toast(`${from}에 도착했습니다.`);
      const step = timeline[pos.seg];
      speakGuide(`${from}에서 ${to}까지 ${modeWord} ${step ? step.duration_minutes + '분' : ''} 이동합니다. ${crowd ? `혼잡도 ${crowd}퍼센트입니다.` : ''}`);
      if (simMode === 'subway')
        speakGuide(`${from}역 내부 안내: 승강장에서 ${to} 방면 열차를 타고, 도착 후 출구 안내를 확인하세요.`);
    }
    const nav3d = $('nav3dHud');
    if (nav3d && !nav3d.hidden && state.selectedRoute) {
      const next = nodes[pos.seg + 1];
      const remain = nodes.slice(pos.seg).reduce((s, n) => s + (n.distance_km || 0), 0) * (1 - pos.frac);
      $('nav3dDist').textContent = remain >= 1 ? `${remain.toFixed(1)}km` : `${Math.round(remain * 1000)}m`;
      $('nav3dRoad').textContent = next ? `${next.place.name} 방면` : '목적지';
      $('nav3dTime').textContent = new Date().toLocaleTimeString('ko-KR', { hour:'2-digit', minute:'2-digit', hour12:false });
      const totalRemain = nodes.slice(pos.seg).reduce((s, n) => s + (n.distance_km || 0), 0);
      $('nav3dRemain').textContent = `${totalRemain.toFixed(1)}km 남음`;
      const b0 = nodes[pos.seg].place.bearing || 0, b1 = next ? (next.place.bearing || 0) : b0;
      let diff = ((b1 - b0 + 540) % 360) - 180;
      $('nav3dArrow').textContent = Math.abs(diff) < 20 ? '↑' : (diff > 0 ? '↱' : '↰');
    }
    applySimMarker();
    updateMe3D();
    if (pos.lat != null && pos.lng != null) {
      SeoulMapHelper.updateSimMarker(pos.lat, pos.lng, `${modeWord} · ${to} 방향`);
      // 시뮬레이션 중에는 지도 중심을 이동 위치로 따라가 캐릭터가 화면에 남게 한다.
      if (state.sim.playing && state.mapMode === 'geo' && !state.map3dOn) {
        const c = SeoulMapHelper.getCenter && SeoulMapHelper.getCenter();
        if (!c || Math.abs(c.lat - pos.lat) > 0.004 || Math.abs(c.lng - pos.lng) > 0.004)
          SeoulMapHelper.focusPlace(pos.lat, pos.lng);
      }
    }
    const live = document.querySelector('#compass #simLiveLabel');
    if (live) {
      live.setAttribute('x', (pos.x + 12).toFixed(1));
      live.setAttribute('y', (pos.y - 12).toFixed(1));
      live.textContent = `${modeWord} · ${to}`;
    }
  }

  // 실제 이동 위치가 경로를 이탈했는지 감지
  function checkDeviation() {
    if (!state.sim.playing || !state.deviation) return;
    const segs = (state.routeGeometry && state.routeGeometry.segments) || [];
    const path = [];
    segs.forEach(s => (s.path || []).forEach(c => path.push({ lat: c[0], lng: c[1] })));
    if (path.length < 2) return;
    const g = state.gps || {};
    const lat = g.used && g.latitude != null ? g.latitude : Number($('lat').value);
    const lng = g.used && g.longitude != null ? g.longitude : Number($('lng').value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    let best = Infinity, bestIndex = 0;
    path.forEach((p, i) => {
      const d = geoDistance(lat, lng, p.lat, p.lng) * 1000;
      if (d < best) { best = d; bestIndex = i; }
    });
    const now = Date.now();
    if (best > 120 && now - state.deviation.lastAlert > 15000) {
      state.deviation.lastAlert = now;
      state.deviation.nearest = bestIndex / Math.max(1, path.length - 1);
      const box = $('deviationPopup');
      if (box) {
        $('deviationText').textContent = `현재 위치가 경로에서 약 ${Math.round(best)}m 벗어났습니다. 안전한 경로로 복귀해 주세요.`;
        box.hidden = false;
      }
      const msg = `경로를 이탈했습니다. 현재 위치가 경로에서 ${Math.round(best)}미터 벗어났습니다. 경로로 복귀해 주세요.`;
      announce(msg, true);
      mapGuideSay(msg, 'alert');
      toast(msg);
    }
  }

  function simTick() {
    state.sim.progress = Math.min(1, state.sim.progress + 0.012 * state.sim.speed);
    if (state.sim.progress >= 1) {
      simPause(); simLog('전체 경로 주행 완료'); toast('시뮬레이션이 완료되었습니다.');
      speakGuide('전체 경로를 완료했습니다.');
    }
    if (state.map3dOn) SeoulMap3D.follow(state.sim.progress);
    checkDeviation();
    updateSimUI();
  }
  function simPlay() {
    // 추천 경로가 있으면 첫 경로를 자동 선택해 시뮬레이션을 바로 확인할 수 있게 한다.
    if (!simNodes().length && state.routes.length) {
      state.selectedRoute = state.routes[0];
      loadRouteGeometry();
      updateSimUI();
    }
    if (!simNodes().length) { toast('먼저 경로를 분석해 주세요.'); return; }
    if (state.sim.timer) return;
    state.sim.playing = true;
    state.sim.timer = setInterval(simTick, 100);
    $('simPlay').textContent = '❚❚ 정지';
    simLog('시뮬레이션 시작');
    speakGuide('경로 시뮬레이션을 시작합니다.');
    updateSimUI();
  }
  function simPause() {
    clearInterval(state.sim.timer); state.sim.timer = null;
    SeoulMap3D.stopFollow();
    state.sim.playing = false;
    $('simPlay').textContent = '▶ 재생';
    updateSimUI();
  }
  function simReset() {
    simPause(); state.sim.progress = 0; state.sim.logged = -1;
    SeoulMapHelper.clearSimMarker();
    $('simLog').innerHTML = '';
    updateSimUI();
  }
  $('simLaunch').addEventListener('click', () => {
    document.querySelector('.rail-nav [data-view="planner"]').click();
    $('simulationPanel').scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (!state.sim.playing) simPlay();
  });
  $('simPlay').addEventListener('click', () => { state.sim.timer ? simPause() : simPlay(); });
  $('simReset').addEventListener('click', simReset);
  $('voiceGuide').addEventListener('click', () => {
    state.voiceGuide = !state.voiceGuide;
    $('voiceGuide').classList.toggle('active', state.voiceGuide);
    toast(state.voiceGuide ? '구간 음성 안내를 켰습니다.' : '구간 음성 안내를 껐습니다.');
    if (!state.voiceGuide && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  });
  $('simPrev').addEventListener('click', () => {
    const n = Math.max(1, simNodes().length);
    state.sim.progress = Math.max(0, Math.floor(state.sim.progress * (n - 1)) - 1) / Math.max(1, n - 1);
    updateSimUI();
  });
  $('simNext').addEventListener('click', () => {
    const n = Math.max(1, simNodes().length);
    state.sim.progress = Math.min(1, (Math.floor(state.sim.progress * (n - 1)) + 1) / Math.max(1, n - 1));
    updateSimUI();
  });
  // 지하철역 실내 안내 허브 (도식지도 / 편의시설 / V-World 3D)
  let indoorData = null;
  function renderIndoorMap(d) {
    indoorData = d;
    if (d.error) { $('indoorHubBody').innerHTML = `<p class="warn">${esc(d.error)}</p>`; return; }
    const nodes = d.nodes || [], edges = d.edges || [], path = d.path || [];
    const edgeOn = (a, b) => {
      for (let i = 0; i < path.length - 1; i++)
        if ((path[i] === a && path[i + 1] === b) || (path[i] === b && path[i + 1] === a)) return true;
      return false;
    };
    const lines = edges.map(([a, b]) => {
      const na = nodes.find(n => n.id === a), nb = nodes.find(n => n.id === b);
      if (!na || !nb) return '';
      return `<line class="indoor-edge ${edgeOn(a, b) ? 'onpath' : ''}"
        x1="${na.x * 8}" y1="${na.y * 3.4}" x2="${nb.x * 8}" y2="${nb.y * 3.4}"/>`;
    }).join('');
    const dots = nodes.map(n => `<g><circle class="indoor-node ${path.includes(n.id) ? 'onpath' : ''}"
        cx="${n.x * 8}" cy="${n.y * 3.4}" r="9"/>
        <text class="indoor-label" x="${n.x * 8}" y="${(n.y * 3.4) - 14}">${esc(n.name)}</text>
        <text class="indoor-floor" x="${n.x * 8}" y="${(n.y * 3.4) + 22}">${esc(n.floor)}</text></g>`).join('');
    const stationOptions = Object.keys(indoorStations || {}).map(s =>
      `<option value="${esc(s)}"${s === d.station ? ' selected' : ''}>${esc(s)}</option>`).join('');
    const nodeOptions = nodes.map(n =>
      `<option value="${esc(n.id)}">${esc(n.name)} (${esc(n.floor)})</option>`).join('');
    $('indoorHubBody').innerHTML = `<div class="so-query">
        <select id="indoorStation" aria-label="역">${stationOptions}</select>
        <select id="indoorFrom" aria-label="출발">${nodeOptions}</select>
        <select id="indoorTo" aria-label="도착">${nodeOptions}</select>
        <button id="indoorGo" class="primary" type="button">길찾기</button></div>
      <svg class="indoor-svg" viewBox="0 0 800 340">${lines}${dots}</svg>
      <ol class="er-day">${d.steps.map(s => `<li>${s.order}. ${esc(s.action)} · ${esc(s.name)} (${esc(s.floor)})</li>`).join('')}</ol>
      <p class="hint">※ ${esc(d.note)} · 출처: ${esc(d.source)}</p>`;
    $('indoorStation').value = d.station;
    $('indoorFrom').value = path[0] || nodes[0].id;
    $('indoorTo').value = path[path.length - 1] || nodes[nodes.length - 1].id;
    $('indoorGo').addEventListener('click', () => loadIndoorMap(
      $('indoorStation').value, $('indoorFrom').value, $('indoorTo').value));
  }
  let indoorStations = null;
  async function loadIndoorMap(station, from, to) {
    try {
      const q = new URLSearchParams({ station, from_id: from, to_id: to });
      renderIndoorMap(await request(`/api/indoor/map?${q.toString()}`));
    } catch (err) {
      $('indoorHubBody').innerHTML = `<p class="warn">불러오지 못했습니다: ${esc(err.message)}</p>`;
    }
  }
  async function renderIndoorFacility(fast) {
    const station = (indoorData && indoorData.station) || '강남역';
    $('indoorHubBody').innerHTML = `<p class="hint">${esc(station)} 역 데이터를 확인하는 중입니다…</p>`;
    try {
      const r = await request(`/api/metro/facilities?station=${encodeURIComponent(station)}&fast=${fast ? 1 : 0}`);
      const rows = fast ? r.exits : r.facilities;
      $('indoorHubBody').innerHTML = `<p class="hint">${esc(r.note)} · ${esc(r.status.source)}</p>
        ${r.count ? `<div class="data-card-grid">${rows.slice(0, 30).map((x, i) => dataCard({
          badge: String(i + 1).padStart(2, '0'),
          title: fast ? `${x.qcCarNo || ''}칸 ${x.qcDoorNo || ''}번 출입문` : (x.fcltNm || '시설'),
          sub: fast ? (x.lineNm || '') : (x._facility_type || '편의시설'),
          quote: fast ? (x.facPstnNm || '') : ([x.dtlPstn, x.vcntEntrcNo && `${x.vcntEntrcNo}번 출구 근처`].filter(Boolean).join(' · ')),
          chips: fast ? ['빠른 하차'] : [x.stnFlr || '층 정보 없음', x.oprtngSitu || '운영 정보 확인 필요'],
        })).join('')}</div>` : '<p class="warn">실제 데이터가 없습니다. API 키와 서비스 경로를 확인하세요.</p>'}
        <p class="hint">편의시설 키: ${r.status.facility_key_configured ? '설정됨' : '없음'} ·
          빠른하차 키: ${r.status.fastexit_key_configured ? '설정됨' : '없음'}</p>`;
    } catch (err) {
      $('indoorHubBody').innerHTML = `<p class="warn">조회 실패: ${esc(err.message)}</p>`;
    }
  }
  async function renderIndoorVworld() {
    $('indoorHubBody').innerHTML = '<p class="hint">V-World 뷰어 상태를 확인하는 중입니다…</p>';
    try {
      const st = await request('/api/vworld/status');
      $('indoorHubBody').innerHTML = `<p class="hint">V-World API 키: ${st.configured ? '설정됨' : '없음'}</p>
        ${st.configured ? `<div id="vworldView"></div>
          <button id="vworldOpen" class="primary" type="button">3D 뷰어 열기</button>`
          : `<p class="warn">VWORLD_API_KEY가 없습니다. 발급 후 .env에 넣어 주세요.</p>`}
        <p class="hint">※ ${esc(st.note)} · <a href="${esc(st.doc)}" target="_blank" rel="noopener noreferrer">API 문서 ↗</a></p>`;
      if (st.configured) {
        $('vworldOpen').addEventListener('click', () => {
          if (!document.querySelector(`script[src="${st.script_url}"]`)) {
            window.vw = window.vw || {};
            window.vw.ws3dInitCallBack = function () {
              try {
                const opts = new vw.MapOptions(vw.BasemapType.GRAPHIC, '', vw.DensityType.BASIC,
                  vw.DensityType.BASIC, false,
                  new vw.CameraPosition(new vw.CoordZ(126.978, 37.5665, 500), new vw.Direction(0, -45, 0)),
                  new vw.CameraPosition(new vw.CoordZ(126.978, 37.5665, -30), new vw.Direction(0, -60, 0)));
                const m = new vw.Map('vworldView', opts);
                const layer = m.getLayerElement && m.getLayerElement('poi_indoor');
                if (layer && layer.show) layer.show();
              } catch (err) { toast(`V-World 초기화 실패: ${err.message}`); }
            };
            const s = document.createElement('script'); s.src = st.script_url; document.head.appendChild(s);
          } else { toast('V-World 뷰어가 이미 로드되었습니다.'); }
        });
      }
    } catch (err) {
      $('indoorHubBody').innerHTML = `<p class="warn">상태 확인 실패: ${esc(err.message)}</p>`;
    }
  }
  async function renderExitRouting() {
    $('indoorHubBody').innerHTML = '<p class="hint">출구별 경로를 비교하는 중입니다…</p>';
    try {
      const st = await request('/api/exit/stations');
      const places = state.currentPlaces || [];
      const stationOptions = (st.stations || []).map(s =>
        `<option value="${esc(s)}">${esc(s)}역</option>`).join('');
      const placeOptions = places.map(p =>
        `<option value="${p.id}">${esc(p.name)} (${p.distance_km}km)</option>`).join('');
      $('indoorHubBody').innerHTML = `<div class="so-query">
          <select id="exitStation">${stationOptions}</select>
          <select id="exitDest">${placeOptions || '<option value="">장소 없음</option>'}</select>
          <select id="exitMode"><option value="walking">도보</option><option value="driving">차량</option></select>
          <button id="exitGo" class="primary" type="button">경로 비교</button></div>
        <div id="exitResults"><p class="hint">역과 목적지를 선택하고 경로 비교를 누르세요.</p></div>`;
      $('exitGo').addEventListener('click', async () => {
        const p = places.find(x => x.id === $('exitDest').value);
        if (!p) { toast('먼저 장소를 분석해 주세요.'); return; }
        const box = $('exitResults');
        box.innerHTML = '<p class="hint">출구 경로를 계산하는 중입니다…</p>';
        const q = new URLSearchParams({ station: $('exitStation').value,
          destination_lat: p.lat, destination_lng: p.lng,
          destination_name: p.name, mode: $('exitMode').value });
        const r = await request(`/api/exit/routes?${q.toString()}`);
        box.innerHTML = `<p class="hint">${esc(r.note)} · ${esc(r.source)}</p>
          <div class="data-card-grid">${(r.routes || []).map(x => dataCard({
            badge: x.recommended ? '★' : `0${x.rank}`,
            best: x.recommended,
            title: x.name,
            sub: `${x.lines ? x.lines.join(' · ') : '노선 정보 없음'} · 첫차 ${x.first || '-'} · 막차 ${x.last || '-'}`,
            quote: x.signpost,
            metrics: [`${x.distance_km}km`, `${x.duration_min}분`, x.verified ? '실제 경로' : '추정 경로', x.provider || ''],
            chips: x.steps.map(s => `${s.icon} ${s.text}`),
            actions: `<button type="button" data-exit="${esc(x.id)}">지도에 경로 표시 →</button>`
          })).join('')}</div>`;
        box.querySelectorAll('[data-exit]').forEach(b => b.addEventListener('click', () => {
          const x = r.routes.find(v => v.id === b.dataset.exit);
          if (!x) return;
          const pseudo = { id: `exit-${x.id}`, name: x.name, category: 'subway',
            lat: x.path && x.path[0] ? x.path[0][1] : 37.5665,
            lng: x.path && x.path[0] ? x.path[0][0] : 126.978, rating: 0,
            description: x.signpost };
          if (!state.transitStops.some(v => v.id === pseudo.id)) state.transitStops.push(pseudo);
          renderCurrentMap();
          SeoulMapHelper.focusPlace(pseudo.lat, pseudo.lng);
          mapGuideSay(`${x.name} 이정표 안내를 지도에 표시했습니다.`);
        }));
      });
    } catch (err) {
      $('indoorHubBody').innerHTML = `<p class="warn">불러오지 못했습니다: ${esc(err.message)}</p>`;
    }
  }
  $('indoorTabExit').addEventListener('click', () => {
    ['indoorTabMap', 'indoorTabFacility', 'indoorTabVworld', 'indoorTabExit']
      .forEach(id => $(id).classList.remove('active'));
    $('indoorTabExit').classList.add('active');
    renderExitRouting();
  });

  $('indoorHubBtn').addEventListener('click', async () => {
    $('indoorHubPanel').hidden = false;
    ['indoorTabMap', 'indoorTabFacility', 'indoorTabVworld'].forEach(id => $(id).classList.remove('active'));
    $('indoorTabMap').classList.add('active');
    $('indoorHubBody').innerHTML = '<p class="hint">역 목록을 불러오는 중입니다…</p>';
    try {
      indoorStations = await request('/api/indoor/map?station=강남역').catch(() => ({}));
      const list = await request('/api/indoor/map?station=강남역');
      indoorStations = { '강남역': list, '시청역': {}, '서울역': {} };
      await loadIndoorMap('강남역', 'exit1', 'p2');
    } catch (err) {
      $('indoorHubBody').innerHTML = `<p class="warn">불러오지 못했습니다: ${esc(err.message)}</p>`;
    }
  });
  $('indoorHubClose').addEventListener('click', () => { $('indoorHubPanel').hidden = true; });
  $('indoorTabMap').addEventListener('click', async () => {
    ['indoorTabMap', 'indoorTabFacility', 'indoorTabVworld'].forEach(id => $(id).classList.remove('active'));
    $('indoorTabMap').classList.add('active');
    const s = (indoorData && indoorData.station) || '강남역';
    await loadIndoorMap(s, 'exit1', 'p2');
  });
  $('indoorTabFacility').addEventListener('click', () => {
    ['indoorTabMap', 'indoorTabFacility', 'indoorTabVworld'].forEach(id => $(id).classList.remove('active'));
    $('indoorTabFacility').classList.add('active');
    renderIndoorFacility(false);
  });
  $('indoorTabVworld').addEventListener('click', () => {
    ['indoorTabMap', 'indoorTabFacility', 'indoorTabVworld'].forEach(id => $(id).classList.remove('active'));
    $('indoorTabVworld').classList.add('active');
    renderIndoorVworld();
  });

  // 시뮬레이션 영상 (Canvas + MediaRecorder, 외부 API 불필요)
  function simVideoData() {
    const segs = ((state.routeGeometry || {}).segments) || [];
    const paths = segs.map(s => (s.path || []).map(c => ({ lng: c[0], lat: c[1], mode: s.mode })))
      .filter(p => p.length > 1);
    if (!paths.length) {
      const nodes = simNodes();
      paths.push(nodes.map(n => ({ lng: n.place.lng, lat: n.place.lat, mode: 'walking' })));
    }
    const all = paths.flat();
    if (!all.length) return null;
    const lngs = all.map(p => p.lng), lats = all.map(p => p.lat);
    return { paths, minLng: Math.min(...lngs), maxLng: Math.max(...lngs),
      minLat: Math.min(...lats), maxLat: Math.max(...lats) };
  }
  function drawSimVideoFrame(ctx, w, h, data, t) {
    const colors = { walking:'#6ee7d6', bus:'#4a9c7a', subway:'#4b74ae',
      taxi:'#d7a93f', ktx:'#1f5f8f' };
    ctx.fillStyle = '#0b1b28'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    if (!data) { ctx.fillStyle = '#cfe0ea'; ctx.font = '20px sans-serif';
      ctx.fillText('경로를 분석해 주세요', 40, 60); return; }
    const pad = 70, sx = (p) => pad + (p.lng - data.minLng) / Math.max(1e-9, data.maxLng - data.minLng) * (w - pad * 2);
    const sy = (p) => h - pad - (p.lat - data.minLat) / Math.max(1e-9, data.maxLat - data.minLat) * (h - pad * 2);
    data.paths.forEach(path => {
      ctx.beginPath(); path.forEach((p, i) => i ? ctx.lineTo(sx(p), sy(p)) : ctx.moveTo(sx(p), sy(p)));
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke();
      ctx.strokeStyle = colors[path[0].mode] || '#4fd8ca'; ctx.lineWidth = 5; ctx.stroke();
    });
    const flat = data.paths.flat();
    const idx = Math.min(flat.length - 1, Math.floor(t * (flat.length - 1)));
    const p = flat[idx];
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx(p), sy(p), 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = colors[p.mode] || '#4fd8ca';
    ctx.beginPath(); ctx.arc(sx(p), sy(p), 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6ee7d6'; ctx.font = '700 22px ui-monospace,monospace';
    ctx.fillText('SEOUL COMPASS AI · SIMULATION', 28, 40);
    ctx.fillStyle = '#cfe0ea'; ctx.font = '16px ui-monospace,monospace';
    ctx.fillText(`진행률 ${(t * 100).toFixed(0)}% · 수단 ${p.mode || 'walking'}`, 28, h - 24);
  }
  $('simVideoBtn').addEventListener('click', async () => {
    const modal = $('simVideoModal'); modal.hidden = false;
    const status = $('simVideoStatus'), preview = $('simVideoPreview'), link = $('simVideoDownload');
    preview.hidden = true; link.hidden = true;
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
      status.textContent = '이 브라우저는 영상 녹화를 지원하지 않습니다.'; return;
    }
    const canvas = document.createElement('canvas'); canvas.width = 960; canvas.height = 540;
    const ctx = canvas.getContext('2d'), data = simVideoData();
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
      .find(m => MediaRecorder.isTypeSupported(m)) || 'video/webm';
    const rec = new MediaRecorder(canvas.captureStream(24), { mimeType: mime });
    const chunks = []; rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    try {
      rec.start();
      const start = performance.now(), duration = 8000;
      await new Promise(resolve => {
        const tick = () => {
          const t = Math.min(1, (performance.now() - start) / duration);
          drawSimVideoFrame(ctx, canvas.width, canvas.height, data, t);
          if (t >= 1) { resolve(); return; }
          requestAnimationFrame(tick);
        };
        tick();
      });
      await new Promise(resolve => { rec.onstop = resolve; rec.stop(); });
      const url = URL.createObjectURL(new Blob(chunks, { type: mime }));
      preview.src = url; preview.hidden = false;
      link.href = url; link.hidden = false;
      status.textContent = '영상이 생성되었습니다. 재생하거나 다운로드하세요.';
      mapGuideSay('시뮬레이션 영상을 생성했습니다.');
    } catch (err) {
      status.textContent = `영상 생성 실패: ${err.message}`;
    }
  });
  $('simVideoClose').addEventListener('click', () => {
    const v = $('simVideoPreview'); if (v.src) { v.pause(); URL.revokeObjectURL(v.src); }
    $('simVideoModal').hidden = true;
  });

  // 지하철 내부(출구·환승) 안내
  $('subwayNaviBtn').addEventListener('click', async () => {
    $('subwayNaviPanel').hidden = false;
    $('subwayNaviBody').innerHTML = '<p class="hint">역 내부 동선을 만드는 중입니다…</p>';
    try {
      const nodes = simNodes(), pos = simPosition();
      const from = nodes[pos && pos.seg] ? nodes[pos.seg].place.name : ($('locationName').value || '현재 위치');
      const to = nodes[pos && pos.seg + 1] ? nodes[pos.seg + 1].place.name : '목적지';
      const lat = pos && pos.lat != null ? pos.lat : (Number($('lat').value) || 37.5665);
      const lng = pos && pos.lng != null ? pos.lng : (Number($('lng').value) || 126.9780);
      const q = new URLSearchParams({ from_name: from, to_name: to, latitude: lat, longitude: lng });
      const r = await request(`/api/subway/navi?${q.toString()}`);
      $('subwayNaviBody').innerHTML = `<div class="tc-stops">${r.steps.map(s =>
        `<div class="tc-stop"><span class="tc-time">${esc(s.icon)}</span>
          <div><b>${esc(s.title)}</b><small>${esc(s.detail)}</small></div></div>`).join('')}</div>
        <p class="hint">※ ${esc(r.note)} · 출처: ${esc(r.source)}</p>`;
      mapGuideSay(`지하철 내부 안내를 출력했습니다. ${r.steps[0] ? r.steps[0].title : ''}`);
    } catch (err) {
      $('subwayNaviBody').innerHTML = `<p class="warn">안내를 불러오지 못했습니다: ${esc(err.message)}</p>`;
    }
  });
  $('subwayNaviClose').addEventListener('click', () => { $('subwayNaviPanel').hidden = true; });

  // 속도 선택은 하단 타임라인과 시뮬레이션 패널에서 공유한다.
  function setSimSpeed(v) {
    state.sim.speed = Number(v) || 1;
    if ($('scrubSpeed')) $('scrubSpeed').value = String(state.sim.speed);
    if ($('simSpeed')) $('simSpeed').value = String(state.sim.speed);
    toast(`시뮬레이션 속도 ${state.sim.speed}x`);
  }
  $('simSpeed').addEventListener('change', () => setSimSpeed($('simSpeed').value));
  $('scrubSpeed').addEventListener('change', () => setSimSpeed($('scrubSpeed').value));
  $('simMode').addEventListener('change', () => {
    state.sim.mode = $('simMode').value;
    state.sim.modeOverride = $('simMode').value;
    updateSimUI();
  });

  /* ---------- 분석 ---------- */
  function inputs() {
    return {
      text: $('question').value.trim(),
      lat: Number($('lat').value) || 37.5665, lng: Number($('lng').value) || 126.9780,
      radius: Number($('radius').value) || 5, date: $('date').value || null,
      timeBudget: Number($('timeBudget').value) || null,
      budget: Number($('budget').value) || null,
      modes: Array.from(document.querySelectorAll('.mode:checked')).map(x => x.value),
      weights: { M:+$('wM').value, D:+$('wD').value, Q:+$('wQ').value, V:+$('wV').value }
    };
  }

  // 선택한 경로의 실제 도로 좌표를 제공자 설정에 따라 불러온다.
  async function loadRouteGeometry() {
    const route = state.selectedRoute;
    const select = $('routeProvider');
    if (select) state.routeProvider = select.value || 'auto';
    if (!route || !(route.nodes || []).length) { renderCurrentMap(); return; }
    const points = [{ lat: Number($('lat').value) || 37.5665,
                      lng: Number($('lng').value) || 126.9780 }];
    route.nodes.forEach(n => points.push({ lat: n.place.lat, lng: n.place.lng }));
    // 구간별 추천 이동수단과 혼잡도를 경로 API에 함께 전달한다.
    const steps = ((state.transport && state.transport.itinerary) || {}).steps || [];
    const modes = steps.map(s => s.mode).filter(Boolean);
    const crowds = steps.map(s => s.crowd).filter(v => v != null);
    try {
      state.routeGeometry = await post('/api/routes/geometry', {
        points, mode: route.transport_mode || 'walking', provider: state.routeProvider,
        modes, crowds });
      const badge = $('routeProviderBadge');
      if (badge) {
        const g = state.routeGeometry;
        badge.textContent = g.verified
          ? `빠른길 · ${g.provider.toUpperCase()} · ${g.total_distance_km}km · ${g.total_duration_min}분`
          : `추정 경로 · ${g.total_distance_km}km`;
        badge.title = g.fallback_reason || '검증된 실제 도로 경로입니다.';
      }
    } catch (err) {
      state.routeGeometry = null;
      const badge = $('routeProviderBadge');
      if (badge) badge.textContent = '경로 좌표 조회 실패';
    }
    if (state.map3dOn)
      SeoulMap3D.setRoute((state.routeGeometry && state.routeGeometry.segments) || []);
    renderCurrentMap();
  }

  async function analyze() {
    const cfg = inputs();
    if (!cfg.text) { toast('질문을 입력하거나 음성으로 말해 주세요.'); return; }
    try {
      state.parsed = await post('/api/parse', { text: cfg.text });
      // 문장에서 인식한 날짜가 UI 날짜보다 우선한다.
      state.startDate = state.parsed.travel_date || cfg.date;
      $('parseWarnings').textContent = (state.parsed.warnings || []).join(' ');
      // 계획 날짜의 서울 행사를 조회해 목록과 지도에 함께 표시한다.
      try {
        const ev = await request(`/api/events?date=${encodeURIComponent(state.startDate || '')}`);
        state.events = ev.events || [];
        renderEvents(ev);
      } catch (err) { state.events = []; renderEvents(null); }
      try {
        // 실제 버스 정류소를 우선 사용하고,키가 없을 때만 샘플로 표시한다.
        const b = await request(`/api/bus/stops?latitude=${cfg.lat}&longitude=${cfg.lng}&radius_km=${Math.min(cfg.radius, 1)}`);
        if (b.count) {
          state.transitStops = b.stops.map(s => ({ ...s, type: 'bus',
            lines: s.lines || [], interval_min: s.interval || null, source: '실제 버스정보시스템' }));
        } else {
          const t = await request(`/api/transit?latitude=${cfg.lat}&longitude=${cfg.lng}&radius_km=${cfg.radius}`);
          state.transitStops = (t.stops || []).map(s => ({ ...s, source: '샘플 대중교통 데이터' }));
        }
      } catch (err) { state.transitStops = []; }
      const activities = state.parsed.activities;
      if (!activities.length) {
        toast('활동을 인식하지 못했습니다. "9시 등산 후 2시 약속"처럼 시간과 활동을 적어 주세요.');
      }
      const interests = [];
      activities.forEach(a => { (a.keywords || []).forEach(k => interests.push(k)); if (a.keyword) interests.push(a.keyword); });
      const startLocation = { type: state.gps.used ? 'current_location' : state.parsed.start_location.type,
        latitude: cfg.lat, longitude: cfg.lng };
      const direction = await post('/api/directions/analyze', {
        latitude: cfg.lat, longitude: cfg.lng, radius_km: cfg.radius,
        weights: cfg.weights, interests });
      const search = await post('/api/places/search', {
        latitude: cfg.lat, longitude: cfg.lng, radius_km: cfg.radius, limit: 100 });
      const result = await post('/api/routes/recommend', {
        start_location: startLocation, activities, radius_km: cfg.radius,
        transport_modes: cfg.modes, weights: cfg.weights,
        time_budget_minutes: cfg.timeBudget,
        mood: state.mood ? state.mood.mood : null,
        energy: state.mood ? state.mood.energy : null,
        prefs: state.mood ? (state.mood.prefs || []) : [],
        request_note: state.mood ? (state.mood.note || '') : '' });
      state.routes = result.routes || [];
      state.selectedRoute = state.routes[0] || null;
      await analyzeTransport(null);  // 이동수단·혼잡도를 먼저 계산해 경로 색상에 반영
      await loadRouteGeometry();
      lastPlaces = search.places; lastScores = direction.scores;
      // 모든 플랜 항목(업종·키워드)을 한 번에 검색해 관련 장소를 빠짐없이 모은다.
      const planCategories = activities.map(a => a.category).filter(Boolean);
      const planKeywords = activities.flatMap(a =>
        [...(a.keywords || []), a.keyword, a.location].filter(Boolean));
      const planSearch = await post('/api/places/search', {
        latitude: cfg.lat, longitude: cfg.lng, radius_km: cfg.radius,
        categories: planCategories, keywords: planKeywords, limit: 100 });
      state.planPlaces = planSearch.places || [];
      if (cfg.budget) {
        const budgetPlan = await post('/api/places/budget', {
          latitude: cfg.lat, longitude: cfg.lng, radius_km: cfg.radius,
          budget_krw: cfg.budget, keywords: planKeywords });
        state.budgetPlan = budgetPlan;
        renderBudgetPlan(budgetPlan);
      } else { state.budgetPlan = null; renderBudgetPlan(null); }
      const candidates = await post('/api/plans/candidates', {
        latitude: cfg.lat, longitude: cfg.lng, radius_km: cfg.radius,
        activities, weights: cfg.weights,
        selected_ids: ((state.selectedRoute && state.selectedRoute.nodes) || []).map(n => n.place.id) });
      state.planCandidates = candidates.groups || [];
      renderCurrentMap(); renderSchedule(); renderCharts(search.places, direction.scores);
      renderParsedPlan();
      renderPlanPlaces(null);
      try {
        const densityData = await post('/api/density/analyze', {
          latitude: cfg.lat, longitude: cfg.lng, radius_km: cfg.radius, activities });
        renderDensity(densityData);
      } catch (err) { $('densityList').textContent = err.message; }
      await renderWeather();
      document.body.classList.toggle('sim-rain', !!(state.weather && state.weather.rainy));
      simReset();
      renderAlarms();
      await renderSafety();
      SeoulRouteView.render($('routeList'), state.routes, async (route) => {
        state.selectedRoute = route;
        await loadRouteGeometry();
        $('scheduleDetail').hidden = true;
        renderSchedule(); renderCharts(lastPlaces, lastScores);
        SeoulRouteView.renderReport($('reportBody'), reportFor(route));
        toast('경로를 선택했습니다.');
      });
      SeoulRouteView.renderReport($('reportBody'), reportFor(state.selectedRoute));
      toast(state.routes.length ? `경로 ${state.routes.length}개를 추천했습니다.`
        : '활동을 인식하지 못했습니다. 시간과 활동을 적어 주세요.');
    } catch (err) { toast(err.message || '분석 중 오류가 발생했습니다.'); }
  }

  /* ---------- GPS ---------- */
  // 한강 수면대(근사) 여부를 확인한다. IP/GPS 오차로 강 위에 찍히는 경우를 잡는다.
  function isRiverCoordinate(lat, lng) {
    if (lng < 126.88 || lng > 127.16) return false;
    const centers = [[126.88,37.533],[126.93,37.525],[126.98,37.518],
                     [127.03,37.523],[127.08,37.519],[127.12,37.514],[127.16,37.512]];
    let riverLat = centers[centers.length - 1][1];
    for (let i = 0; i < centers.length - 1; i++) {
      const [x1,y1] = centers[i], [x2,y2] = centers[i+1];
      if (lng >= x1 && lng <= x2) { riverLat = y1 + (y2-y1) * (lng-x1)/(x2-x1); break; }
    }
    return Math.abs(lat - riverLat) < 0.0035;
  }

  function applyPosition(pos, fromWatch) {
    $('lat').value = Number(pos.latitude).toFixed(4);
    $('lng').value = Number(pos.longitude).toFixed(4);
    state.gps = { used: true, source: pos.source, accuracy: pos.accuracy,
                  latitude: pos.latitude, longitude: pos.longitude };
    $('locationName').value = pos.city ? `${pos.city} (현재 위치)` : '현재 위치';
    const accuracy = pos.accuracy ? ` · 오차 약 ${pos.accuracy}m` : '';
    setGpsStatus(`${pos.source === 'gps' ? 'GPS' : 'IP 추정'} 위치 ${Number(pos.latitude).toFixed(4)}, ${Number(pos.longitude).toFixed(4)}${accuracy}`, pos.source === 'gps' ? 'ok' : 'warn');
    $('coordWarning').hidden = !isRiverCoordinate(Number(pos.latitude), Number(pos.longitude));
    renderCurrentMap();
    if (!fromWatch) toast('현재 위치를 출발지로 적용했습니다.');
  }

  $('geoBtn').addEventListener('click', () => {
    SeoulMapHelper.useCurrentLocation(
      pos => applyPosition(pos, false),
      msg => { setGpsStatus(msg, 'warn'); toast(msg); },
      (text, kind) => setGpsStatus(text, kind)
    );
  });
  $('useCityHall').addEventListener('click', () => {
    applyPosition({ latitude: 37.5665, longitude: 126.9780, accuracy: 0, source: 'manual', city: '서울시청' }, false);
    toast('서울시청 좌표로 보정했습니다.');
  });
  $('gpsWatchBtn').addEventListener('click', () => {
    if (state.watchId != null) {
      SeoulMapHelper.stopWatch(state.watchId); state.watchId = null;
      $('gpsWatchBtn').textContent = '실시간 추적 시작';
      toast('실시간 위치 추적을 종료했습니다.'); return;
    }
    state.watchId = SeoulMapHelper.watchPosition(
      pos => applyPosition(pos, true),
      msg => { setGpsStatus(msg, 'warn'); toast(msg); }
    );
    if (state.watchId != null) {
      $('gpsWatchBtn').textContent = '실시간 추적 중지';
      setGpsStatus('실시간 GPS 추적 중…', 'ok');
    }
  });
  // 줌/팬 컨트롤
  // 지도 도구 팝업 (장소/경로 선택·반경 조절)
  $('mapToolsBtn').addEventListener('click', () => {
    const p = $('mapToolsPopup'); p.hidden = !p.hidden;
    $('mapToolsBtn').classList.toggle('active', !p.hidden);
  });
  $('mapToolsClose').addEventListener('click', () => {
    $('mapToolsPopup').hidden = true; $('mapToolsBtn').classList.remove('active');
  });
  $('zoomIn').addEventListener('click', () => setZoom(state.mapZoom * 1.25));
  $('zoomOut').addEventListener('click', () => setZoom(state.mapZoom / 1.25));
  $('zoomReset').addEventListener('click', () => {
    state.mapZoom = 1; state.mapPan = { x: 0, y: 0 }; applyMapTransform();
  });
  $('compass').addEventListener('wheel', (e) => {
    e.preventDefault();
    setZoom(state.mapZoom * (e.deltaY < 0 ? 1.12 : 0.89));
  }, { passive: false });
  let dragStart = null;
  $('compass').addEventListener('mousedown', (e) => { dragStart = { x: e.clientX, y: e.clientY, pan: { ...state.mapPan } }; });
  window.addEventListener('mousemove', (e) => {
    if (!dragStart) return;
    state.mapPan = { x: dragStart.pan.x + (e.clientX - dragStart.x), y: dragStart.pan.y + (e.clientY - dragStart.y) };
    if (Math.abs(e.clientX - dragStart.x) + Math.abs(e.clientY - dragStart.y) > 5) state.mapDragged = true;
    applyMapTransform();
  });
  window.addEventListener('mouseup', () => {
    setTimeout(() => { dragStart = null; state.mapDragged = false; }, 0);
  });

  // 반경 입력 동기화 (좌측 레일 ↔ 지도 컨트롤 패널)
  function syncRadius(source, target) {
    $(target).value = $(source).value;
    renderCurrentMap();
    SeoulMapHelper.fitRadius($(source).value);
    const c = $('mapCaption');
    if (c) c.textContent = `${c.textContent.split(' · 반경')[0]} · 반경 ${$(source).value}km`;
    if (state.parsed && $('question').value.trim()) analyze();
  }
  // 입력하는 즉시 지도 반경 원·라벨에 반영 (change는 분석 재실행)
  let radiusLiveTimer = null;
  function liveRadius(source, target) {
    $(target).value = $(source).value;
    clearTimeout(radiusLiveTimer);
    radiusLiveTimer = setTimeout(() => {
      renderCurrentMap();
      SeoulMapHelper.fitRadius($(source).value);
      const c = $('mapCaption');
      if (c) c.textContent = `${c.textContent.split(' · 반경')[0]} · 반경 ${$(source).value}km`;
    }, 120);
  }
  $('radius').addEventListener('input', () => liveRadius('radius', 'radiusMap'));
  $('radiusMap').addEventListener('input', () => liveRadius('radiusMap', 'radius'));
  $('radius').addEventListener('change', () => syncRadius('radius', 'radiusMap'));
  $('radiusMap').addEventListener('change', () => syncRadius('radiusMap', 'radius'));
  $('routeProvider').addEventListener('change', () => {
    loadRouteGeometry().then(() => toast('경로 제공자를 변경했습니다.'));
  });

  $('planOnlyBtn').addEventListener('click', () => {
    state.planOnly = !state.planOnly;
    $('planOnlyBtn').classList.toggle('active', state.planOnly);
    renderCurrentMap();
    toast(state.planOnly ? '플랜 관련 장소만 표시합니다.' : '반경 내 전체 장소를 표시합니다.');
  });
  $('pickStartBtn').addEventListener('click', () => {
    state.pickStart = !state.pickStart;
    $('pickStartBtn').classList.toggle('active', state.pickStart);
    toast(state.pickStart ? '지도를 클릭해 출발지를 선택하세요.' : '출발지 선택 모드를 종료했습니다.');
  });
  // 계획 날짜의 서울 행사 목록과 지도 연동
  function renderEvents(data) {
    const box = $('eventList'); if (!box) return;
    const count = $('eventCount');
    if (count) count.textContent = `${(data && data.events || []).length}건`;
    if (!data || !data.events.length) {
      box.innerHTML = '<p class="hint">선택한 날짜에 실제 서울시 행사 데이터가 없습니다. (목업 데이터는 출력하지 않습니다)</p>';
      return;
    }
    box.innerHTML = `<table class="place-table"><thead><tr><th>행사</th><th>시간</th><th>장소</th><th>요금</th></tr></thead><tbody>
      ${data.events.map(e => `<tr data-event="${esc(e.id)}"><td><b>${esc(e.name)}</b><br><small>${esc(e.category)}</small></td>
        <td>${esc(e.start)}~${esc(e.end)}</td><td>${esc(e.venue)}</td>
        <td>${e.fee_krw ? `${e.fee_krw}원` : '무료'}</td></tr>`).join('')}</tbody></table>
      <p class="hint">${esc(data.note)}</p>`;
    box.querySelectorAll('tr[data-event]').forEach(row => row.addEventListener('click', () => {
      const ev = data.events.find(e => e.id === row.dataset.event);
      if (ev) showEventPopover(ev);
    }));
  }

  function showEventPopover(ev) {
    const box = $('eventPopover'); if (!box || !ev) return;
    box.hidden = false;
    box.innerHTML = `<button type="button" class="pop-close" aria-label="닫기">×</button>
      <b>${esc(ev.name)}</b><div class="pop-sub">${esc(ev.category)} · ${esc(ev.date)}</div>
      <div class="detail-grid">
        <div><b>장소</b><span>${esc(ev.venue)}</span></div>
        <div><b>시간</b><span>${esc(ev.start)}~${esc(ev.end)}</span></div>
        <div><b>요금</b><span>${ev.fee_krw ? `${ev.fee_krw}원` : '무료'}</span></div>
        <div><b>주최</b><span>${esc(ev.organizer)}</span></div>
        <div><b>주소</b><span>${esc(ev.address)}</span></div>
        <div><b>태그</b><span>${(ev.tags || []).join(' · ')}</span></div>
      </div>
      <p class="pop-desc">${esc(ev.description)}</p>
      <p class="hint">샘플 행사 데이터입니다.</p>
      <div class="detail-actions"><button type="button" class="ghost pop-close">닫기</button></div>`;
    box.querySelectorAll('.pop-close').forEach(b => b.addEventListener('click', () => { box.hidden = true; }));
    mapGuideSay(`${ev.name}은 ${ev.venue}에서 ${ev.start}~${ev.end}에 열립니다. 지도 마커를 눌러 상세를 확인하세요.`);
  }
  SeoulMapHelper.onEventClick = showEventPopover;

  // 내 위치 마커 안내 팝업 (GPS 출처·정확도·주변 장소)
  async function showMePopover() {
    const box = $('mePopover'); if (!box) return;
    box.hidden = false;
    const g = state.gps || {};
    const lat = Number($('lat').value) || 37.5665;
    const lng = Number($('lng').value) || 126.9780;
    const radius = Number($('radius').value) || 5;
    const near = (lastPlaces || []).slice().sort((a, b) => a.distance_km - b.distance_km);
    const source = ({ gps: 'GPS 위성', ip: 'IP 추정', manual: '수동 지정' })[g.source] || '수동 지정';
    let place = { name: '조회 중…', source: '-' };
    try { place = await request(`/api/reverse-geocode?latitude=${lat}&longitude=${lng}`); }
    catch (err) { place = { name: '주소 조회 실패', source: '-' }; }
    box.innerHTML = `<button type="button" class="pop-close" aria-label="닫기">×</button>
      <b>내 위치</b><div class="pop-sub">${source} · ${new Date().toLocaleTimeString('ko-KR', { hour12: false })}</div>
      <div class="detail-grid">
        <div style="grid-column:1/-1"><b>현재 장소</b><span>${esc(place.name || '-')} <small>(${esc(place.source || '-')})</small></span></div>
        <div><b>위도</b><span>${lat.toFixed(4)}</span></div>
        <div><b>경도</b><span>${lng.toFixed(4)}</span></div>
        <div><b>측정 오차</b><span>${g.accuracy ? `${g.accuracy}m` : '정보 없음'}</span></div>
        <div><b>검색 반경</b><span>${radius}km</span></div>
        <div><b>주변 장소</b><span>${near.length}곳</span></div>
        <div><b>가장 가까운 곳</b><span>${near[0] ? `${esc(near[0].name)} · ${near[0].distance_km}km` : '-'}</span></div>
      </div>
      <p class="pop-desc">이 위치를 중심으로 8개 방향(북·북동·동·남동·남·남서·서·북서)을 스캔합니다. 마커를 클릭하면 장소별 상세를 볼 수 있습니다.</p>
      <div class="emergency-box">
        <b>위급 상황 · 내 위치 전송</b>
        <p class="hint">위치가 담긴 문자/공유 링크를 엽니다. 자동 신고는 하지 않습니다.</p>
        <div class="detail-actions">
          <a class="danger" href="tel:119">119 전화</a>
          <a class="danger" href="tel:112">112 전화</a>
          <button type="button" class="ghost me-sms">문자 공유</button>
          <button type="button" class="ghost me-copy">위치 복사</button>
          <button type="button" class="ghost me-share">공유</button>
        </div>
      </div>
      <div class="detail-actions"><button type="button" class="ghost pop-close">닫기</button></div>`;
    const message = `[긴급] 내 위치: ${place.name || '-'} (${lat.toFixed(5)}, ${lng.toFixed(5)}) ${new Date().toLocaleString('ko-KR')}`;
    box.querySelector('.me-sms').addEventListener('click', () => {
      window.location.href = `sms:?body=${encodeURIComponent(message)}`;
    });
    box.querySelector('.me-copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(message); toast('위치 정보를 복사했습니다.'); }
      catch (err) { toast('복사할 수 없습니다. 주소를 직접 확인해 주세요.'); }
    });
    box.querySelector('.me-share').addEventListener('click', async () => {
      if (!navigator.share) { toast('이 브라우저는 공유를 지원하지 않습니다.'); return; }
      try { await navigator.share({ title: '내 위치', text: message }); }
      catch (err) { /* 사용자가 취소한 경우 무시 */ }
    });
    box.querySelectorAll('.pop-close').forEach(b => b.addEventListener('click', () => { box.hidden = true; }));
  }
  SeoulMapHelper.onMeClick = showMePopover;

  // 지도 마커를 클릭하면 장소 상세를 띄운다(출발지 선택 모드에서는 제외).
  function showPlacePopover(place) {
    const box = $('placePopover'); if (!box || !place) return;
    box.hidden = false;
    const crowd = place.crowd_by_hour || {};
    const hours = Object.values(crowd);
    const avgCrowd = hours.length ? Math.round(hours.reduce((a, b) => a + b, 0) / hours.length) : null;
    const nowCrowd = crowd[String(new Date().getHours())];
    const products = place.products || [];
    const field = (label, value) => `<div><b>${label}</b><span>${esc(value == null || value === '' ? '-' : value)}</span></div>`;
    box.innerHTML = `<button type="button" class="pop-close" aria-label="닫기">×</button>
      <b>${esc(place.name)}</b>
      <div class="pop-sub">${esc(place.name_en || place.category)} · ${esc(place.district || '')}</div>
      <div class="detail-grid">
        ${field('업종', place.category)}
        ${field('방향 · 거리', `${place.direction || '-'} · ${place.distance_km ?? '-'}km`)}
        ${field('추천 점수', place.score != null ? `${place.score}점` : '-')}
        ${field('운영시간', place.hours)}
        ${field('기본 요금', place.fee_krw != null ? `${place.fee_krw}원` : '-')}
        ${field('평점', place.rating || '-')}
        ${field('신뢰도', place.confidence != null ? `${Math.round(place.confidence * 100)}%` : '-')}
        ${field('실내/실외', place.indoor ? '실내' : '실외')}
        ${field('현재 혼잡', nowCrowd != null ? `${nowCrowd}%` : '-')}
        ${field('평균 혼잡', avgCrowd != null ? `${avgCrowd}%` : '-')}
        ${field('주소', place.address)}
      </div>
      ${products.length ? `<div class="pop-products"><b>판매 제품</b>${products.map(p =>
        `<span>${esc(p.name)} · ${p.price_krw}원</span>`).join('')}</div>` : ''}
      <p class="pop-desc">${esc(place.description || '')}</p>
      <div class="detail-actions">
        <button type="button" class="ghost pop-set-start">출발지로 설정</button>
        <button type="button" class="ghost pop-close">닫기</button>
      </div>`;
    const close = () => { box.hidden = true; };
    box.querySelectorAll('.pop-close').forEach(b => b.addEventListener('click', close));
    box.querySelector('.pop-set-start').addEventListener('click', () => {
      applyPosition({ latitude: place.lat, longitude: place.lng, accuracy: 0,
                      source: 'manual', city: place.name }, false);
      close();
      toast(`${place.name}을(를) 출발지로 설정했습니다.`);
    });
    mapGuideSay(`${place.name}은 ${place.direction || '-'} 방향 ${place.distance_km}km 지점입니다. 운영시간과 제품 가격을 확인해 보세요.`);
  }
  SeoulMapHelper.onPlaceClick = showPlacePopover;

  // 내 위치 마커 드래그로 위치 이동
  let meDragging = null;
  $('compass').addEventListener('pointerdown', (e) => {
    if (!e.target.closest || !e.target.closest('.me-marker')) return;
    const svg = $('compass').querySelector('svg'); if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const vb = state.viewBox || { x: 0, y: 0, w: 600, h: 600 };
    meDragging = { svg, rect, vb };
    const marker = e.target.closest('.me-marker');
    marker.setPointerCapture && marker.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  $('compass').addEventListener('pointermove', (e) => {
    if (!meDragging) return;
    const { svg, rect, vb } = meDragging;
    const x = vb.x + ((e.clientX - rect.left) / rect.width) * vb.w;
    const y = vb.y + ((e.clientY - rect.top) / rect.height) * vb.h;
    const cfg = inputs();
    meDragging.target = SeoulMapHelper.screenToLatLng(x, y, 600, cfg.lat, cfg.lng, cfg.radius);
    const marker = svg.querySelector('.me-marker');
    if (marker) marker.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
  });
  $('compass').addEventListener('pointerup', () => {
    if (!meDragging) return;
    const target = meDragging.target;
    meDragging = null;
    if (target) {
      applyPosition({ latitude: target.latitude, longitude: target.longitude,
                      accuracy: 0, source: 'manual', city: '이동한 위치' }, false);
      toast('내 위치를 이동했습니다.');
    }
  });
  SeoulMapHelper.onMovePosition = (latitude, longitude) => {
    applyPosition({ latitude, longitude, accuracy: 0, source: 'manual', city: '이동한 위치' }, false);
    toast('내 위치를 이동했습니다.');
  };

  $('compass').addEventListener('click', (e) => {
    const routeLine = e.target.closest && e.target.closest('.route-line[data-route]');
    if (routeLine && !state.pickStart) { selectRoute(Number(routeLine.dataset.route)); return; }
    const transitMarker = e.target.closest && e.target.closest('.transit-marker');
    if (transitMarker && !state.pickStart) {
      const stop = (state.transitStops || []).find(x => x.id === transitMarker.dataset.transit);
      if (stop) {
        const box = $('transitPopover'); box.hidden = false;
        const lines = stop.lines || stop.routes || [];
        box.innerHTML = `<button type="button" class="pop-close" aria-label="닫기">×</button>
          <b>${esc(stop.name)}</b><div class="pop-sub">${stop.type === 'subway' ? '지하철 출구' : '버스 정류장'} · ${stop.distance_km}km</div>
          <div class="detail-grid">
            <div style="grid-column:1/-1"><b>노선</b><span>${lines.length ? lines.map(l => esc(l)).join(' · ') : '-'}</span></div>
            <div><b>첫차</b><span>${esc(stop.first || '-')}</span></div>
            <div><b>막차</b><span>${esc(stop.last || '-')}</span></div>
            <div><b>배차간격</b><span>${stop.interval_min ? `약 ${stop.interval_min}분` : '정보 없음'}</span></div>
            <div><b>방향</b><span>${esc(stop.direction || '-')}</span></div>
          </div>
          <p class="hint">${esc(stop.detail || '')} · 샘플 배차정보입니다.</p>
          <div class="detail-actions"><button type="button" class="ghost pop-close">닫기</button></div>`;
        box.querySelectorAll('.pop-close').forEach(b => b.addEventListener('click', () => { box.hidden = true; }));
        mapGuideSay(`${stop.name}의 노선과 배차시간을 확인했습니다.`);
      }
      return;
    }
    const meMarkerEl = e.target.closest && e.target.closest('.me-marker');
    if (meMarkerEl && !state.pickStart) { showMePopover(); return; }
    const eventMarker = e.target.closest && e.target.closest('.event-marker');
    if (eventMarker && !state.pickStart) {
      const ev = state.events.find(x => x.id === eventMarker.dataset.event);
      if (ev) showEventPopover(ev);
      return;
    }
    const marker = e.target.closest && e.target.closest('.marker');
    if (marker && !state.pickStart) {
      const place = lastPlaces.find(p => p.id === marker.dataset.id);
      if (place) showPlacePopover(place);
      return;
    }
    if (state.mapDragged || !state.pickStart) return;
    // 마커·반경원·방향 부채꼴·경로 요소는 출발지 선택 대상이 아니다.
    if (e.target.closest && e.target.closest('.marker, .grid-ring, .sector, .route-line, .route-node, .start-pulse')) return;
    const svg = $('compass').querySelector('svg'); if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const vb = state.viewBox || { x: 0, y: 0, w: 600, h: 600 };
    const x = vb.x + ((e.clientX - rect.left) / rect.width) * vb.w;
    const y = vb.y + ((e.clientY - rect.top) / rect.height) * vb.h;
    const cfg = inputs();
    const p = SeoulMapHelper.screenToLatLng(x, y, 600, cfg.lat, cfg.lng, cfg.radius);
    applyPosition(p, false);
    state.pickStart = false;
    $('pickStartBtn').classList.remove('active');
    toast('지도에서 출발지를 선택했습니다.');
  });

  /* ---------- 음성 입력 ---------- */
  // 인물 사진 업로드 → 3D 틸트 아바타
  function applyAvatar(dataUrl) {
    const orb = document.querySelector('#mapAiGuide .mag-orb'); if (!orb) return;
    orb.style.setProperty('--avatar-url', `url(${dataUrl})`);
    orb.classList.add('has-avatar', 'avatar3d');
    localStorage.setItem('sc-avatar', dataUrl);
    $('avatarClear').hidden = false;
    mapGuideSay('인물 사진이 적용되었습니다. 마우스를 올리면 3D처럼 기울어집니다.');
  }
  function clearAvatar() {
    try { localStorage.removeItem('sc-avatar'); } catch (err) { /* 저장소 접근 불가 */ }
    const orb = document.querySelector('#mapAiGuide .mag-orb');
    if (orb) {
      orb.style.removeProperty('--avatar-url');
      orb.classList.remove('has-avatar', 'avatar3d');
      orb.style.transform = '';
    }
    ['me3dCharacter', 'me3dCharacter3d'].forEach(id => {
      const el = $(id); if (!el) return;
      const head = el.querySelector('.me3d-head');
      if (head) head.classList.remove('avatar');
      const img = el.querySelector('.me3d-avatar-img');
      if (img) img.setAttribute('href', '');
    });
    const input = $('avatarUpload'); if (input) input.value = '';
    $('avatarClear').hidden = true;
    mapGuideSay('업로드한 사진을 지웠습니다.');
  }
  $('avatarClear').addEventListener('click', clearAvatar);
  $('avatarUpload').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => applyAvatar(String(reader.result));
    reader.readAsDataURL(file);
  });
  try {
    const saved = localStorage.getItem('sc-avatar');
    if (saved) { applyAvatar(saved); $('avatarClear').hidden = false; }
  } catch (err) { /* 저장된 아바타 없음 */ }
  document.addEventListener('mousemove', (e) => {
    const orb = document.querySelector('#mapAiGuide .mag-orb');
    if (!orb || !orb.classList.contains('avatar3d')) return;
    const r = orb.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    orb.style.transform = `perspective(500px) rotateY(${Math.max(-18, Math.min(18, dx * 18))}deg) rotateX(${Math.max(-18, Math.min(18, -dy * 18))}deg)`;
  });

  // 지도 위 AI 가이드 캐릭터 안내
  function mapGuideSay(text, kind) {
    const orb = document.querySelector('#mapAiGuide .mag-orb');
    const bubble = $('mapAiBubble');
    if (!orb || !bubble) return;
    bubble.hidden = false;
    bubble.innerHTML = `<b>${kind === 'alert' ? '⚠ 주의 안내' : '✦ AI 가이드'}</b>${esc(text)}`;
    orb.classList.toggle('alert', kind === 'alert');
    orb.classList.remove('talking'); void orb.offsetWidth; orb.classList.add('talking');
    clearTimeout(mapGuideSay.timer);
    mapGuideSay.timer = setTimeout(() => { bubble.hidden = true; orb.classList.remove('alert'); }, 6000);
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('#mapAiGuide .mag-orb')) {
      const b = $('mapAiBubble');
      if (b) b.hidden = !b.hidden;
      openGlobalChat(true);
    }
  });

  // 화면 낭독 & 접근성 알림
  function announce(text, speakToo) {
    const live = $('a11yLive');
    if (live) live.textContent = text;
    if (speakToo && 'speechSynthesis' in window) {
      const lang = ({ ko:'ko-KR', en:'en-US', ja:'ja-JP', zh:'zh-CN' })[$('uiLang').value] || 'ko-KR';
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    }
  }
  function runVoiceCommand(raw) {
    const handled = execVoiceCommand(raw);
    if (handled) aiGuideSay(`음성 명령을 실행했습니다: ${raw}`, eventViz('voice', { command: raw }));
    return handled;
  }
  function execVoiceCommand(raw) {
    const t = String(raw || '').toLowerCase();
    if (has('경로 만들기', '질문으로')) { startWizard(); return true; }
    const has = (...w) => w.some(x => t.includes(x));
    if (has('접근성', 'accessibility')) { $('a11yBtn').click(); announce('접근성 모드를 전환했습니다.', true); return true; }
    if (has('지도', 'map')) { document.querySelector('.rail-nav [data-view="console"]').click(); announce('지도 화면입니다.', true); return true; }
    if (has('컴패스', 'compass')) { $('mapModePolar').click(); announce('컴패스 모드로 전환했습니다.', true); return true; }
    if (has('플랜', 'plan')) { document.querySelector('.rail-nav [data-view="planner"]').click(); announce('플랜 분석 화면입니다.', true); return true; }
    if (has('일정', 'schedule')) { document.querySelector('.rail-nav [data-view="plan"]').click(); announce('일정 화면입니다.', true); return true; }
    if (has('3d', '삼디')) { $('sim3dBtn').click(); announce('3D 내비게이션을 시작합니다.', true); return true; }
    if (has('몰입형', 'hud')) { $('hudBtn').click(); announce('몰입형 화면으로 전환했습니다.', true); return true; }
    if (has('시뮬레이션 시작', '재생', 'play')) { simPlay(); announce('경로 시뮬레이션을 시작합니다.', true); return true; }
    if (has('음성 안내', 'voice guide')) { $('voiceGuide').click(); announce('구간 음성 안내를 전환했습니다.', true); return true; }
    if (has('저장', 'save')) { $('rmSave').click(); announce('현재 경로를 저장했습니다.', true); return true; }
    if (has('날씨')) { sendChat('날씨 어때?'); return true; }
    if (has('분석해', 'analyze')) { analyze(); announce('분석을 시작합니다.', true); return true; }
    return false;
  }

  $('a11yBtn').addEventListener('click', () => {
    const on = document.body.classList.toggle('accessible-mode');
    $('a11yBtn').classList.toggle('active', on);
    announce(on ? '접근성 모드가 켜졌습니다. 큰 글씨와 고대비가 적용됩니다.'
                : '접근성 모드가 꺼졌습니다.', true);
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input,textarea,select')) return;
    const k = e.key.toLowerCase();
    if (k === '/') { e.preventDefault(); $('question').focus(); announce('질문 입력란으로 이동했습니다.', true); }
    else if (k === 'a') { $('a11yBtn').click(); }
    else if (k === 'm') { document.querySelector('.rail-nav [data-view="console"]').click(); }
    else if (k === 'c') { $('mapModePolar').click(); }
    else if (k === 'v') { $('micBtn').click(); }
  });

  function initVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { $('micBtn').disabled = true; $('micBtn').title = '이 브라우저는 음성 인식을 지원하지 않습니다.'; return; }
    const rec = new SR();
    const speechLocale = (lang) => ({ ko:'ko-KR', en:'en-US', ja:'ja-JP', zh:'zh-CN' })[lang] || 'ko-KR';
    rec.lang = speechLocale(SeoulI18n.lang);
    rec.interimResults = false; rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const text = event.results[0][0].transcript;
      toast('음성 인식 완료: ' + text);
      if (runVoiceCommand(text)) return;
      $('question').value = text;
      analyze();
    };
    rec.onerror = (e) => toast('음성 인식 오류: ' + e.error);
    rec.onend = () => { state.listening = false; $('micBtn').textContent = '🎤 음성'; };
    state.voice = rec;
  }
  $('micBtn').addEventListener('click', () => {
    if (!state.voice) { toast('음성 인식을 지원하지 않는 브라우저입니다.'); return; }
    if (state.listening) { state.voice.stop(); return; }
    state.listening = true;
    $('micBtn').textContent = '🔴 듣는 중';
    try { state.voice.start(); } catch (e) { toast('음성 인식을 시작할 수 없습니다.'); state.listening = false; }
  });

  /* ---------- 여행 기록 ---------- */
  async function saveTrip() {
    if (!state.parsed || !state.routes.length) { toast('먼저 분석을 실행해 주세요.'); return; }
    const cfg = inputs();
    const payload = {
      date: state.startDate || new Date().toISOString().slice(0,10), user_id: 'local_user',
      start_location: { type: state.gps.used ? 'current_location' : 'custom',
        latitude: cfg.lat, longitude: cfg.lng, name: $('locationName').value },
      activities: state.parsed.activities, routes: state.routes };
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
        $('question').value = (trip.activities || []).map(a=>a.keyword||a.category).join(' ');
        const start = trip.start_location || {};
        if (start.latitude) $('lat').value = start.latitude;
        if (start.longitude) $('lng').value = start.longitude;
        state.tripId = trip.trip_id;
        toast('이전 일정을 불러왔습니다. 분석을 다시 눌러 주세요.');
      },
      onView: async (tripId) => {
        const places = state.selectedRoute ? state.selectedRoute.nodes.map(n=>n.place.name) : [];
        const show = async () => {
          const d = await request(`/api/trips/${tripId}/visits`);
          SeoulHistoryView.renderVisits($('visitPanel'), tripId, d.visits, {
            places,
            onAdd: async (v) => { await post(`/api/trips/${tripId}/visits`, v); toast('방문 기록을 추가했습니다.'); await show(); },
            onRemove: async (id) => { await fetch(`/api/trips/${tripId}/visits/${id}`, {method:'DELETE'}); await show(); }
          });
        };
        await show(); $('visitPanel').scrollIntoView({behavior:'smooth', block:'center'});
      },
      onVisit: async (tripId) => {
        const places = state.selectedRoute ? state.selectedRoute.nodes.map(n=>n.place.name) : [];
        if (!places.length) { toast('선택된 경로가 없습니다.'); return; }
        for (const name of places) await post(`/api/trips/${tripId}/visits`, {
          place_name: name, status:'visited', actual_start:new Date().toTimeString().slice(0,5) });
        toast('방문 기록을 저장했습니다.'); await refreshTrips();
      },
      onDelete: async (tripId) => { await fetch(`/api/trips/${tripId}`, {method:'DELETE'}); await refreshTrips(); }
    });
  }

  /* ---------- 이벤트 ---------- */
  $('quickForm').addEventListener('submit', (e) => { e.preventDefault(); analyze(); });
  $('mapModeGeo').addEventListener('click', () => {
    state.mapMode = 'geo';
    state.kakaoFailed = false;  // 지도 모드 복귀 시 카카오맵 재시도
    renderCurrentMap();
  });
  $('mapModePolar').addEventListener('click', () => { state.mapMode = 'polar'; renderCurrentMap(); });
  $('sim3dBtn').addEventListener('click', async () => {
    state.map3dOn = !state.map3dOn;
    $('sim3dBtn').classList.toggle('active', state.map3dOn);
    const stage = $('map3d');
    if (!state.map3dOn) {
      SeoulMap3D.destroy(); stage.hidden = true;
      $('nav3dHud').hidden = true;
      document.body.classList.remove('sim3d');
      updateMe3D();
      toast('3D 시뮬레이션을 종료했습니다.');
      return;
    }
    stage.hidden = false;
    $('nav3dHud').hidden = false;
    document.body.classList.add('sim3d');
    sync3DUser();
    const provider = await SeoulMap3D.init(stage, {
      segments: (state.routeGeometry && state.routeGeometry.segments) || [] });
    sync3DUser();
    $('map3dBadge').textContent = provider === 'maplibre'
      ? '3D 내비게이션 · OpenFreeMap' : '3D 내비게이션 · Canvas 폴백';
    toast(provider === 'maplibre'
      ? '3D 지도를 연결했습니다.' : '3D 지도를 불러오지 못해 로컬 3D 뷰로 전환했습니다.');
  });
  // 시스템 파이프라인과 데이터 출처를 화면에 설명한다.
  async function renderPipeline() {
    const steps = [
      ['1','자연어 입력','/api/parse','시간·활동·청크·예산 구조화'],
      ['2','출발지 확인','GPS / IP / 지도 선택','현재 위치 자동 적용'],
      ['3','장소 검색','/api/places/search','반경·업종·다중 키워드'],
      ['4','360도 분석','/api/directions/analyze','8방향 · haversine · 방위각'],
      ['5','가산점 계산','score_place','P = 0.40M + 0.25D + 0.20Q + 0.15V'],
      ['6','후보 선정','/api/plans/candidates','활동별 최대 5곳 · 수동 선택'],
      ['7','경로 탐색','/api/routes/recommend','Beam Search · 시간예산 필터'],
      ['8','실제 경로','/api/routes/geometry','OSRM/카카오/추정 · 빠른길 기준'],
      ['9','일정 검증','/api/schedule/validate','이동시간·충돌·영업시간'],
      ['10','결과 출력','지도 · 일정표 · 차트','TOP3 · 리포트 · 음성안내'],
    ];
    const flow = $('pipelineFlow');
    if (flow) flow.innerHTML = steps.map(([n, title, api, desc], i) => `
      <div class="pipeline-node">
        <span class="pipeline-index">${n}</span>
        <div><b>${esc(title)}</b><small>${esc(api)}</small><em>${esc(desc)}</em></div>
        ${i < steps.length - 1 ? '<span class="pipeline-arrow">→</span>' : ''}
      </div>`).join('');

    const sources = [
      ['sample_places.json','로컬 JSON · 28곳','장소·제품가격·혼잡도','ok','연동됨'],
      ['Kakao Maps JS SDK','브라우저 공개 키','지도 타일·마커·폴리라인','ok','연동됨'],
      ['OSRM 공개 라우팅','외부 API · 키 없음','실제 도로 좌표 · 빠른길','ok','연동됨'],
      ['Open-Meteo','외부 API · 키 없음','실시간 기온·강수','ok','연동됨'],
      ['Web Speech API','브라우저 기본','음성 입력·구간 안내','ok','연동됨'],
      ['SQLite travel.db','로컬 DB','일정·방문 기록','ok','연동됨'],
      ['Kakao Local API','REST 키 필요','장소 검색 보강','warn','미연동'],
      ['Kakao Mobility','별도 승인 필요','도보·대중교통 경로','warn','승인 대기'],
      ['스마트서울맵 Open API','신청 진행 중','실시간 도시·혼잡 데이터','warn','신청'],
      ['LLM API','LLM_API_KEY 미설정','설명·다국어 번역','warn','규칙 폴백'],
    ];
    const src = $('dataSources');
    if (src) src.innerHTML = `<table><thead><tr><th>출처</th><th>구분</th><th>용도</th><th>상태</th></tr></thead><tbody>
      ${sources.map(([name, kind, use, cls, status]) => `<tr><td><b>${esc(name)}</b></td><td>${esc(kind)}</td>
        <td>${esc(use)}</td><td><span class="status-pill ${cls}">${esc(status)}</span></td></tr>`).join('')}</tbody></table>`;

    const endpoints = [
      ['POST','/api/parse','자연어 구조화'],['POST','/api/places/search','장소 검색'],
      ['POST','/api/places/budget','예산 장소 구성'],['POST','/api/plans/candidates','활동별 후보'],
      ['POST','/api/directions/analyze','360도 분석'],['POST','/api/routes/recommend','경로 TOP3'],
      ['POST','/api/routes/geometry','실제 경로 좌표'],['GET','/api/routes/providers','제공자 목록'],
      ['POST','/api/routes/options','이동수단 비교'],['POST','/api/schedule/validate','일정 검증'],
      ['POST','/api/report','기대치 리포트'],['GET','/api/weather','실시간 날씨'],
      ['POST','/api/density/analyze','시간별 밀집도'],['POST','/api/chat','LLM/규칙 응답'],
      ['GET/POST','/api/trips','여행 기록'],['GET','/api/health','서버 상태'],
    ];
    const ep = $('apiEndpoints');
    if (ep) ep.innerHTML = `<table><thead><tr><th>Method</th><th>Endpoint</th><th>기능</th></tr></thead><tbody>
      ${endpoints.map(([m, path, desc]) => `<tr><td><span class="method ${m.startsWith('GET') ? 'get' : 'post'}">${esc(m)}</span></td>
        <td><code>${esc(path)}</code></td><td>${esc(desc)}</td></tr>`).join('')}</tbody></table>`;

    const render = $('renderFlow');
    if (render) render.innerHTML = [
      ['analyze()','전체 파이프라인 오케스트레이션'],
      ['renderCurrentMap()','카카오맵/SVG · 실제 도로 · 수단 색상'],
      ['renderSchedule()','시간표 · 충돌 · 영업시간 경고'],
      ['renderParsedPlan()','플랜 구조 · 활동별 장소 수동 선택'],
      ['renderCharts()','26종 고급 시각화'],
      ['renderDensity() / renderBudgetPlan()','밀집도 · 예산 구성'],
      ['loadRouteGeometry()','제공자별 경로 좌표 · 정보 스트립'],
      ['updateSimUI()','경로 시뮬레이션 · 음성 안내'],
    ].map(([fn, desc]) => `<div class="pipeline-node"><div><b>${esc(fn)}</b><em>${esc(desc)}</em></div></div>`).join('');
  }

  $('deviationBack').addEventListener('click', () => {
    state.sim.progress = Math.max(0, Math.min(1, state.deviation.nearest || 0));
    $('deviationPopup').hidden = true;
    announce('가장 가까운 경로 지점으로 복귀했습니다.', true);
    updateSimUI();
  });
  $('deviationClose').addEventListener('click', () => {
    $('deviationPopup').hidden = true;
    state.deviation.lastAlert = Date.now();
  });

  // 저장 경로 & 안내 환경
  const RM_KEY = 'sc-saved-routes';
  let rmMode = 'map', rmSelected = null;
  function loadSavedRoutes() {
    try { return JSON.parse(localStorage.getItem(RM_KEY) || '[]'); }
    catch (err) { return []; }
  }
  function persistSavedRoutes(list) {
    localStorage.setItem(RM_KEY, JSON.stringify(list.slice(0, 20)));
  }
  function guidanceText(entry) {
    const steps = (entry.itinerary || {}).steps || [];
    if (steps.length) return steps.map((s, i) =>
      `<div><b>${i + 1}. ${esc(s.label || s.mode)}</b> · ${esc(s.place || '')} · ${s.minutes}분 · ${s.fare_krw}원</div>`).join('');
    const nodes = (entry.route && entry.route.nodes) || [];
    return nodes.map((n, i) => `<div><b>${i + 1}</b> · ${esc(n.place.name)} · ${n.distance_km}km</div>`).join('')
      || '<div>저장된 안내 데이터가 없습니다.</div>';
  }
  function renderRouteManager() {
    const list = $('rmList'); if (!list) return;
    const saved = loadSavedRoutes();
    if (rmSelected && !saved.some(s => s.id === rmSelected)) rmSelected = null;
    list.innerHTML = saved.length ? saved.map(s => {
      const nodes = (s.route && s.route.nodes) || [];
      return `<div class="rm-row${rmSelected === s.id ? ' selected' : ''}" data-rm="${esc(s.id)}">
        <div><b>${esc(s.name)}</b><small>${esc(s.date)} · ${nodes.length}곳 · ${(s.route && s.route.total_distance_km) || 0}km</small></div>
        <button type="button" class="ghost rm-load">불러오기</button>
        <button type="button" class="danger rm-delete">삭제</button></div>`;
    }).join('') : '<p class="hint">저장된 경로가 없습니다.</p>';
    list.querySelectorAll('.rm-row').forEach(row => {
      row.querySelector('.rm-load').addEventListener('click', () => { rmSelected = row.dataset.rm; renderRouteManager(); });
      row.querySelector('.rm-delete').addEventListener('click', () => {
        persistSavedRoutes(loadSavedRoutes().filter(s => s.id !== row.dataset.rm));
        if (rmSelected === row.dataset.rm) rmSelected = null;
        renderRouteManager(); toast('저장 경로를 삭제했습니다.');
      });
    });
    const entry = saved.find(s => s.id === rmSelected);
    const guide = $('rmGuide');
    if (guide) guide.innerHTML = entry ? guidanceText(entry)
      : '<div>경로를 저장하면 구간별 안내가 여기에 표시됩니다.</div>';
  }
  $('routeManagerBtn').addEventListener('click', () => {
    const box = $('routeManager');
    if (!box.hidden) { box.hidden = true; $('routeManagerBtn').classList.remove('active'); return; }
    box.hidden = false; $('routeManagerBtn').classList.add('active'); renderRouteManager();
  });
  $('routeManagerClose').addEventListener('click', () => {
    $('routeManager').hidden = true; $('routeManagerBtn').classList.remove('active');
  });
  document.querySelectorAll('.rm-modes button').forEach(btn =>
    btn.addEventListener('click', () => {
      rmMode = btn.dataset.mode;
      document.querySelectorAll('.rm-modes button').forEach(b => b.classList.toggle('active', b === btn));
      toast({ map:'전체 지도 안내 모드', '3d':'실시간 3D 안내 모드', text:'텍스트 안내 모드' }[rmMode]);
    }));
  $('rmSave').addEventListener('click', () => {
    if (!state.selectedRoute) { toast('저장할 경로가 없습니다.'); return; }
    const list = loadSavedRoutes();
    const entry = { id: 'r' + Date.now(), name: `${(state.selectedRoute.nodes || []).length}구간 경로`,
      date: new Date().toLocaleString('ko-KR'), route: state.selectedRoute,
      geometry: state.routeGeometry, itinerary: (state.transport || {}).itinerary };
    list.unshift(entry); persistSavedRoutes(list);
    rmSelected = entry.id; renderRouteManager();
    toast('현재 경로를 저장했습니다.');
  });
  $('rmRun').addEventListener('click', () => {
    const entry = loadSavedRoutes().find(s => s.id === rmSelected);
    if (!entry) { toast('실행할 경로를 선택해 주세요.'); return; }
    state.routes = [entry.route]; state.selectedRoute = entry.route;
    state.routeGeometry = entry.geometry || null; state.transport = { itinerary: entry.itinerary || {} };
    if (rmMode === '3d' && !document.body.classList.contains('hud-mode')) $('hudBtn').click();
    if (rmMode === 'map') { document.body.classList.remove('hud-mode'); $('hudBtn').classList.remove('active'); }
    $('routeManager').hidden = true; $('routeManagerBtn').classList.remove('active');
    renderCurrentMap(); renderSchedule(); simReset(); simPlay();
    if (rmMode === 'text') toast(guidanceText(entry).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160));
    else toast(`${rmMode === '3d' ? '3D' : '지도'} 안내로 경로를 실행합니다.`);
  });

  // 지도 마커가 겹칠 때 쓰는 정렬 리스트 팝업
  let sortMode = 'distance';
  function openSortList() {
    const popup = $('sortListPopup'), body = $('sortListBody');
    if (!popup || !body) return;
    const lat = Number($('lat').value) || 37.5665;
    const lng = Number($('lng').value) || 126.9780;
    const items = (lastPlaces || []).map(p => {
      const d = geoDistance(lat, lng, p.lat, p.lng);
      const b = geoBearing(lat, lng, p.lat, p.lng);
      return { ...p, distance_km: Math.round(d * 100) / 100,
               bearing: Math.round(b), direction: directionOf(b) };
    });
    const sorters = {
      distance: (a, b) => a.distance_km - b.distance_km,
      score: (a, b) => (b.score || 0) - (a.score || 0),
      direction: (a, b) => a.bearing - b.bearing,
      name: (a, b) => String(a.name).localeCompare(String(b.name))
    };
    const sorted = items.sort(sorters[sortMode] || sorters.distance);
    body.innerHTML = sorted.length ? sorted.map((p, i) => `
      <div class="sort-row" data-place="${esc(p.id)}">
        <span class="idx">${i + 1}</span>
        <div><b>${esc(p.name)}</b><small>${esc(p.category)} · ${esc(p.direction)} · ${p.score || 0}점</small></div>
        <span class="dist">${p.distance_km}km</span>
      </div>`).join('') : '<p class="hint">장소 데이터가 없습니다.</p>';
    body.querySelectorAll('.sort-row').forEach(row => row.addEventListener('click', () => {
      const place = sorted.find(p => p.id === row.dataset.place);
      if (place) showPlacePopover(place);
      body.querySelectorAll('.sort-row').forEach(r => r.classList.remove('spotlight'));
      row.classList.add('spotlight');
    }));
    popup.hidden = false;
    $('sortListBtn').classList.add('active');
  }
  $('sortListBtn').addEventListener('click', () => {
    const popup = $('sortListPopup');
    if (!popup.hidden) { popup.hidden = true; $('sortListBtn').classList.remove('active'); }
    else openSortList();
  });
  $('sortListClose').addEventListener('click', () => {
    $('sortListPopup').hidden = true; $('sortListBtn').classList.remove('active');
  });
  document.querySelectorAll('#sortTabs button').forEach(btn =>
    btn.addEventListener('click', () => {
      sortMode = btn.dataset.sort;
      document.querySelectorAll('#sortTabs button').forEach(b => b.classList.toggle('active', b === btn));
      openSortList();
    }));

  // 몰입형 HUD: 지도를 전체화면으로 두고 패널을 플로팅 오버레이로 전환한다.
  $('hudBtn').addEventListener('click', () => {
    const on = document.body.classList.toggle('hud-mode');
    $('hudBtn').classList.toggle('active', on);
    toast(on ? '몰입형 HUD로 전환했습니다.' : '표준 코크피트로 전환했습니다.');
    setTimeout(() => renderCurrentMap(), 250);
  });

  // 새로고침 시 첫 화면 다시 보기 설정
  const introRepeat = $('introRepeat');
  if (introRepeat) {
    introRepeat.checked = repeatIntro();
    introRepeat.addEventListener('change', () => {
      localStorage.setItem(INTRO_REPEAT_KEY, introRepeat.checked ? '1' : '0');
      toast(introRepeat.checked ? '새로고침마다 첫 화면을 표시합니다.' : '첫 화면을 한 번만 표시합니다.');
    });
  }

  // 기분 설문 → 맞춤 안내 & 경로 조건
  $('onboardingReset').addEventListener('click', () => {
    ['sc-intro', 'sc-seoul-video', 'sc-mood'].forEach(k => localStorage.removeItem(k));
    clearAvatar();
    $('introScreen').hidden = false;
    $('seoulVideo').hidden = true;
    $('moodSurvey').hidden = true;
    introIndex = 0; showIntroStep();
    clearInterval(introTimer);
    introTimer = setInterval(() => {
      if (introIndex >= introSteps.length - 1) { closeIntro(); return; }
      introIndex++; showIntroStep();
    }, 4200);
    toast('첫 화면부터 다시 시작합니다.');
  });

  // 실사 3D 엔진 전환
  $('real3dOpen').addEventListener('click', async () => {
    const p = $('real3dProvider').value, out = $('real3dStatus');
    const cfg = await request('/api/config');
    const center = { lat: Number($('lat').value) || 37.5665,
                     lng: Number($('lng').value) || 126.9780 };
    try {
      if (p === 'osm') {
        SeoulReal3D.close(); $('map3d').hidden = true; $('nav3dHud').hidden = true;
        out.textContent = 'OSM 3D 지도로 돌아갔습니다.'; return;
      }
      const stage = $('map3d');
      stage.hidden = false;
      let msg = '';
      if (p === 'google') {
        if (!cfg.real3d.google_key) throw new Error('GOOGLE_MAPS_API_KEY가 없습니다.');
        msg = await SeoulReal3D.openGoogle(stage, cfg.real3d.google_key, center);
      } else if (p === 'vworld') {
        if (!cfg.real3d.vworld_key) throw new Error('VWORLD_API_KEY가 없습니다.');
        msg = await SeoulReal3D.openVWorld(stage, cfg.real3d.vworld_key, center);
      } else {
        msg = await SeoulReal3D.openSplat(stage, $('real3dFile').files[0]);
      }
      out.textContent = msg;
      mapGuideSay(msg);
    } catch (err) { out.textContent = err.message; }
  });

  // 무료 AI 미디어 생성 (제공자 선택)
  async function generateMedia(kind) {
    const prompt = $('mediaPrompt').value.trim();
    if (!prompt) { toast('생성할 장면을 입력해 주세요.'); return; }
    const provider = $('mediaProvider').value;
    const out = $('mediaResult');
    out.innerHTML = '생성 요청 중…';
    try {
      const r = await post(`/api/media/${kind}`, { prompt, provider });
      if (r.error) { out.innerHTML = `${esc(r.error)}${r.fallback ? ` · 폴백: ${esc(r.fallback)}` : ''}`; return; }
      if (r.base64) out.innerHTML = `<img src="data:${esc(r.mime || 'image/png')};base64,${r.base64}" style="max-width:100%;border-radius:10px"/>`;
      else if (kind === 'image') out.innerHTML = `<a href="${esc(r.url)}" target="_blank" rel="noopener">이미지 열기 ↗</a>`;
      else out.innerHTML = `<a href="${esc(r.url)}" target="_blank" rel="noopener">영상 생성 링크 ↗</a>${r.requires_key ? ' · 키 필요' : ''}`;
    } catch (err) { out.textContent = err.message; }
  }
  $('mediaGenImage').addEventListener('click', () => generateMedia('image'));
  $('mediaGenVideo').addEventListener('click', () => generateMedia('video'));

  // 반경 내 장소를 거리순 리스트 + 업종 필터로 출력
  function renderRadiusList(places) {
    const box = $('radiusList'), cats = $('radiusCats'), count = $('radiusListCount');
    if (!box || !cats) return;
    const radius = Number($('radius').value) || 5;
    const within = places.filter(p => p.distance_km <= radius);
    const categories = [...new Set(within.map(p => p.category))];
    cats.innerHTML = `<button type="button" data-cat="" class="${state.catFilter.size ? '' : 'active'}">전체</button>`
      + categories.map(c => `<button type="button" data-cat="${esc(c)}" class="${state.catFilter.has(c) ? 'active' : ''}">${esc(c)}</button>`).join('');
    cats.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => {
      const c = btn.dataset.cat;
      if (!c) state.catFilter.clear();
      else if (state.catFilter.has(c)) state.catFilter.delete(c);
      else state.catFilter.add(c);
      renderCurrentMap();
    }));
    const shown = within.filter(p => !state.catFilter.size || state.catFilter.has(p.category));
    if (count) count.textContent = `${shown.length}곳`;
    box.innerHTML = shown.length
      ? `<table class="place-table"><thead><tr><th>#</th><th>장소</th><th>업종</th><th>방향</th><th>거리</th><th>점수</th></tr></thead><tbody>
          ${shown.map(p => `<tr data-place="${esc(p.id)}"><td><span class="rank-num">${p.order}</span></td>
            <td><b>${esc(p.name)}</b></td><td>${esc(p.category)}</td><td>${esc(p.direction)}</td>
            <td>${p.distance_km}km</td><td>${p.score || 0}점</td></tr>`).join('')}</tbody></table>`
      : '<p class="hint">반경 내 장소가 없습니다.</p>';
    box.querySelectorAll('tr[data-place]').forEach(row => row.addEventListener('click', () => {
      const p = shown.find(x => x.id === row.dataset.place);
      if (p) { showPlacePopover(p); SeoulMapHelper.focusPlace(p.lat, p.lng); }
    }));
  }

  $('nav3dLocate').addEventListener('click', () => {
    $('geoBtn').click();
    mapGuideSay('현재 위치로 지도를 이동했습니다.');
  });

  // 경로 실행 중 편집·추가·재계산
  $('simEdit').addEventListener('click', () => {
    if (state.sim.playing) simPause();
    document.querySelector('.rail-nav [data-view="planner"]').click();
    const panel = $('planPlaceChoices');
    if (panel) panel.scrollIntoView({ behavior:'smooth', block:'center' });
    mapGuideSay('실행을 일시정지했습니다. 활동별 후보 장소를 선택해 경로를 수정하세요.');
  });
  $('simAddPlace').addEventListener('click', () => {
    if (state.sim.playing) simPause();
    const popup = $('sortListPopup');
    if (popup) { popup.hidden = false; $('sortListBtn').classList.add('active'); openSortList(); }
    mapGuideSay('추가할 장소를 선택하세요. 선택한 장소가 현재 경로에 반영됩니다.');
  });
  $('simRecalc').addEventListener('click', async () => {
    await revalidate();
    await loadRouteGeometry();
    renderCurrentMap(); renderSchedule(); renderCharts(lastPlaces, lastScores);
    mapGuideSay('경로를 다시 계산했습니다. 재생을 눌러 이어서 안내받으세요.');
    toast('경로를 재계산했습니다.');
  });

  // 지도에서 경로 선택
  async function selectRoute(index) {
    const route = state.routes && state.routes[index];
    if (!route) return;
    state.selectedRoute = route;
    await loadRouteGeometry();
    renderSchedule(); renderCharts(lastPlaces, lastScores); simReset();
    mapGuideSay(`${index + 1}위 경로를 선택했습니다. 총 ${route.total_distance_km}km, ${route.total_travel_minutes}분입니다.`);
    toast(`${index + 1}위 경로를 선택했습니다.`);
  }
  $('mapRouteSelect').addEventListener('change', (e) => {
    if (e.target.value !== '') selectRoute(Number(e.target.value));
  });

  // 지도 컨트롤의 장소 선택기
  $('mapPlaceSelect').addEventListener('change', (e) => {
    const p = (state.currentPlaces || []).find(x => x.id === e.target.value);
    if (!p) return;
    showPlacePopover(p); SeoulMapHelper.focusPlace(p.lat, p.lng);
    mapGuideSay(`${p.name}을 지도에 표시했습니다.`);
  });

  // 지도 내 AI 대화창
  function mapChatAppend(role, text, viz) {
    const log = $('mapChatLog'); if (!log) return;
    const div = document.createElement('div');
    div.className = `chat-row ${role}`;
    div.innerHTML = `<div class="avatar">${role === 'bot' ? '✦' : '🙂'}</div>
      <div class="bubble">${esc(text)}${viz || ''}</div>`;
    log.appendChild(div); log.scrollTop = log.scrollHeight;
  }
  function mapChatSend(text) {
    // 전역 sendChat을 사용해 우측·지도·전역 대화가 항상 같게 유지된다.
    sendChat(text);
  }
  $('mapChatBtn').addEventListener('click', () => {
    const p = $('mapChatPanel'); p.hidden = !p.hidden;
    $('mapChatBtn').classList.toggle('active', !p.hidden);
    if (!p.hidden && !$('mapChatLog').children.length)
      mapChatAppend('bot', '지도에 대해 물어보세요. 장소·행사·날씨·이동수단을 안내합니다.');
  });
  $('mapChatClose').addEventListener('click', () => {
    $('mapChatPanel').hidden = true; $('mapChatBtn').classList.remove('active');
  });
  $('mapChatForm').addEventListener('submit', (e) => {
    e.preventDefault(); mapChatSend($('mapChatInput').value);
  });
  document.querySelectorAll('.map-chat-chips button').forEach(b =>
    b.addEventListener('click', () => mapChatSend(b.dataset.q)));

  // 전역 AI 비서 (모든 화면에서 동일한 대화 사용)
  function openGlobalChat(open) {
    const panel = $('globalChatPanel'); if (!panel) return;
    panel.hidden = !open;
    $('globalChatFab').classList.toggle('active', open);
    if (open && !$('globalChatLog').children.length) {
      chatBroadcast('bot', '여행 장소·날씨·행사·화장실·경로까지 물어보세요. 우측 패널과 대화가 같이 저장됩니다.');
    }
  }
  function setGlobalChatMinimized(min) {
    const panel = $('globalChatPanel');
    panel.classList.toggle('minimized', min);
    $('globalChatMin').hidden = min;
    $('globalChatRestore').hidden = !min;
    if (!min) { const log = $('globalChatLog'); log.scrollTop = log.scrollHeight; }
  }
  $('globalChatFab').addEventListener('click', () => openGlobalChat($('globalChatPanel').hidden));
  $('globalChatMin').addEventListener('click', () => setGlobalChatMinimized(true));
  $('globalChatRestore').addEventListener('click', () => setGlobalChatMinimized(false));
  $('globalChatTitle').addEventListener('click', () => setGlobalChatMinimized(false));
  // X는 패널과 플로팅 버튼까지 완전히 숨긴다. 상단의 ✦ AI 비서로 다시 꺼낸다.
  function setAssistantHidden(hidden) {
    $('globalChatFab').hidden = hidden;
    $('assistantRestore').hidden = !hidden;
    try { localStorage.setItem('sc-assistant-hidden', hidden ? '1' : '0'); } catch (err) { /* 저장 불가 시 무시 */ }
  }
  $('globalChatClose').addEventListener('click', () => {
    openGlobalChat(false); setAssistantHidden(true);
  });
  $('assistantRestore').addEventListener('click', () => {
    setAssistantHidden(false); openGlobalChat(true);
  });
  try { setAssistantHidden(localStorage.getItem('sc-assistant-hidden') === '1'); }
  catch (err) { setAssistantHidden(false); }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('globalChatPanel').hidden) openGlobalChat(false);
  });
  $('globalChatForm').addEventListener('submit', (e) => {
    e.preventDefault(); sendChat($('globalChatInput').value);
  });
  document.querySelectorAll('#globalChatPanel .map-chat-chips button').forEach(b => {
    if (b.id === 'globalUseGeo') return;
    b.addEventListener('click', () => sendChat(b.dataset.q));
  });
  $('globalUseGeo').addEventListener('click', () => {
    $('geoBtn').click();
    chatBroadcast('bot', '현재 위치를 확인하고 있습니다. 위치가 잡히면 "내 위치 알려줘"로 다시 물어보세요.');
  });

  // 지도 반경을 버튼으로 확장·축소 (입력창·지도 축척과 연동)
  function stepRadius(delta) {
    const input = $('radiusMap');
    const cur = Number(input.value) || Number($('radius').value) || 5;
    const next = Math.max(0.1, Math.min(50, Math.round((cur + delta) * 10) / 10));
    input.value = next;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  $('radiusMinus').addEventListener('click', () => stepRadius(-1));
  $('radiusPlus').addEventListener('click', () => stepRadius(1));

  // 거리뷰 패널
  $('roadviewBtn').addEventListener('click', () => {
    const panel = $('roadviewPanel');
    panel.hidden = !panel.hidden;
    $('roadviewBtn').classList.toggle('active', !panel.hidden);
    if (!panel.hidden) {
      const p = state.currentPlaces && state.currentPlaces[0];
      const lat = p ? p.lat : (Number($('lat').value) || 37.5665);
      const lng = p ? p.lng : (Number($('lng').value) || 126.9780);
      SeoulRoadview.open($('roadviewMap'), lat, lng, p ? p.name : '내 위치',
        msg => { $('roadviewStatus').textContent = msg; });
    }
  });
  $('roadviewClose').addEventListener('click', () => {
    $('roadviewPanel').hidden = true; $('roadviewBtn').classList.remove('active');
    SeoulRoadview.close();
  });

  // 3D 뷰 안에서 GPS/시뮬레이션 좌표에 캐릭터를 고정한다.
  let nav3dUserEl = null;
  function sync3DUser() {
    if (!state.map3dOn || !window.SeoulMap3D || !SeoulMap3D.setUserPosition) return;
    if (!nav3dUserEl) {
      const tpl = $('me3dTemplate'); if (!tpl) return;
      nav3dUserEl = tpl.cloneNode(true);
      nav3dUserEl.id = 'me3dCharacter3d'; nav3dUserEl.hidden = false;
    }
    const g = state.gps || {};
    const simPos = state.sim && state.sim.playing ? state.simPos : null;
    const lat = simPos && simPos.lat != null ? simPos.lat
      : (g.used && g.latitude != null ? g.latitude : Number($('lat').value) || 37.5665);
    const lng = simPos && simPos.lng != null ? simPos.lng
      : (g.used && g.longitude != null ? g.longitude : Number($('lng').value) || 126.9780);
    SeoulMap3D.setUserPosition(lat, lng, nav3dUserEl, state.sim.currentMode || 'walking');
  }

  // 실시간 내 위치 전신 3D 캐릭터
  function updateMe3D() {
    const tpl = $('me3dTemplate'), stage = $('map');
    if (!tpl || !stage) return;
    let el = $('me3dCharacter');
    if (!el) {
      el = tpl.cloneNode(true); el.id = 'me3dCharacter'; el.hidden = false;
      stage.appendChild(el);
    }
    el.hidden = false;
    el.classList.toggle('walking', !!state.sim.playing);
    if (state.map3dOn) {
      // 3D 모드에서는 지도 안의 마커가 캐릭터 역할을 한다.
      el.hidden = true;
      sync3DUser();
      return;
    }
    const avatar = localStorage.getItem('sc-avatar');
    const head = el.querySelector('.me3d-head');
    if (avatar) {
      head.style.setProperty('--me-avatar', `url(${avatar})`);
      head.classList.add('avatar');
      const img = el.querySelector('.me3d-avatar-img');
      if (img) img.setAttribute('href', avatar);
    }
    // GPS 좌표를 지도 화면 픽셀로 투영해 캐릭터를 고정한다.
    const g = state.gps || {};
    const simPos = state.sim && state.sim.playing ? state.simPos : null;
    const lat = simPos && simPos.lat != null ? simPos.lat
      : (g.used && g.latitude != null ? g.latitude : Number($('lat').value) || 37.5665);
    const lng = simPos && simPos.lng != null ? simPos.lng
      : (g.used && g.longitude != null ? g.longitude : Number($('lng').value) || 126.9780);
    const rect = stage.getBoundingClientRect();
    const kakao = SeoulMapHelper.isKakao && SeoulMapHelper.isKakao();
    // 카카오맵: 공개 API인 getBounds()로 위도·경도를 화면 픽셀로 변환한다.
    // 지도를 드래그·줌할 때마다 onMapMove 콜백이 이 함수를 다시 호출한다.
    if (kakao && window.kakao && window.kakao.maps) {
      const map = SeoulMapHelper.getMap();
      const bounds = map && map.getBounds && map.getBounds();
      const mapEl = stage.querySelector('.kakao-map');
      if (bounds && mapEl) {
        const ne = bounds.getNorthEast(), sw = bounds.getSouthWest();
        const mr = mapEl.getBoundingClientRect();
        const neLat = ne.getLat ? ne.getLat() : ne.lat();
        const neLng = ne.getLng ? ne.getLng() : ne.lng();
        const swLat = sw.getLat ? sw.getLat() : sw.lat();
        const swLng = sw.getLng ? sw.getLng() : sw.lng();
        const lngSpan = Math.max(1e-12, neLng - swLng);
        const latSpan = Math.max(1e-12, neLat - swLat);
        el.style.position = 'absolute'; el.style.transform = 'translate(-50%,-100%)';
        el.style.left = `${mr.left - rect.left + (lng - swLng) / lngSpan * mr.width}px`;
        el.style.top = `${mr.top - rect.top + (neLat - lat) / latSpan * mr.height}px`;
        return;
      }
    }
    // SVG(컴패스) 모드: 반경 기준 픽셀 투영 + viewBox 보정
    el.style.position = 'absolute'; el.style.transform = 'translate(-50%,-100%)';
    const radius = Number($('radius').value) || 5;
    const latSpan = radius / 111, lngSpan = radius / (111 * Math.cos(lat * Math.PI / 180));
    const svgX = 300 + (lng - Number($('lng').value || 126.9780)) / lngSpan * 275;
    const svgY = 300 - (lat - Number($('lat').value || 37.5665)) / latSpan * 275;
    const vb = state.viewBox || { x: 0, y: 0, w: 600, h: 600 };
    el.style.left = `${((svgX - vb.x) / vb.w) * rect.width}px`;
    el.style.top = `${((svgY - vb.y) / vb.h) * rect.height}px`;
  }
  // 지도가 다시 그려지며 캐릭터 노드가 제거돼도 항상 다시 만들어 위치를 되돌린다.
  SeoulMapHelper.onMapMove = () => { updateMe3D(); renderCrowdLayer(); };
  // 커스텀 라벨 오버레이 클릭 → 해당 장소 상세
  SeoulMapHelper.onPlaceLabelClick = (p) => showPlacePopover(p);
  // 카카오맵 기본 라벨을 클릭해도 가장 가까운 데이터 장소의 상세를 출력한다.
  SeoulMapHelper.onMapClick = (lat, lng) => {
    if (state.pickStart) {
      applyPosition({ latitude: lat, longitude: lng, source: 'map' }, false);
      state.pickStart = false;
      $('pickStartBtn').classList.remove('active');
      return;
    }
    const near = (state.currentPlaces || [])
      .map(p => ({ p, d: geoDistance(lat, lng, p.lat, p.lng) }))
      .filter(x => x.d <= 0.35)
      .sort((a, b) => a.d - b.d)[0];
    if (near) showPlacePopover(near.p);
  };

  // 첫 화면용 큐레이션 데이터: 서울 관광 홍보영상·통계·하이라이트
  async function loadIntroContent() {
    try {
      const c = await request('/api/intro/content');
      introContent = c;
      if (!$('svPromo').hidden) renderPromoSets();
      if (promoAutoStart && !$('seoulVideo').hidden) { promoAutoStart = false; openSeoulPromo(true); }
      const box = $('introPromo');
      if (!box || !c || !c.promoVideos) return;
      const stats = (c.stats || []).map(s =>
        `<span><b>${esc(s.value)}${esc(s.unit)}</b><small>${esc(s.label)}</small></span>`).join('');
      const links = c.promoVideos.map(v =>
        `<a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" title="${esc(v.note || '')}">${esc(v.title)}</a>`).join('');
      box.innerHTML = `<div class="intro-stats">${stats}</div>
        <div class="intro-video-links"><small>서울 관광 홍보영상 · 공식 채널</small>${links}</div>`;
    } catch (err) { /* 데이터 로드 실패 시 기본 인트로 유지 */ }
  }
  loadIntroContent();

  // 첫 화면 AI 가이드 인트로 (자동 진행 후 기분 설문으로 전환)
  const INTRO_KEY = 'sc-intro';
  const introSteps = [
    ['안녕하세요! AI 여행가이드입니다',
     '서울의 360도 방향을 스캔하고, 당신의 시간에 맞는 코스를 찾아 드립니다.'],
    ['지금 어디에 계신가요?',
     'GPS로 현재 위치를 자동으로 잡고, 원하는 장소를 지도에서 직접 선택할 수도 있습니다.'],
    ['하고 싶은 일을 자연어로 적어 주세요',
     '"오후 2시 약속 전에 샤워하고 싶어요"처럼 시간과 활동을 적으면 일정으로 구조화합니다.'],
    ['준비됐습니다!',
     '기분에 맞춘 안내와 실제 도로 경로, 3D 내비게이션까지 한 화면에서 확인하세요.'],
  ];
  let introIndex = 0, introTimer = null;
  function showIntroStep() {
    const s = introSteps[introIndex];
    $('introTitle').textContent = s[0]; $('introText').textContent = s[1];
    $('introBar').style.width = `${((introIndex + 1) / introSteps.length) * 100}%`;
    $('introNext').textContent = introIndex === introSteps.length - 1 ? '시작하기' : '다음';
  }
  const SEOUL_VIDEO_KEY = 'sc-seoul-video';
  const seoulScenes = [
    ['🧭', '서울을 360도로 스캔합니다', '출발지 주변의 관심 시설을 8개 방향으로 분석합니다.'],
    ['grid', '관심 장소를 모읍니다', '업종·키워드·혼잡도로 후보 장소를 선별하고 거리순으로 정렬합니다.'],
    ['route', '실제 도로 경로를 안내합니다', '빠른길 기준 도로 좌표와 이동수단 조합으로 코스를 만듭니다.'],
    ['3D', '몰입형 3D 내비게이션', '지도·3D·텍스트 안내와 음성 가이드로 끝까지 동행합니다.'],
  ];
  let svIndex = 0, svTimer = null;
  function startSeoulSceneTimer() {
    clearInterval(svTimer);
    svTimer = setInterval(() => {
      // 홍보영상이 열려 있으면 장면을 넘기지 않는다.
      if (!$('svPromo').hidden || $('seoulVideo').hidden) return;
      if (svIndex >= seoulScenes.length - 1) { closeSeoulVideo(); return; }
      svIndex++; showSeoulScene();
    }, 3800);
  }
  function showSeoulScene() {
    const s = seoulScenes[svIndex];
    const scene = $('svScene');
    scene.innerHTML = s[0] === 'grid'
      ? `<div class="sv-grid">${'<i></i>'.repeat(8)}</div>`
      : s[0] === 'route' ? '<div class="sv-route"></div>'
      : `<div class="sv-compass">${s[0]}</div>`;
    $('svTitle').textContent = s[1]; $('svText').textContent = s[2];
    $('svBar').style.width = `${((svIndex + 1) / seoulScenes.length) * 100}%`;
    $('svNext').textContent = svIndex === seoulScenes.length - 1 ? '시작하기' : '다음';
  }
  function closeSeoulVideo() {
    clearInterval(svTimer);
    promoAutoStart = false;
    if (ytPlayer && ytPlayer.pauseVideo) ytPlayer.pauseVideo();
    $('seoulVideo').hidden = true;
    localStorage.setItem(SEOUL_VIDEO_KEY, '1');
    if (repeatIntro() || !state.mood) $('moodSurvey').hidden = false;
  }
  $('svNext').addEventListener('click', () => {
    if (svIndex >= seoulScenes.length - 1) { closeSeoulVideo(); return; }
    svIndex++; showSeoulScene();
  });
  $('svSkip').addEventListener('click', closeSeoulVideo);
  // 공식 서울 홍보영상(YouTube) — 열자마자 자동 재생한다.
  function loadYouTubeAPI() {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    if (ytApiPromise) return ytApiPromise;
    ytApiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(window.YT); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return ytApiPromise;
  }
  async function playPromoVideo(v) {
    if (!v || !v.id) return;
    currentPromoVideo = v;
    $('svPromoTitle').textContent = v.title || '서울 관광 홍보영상';
    $('svPromoProvider').textContent = v.provider || 'VisitSeoul TV · 서울관광재단 공식';
    $('svPromoNote').textContent = (v.note || '') + ' · 샘플 모션 대신 공식 영상입니다.';
    $('svPromoLink').href = `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`;
    document.querySelectorAll('#svPromoList button').forEach(b =>
      b.classList.toggle('active', b.dataset.video === v.id));
    try {
      const YT = await loadYouTubeAPI();
      if (!ytPlayer) {
        ytPlayer = new YT.Player('svPromoFrame', {
          videoId: v.id,
          playerVars: { autoplay: 1, mute: 1, controls: 1, playsinline: 1, rel: 0, modestbranding: 1 },
          events: {
            onReady: (e) => { e.target.mute(); e.target.playVideo(); },
            onStateChange: (e) => {
              const playing = window.YT && window.YT.PlayerState && e.data === window.YT.PlayerState.PLAYING;
              $('svPromoPlay').hidden = !!playing;
            }
          }
        });
      } else {
        ytPlayer.mute();
        ytPlayer.loadVideoById({ videoId: v.id, startSeconds: 0 }); // loadVideoById는 즉시 재생
        ytPlayer.playVideo();
      }
    } catch (err) {
      // API 로드 실패 시 임베드 URL로 폴백(음소거 자동재생)
      const frame = document.createElement('iframe');
      frame.title = '서울 관광 홍보영상';
      frame.allow = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture';
      frame.allowFullscreen = true;
      frame.src = `https://www.youtube.com/embed/${encodeURIComponent(v.id)}`
        + '?autoplay=1&mute=1&rel=0&playsinline=1';
      const holder = $('svPromoFrame');
      holder.innerHTML = ''; holder.appendChild(frame);
    }
  }
  function renderPromoSets() {
    const sets = (introContent && introContent.promoVideoSets) || [];
    const tabs = $('svPromoSetTabs'), list = $('svPromoList');
    if (!tabs || !list || !sets.length) return;
    promoSetIndex = Math.min(promoSetIndex, sets.length - 1);
    tabs.innerHTML = sets.map((s, i) =>
      `<button type="button" data-set="${i}" class="${i === promoSetIndex ? 'active' : ''}">${esc(s.label)}</button>`).join('');
    tabs.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      promoSetIndex = Number(b.dataset.set);
      renderPromoSets();
      const set = sets[promoSetIndex];
      $('svPromoNote').textContent = (set.note || '') + ' · 샘플 모션 대신 공식 영상입니다.';
      if (set.videos && set.videos.length) playPromoVideo(set.videos[0]);
    }));
    const set = sets[promoSetIndex];
    list.innerHTML = (set.videos || []).map(v =>
      `<button type="button" data-video="${esc(v.id)}" title="${esc(v.note || '')}">${esc(v.title)}</button>`).join('');
    list.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      const v = (set.videos || []).find(x => x.id === b.dataset.video);
      playPromoVideo(v);
    }));
  }
  function openSeoulPromo(open) {
    const box = $('svPromo'); if (!box) return;
    box.hidden = !open;
    $('svPromoBtn').classList.toggle('active', open);
    if (open) {
      clearInterval(svTimer);  // 영상 보는 동안 자동 장면 전환 중지
      renderPromoSets();
      const sets = (introContent && introContent.promoVideoSets) || [];
      const first = sets.length && sets[0].videos && sets[0].videos[0];
      playPromoVideo(first || (introContent && introContent.featuredVideo) || {});
    } else {
      if (ytPlayer && ytPlayer.pauseVideo) ytPlayer.pauseVideo();
      // 영상을 닫으면 모션 안내 장면을 이어서 진행한다.
      if (!$('seoulVideo').hidden && $('moodSurvey').hidden) startSeoulSceneTimer();
    }
  }
  $('svPromoBtn').addEventListener('click', () => openSeoulPromo($('svPromo').hidden));
  // 영상 패널의 X는 안내영상 전체를 닫는다(다른 장면/영상이 다시 뜨지 않게).
  $('svPromoClose').addEventListener('click', () => {
    openSeoulPromo(false);
    closeSeoulVideo();
  });
  $('svPromoPlay').addEventListener('click', () => {
    if (ytPlayer && ytPlayer.playVideo) { ytPlayer.mute(); ytPlayer.playVideo(); }
    else if (currentPromoVideo) playPromoVideo(currentPromoVideo);
    $('svPromoPlay').hidden = true;
  });
  $('svPromoUnmute').addEventListener('click', () => {
    if (ytPlayer && ytPlayer.unMute) ytPlayer.unMute();
    if (ytPlayer && ytPlayer.playVideo) ytPlayer.playVideo();
  });
  function closeIntro() {
    clearInterval(introTimer);
    $('introScreen').hidden = true;
    localStorage.setItem(INTRO_KEY, '1');
    if (repeatIntro() || !localStorage.getItem(SEOUL_VIDEO_KEY)) {
      $('seoulVideo').hidden = false; svIndex = 0; showSeoulScene();
      promoAutoStart = true;   // 안내영상 단계에서 공식 홍보영상을 바로 재생
      if (introContent) { promoAutoStart = false; openSeoulPromo(true); }
      startSeoulSceneTimer();
    } else if (repeatIntro() || !state.mood) $('moodSurvey').hidden = false;
  }
  $('introNext').addEventListener('click', () => {
    if (introIndex >= introSteps.length - 1) { closeIntro(); return; }
    introIndex++; showIntroStep();
  });
  $('introSkip').addEventListener('click', closeIntro);
  if (repeatIntro() || !localStorage.getItem(INTRO_KEY)) {
    $('introScreen').hidden = false;
    showIntroStep();
    introTimer = setInterval(() => {
      if (introIndex >= introSteps.length - 1) { closeIntro(); return; }
      introIndex++; showIntroStep();
    }, 4200);
  }

  const MOOD_KEY = 'sc-mood';
  const moodAnswer = { mood: null, energy: null };
  const MOOD_RECOMMEND = {
    calm: [
      { id:'park', text:'한강·공원 등 조용한 개방 공간' },
      { id:'quiet', text:'혼잡도 낮은 시간대 선택' },
      { id:'cafe', text:'느린 도보 코스와 카페 휴식' }],
    happy: [
      { id:'attraction', text:'사람이 많은 관광명소·시장' },
      { id:'event', text:'버스킹·전시 등 활발한 행사' },
      { id:'night', text:'야경 코스로 일정 연장' }],
    tired: [
      { id:'cafe', text:'가까운 카페·휴식시설 우선' },
      { id:'short', text:'짧은 도보 구간 구성' },
      { id:'indoor', text:'실내 중심 일정과 조기 귀가' }],
    stressed: [
      { id:'quiet', text:'혼잡도 낮은 실내 공간' },
      { id:'short', text:'짧은 이동거리와 여유시간 확보' },
      { id:'park', text:'명상·산책 등 진정 활동' }],
  };
  // 사용자 자유 입력에서 관심사를 뽑아 실제 데이터로 추천을 만든다.
  const REQUEST_INTERESTS = [
    { id:'cafe', label:'카페·커피', words:['카페','커피','차분'],
      match:p => p.category === 'cafe' },
    { id:'book', label:'독서·도서관', words:['독서','도서','서점','책방'],
      match:p => /독서|도서관|서점|책방/.test(`${p.name} ${(p.keywords || []).join(' ')}`) },
    { id:'movie', label:'영화·영화관', words:['영화','영화관','극장','상영'],
      match:p => /영화|극장|상영/.test(`${p.name} ${(p.keywords || []).join(' ')}`) },
    { id:'park', label:'공원·한강', words:['한강','공원','산책'],
      match:p => p.category === 'park' },
    { id:'art', label:'미술·전시', words:['미술','전시','아트','갤러리'],
      match:p => p.category === 'culture' },
    { id:'food', label:'맛집·시장', words:['맛집','식사','음식','시장'],
      match:p => p.category === 'restaurant' },
    { id:'night', label:'야경·전망', words:['야경','전망'],
      match:p => p.category === 'night_view' },
  ];
  async function buildRequestAdvice(note) {
    const text = String(note || '');
    const lat = Number($('lat').value) || 37.5665, lng = Number($('lng').value) || 126.9780;
    let places = [];
    try {
      const r = await post('/api/places/search', {
        latitude: lat, longitude: lng, radius_km: 20, limit: 100 });
      places = r.places || [];
    } catch (err) { /* 데이터 없으면 관심사 라벨만 표시 */ }
    const found = [];
    REQUEST_INTERESTS.forEach(rule => {
      if (!rule.words.some(w => text.includes(w))) return;
      const list = places.filter(rule.match).slice(0, 2);
      list.forEach(p => found.push({ id: `${rule.id}-${p.id}`,
        text: `${rule.label}: ${p.name}(${p.distance_km}km) · ${p.hours || '시간 확인 필요'}` }));
      if (!list.length) found.push({ id: rule.id, text: `${rule.label}: 반경 내 후보를 찾지 못했습니다.` });
    });
    if (/영화|영화관|극장|상영/.test(text)) {
      try {
        const r = await request(`/api/movies?date=${new Date().toISOString().slice(0, 10)}`);
        const s = (r.cinemas || []).flatMap(g => g.screenings)[0];
        if (s) found.unshift({ id: 'movie-show',
          text: `영화 상영(샘플): ${s.cinema_name} ${s.time} ${s.title}` });
      } catch (err) { /* 상영 데이터 없으면 생략 */ }
    }
    return found;
  }
  function moodAdviceItems() {
    if (state.mood && state.mood.advice && state.mood.advice.length) return state.mood.advice;
    const m = (state.mood && state.mood.mood) || 'calm';
    const energy = (state.mood && state.mood.energy) || 'mid';
    const items = (MOOD_RECOMMEND[m] || MOOD_RECOMMEND.calm).slice();
    if (energy === 'low') items.unshift({ id:'transit', text:'에너지 절약: 대중교통·택시 조합' });
    if (energy === 'high') items.unshift({ id:'walk', text:'에너지 활용: 도보·등산 코스 확대' });
    if (state.mood && state.mood.note) items.unshift({ id:'note', text:`내 요청: ${state.mood.note}` });
    return items;
  }
  function moodAdviceText() { return moodAdviceItems().map(i => i.text); }
  function renderMoodAdvice() {
    const box = $('moodAdvice'); if (!box) return;
    if (!state.mood) { box.hidden = true; return; }
    box.hidden = false;
    const label = { calm:'차분', happy:'기쁨', tired:'피곤', stressed:'스트레스' }[state.mood.mood] || state.mood.mood;
    box.innerHTML = `<div class="mood-advice-title">♡ 오늘의 기분: ${esc(label)} · ${esc(state.mood.energy || '보통')} 에너지
      <button id="moodEdit" class="ghost" type="button">변경</button></div>
      <div class="mood-pref-list">${moodAdviceItems().map(i =>
        `<button type="button" class="mood-pref${(state.mood.prefs || []).includes(i.id) ? ' selected' : ''}"
          data-pref="${i.id}">${esc(i.text)}</button>`).join('')}</div>
      <p class="hint">원하는 안내를 선택한 뒤 경로를 분석하면 조건이 반영됩니다.</p>`;
    box.querySelector('#moodEdit').addEventListener('click', () => { $('moodSurvey').hidden = false; });
    box.querySelectorAll('.mood-pref').forEach(btn => btn.addEventListener('click', () => {
      state.mood.prefs = state.mood.prefs || [];
      const id = btn.dataset.pref;
      const i = state.mood.prefs.indexOf(id);
      if (i >= 0) state.mood.prefs.splice(i, 1); else state.mood.prefs.push(id);
      localStorage.setItem(MOOD_KEY, JSON.stringify(state.mood));
      btn.classList.toggle('selected', state.mood.prefs.includes(id));
      toast(state.mood.prefs.includes(id) ? '경로 조건에 추가했습니다.' : '경로 조건에서 제외했습니다.');
      if (state.parsed) analyze();
    }));
  }
  async function finishMood(close) {
    const mood = moodAnswer.mood || 'calm';
    const note = ($('moodNote') && $('moodNote').value.trim()) || '';
    state.mood = { mood, energy: moodAnswer.energy || 'mid', note, advice: [] };
    // 자유 입력에서 추천 데이터를 먼저 만들고, 없으면 기분 기반 안내를 사용한다.
    state.mood.advice = await buildRequestAdvice(note);
    localStorage.setItem(MOOD_KEY, JSON.stringify(state.mood));
    const tips = moodAdviceText();
    const requested = state.mood.advice.length > 0;
    const result = $('moodResult');
    if (result) {
      result.hidden = false;
      result.innerHTML = `<b>${requested ? '내 요청 반영 추천' : '기분 기반 추천'}</b>
        <ul>${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        <p class="hint">${requested ? '입력하신 요청의 키워드와 실제 장소·상영 데이터를 연결했습니다.'
          : '자유 입력에 관심사가 없어 기분 기반 안내를 표시했습니다.'} 이 조건이 경로 점수에 반영됩니다.</p>`;
    }
    renderMoodAdvice();
    if (close) {
      $('moodSurvey').hidden = true;
      toast('기분에 맞춘 안내를 적용했습니다.');
      if (state.parsed) analyze();
    }
  }
  try { state.mood = JSON.parse(localStorage.getItem(MOOD_KEY) || 'null'); }
  catch (err) { state.mood = null; }
  document.querySelectorAll('.mood-q').forEach(q => q.querySelectorAll('button').forEach(b =>
    b.addEventListener('click', () => {
      const key = q.dataset.q;
      moodAnswer[key] = b.dataset.v;
      q.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
    })));
  $('moodStart').addEventListener('click', () => {
    if (!moodAnswer.mood && !$('moodResult').hidden) finishMood(true);
    else finishMood(false);
  });
  $('moodSkip').addEventListener('click', () => { $('moodSurvey').hidden = true; });
  $('moodBtn').addEventListener('click', () => { $('moodSurvey').hidden = false; });
  if (!state.mood) $('moodSurvey').hidden = false;
  renderMoodAdvice();

  // 시각화 스튜디오: 차트 카드를 전체화면 그리드로 옮겨 구조를 재구성한다.
  function closeVizStudio() {
    const grid = $('vizStudioGrid'), origin = $('vizStudioOrigin');
    if (!grid || !origin) return;
    Array.from(grid.children).forEach(box => origin.appendChild(box));
    $('vizStudio').hidden = true;
    $('vizStudioBtn').classList.remove('active');
  }
  // API 키 진단 (입력 키를 저장하지 않고 후보 서비스에 시험 호출)
  function renderKeyProbe(r) {
    const rows = (r.results || []).map(x => `<tr>
      <td>${x.ok ? '✅' : '❌'}</td><td>${esc(x.label)}</td>
      <td>${esc(x.status == null ? '-' : x.status)}</td>
      <td>${esc(x.detail || '')}</td><td>${esc(x.sample || '')}</td></tr>`).join('');
    $('keyProbeResult').innerHTML = `<p class="hint">${esc(r.conclusion || '')} · 확인 키: ${esc(r.key || '설정값')}</p>
      <table><thead><tr><th>결과</th><th>서비스</th><th>상태</th><th>상세</th><th>샘플</th></tr></thead>
      <tbody>${rows}</tbody></table>`;
  }
  async function runKeyProbe(body) {
    $('keyProbeResult').innerHTML = '<p class="hint">키를 확인하는 중입니다…</p>';
    try { renderKeyProbe(await post('/api/key/probe', body)); }
    catch (err) { $('keyProbeResult').innerHTML = `<p class="warn">진단 실패: ${esc(err.message)}</p>`; }
  }
  $('keyProbeBtn').addEventListener('click', () => { $('keyProbePanel').hidden = false; });
  $('keyProbeClose').addEventListener('click', () => { $('keyProbePanel').hidden = true; });
  $('keyProbeRun').addEventListener('click', () => {
    const key = $('keyProbeInput').value.trim();
    if (!key) { toast('확인할 키를 입력하세요.'); return; }
    runKeyProbe({ key });
    $('keyProbeInput').value = '';
  });
  $('keyProbeConfigured').addEventListener('click', () => runKeyProbe({ check_configured: true }));

  // 실제 버스 정류소·노선 (서울시 버스정보시스템)
  let busStopsData = [];
  function showBusStopOnMap(s) {
    const pseudo = { ...s, id: s.id || s.arsId, category: 'bus',
      type: 'bus', lines: s.lines || [], distance_km: s.distance_km };
    if (!state.transitStops.some(x => x.id === pseudo.id)) state.transitStops.push(pseudo);
    renderCurrentMap();
    SeoulMapHelper.focusPlace(s.lat, s.lng);
    $('busDataPanel').hidden = true;
    mapGuideSay(`${s.name} 정류소를 지도에 표시했습니다.`);
  }
  async function showBusRoutes(arsId) {
    const box = $('busRoutesDetail');
    if (!box) return;
    box.innerHTML = '<p class="hint">경유 노선을 조회하는 중입니다…</p>';
    try {
      const r = await request(`/api/bus/routes?arsId=${encodeURIComponent(arsId)}`);
      box.innerHTML = r.count
        ? `<h3>경유 노선 ${r.count}개</h3><table><thead><tr><th>노선</th><th>유형</th><th>첫차</th><th>막차</th><th>배차</th><th>방향</th></tr></thead><tbody>
          ${r.routes.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.type)}</td><td>${esc(x.first)}</td>
            <td>${esc(x.last)}</td><td>${esc(x.interval)}</td><td>${esc(x.direction)}</td></tr>`).join('')}
          </tbody></table><p class="hint">※ ${esc(r.note)}</p>`
        : `<p class="warn">${esc(r.note)}</p>`;
    } catch (err) { box.innerHTML = `<p class="warn">조회 실패: ${esc(err.message)}</p>`; }
  }
  $('busDataBtn').addEventListener('click', async () => {
    $('busDataPanel').hidden = false;
    $('busDataBody').innerHTML = '<p class="hint">실제 정류소를 조회하는 중입니다…</p><div id="busRoutesDetail"></div>';
    try {
      const lat = Number($('lat').value) || 37.5665, lng = Number($('lng').value) || 126.9780;
      const r = await request(`/api/bus/stops?latitude=${lat}&longitude=${lng}&radius_km=1`);
      busStopsData = r.stops || [];
      $('busDataBody').innerHTML = `<p class="hint">${esc(r.note)}
        <a href="${esc(r.status.source_urls.station)}" target="_blank" rel="noopener noreferrer">데이터 출처 ↗</a></p>
        ${r.count ? `<table><thead><tr><th>정류소</th><th>번호</th><th>거리</th><th>첫차</th><th>막차</th><th></th></tr></thead><tbody>
        ${r.stops.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.arsId)}</td>
          <td>${s.distance_km}km</td><td>${esc(s.first || '-')}</td><td>${esc(s.last || '-')}</td>
          <td><button type="button" class="ec-map" data-stop-map="${esc(s.id)}">지도</button>
          <button type="button" class="ec-map" data-stop-routes="${esc(s.arsId)}">노선</button></td></tr>`).join('')}
        </tbody></table>` : '<p class="warn">실제 정류소 데이터가 없습니다. SEOUL_BUS_API_KEY를 확인하세요.</p>'}
        <div id="busRoutesDetail"></div>`;
      $('busDataBody').querySelectorAll('[data-stop-map]').forEach(b =>
        b.addEventListener('click', () => {
          const s = busStopsData.find(x => x.id === b.dataset.stopMap);
          if (s) showBusStopOnMap(s);
        }));
      $('busDataBody').querySelectorAll('[data-stop-routes]').forEach(b =>
        b.addEventListener('click', () => showBusRoutes(b.dataset.stopRoutes)));
      mapGuideSay('서울시 실제 버스 정류소 데이터를 조회했습니다.');
    } catch (err) {
      $('busDataBody').innerHTML = `<p class="warn">불러오지 못했습니다: ${esc(err.message)}</p>`;
    }
  });
  $('busDataClose').addEventListener('click', () => { $('busDataPanel').hidden = true; });

  // 서울 열린데이터광장 (일반 키 / 지하철 키)
  async function runSeoulOpenQuery(service, start, end, extra) {
    const out = $('seoulOpenResult'); if (!out) return;
    out.textContent = '조회 중입니다…';
    const q = new URLSearchParams({ service, start, end, extra });
    try {
      const r = await request(`/api/seoul-open/query?${q.toString()}`);
      out.textContent = r.ok
        ? JSON.stringify(r.data, null, 2).slice(0, 5000)
        : `연동 실패: ${r.error}\n목업 데이터는 사용하지 않습니다.`;
    } catch (err) { out.textContent = `조회 실패: ${err.message}`; }
  }
  $('seoulOpenBtn').addEventListener('click', async () => {
    $('seoulOpenPanel').hidden = false;
    $('seoulOpenBody').innerHTML = '<p class="hint">연동 상태를 확인하는 중입니다…</p>';
    try {
      const st = await request('/api/seoul-open/status');
      const services = st.services || [];
      $('seoulOpenBody').innerHTML = `<p class="hint">일반 키: ${st.general_key_configured ? '설정됨' : '없음'} ·
        지하철 키: ${st.subway_key_configured ? '설정됨' : '없음'} ·
        <a href="${esc(st.portal_url)}" target="_blank" rel="noopener noreferrer">데이터광장 ↗</a></p>
        ${st.general_key_configured || st.subway_key_configured ? '' :
          '<p class="warn">키가 없습니다. .env에 SEOUL_OPEN_API_KEY(일반)와 SEOUL_SUBWAY_API_KEY(지하철)를 넣어 주세요. 목업 데이터는 출력하지 않습니다.</p>'}
        <div class="er-tabs">${services.map(s =>
          `<button type="button" data-service="${esc(s.id)}" title="${esc(s.note)}">${esc(s.label)}</button>`).join('')}</div>
        <div class="so-query"><input id="soService" value="${esc(services[0] ? services[0].id : 'culturalEventInfo')}" aria-label="서비스명" />
          <input id="soStart" type="number" value="1" min="1" aria-label="시작" />
          <input id="soEnd" type="number" value="10" min="1" aria-label="끝" />
          <input id="soExtra" placeholder="추가 경로(선택)" aria-label="추가 경로" />
          <button id="soRun" class="primary" type="button">조회</button></div>
        <pre id="seoulOpenResult" class="so-result">서비스를 선택하거나 조회를 누르세요.</pre>`;
      $('soRun').addEventListener('click', () => runSeoulOpenQuery(
        $('soService').value.trim(), Number($('soStart').value) || 1,
        Number($('soEnd').value) || 10, $('soExtra').value.trim()));
      $('seoulOpenBody').querySelectorAll('[data-service]').forEach(b =>
        b.addEventListener('click', () => {
          $('soService').value = b.dataset.service;
          runSeoulOpenQuery(b.dataset.service, 1, 10, '');
        }));
      mapGuideSay('서울 열린데이터광장 연동 상태를 출력했습니다.');
    } catch (err) {
      $('seoulOpenBody').innerHTML = `<p class="warn">상태 확인 실패: ${esc(err.message)}</p>`;
    }
  });
  $('seoulOpenClose').addEventListener('click', () => { $('seoulOpenPanel').hidden = true; });

  // 주변 응급의료기관 (실제 API 데이터만)
  function showEmergencyOnMap(f) {
    const pseudo = { id: `em-${f.id}`, name: f.name, category: 'hospital',
      lat: f.lat, lng: f.lng, fee_krw: 0, hours: '확인 필요', rating: 0,
      description: `${f.type} · ${f.tel || '전화 정보 없음'}`, source: '국립중앙의료원',
      tags: [f.type, '응급의료'] };
    if (!lastPlaces.some(p => p.id === pseudo.id)) lastPlaces.push(pseudo);
    renderCurrentMap();
    SeoulMapHelper.focusPlace(f.lat, f.lng);
    $('emergencyPanel').hidden = true;
    mapGuideSay(`${f.name}을 지도에 표시했습니다. 응급 상황이면 119에 먼저 신고하세요.`);
  }
  $('emergencyBtn').addEventListener('click', async () => {
    $('emergencyPanel').hidden = false;
    $('emergencyBody').innerHTML = '<p class="hint">응급의료기관을 조회하는 중입니다…</p>';
    try {
      const lat = Number($('lat').value) || 37.5665, lng = Number($('lng').value) || 126.9780;
      const r = await request(`/api/emergency/nearby?latitude=${lat}&longitude=${lng}&radius_km=5`);
      if (!r.count) {
        $('emergencyBody').innerHTML = `<p class="warn">${esc(r.note)}</p>
          <p class="hint">응급 상황에서는 즉시 119(구급·재난), 범죄는 112에 신고하세요.
          <a href="${esc(r.status.source_url)}" target="_blank" rel="noopener noreferrer">데이터 출처 ↗</a></p>`;
        return;
      }
      $('emergencyBody').innerHTML = `<p class="hint">${esc(r.status.source)} · 반경 ${r.radius_km}km 내 ${r.count}곳</p>
        <table><thead><tr><th>기관</th><th>분류</th><th>거리</th><th>전화</th><th>주소</th><th></th></tr></thead><tbody>
        ${r.facilities.map(f => `<tr><td><b>${esc(f.name)}</b></td><td>${esc(f.type)}</td>
          <td>${f.distance_km}km</td><td>${esc(f.tel || '-')}</td><td>${esc(f.address)}</td>
          <td><button type="button" class="ec-map" data-emergency="${esc(f.id)}">지도 표시</button></td></tr>`).join('')}
        </tbody></table><p class="hint">※ ${esc(r.note)}</p>`;
      $('emergencyBody').querySelectorAll('[data-emergency]').forEach(b =>
        b.addEventListener('click', () => {
          const f = r.facilities.find(x => x.id === b.dataset.emergency);
          if (f) showEmergencyOnMap(f);
        }));
    } catch (err) {
      $('emergencyBody').innerHTML = `<p class="warn">불러오지 못했습니다: ${esc(err.message)}</p>`;
    }
  });
  $('emergencyClose').addEventListener('click', () => { $('emergencyPanel').hidden = true; });

  // 서울관광재단(비짓서울) 공식 데이터셋
  function showOfficialOnMap(a) {
    const cats = { '고궁':'attraction', '랜드마크':'night_view', '역사적 장소':'culture', '미술관&박물관':'culture' };
    const pseudo = { id: a.id, name: a.name, category: cats[a.category] || 'attraction',
      lat: a.lat, lng: a.lng, fee_krw: 0, hours: '확인 필요', rating: 0,
      description: a.description, source: 'visitseoul.net', tags: [a.category, '서울관광재단'] };
    if (!lastPlaces.some(p => p.id === pseudo.id)) lastPlaces.push(pseudo);
    renderCurrentMap();
    SeoulMapHelper.focusPlace(a.lat, a.lng);
    $('officialDataPanel').hidden = true;
    mapGuideSay(`${a.name}을 지도에 표시했습니다. 출처: 서울관광재단 비짓서울`);
  }
  $('officialDataBtn').addEventListener('click', async () => {
    $('officialDataPanel').hidden = false;
    $('officialDataBody').innerHTML = '<p class="hint">서울관광재단 데이터를 불러오는 중입니다…</p>';
    try {
      const lat = Number($('lat').value) || 37.5665, lng = Number($('lng').value) || 126.9780;
      const r = await request(`/api/visitseoul/attractions?latitude=${lat}&longitude=${lng}&radius_km=20`);
      $('officialDataBody').innerHTML = `<p class="hint">${esc(r.source_name)} · 반경 내 ${r.count}곳
        <a href="${esc(r.source_url)}" target="_blank" rel="noopener noreferrer">공식 사이트 ↗</a></p>
        <table><thead><tr><th>명소</th><th>분류</th><th>리뷰</th><th>거리</th><th>소개</th><th></th></tr></thead><tbody>
        ${(r.attractions || []).map(a => `<tr><td><b>${esc(a.name)}</b></td><td>${esc(a.category)}</td>
          <td>${a.reviews}</td><td>${a.distance_km}km</td><td>${esc(a.description)}</td>
          <td><button type="button" class="ec-map" data-official="${esc(a.id)}">지도 표시</button></td></tr>`).join('')}
        </tbody></table><p class="hint">※ ${esc(r.note)} · 업데이트 ${esc(r.updated)}</p>`;
      $('officialDataBody').querySelectorAll('[data-official]').forEach(b =>
        b.addEventListener('click', () => {
          const a = (r.attractions || []).find(x => x.id === b.dataset.official);
          if (a) showOfficialOnMap(a);
        }));
      mapGuideSay('서울관광재단 공식 관광 명소 데이터를 불러왔습니다.');
    } catch (err) {
      $('officialDataBody').innerHTML = `<p class="warn">불러오지 못했습니다: ${esc(err.message)}</p>`;
    }
  });
  $('officialDataClose').addEventListener('click', () => { $('officialDataPanel').hidden = true; });

  // 오늘의 추천 코스 (날짜·위치·샘플 행사/상영 기반)
  let todayCourseData = null;
  function showCourseOnMap(item) {
    const pseudo = { id: `today-${item.name}`, name: item.name, category: item.category || 'culture',
      lat: item.lat, lng: item.lng, fee_krw: item.fee_krw || 0, hours: item.hours || '',
      rating: 0, description: item.why || item.note || '', tags: ['오늘의 코스'] };
    if (!lastPlaces.some(p => p.id === pseudo.id)) lastPlaces.push(pseudo);
    renderCurrentMap();
    SeoulMapHelper.focusPlace(item.lat, item.lng);
    $('todayCoursePanel').hidden = true;
    mapGuideSay(`${item.name}을 지도에 표시했습니다.`);
  }
  function renderTodayCourse(r) {
    todayCourseData = r;
    $('todayCourseTitle').textContent = `${r.date} 오늘의 추천 코스`;
    const stops = (r.stops || []).map((s, i) => `<div class="tc-stop">
      <span class="tc-time">${esc(s.time)}</span>
      <div><b>${esc(s.name)}</b><small>${esc(s.slot)} · ${esc(s.why)} · ${s.distance_km}km · ${s.fee_krw ? s.fee_krw + '원' : '무료'}</small></div>
      <button type="button" class="ec-map" data-course="${i}">지도 표시</button></div>`).join('');
    const evs = (r.events || []).map(e => `<li>${esc(e.start)} ${esc(e.name)} @ ${esc(e.venue)}</li>`).join('');
    const movies = (r.movies || []).map(m => `<li>${esc(m.time)} ${esc(m.title)} @ ${esc(m.cinema)}</li>`).join('');
    $('todayCourseBody').innerHTML = `<div class="tc-stops">${stops || '<p class="hint">후보 장소가 없습니다.</p>'}</div>
      <div class="tc-extra">${evs ? `<h3>오늘의 행사</h3><ul>${evs}</ul>` : ''}
      ${movies ? `<h3>오늘의 영화(샘플)</h3><ul>${movies}</ul>` : ''}</div>
      <div class="detail-actions"><button id="tcAnalyze" class="primary" type="button">이 코스로 경로 분석</button></div>
      <p class="hint">※ ${esc(r.note)} · 출처: ${esc(r.source)}</p>`;
    $('todayCourseBody').querySelectorAll('[data-course]').forEach(b =>
      b.addEventListener('click', () => showCourseOnMap(r.stops[Number(b.dataset.course)])));
    $('tcAnalyze').addEventListener('click', () => {
      const names = (r.stops || []).map(s => s.name).join(' 후 ');
      $('question').value = `${names} 코스로 경로 만들어줘`;
      $('todayCoursePanel').hidden = true;
      $('quickForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
  }
  $('todayCourseBtn').addEventListener('click', async () => {
    $('todayCoursePanel').hidden = false;
    $('todayCourseBody').innerHTML = '<p class="hint">오늘의 코스를 만드는 중입니다…</p>';
    try {
      const lat = Number($('lat').value) || 37.5665, lng = Number($('lng').value) || 126.9780;
      renderTodayCourse(await request(`/api/today/course?latitude=${lat}&longitude=${lng}`));
      mapGuideSay('오늘의 추천 코스를 날짜·위치 기준으로 출력했습니다.');
    } catch (err) {
      $('todayCourseBody').innerHTML = `<p class="warn">불러오지 못했습니다: ${esc(err.message)}</p>`;
    }
  });
  $('todayCourseClose').addEventListener('click', () => { $('todayCoursePanel').hidden = true; });

  // 체험 테마(K-CULTURE·TRAVEL·ART 등) 장소 안내 + 지도 표시
  let activeTheme = 'kculture', experienceData = null;
  function showThemeOnMap(p) {
    const pseudo = { id: p.id, name: p.name, category: p.category, lat: p.lat, lng: p.lng,
      fee_krw: p.fee_krw, hours: p.hours, rating: 0,
      description: p.highlight, tags: [activeTheme] };
    if (!lastPlaces.some(x => x.id === pseudo.id)) lastPlaces.push(pseudo);
    renderCurrentMap();
    SeoulMapHelper.focusPlace(p.lat, p.lng);
    $('experiencePanel').hidden = true;
    mapGuideSay(`${p.name}을 지도에 표시했습니다. ${p.tip || ''}`);
  }
  function renderExperienceList() {
    const themes = (experienceData && experienceData.themes) || [];
    const tabs = $('experienceTabs'), list = $('experienceList');
    tabs.innerHTML = themes.map(t =>
      `<button type="button" data-theme="${esc(t.id)}" class="${t.id === activeTheme ? 'active' : ''}">${esc(t.label)}</button>`).join('');
    tabs.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      activeTheme = b.dataset.theme; renderExperienceList();
    }));
    const t = themes.find(x => x.id === activeTheme) || themes[0];
    if (!t) { list.innerHTML = '<p class="hint">체험 테마 데이터를 불러오지 못했습니다.</p>'; return; }
    list.innerHTML = `<p class="hint">${esc(t.description)} · 반경 내 ${t.count}곳</p>
      <table><thead><tr><th>장소</th><th>지역</th><th>거리</th><th>체험 포인트</th><th>요금</th><th></th></tr></thead><tbody>
      ${t.places.map(p => `<tr><td><b>${esc(p.name)}</b></td><td>${esc(p.area)}</td>
        <td>${p.distance_km}km</td><td>${esc(p.highlight)}<br><small>${esc(p.tip || '')}</small></td>
        <td>${p.fee_krw ? p.fee_krw + '원' : '무료'}</td>
        <td><button type="button" class="ec-map" data-place="${esc(p.id)}">지도 표시</button></td></tr>`).join('')}
      </tbody></table><p class="hint">※ ${esc(experienceData.note)}</p>`;
    list.querySelectorAll('[data-place]').forEach(b => b.addEventListener('click', () => {
      const p = t.places.find(x => x.id === b.dataset.place);
      if (p) showThemeOnMap(p);
    }));
  }
  $('experienceBtn').addEventListener('click', async () => {
    $('experiencePanel').hidden = false;
    $('experienceList').innerHTML = '<p class="hint">체험 장소를 불러오는 중입니다…</p>';
    try {
      const lat = Number($('lat').value) || 37.5665, lng = Number($('lng').value) || 126.9780;
      experienceData = await request(`/api/experiences?latitude=${lat}&longitude=${lng}&radius_km=20`);
      renderExperienceList();
      mapGuideSay('K-CULTURE·TRAVEL·ART 등 체험 장소를 테마별로 정리했습니다.');
    } catch (err) {
      $('experienceList').innerHTML = `<p class="warn">불러오지 못했습니다: ${esc(err.message)}</p>`;
    }
  });
  $('experienceClose').addEventListener('click', () => { $('experiencePanel').hidden = true; });

  // 서울시 행사 캘린더 + 요약 리포트 + 지도 표시
  let eventView = 'calendar', eventYear = 2026, eventMonth = 11;
  function currentMovieDate() {
    if (eventSelectedDay) return `${eventYear}-${String(eventMonth).padStart(2, '0')}-${String(eventSelectedDay).padStart(2, '0')}`;
    return new Date().toISOString().slice(0, 10);
  }
  function showMovieOnMap(s) {
    const pseudo = { id: `mv-${s.id}`, name: `${s.cinema_name} · ${s.title}`, category: 'culture',
      lat: s.lat, lng: s.lng, rating: 0, fee_krw: s.price_krw, hours: s.time,
      description: `${s.genre} · ${s.screen} · 샘플 상영 정보`, tags: [s.genre, '영화'] };
    if (!lastPlaces.some(p => p.id === pseudo.id)) lastPlaces.push(pseudo);
    renderCurrentMap();
    SeoulMapHelper.focusPlace(s.lat, s.lng);
    $('eventReportPanel').hidden = true;
    mapGuideSay(`${s.cinema_name} · ${s.time} ${s.title}을 지도에 표시했습니다.`);
  }
  function renderMovieList(r) {
    $('erMonthLabel').textContent = r.date ? `${r.date} · ${r.count}편` : `전체 ${r.count}편`;
    const groups = (r.cinemas || []).map(g => `<div class="mv-group">
      <h3>${esc(g.name)} <small>${esc(g.area)} · ${g.count}편</small></h3>
      <table><thead><tr><th>시간</th><th>영화</th><th>장르</th><th>상영관</th><th>요금</th><th></th></tr></thead><tbody>
      ${g.screenings.map(s => `<tr><td>${esc(s.time)}</td><td><b>${esc(s.title)}</b></td>
        <td>${esc(s.genre)}</td><td>${esc(s.screen)}</td><td>${s.price_krw}원</td>
        <td><button type="button" class="ec-map" data-movie="${esc(s.id)}">지도 표시</button></td></tr>`).join('')}
      </tbody></table></div>`).join('');
    $('eventReportBody').innerHTML = groups
      || '<p class="hint">선택한 날짜에 샘플 상영 정보가 없습니다.</p>';
    $('eventReportBody').querySelectorAll('[data-movie]').forEach(b => b.addEventListener('click', () => {
      const s = (r.cinemas || []).flatMap(g => g.screenings).find(x => x.id === b.dataset.movie);
      if (s) showMovieOnMap(s);
    }));
    $('eventReportBody').insertAdjacentHTML('beforeend',
      `<p class="hint">※ ${esc(r.note)} · 출처: ${esc(r.source)}</p>`);
  }
  const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  function showEventOnMap(ev) {
    state.events = [ev];
    renderEvents({ events: [ev], note: '캘린더에서 선택한 샘플 행사입니다.' });
    renderCurrentMap();
    SeoulMapHelper.focusPlace(ev.lat, ev.lng);
    $('eventReportPanel').hidden = true;
    showEventPopover(ev);
  }
  function renderEventCalendar(data) {
    const byDay = {};
    (data.days || []).forEach(d => { byDay[d.day] = d; });
    const weeks = (data.weeks || []).map(week => '<div class="ec-week">' + week.map(day => {
      if (!day) return '<div class="ec-day empty"></div>';
      const d = byDay[day];
      const chips = d ? d.events.slice(0, 2).map(e =>
        `<span class="ec-chip">${esc(e.name)}</span>`).join('') : '';
      return `<button type="button" class="ec-day ${d ? 'has-event' : ''}" data-day="${day}">
        <b>${day}</b>${d ? `<small>${d.count}건</small>${chips}` : ''}</button>`;
    }).join('') + '</div>').join('');
    const day = eventSelectedDay && byDay[eventSelectedDay] ? byDay[eventSelectedDay] : null;
    const detail = day ? `<div class="ec-detail"><h3>${esc(day.date)} · ${day.count}건</h3>
      <table><thead><tr><th>행사</th><th>분류</th><th>장소</th><th>시간</th><th>비용</th><th></th></tr></thead><tbody>
      ${day.events.map(e => `<tr><td><b>${esc(e.name)}</b></td><td>${esc(e.category)}</td>
        <td>${esc(e.venue)}</td><td>${esc(e.start)}~${esc(e.end)}</td>
        <td>${e.fee_krw ? e.fee_krw + '원' : '무료'}</td>
        <td><button type="button" class="ec-map" data-event="${esc(e.id)}">지도 표시</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="hint">날짜를 누르면 행사 목록과 지도 표시 버튼이 나타납니다.</p>';
    $('erMonthLabel').textContent = `${data.year}년 ${data.month}월 · ${data.month_total}건`;
    $('eventReportBody').innerHTML = `<div class="ec-grid">
      ${WEEKDAYS.map(w => `<div class="ec-weekday">${w}</div>`).join('')}${weeks}</div>
      ${detail}<p class="hint">※ ${esc(data.note)} · 출처: ${esc(data.source)}</p>`;
    $('eventReportBody').querySelectorAll('.ec-day[data-day]').forEach(b =>
      b.addEventListener('click', () => { eventSelectedDay = Number(b.dataset.day); loadEventData(); }));
    $('eventReportBody').querySelectorAll('.ec-map').forEach(b => b.addEventListener('click', () => {
      const ev = (day.events || []).find(e => e.id === b.dataset.event);
      if (ev) showEventOnMap(ev);
    }));
  }
  let eventSelectedDay = null;
  async function loadEventData() {
    const body = $('eventReportBody');
    body.innerHTML = '<p class="hint">행사 데이터를 불러오는 중입니다…</p>';
    try {
      if (eventView === 'calendar') {
        renderEventCalendar(await request(`/api/events/calendar?year=${eventYear}&month=${eventMonth}`));
      } else if (eventView === 'movies') {
        const date = currentMovieDate();
        let r = await request(`/api/movies?date=${encodeURIComponent(date)}`);
        if (!r.count) r = await request('/api/movies');
        renderMovieList(r);
      } else {
        renderEventReport(await request('/api/events/report'));
      }
    } catch (err) {
      body.innerHTML = `<p class="warn">불러오지 못했습니다: ${esc(err.message)}</p>`;
    }
  }
  function renderEventReport(r) {
    const cats = (r.by_category || []).map(c =>
      `<span class="er-chip">${esc(c.name)} ${c.count}건</span>`).join('');
    const days = (r.by_date || []).slice(0, 10).map(d => `<div class="er-day">
      <h3>${esc(d.date)} <small>${d.count}건</small></h3>
      <div class="data-card-grid">${d.events.slice(0, 6).map(e => dataCard({
        badge: esc(e.category || '행사').slice(0, 2),
        title: e.name, sub: `${e.venue} · ${e.start}~${e.end}`,
        quote: e.description || '',
        metrics: [e.fee_krw ? `${e.fee_krw}원` : '무료', esc(e.organizer || '')],
        chips: (e.tags || []).slice(0, 4),
      })).join('')}</div></div>`).join('');
    const range = (r.date_range || []).join(' ~ ');
    $('eventReportBody').innerHTML = `<div class="er-kpis">
        <span><b>${r.count}</b><small>전체 행사</small></span>
        <span><b>${r.free_count}</b><small>무료</small></span>
        <span><b>${r.paid_count}</b><small>유료</small></span>
        <span><b>${r.average_fee_krw}원</b><small>평균 비용</small></span>
        <span><b>${esc(range)}</b><small>기간</small></span></div>
      <div class="er-cats">${cats}</div>${days}
      <p class="hint">※ ${esc(r.note)} · 출처: ${esc(r.source)} · 업데이트 ${esc(r.updated)}</p>`;
  }
  $('eventReportBtn').addEventListener('click', () => {
    $('eventReportPanel').hidden = false;
    loadEventData();
    mapGuideSay('서울시 행사를 날짜별 캘린더로 출력했습니다.');
  });
  $('eventReportClose').addEventListener('click', () => { $('eventReportPanel').hidden = true; });
  $('erTabCalendar').addEventListener('click', () => {
    eventView = 'calendar'; eventSelectedDay = null;
    $('erTabCalendar').classList.add('active'); $('erTabReport').classList.remove('active');
    $('erTabMovies').classList.remove('active');
    $('erPrevMonth').hidden = false; $('erNextMonth').hidden = false;
    loadEventData();
  });
  $('erTabMovies').addEventListener('click', () => {
    eventView = 'movies';
    ['erTabCalendar', 'erTabReport'].forEach(id => $(id).classList.remove('active'));
    $('erTabMovies').classList.add('active');
    $('erPrevMonth').hidden = true; $('erNextMonth').hidden = true;
    loadEventData();
  });
  $('erTabReport').addEventListener('click', () => {
    eventView = 'report';
    $('erTabReport').classList.add('active'); $('erTabCalendar').classList.remove('active');
    $('erTabMovies').classList.remove('active');
    $('erPrevMonth').hidden = true; $('erNextMonth').hidden = true;
    $('erMonthLabel').textContent = '전체 기간';
    loadEventData();
  });
  function shiftMonth(delta) {
    eventMonth += delta;
    if (eventMonth < 1) { eventMonth = 12; eventYear--; }
    if (eventMonth > 12) { eventMonth = 1; eventYear++; }
    eventSelectedDay = null;
    loadEventData();
  }
  $('erPrevMonth').addEventListener('click', () => shiftMonth(-1));
  $('erNextMonth').addEventListener('click', () => shiftMonth(1));

  $('vizStudioBtn').addEventListener('click', () => {
    const studio = $('vizStudio'), grid = $('vizStudioGrid'), origin = $('vizStudioOrigin');
    if (!studio || !grid || !origin) return;
    if (!studio.hidden) { closeVizStudio(); return; }
    const panel = document.querySelector('.view-panel[data-panel="console"]');
    if (!panel) return;
    Array.from(panel.querySelectorAll('.chart-box')).forEach(box => grid.appendChild(box));
    studio.hidden = false;
    $('vizStudioBtn').classList.add('active');
    grid.querySelectorAll('.chart-box').forEach(box => {
      box.hidden = false;
      const title = box.querySelector('.chart-title');
      if (title && !title.dataset.bound) {
        title.dataset.bound = '1'; title.title = '클릭하여 확대/축소';
        title.addEventListener('click', () => box.classList.toggle('expanded'));
      }
    });
  });
  $('vizStudioClose').addEventListener('click', closeVizStudio);
  document.querySelectorAll('#vizStudioNav button').forEach(btn =>
    btn.addEventListener('click', () => {
      document.querySelectorAll('#vizStudioNav button').forEach(b =>
        b.classList.toggle('active', b === btn));
      const cat = btn.dataset.cat;
      document.querySelectorAll('#vizStudioGrid .chart-box').forEach(box => {
        box.hidden = cat !== 'all' && box.dataset.cat !== cat;
      });
    }));

  // 스튜디오 레이아웃: 입력을 플로팅 패널로, 지도를 확장한다.
  $('layoutBtn').addEventListener('click', () => {
    const on = document.body.classList.toggle('layout-studio');
    $('layoutBtn').classList.toggle('active', on);
    toast(on ? '스튜디오 레이아웃으로 전환했습니다.' : '표준 관측 데스크로 전환했습니다.');
    setTimeout(() => { renderCurrentMap(); }, 250);
  });

  // 모바일 전용: 모듈을 접고 지도를 항상 상단에 유지한다.
  function setMobileView(view) {
    document.body.dataset.mobileView = view;
    document.querySelectorAll('#mobileModules button').forEach(b =>
      b.classList.toggle('active', b.dataset.mview === view));
    if (view !== 'input') {
      document.querySelectorAll('.rail-nav button').forEach(b =>
        b.classList.toggle('active', b.dataset.view === view));
      document.querySelectorAll('.view-panel').forEach(p => { p.hidden = p.dataset.panel !== view; });
      $('insightTitle').textContent = { console:'시각화', planner:'플랜 분석', plan:'일정 · 경로',
        archive:'기록', pipeline:'시스템 구조', settings:'설정' }[view];
      if (view === 'pipeline') renderPipeline();
    }
  }
  $('mobileBtn').addEventListener('click', () => {
    const on = document.body.classList.toggle('mobile-mode');
    $('mobileBtn').classList.toggle('active', on);
    if (on) setMobileView('console');
    toast(on ? '모바일 보기로 전환했습니다. 지도는 상단에 유지됩니다.' : '데스크톱 보기로 전환했습니다.');
  });
  document.querySelectorAll('#mobileModules button').forEach(btn =>
    btn.addEventListener('click', () => setMobileView(btn.dataset.mview)));

  // 시각화 카테고리 필터
  document.querySelectorAll('#chartFilter button').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('#chartFilter button').forEach(b => b.classList.toggle('active', b === btn));
    const f = btn.dataset.filter;
    document.querySelectorAll('.view-panel[data-panel="console"] .chart-box').forEach(box => {
      box.hidden = f !== 'all' && box.dataset.cat !== f;
    });
  }));

  document.querySelectorAll('.rail-nav button').forEach(btn => btn.addEventListener('click', () => {
    const view = btn.dataset.view;
    document.querySelectorAll('.rail-nav button').forEach(b => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.view-panel').forEach(p => { p.hidden = p.dataset.panel !== view; });
    $('insightTitle').textContent = { console:'시각화', planner:'플랜 분석', plan:'일정 · 경로',
      archive:'기록', pipeline:'시스템 구조', settings:'설정' }[view];
    if (view === 'pipeline') renderPipeline();
  }));
  const savedTheme = localStorage.getItem('sc-theme') || 'light';
  document.body.dataset.theme = savedTheme;
  $('themeBtn').textContent = savedTheme === 'dark' ? '◐ 다크' : '☀ 라이트';
  $('themeBtn').addEventListener('click', () => {
    const next = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
    document.body.dataset.theme = next; localStorage.setItem('sc-theme', next);
    $('themeBtn').textContent = next === 'dark' ? '◐ 다크' : '☀ 라이트';
  });
  [['wM','swM'],['wD','swD'],['wQ','swQ'],['wV','swV']].forEach(([a,b]) => {
    $(a).addEventListener('input', () => { $(b).value = $(a).value; });
    $(b).addEventListener('input', () => { $(a).value = $(b).value; });
  });
  async function loadStatus() {
    try {
      const cfg = await request('/api/config');
      // 카카오 JavaScript 키는 허용 도메인 제한 하의 공개 키다.
      state.kakaoKey = cfg.kakao_javascript_key || null;
      state.kakaoFailed = false;
      renderCurrentMap();  // 설정 로드 후 지도 공급자 즉시 반영
      const h = await request('/api/health');
      $('apiStatus').innerHTML = `<span>서버 상태 <b>${esc(h.status)}</b></span>
        <span>샘플 장소 <b>${h.places}곳</b></span><span>포트 <b>${h.port}</b></span>
        <span>음성 인식 <b>${state.voice ? 'Web Speech API' : '미지원'}</b></span>
        <span>GPS <b>${navigator.geolocation ? '사용 가능' : '미지원'}</b></span>
        <span>지도 제공 <b>${state.kakaoKey ? '카카오맵' : 'SVG (폴백)'}</b></span>
        <span>외부 경로 API <b>미연동 (추정 경로)</b></span>`;
    } catch (err) { $('apiStatus').innerHTML = `<span>서버 오류: ${esc(err.message)}</span>`; }
  }
  $('saveTripBtn').addEventListener('click', saveTrip);
  $('refreshTripsBtn').addEventListener('click', refreshTrips);

  // 화면 언어 전환 (전체 텍스트 자동 번역)
  if ($('uiLang').value && $('uiLang').value !== SeoulI18n.lang)
    SeoulI18n.setLang($('uiLang').value);
  else $('uiLang').value = SeoulI18n.lang;
  SeoulI18n.apply();
  $('uiLang').addEventListener('change', () => {
    const lang = $('uiLang').value;
    SeoulI18n.setLang(lang);
    if (state.voice) state.voice.lang = ({ ko:'ko-KR', en:'en-US', ja:'ja-JP', zh:'zh-CN' })[lang] || 'ko-KR';
    toast('화면 언어가 변경되었습니다.');
  });

  // 실시간 시계만 표시하고, 입력값은 사용자가 넣을 때까지 비워둔다.
  function updateClock() {
    const n = new Date();
    $('liveClock').textContent = `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')} ${n.toTimeString().slice(0,8)}`;
  }
  updateClock(); setInterval(updateClock, 1000);
  // 날씨는 5분마다 자동 갱신 ( analys 상태가 없으면 무시 )
  // 실시간 날씨: 1분마다 현재 날씨를 다시 조회한다.
  setInterval(() => { if (state.parsed) renderWeather(); }, 60 * 1000);

  // 초기 로드 시 실시간 현재 위치를 자동 적용한다.
  function autoLocate() {
    if (!navigator.geolocation) { setGpsStatus('이 브라우저는 GPS를 지원하지 않습니다.', 'warn'); return; }
    const start = () => {
      setGpsStatus('현재 위치 확인 중…', 'wait');
      SeoulMapHelper.useCurrentLocation(
        (pos) => applyPosition(pos, true),
        (msg) => setGpsStatus(msg, 'warn'),
        (text, kind) => setGpsStatus(text, kind)
      );
    };
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'geolocation' })
        .then((p) => {
          if (p.state === 'denied') {
            setGpsStatus('위치 권한이 거부됨 · 브라우저에서 허용 후 새로고침', 'warn');
          } else start();
        })
        .catch(start);
    } else start();
  }
  applySavedPrefs();
  autoLocate();

  initVoice();
  loadStatus();
  refreshTrips().catch(() => {});
  renderScrubber();
  renderChat();
  renderCurrentMap();
})();
