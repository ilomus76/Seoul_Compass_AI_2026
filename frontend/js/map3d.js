/* 3D 내비게이션 뷰
 * 1) MapLibre GL + OpenFreeMap(키 불필요) 3D 지도 우선
 * 2) 로드 실패 시 로컬 Canvas 원근투과 내비게이션으로 폴백
 * 사용자가 승인한 외부 라이브러리(AGENTS.md 19.4)만 사용한다.
 */
(function (global) {
  'use strict';

  const ML_JS = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js';
  const ML_CSS = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css';
  const STYLE = 'https://tiles.openfreemap.org/styles/liberty';

  let container = null, map = null, ready = false, provider = null;
  let loadPromise = null, coords = [], canvas = null, ctx = null;
  let anim = null, view = { x: 0, y: 0, t: 0, dir: 0 };
  let userMarker = null, userEl = null, userPos = null, userMode = 'walking';

  function injectScript(src) {
    return new Promise((resolve, reject) => {
      const old = document.querySelector('script[src="' + src + '"]');
      if (old && global.maplibregl) { resolve(); return; }
      if (old) old.remove();
      const s = document.createElement('script');
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  function injectCss(href) {
    if (document.querySelector('link[href="' + href + '"]')) return Promise.resolve();
    return new Promise((resolve) => {
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = href; l.onload = resolve; l.onerror = resolve;
      document.head.appendChild(l);
    });
  }

  function pathToCoords(segments) {
    const out = [];
    (segments || []).forEach(s => (s.path || []).forEach(c => out.push([c[1], c[0]])));
    return out;
  }

  function bearing(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    return Math.atan2(dx, -dy) * 180 / Math.PI;
  }

  function addRouteToMap() {
    if (!map || !ready || coords.length < 2) return;
    if (map.getSource('navroute')) map.removeSource('navroute');
    map.addSource('navroute', { type: 'geojson', data: {
      type: 'Feature', properties: {},
      geometry: { type: 'LineString', coordinates: coords }
    }});
    map.addLayer({ id: 'navroute-casing', type: 'line', source: 'navroute',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 10, 'line-opacity': .9 }});
    map.addLayer({ id: 'navroute-line', type: 'line', source: 'navroute',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#2f8f83', 'line-width': 6, 'line-opacity': .95 }});
    map.easeTo({ center: coords[0], zoom: 17.5, pitch: 74, bearing: 0, duration: 600 });
  }

  /* ---------- 로컬 Canvas 3D 폴백 ---------- */
  function initFallback() {
    provider = 'canvas';
    container.innerHTML = '';
    canvas = document.createElement('canvas');
    canvas.className = 'nav3d-canvas';
    canvas.width = container.clientWidth || 600;
    canvas.height = container.clientHeight || 600;
    container.appendChild(canvas);
    ctx = canvas.getContext('2d');
    drawFallback();
  }

  function project(p, cam, w, h) {
    const dx = p[0] - cam.x, dy = p[1] - cam.y;
    const c = Math.cos(cam.dir), s = Math.sin(cam.dir);
    const fz = dx * s + dy * c;          // 전방 거리
    const fx = dx * c - dy * s;          // 횡방향
    if (fz < 0.0002) return null;
    const f = h * 0.9;
    return { x: w / 2 + fx / fz * f, y: h * 0.62 + 0.00025 / fz * f, z: fz };
  }

  function drawFallback() {
    if (!ctx || !canvas) return;
    const w = canvas.width, h = canvas.height;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#dce8f2'); sky.addColorStop(.55, '#f5f1e8'); sky.addColorStop(1, '#e7e4dc');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(120,140,160,.25)'; ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const y = h * 0.62 * (i / 8);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    const hasRoute = coords.length >= 2;
    if (!hasRoute && !userPos) return;
    const idx = hasRoute ? Math.min(coords.length - 2, Math.floor(view.t * (coords.length - 1))) : 0;
    const cam = hasRoute
      ? { x: coords[idx][0], y: coords[idx][1],
          dir: Math.atan2(coords[idx + 1][0] - coords[idx][0], coords[idx + 1][1] - coords[idx][1]) }
      : { x: userPos[0], y: userPos[1], dir: 0 };
    const pts = hasRoute ? coords.slice(idx, Math.min(coords.length, idx + 140)) : [];
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? '#2f8f83' : '#ffffff';
      ctx.lineWidth = pass ? 6 : 12;
      ctx.beginPath();
      let started = false;
      for (const p of pts) {
        const q = project(p, cam, w, h);
        if (!q) continue;
        if (!started) { ctx.moveTo(q.x, q.y); started = true; }
        else ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#b8914e';
    [0, Math.floor(pts.length / 2), pts.length - 1].forEach(i => {
      const q = project(pts[i], cam, w, h);
      if (!q) return;
      ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(2, 5 / q.z * 0.01), 0, Math.PI * 2); ctx.fill();
    });
    if (userPos) {
      const u = project(userPos, cam, w, h);
      if (u) {
        ctx.fillStyle = '#2f8f83';
        ctx.beginPath(); ctx.arc(u.x, u.y, 9, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(u.x, u.y, 9, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = '700 10px ui-monospace,monospace';
        ctx.fillText('내 위치', u.x + 12, u.y + 4);
      }
    }
    ctx.fillStyle = '#1b2942'; ctx.font = '700 11px ui-monospace,monospace';
    ctx.fillText('3D NAVIGATION · Canvas fallback', 12, 20);
  }

  /* ---------- 내 위치 마커 (지도 카메라와 무관하게 좌표에 고정) ---------- */
  function setUserPosition(lat, lng, el, mode) {
    userPos = [Number(lng) || 126.978, Number(lat) || 37.5665];
    if (mode) userMode = mode;
    if (el && el !== userEl) userEl = el;
    if (!userEl) {
      userEl = document.createElement('div');
      userEl.className = 'nav3d-user-marker';
      userEl.innerHTML = '<span>내 위치</span>';
    }
    ['walking', 'bus', 'subway', 'taxi', 'ktx'].forEach(m => userEl.classList.remove('mode-' + m));
    if (mode) userEl.classList.add('mode-' + mode);
    userEl.classList.toggle('walking', !!mode);
    const label = userEl.querySelector('.me3d-vehicle-label') || userEl.querySelector('.me3d-vehicle span');
    if (label) label.textContent = ({ walking:'도보', bus:'버스', subway:'전철',
      taxi:'택시', ktx:'KTX' })[mode] || mode || '도보';
    if (provider === 'maplibre' && map) {
      if (!userMarker) {
        userMarker = new global.maplibregl.Marker({ element: userEl, anchor: 'bottom' })
          .setLngLat(userPos).addTo(map);
      } else {
        userMarker.setLngLat(userPos);
      }
    } else if (provider === 'canvas') {
      drawFallback();
    }
  }

  /* ---------- 공개 API ---------- */
  async function init(el, options) {
    destroy();
    container = el;
    coords = pathToCoords(options.segments || []);
    view.t = 0;
    if (!global.maplibregl) {
      try {
        if (!loadPromise) loadPromise = Promise.all([injectCss(ML_CSS), injectScript(ML_JS)]);
        await loadPromise;
        if (!global.maplibregl) throw new Error('maplibregl 미로드');
      } catch (e) { initFallback(); return provider; }
    }
    try {
      map = new global.maplibregl.Map({
        container: el,
        style: STYLE,
        center: coords[0] || [126.978, 37.5665],
        zoom: 16, pitch: 62, bearing: 0,
        antialias: true
      });
      map.on('load', () => {
        ready = true; addRouteToMap();
        if (userPos) setUserPosition(userPos[1], userPos[0], userEl, userMode);
      });
      map.on('error', (e) => {
        if (!ready) { try { map.remove(); } catch (_) {} map = null; initFallback(); }
      });
      provider = 'maplibre';
    } catch (e) { initFallback(); }
    return provider;
  }

  function setRoute(segments) {
    coords = pathToCoords(segments);
    if (provider === 'maplibre') addRouteToMap();
    else drawFallback();
  }

  function follow(progress) {
    view.t = Math.max(0, Math.min(1, progress));
    if (provider === 'maplibre' && map && coords.length > 1) {
      const idx = Math.min(coords.length - 2, Math.floor(view.t * (coords.length - 1)));
      map.easeTo({ center: coords[idx], bearing: bearing(coords[idx], coords[idx + 1]),
                   pitch: 76, zoom: 18, duration: 120 });
    } else if (provider === 'canvas') {
      cancelAnimationFrame(anim);
      const tick = () => { drawFallback(); if (container && container.isConnected) anim = requestAnimationFrame(tick); };
      tick();
    }
  }

  function stopFollow() { cancelAnimationFrame(anim); anim = null; }

  function destroy() {
    stopFollow();
    if (userMarker) { try { userMarker.remove(); } catch (_) {} userMarker = null; }
    if (map) { try { map.remove(); } catch (_) {} map = null; }
    ready = false; provider = null; canvas = null; ctx = null;
    if (container) container.innerHTML = '';
  }

  function status() { return { provider, ready, points: coords.length }; }

  global.SeoulMap3D = { init, setRoute, follow, stopFollow, destroy, status, setUserPosition };
})(window);
