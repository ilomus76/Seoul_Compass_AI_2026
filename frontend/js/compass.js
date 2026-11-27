/* 360도 컴패스 뷰: 8개 방향 부채꼴(색채 강조) + 업종별 마커 + 경로 애니메이션 */
(function (global) {
  'use strict';
  const NAMES = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
  const C = global.SeoulCharts || { COLORS: {}, SECTOR_COLORS: [] };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]);

  function point(cx, cy, r, deg) {
    const a = deg * Math.PI / 180;
    return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  }

  // 반경 링: 색단계 + 거리 라벨 펄 + 눈금
  function radiusRings(cx, cy, extent, radius, dark) {
    const colors = ['#5ab0ff', '#2f8f83', '#b8914e', '#b45f54'];
    const pillFill = dark ? '#141d30' : '#fffdf9';
    const pillStroke = dark ? '#4a5368' : '#d8d2c6';
    const textFill = dark ? '#eef3ff' : '#16233c';
    return `<circle cx="${cx}" cy="${cy}" r="${extent}" fill="url(#radiusGrad)" opacity=".55"/>`
      + [0.25, 0.5, 0.75, 1].map((k, i) => {
        const r = extent * k;
        const y = cy - r;
        return `<circle class="radius-ring" cx="${cx}" cy="${cy}" r="${r.toFixed(0)}"
            fill="none" stroke="${colors[i]}" stroke-width="${i === 3 ? 2.2 : 1.4}"
            stroke-dasharray="${i === 3 ? 'none' : '4 6'}" opacity="${0.5 + i * 0.13}"/>
          <line x1="${cx - 5}" y1="${y.toFixed(1)}" x2="${cx + 5}" y2="${y.toFixed(1)}" stroke="${colors[i]}" stroke-width="2"/>
          <g class="radius-pill" transform="translate(${cx},${(y - 10).toFixed(1)})">
            <rect x="-27" y="-9" width="54" height="17" rx="8" fill="${pillFill}" stroke="${pillStroke}"/>
            <text x="0" y="3" text-anchor="middle" fill="${textFill}">${(radius * k).toFixed(1)} km</text>
          </g>`;
      }).join('');
  }

  // 내 위치 마커: 펄스 + 라벨 펄
  function meMarker(cx, cy, accuracy, dark) {
    const sub = accuracy ? `오차 ${accuracy}m` : 'GPS 기준';
    const fill = dark ? '#141d30' : '#fffdf9';
    const stroke = dark ? '#4a5368' : '#b8914e';
    const ink = dark ? '#eef3ff' : '#16233c';
    const subInk = dark ? '#96a3b9' : '#7a8496';
    return `<g class="me-marker" data-me="1">
      <circle cx="${cx}" cy="${cy}" r="18" fill="transparent" class="me-hit"/>
      <circle class="start-pulse" cx="${cx}" cy="${cy}" r="10"/>
      <circle cx="${cx}" cy="${cy}" r="11" fill="#b8914e" opacity=".18"/>
      <circle cx="${cx}" cy="${cy}" r="6" fill="#b8914e" stroke="var(--panel-solid)" stroke-width="2"/>
      <g class="me-label" transform="translate(${cx + 14},${cy - 14})">
        <rect x="0" y="-13" width="86" height="27" rx="9"/>
        <text x="8" y="-1">내 위치</text><text class="me-sub" x="8" y="9">${esc(sub)}</text>
      </g></g>`;
  }

  // 라벨 위치 후보와 충돌 검사로 겹치지 않게 배치한다.
  const LABEL_OFFSETS = [
    [12, -8, 'start'], [-12, -8, 'end'], [0, -18, 'middle'], [0, 20, 'middle'],
    [18, 4, 'start'], [-18, 4, 'end'], [14, 14, 'start'], [-14, 14, 'end'],
    [0, -34, 'middle'], [0, 36, 'middle'], [28, -22, 'start'], [-28, -22, 'end'],
    [28, 24, 'start'], [-28, 24, 'end'], [0, -50, 'middle'], [0, 52, 'middle']
  ];

  function layoutLabels(points) {
    const placed = [];
    return points.map((p, idx) => {
      const width = Math.max(22, String(p.displayName || p.name).length * 8);
      const height = 11;
      for (const [dx, dy, anchor] of LABEL_OFFSETS) {
        const lx = p.x + dx, ly = p.y + dy;
        if (lx < 6 || lx > 594 || ly < 10 || ly > 590) continue;
        const left = anchor === 'end' ? lx - width : anchor === 'middle' ? lx - width / 2 : lx;
        if (left < 2 || left + width > 598) continue;
        const box = { x: left, y: ly - height, w: width, h: height };
        const overlap = placed.some((b) =>
          box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y);
        if (!overlap) {
          placed.push(box);
          return { ...p, lx, ly, anchor, leader: Math.abs(dx) + Math.abs(dy) > 14 };
        }
      }
      return { ...p, lx: null }; // 배치할 공간이 없으면 라벨 생략
    });
  }

  function renderMarkers(points, showLabels, colors, chunkLabels, zoom, labelIds) {
    // 점수가 높은 장소부터 라벨을 배치해 중요한 곳이 잘 보이게 한다.
    const labels = chunkLabels || {};
    const indexed = points.map((p, i) => ({
      ...p, _i: i,
      displayName: labels[p.name] ? `${labels[p.name]} · ${p.name}` : p.name
    })).sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
    let arranged = indexed;
    if (showLabels) {
      const allowed = labelIds && labelIds.size
        ? indexed.filter(p => labelIds.has(p.id))
        : indexed.filter(p => p.planMatched || (Number(zoom) || 1) >= 2);
      const placed = new Map(layoutLabels(allowed).map(p => [p._i, p]));
      arranged = indexed.map(p => placed.get(p._i) || { ...p, lx: null });
    }
    const ordered = new Array(points.length);
    arranged.forEach((p) => { ordered[p._i] = p; });
    return arranged.map((p) => {
      const color = colors[p.category] || '#a86a8f';
      const matched = !!p.planMatched;
      const circle = matched
        ? `<circle r="11" fill="${color}" opacity=".22"/><circle r="5.5" fill="${color}" stroke="#f5f2eb" stroke-width="2"/>`
        : `<circle r="4" fill="${color}" opacity=".45"/>`;
      const label = p.lx != null
        ? `${p.leader ? `<line class="leader" x1="0" y1="0" x2="${(p.lx - p.x).toFixed(1)}" y2="${(p.ly - p.y).toFixed(1)}"/>` : ''}
           <text class="place-label" x="${(p.lx - p.x).toFixed(1)}" y="${(p.ly - p.y).toFixed(1)}" text-anchor="${p.anchor}">${esc(p.displayName || p.name)}</text>`
        : '';
      const order = p.order != null
        ? `<g class="marker-order"><circle cx="13" cy="-11" r="8" fill="#0c1b2a" stroke="#4fd8ca" stroke-width="1.5"/>
             <text x="13" y="-8" text-anchor="middle" font-size="8" font-weight="800" fill="#fff">${p.order}</text></g>` : '';
      return `<g class="marker" data-id="${esc(p.id)}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})">
        ${circle}${order}${label}<title>${p.order ? `${p.order}순서 · ` : ''}${esc(p.displayName || p.name)} · ${p.distance_km}km · ${esc(p.direction || '')} · ${p.score || 0}점</title></g>`;
    }).join('');
  }

  function render(container, data) {
    if (!container) return;
    const { places = [], scores = {}, route = null } = data;
    const cx = 300, cy = 300, maxR = 245;
    const radius = Math.max(1, Number(data.radius_km || 5));
    const sectorColors = C.SECTOR_COLORS.length ? C.SECTOR_COLORS
      : ['#b45f54','#c08a4a','#b8914e','#6f9b6a','#2f8f83','#5479b0','#6b5ba8','#9b6aa0'];
    const categoryColors = C.COLORS || {};

    const sectors = NAMES.map((name, i) => {
      const a0 = i * 45 - 22.5, a1 = a0 + 45;
      const [x0, y0] = point(cx, cy, maxR, a0);
      const [x1, y1] = point(cx, cy, maxR, a1);
      const score = Number(scores[name] || 0);
      const opacity = 0.12 + Math.min(0.68, score / 130);
      return `<path class="sector" d="M${cx} ${cy} L${x0.toFixed(1)} ${y0.toFixed(1)} A${maxR} ${maxR} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z"
        fill="${sectorColors[i % 8]}" opacity="${opacity.toFixed(2)}" stroke="${sectorColors[i % 8]}" stroke-width="1">
        <title>${name} 방향 · ${score}점</title></path>`;
    }).join('');

    const rings = radiusRings(cx, cy, maxR, radius, data.theme === 'dark');

    const labels = NAMES.map((name, i) => {
      const [x, y] = point(cx, cy, maxR + 16, i * 45);
      return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" fill="${sectorColors[i % 8]}" font-size="11" font-weight="700">${name}</text>`;
    }).join('');

    // 기본 배율에서도 라벨을 보여 클릭으로 상세 정보를 열 수 있게 한다.
    const showLabels = (Number(data.zoom) || 1) >= 1;
    const markerPoints = places.map((p) => {
      const r = Math.min(maxR, (p.distance_km / radius) * maxR);
      const [x, y] = point(cx, cy, r, p.bearing || 0);
      return { ...p, x, y };
    });
    // 라벨은 최근접 6곳 + 플랜 경로 장소만 남겨 겹침을 줄인다.
    const labelIds = new Set([...markerPoints.slice(0, 6).map(p => p.id),
      ...(route && route.nodes ? route.nodes.map(n => n.place.id) : [])]);
    const markers = renderMarkers(markerPoints, showLabels, categoryColors,
      data.chunkLabels, data.zoom, labelIds);

    const nodes = route && route.nodes ? route.nodes : [];
    const pts = nodes.map((n) => {
      const r = Math.min(maxR, (n.distance_km / radius) * maxR);
      return point(cx, cy, r, n.place.bearing || 0);
    });
    const routePath = pts.length > 1
      ? `<polyline class="route-line" points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}"/>` : '';
    const routeNodes = pts.map((p, i) => `<circle class="route-node" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="9"/>
      <text class="route-num" x="${p[0].toFixed(1)}" y="${(p[1] + 3).toFixed(1)}">${i + 1}</text>`).join('');

    container.innerHTML = `<svg viewBox="0 0 600 600" preserveAspectRatio="xMidYMid slice" role="img" aria-label="360도 방향 분석 지도">
      <defs><linearGradient id="routeGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#b8914e"/><stop offset="0.5" stop-color="#2f8f83"/><stop offset="1" stop-color="#b45f54"/>
      </linearGradient>
      <radialGradient id="radiusGrad"><stop offset="0" stop-color="#4fe0c4" stop-opacity=".02"/><stop offset="1" stop-color="#b8914e" stop-opacity=".22"/></radialGradient></defs>
      ${sectors}${rings}
      <line x1="${cx}" y1="24" x2="${cx}" y2="576" stroke="rgba(255,255,255,.12)"/>
      <line x1="24" y1="${cy}" x2="576" y2="${cy}" stroke="rgba(255,255,255,.12)"/>
      ${labels}${routePath}${routeNodes}${markers}${(data.events || []).map(e => {
        const s = data.start || {};
        const lat1 = Number(s.latitude != null ? s.latitude : 37.5665);
        const lng1 = Number(s.longitude != null ? s.longitude : 126.9780);
        const rad = Math.PI / 180;
        const dLng = (e.lng - lng1) * rad;
        const y = Math.sin(dLng) * Math.cos(e.lat * rad);
        const x = Math.cos(lat1 * rad) * Math.sin(e.lat * rad)
          - Math.sin(lat1 * rad) * Math.cos(e.lat * rad) * Math.cos(dLng);
        const b = (Math.atan2(y, x) / rad + 360) % 360;
        const R = 6371, a = Math.sin((e.lat - lat1) * rad / 2) ** 2
          + Math.cos(lat1 * rad) * Math.cos(e.lat * rad) * Math.sin(dLng / 2) ** 2;
        const d = 2 * R * Math.asin(Math.sqrt(a));
        const r = Math.min(maxR, d / Math.max(1, radius) * maxR);
        const [px, py] = point(cx, cy, r, b);
        return `<g class="event-marker" data-event="${esc(e.id)}" transform="translate(${px.toFixed(1)},${py.toFixed(1)})">
          <circle r="9" fill="#f0665a" stroke="#fff" stroke-width="2.5"/>
          <text y="3" text-anchor="middle" font-size="8" fill="#fff" font-weight="800">✦</text>
          <title>${esc(e.name)} · ${esc(e.venue)} · ${esc(e.start)}~${esc(e.end)}</title></g>`;
      }).join('')}${(data.transit || []).map(t => {
        const s = data.start || {};
        const lat1 = Number(s.latitude != null ? s.latitude : 37.5665);
        const lng1 = Number(s.longitude != null ? s.longitude : 126.9780);
        const rad = Math.PI / 180, dLng = (t.lng - lng1) * rad;
        const y = Math.sin(dLng) * Math.cos(t.lat * rad);
        const x = Math.cos(lat1 * rad) * Math.sin(t.lat * rad)
          - Math.sin(lat1 * rad) * Math.cos(t.lat * rad) * Math.cos(dLng);
        const b = (Math.atan2(y, x) / rad + 360) % 360;
        const R = 6371, a = Math.sin((t.lat - lat1) * rad / 2) ** 2
          + Math.cos(lat1 * rad) * Math.cos(t.lat * rad) * Math.sin(dLng / 2) ** 2;
        const d = 2 * R * Math.asin(Math.sqrt(a));
        const r = Math.min(maxR, d / Math.max(1, radius) * maxR);
        const [px, py] = point(cx, cy, r, b);
        const subway = t.type === 'subway';
        return `<g class="transit-marker" data-transit="${esc(t.id)}" transform="translate(${px.toFixed(1)},${py.toFixed(1)})">
          ${subway
            ? `<circle r="6" fill="#2f6fd0" stroke="#fff" stroke-width="1.5"/><text y="3" text-anchor="middle" font-size="6" fill="#fff">M</text>`
            : `<rect x="-5" y="-5" width="10" height="10" rx="2" fill="#b8914e" stroke="#fff" stroke-width="1.5"/><text y="3" text-anchor="middle" font-size="6" fill="#fff">B</text>`}
          <title>${esc(t.name)} · ${esc((t.lines || t.routes || []).join(', '))} · ${t.distance_km}km</title></g>`;
      }).join('')}
      ${meMarker(cx, cy, data.accuracy, data.theme === 'dark')}
      <polyline id="simTrail" class="sim-trail" points=""/>
      <circle id="simMarker" class="sim-marker" cx="${cx}" cy="${cy}" r="7" hidden/>
    </svg>`;

    const legend = document.getElementById('compassLegend');
    if (legend) {
      legend.innerHTML = NAMES.map((n, i) => `<span><i style="background:${sectorColors[i % 8]}"></i>${n}</span>`).join('')
        + `<span><i style="background:#ff6b8a"></i>식사</span><span><i style="background:#ffc857"></i>쇼핑</span>`;
    }
  }

  /* 실제 위경도를 지도 좌표로 투영하고 360도 분석을 겹쳐 표시한다. */
  function geoProject(lat, lng, center, radiusKm, extent) {
    const latSpan = radiusKm / 111;
    const lngSpan = radiusKm / (111 * Math.cos(center.lat * Math.PI / 180));
    const x = 300 + (lng - center.lng) / lngSpan * extent;
    const y = 300 - (lat - center.lat) / latSpan * extent;
    return { x: Math.max(10, Math.min(590, x)), y: Math.max(10, Math.min(590, y)) };
  }

  function renderGeo(container, data) {
    if (!container) return;
    const raw = data.start || {};
    const center = {
      lat: Number(raw.latitude != null ? raw.latitude : (raw.lat != null ? raw.lat : 37.5665)),
      lng: Number(raw.longitude != null ? raw.longitude : (raw.lng != null ? raw.lng : 126.9780))
    };
    const radius = Math.max(1, Number(data.radius_km || 5));
    const places = data.places || [], scores = data.scores || {};
    const route = data.route || null;
    const extent = 275;
    const sectorColors = C.SECTOR_COLORS.length ? C.SECTOR_COLORS
      : ['#b45f54','#c08a4a','#b8914e','#6f9b6a','#2f8f83','#5479b0','#6b5ba8','#9b6aa0'];

    // 지도 배경: 격자 + 한강 + 자치구 라벨
    const grid = [0.2, 0.4, 0.6, 0.8].map((k) => `
      <line class="map-road" x1="${300 - extent + k * extent * 2}" y1="20" x2="${300 - extent + k * extent * 2}" y2="580"/>
      <line class="map-road" x1="20" y1="${300 - extent + k * extent * 2}" x2="580" y2="${300 - extent + k * extent * 2}"/>`).join('');
    const riverPoints = [[126.85,37.532],[126.92,37.525],[126.98,37.518],[127.04,37.523],[127.10,37.516],[127.16,37.512]];
    const riverPath = riverPoints.map((p, i) => {
      const q = geoProject(p[1], p[0], center, radius, extent);
      return `${i ? 'L' : 'M'}${q.x.toFixed(0)},${q.y.toFixed(0)}`;
    }).join(' ');
    const districts = [
      ['종로구',37.579,126.977],['중구',37.566,126.997],['용산구',37.534,126.994],
      ['마포구',37.556,126.923],['성동구',37.544,127.037],['광진구',37.538,127.085],
      ['영등포구',37.526,126.916],['관악구',37.478,126.951],['서초구',37.514,126.995],
      ['강남구',37.517,127.047],['송파구',37.514,127.102],['노원구',37.654,127.078]
    ];
    const labels = districts.map(([name, lat, lng]) => {
      const p = geoProject(lat, lng, center, radius, extent);
      return `<text class="map-label" x="${p.x.toFixed(0)}" y="${p.y.toFixed(0)}">${esc(name)}</text>`;
    }).join('');

    // 방향 부채꼴과 반경 원 (지도 위에 겹침)
    const sectors = NAMES.map((name, i) => {
      const a0 = i * 45 - 22.5, a1 = a0 + 45;
      const [x0, y0] = point(300, 300, extent, a0);
      const [x1, y1] = point(300, 300, extent, a1);
      const score = Number(scores[name] || 0);
      const opacity = 0.08 + Math.min(0.45, score / 180);
      return `<path class="sector" d="M300 300 L${x0.toFixed(1)} ${y0.toFixed(1)} A${extent} ${extent} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z"
        fill="${sectorColors[i % 8]}" opacity="${opacity.toFixed(2)}" stroke="${sectorColors[i % 8]}" stroke-width="1">
        <title>${name} 방향 · ${score}점</title></path>`;
    }).join('');
    const rings = radiusRings(300, 300, extent, radius, data.theme === 'dark');
    const dirs = NAMES.map((name, i) => {
      const [x, y] = point(300, 300, extent + 14, i * 45);
      const score = Number(scores[name] || 0);
      return `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}" text-anchor="middle" fill="${sectorColors[i % 8]}" font-size="10" font-weight="700">${name} ${score}점</text>`;
    }).join('');

    // 기본 배율에서도 라벨을 보여 클릭으로 상세 정보를 열 수 있게 한다.
    const showLabels = (Number(data.zoom) || 1) >= 1;
    const markerPoints = places.map((p) => ({ ...p, ...geoProject(p.lat, p.lng, center, radius, extent) }));
    const labelIds = new Set([...markerPoints.slice(0, 6).map(p => p.id),
      ...(route && route.nodes ? route.nodes.map(n => n.place.id) : [])]);
    const markers = renderMarkers(markerPoints, showLabels, C.COLORS || {},
      data.chunkLabels, data.zoom, labelIds);

    // 실제 경로 API가 반환한 도로 좌표를 폴라인으로 그린다(AGENTS.md 13.6).
    // 검증되지 않은 추정 구간은 점선으로 구분해 실제 경로와 혼동하지 않게 한다.
    const roadPath = (data.pathSegments || []).map((seg) => {
      const pts = (seg.path || []).map(c => geoProject(c[0], c[1], center, radius, extent));
      if (pts.length < 2) return '';
      const points = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      const verified = !!seg.verified;
      const mode = seg.mode || 'walking';
      const crowd = Number(seg.crowd);
      const level = !Number.isFinite(crowd) ? '' : (crowd >= 70 ? ' crowd-high' : crowd >= 40 ? ' crowd-mid' : ' crowd-low');
      const mid = pts[Math.floor(pts.length / 2)];
      const label = Number.isFinite(crowd)
        ? `<text class="crowd-label" x="${mid.x.toFixed(1)}" y="${(mid.y - 7).toFixed(1)}">혼잡 ${crowd}%</text>` : '';
      return `${label}<polyline class="route-road ${mode}${level}${verified ? '' : ' estimated'}" points="${points}">
        <title>${verified ? '실제 도로 경로' : '직선 추정 경로'} · ${mode} · ${seg.distance_km}km · ${seg.duration_min}분${Number.isFinite(crowd) ? ` · 혼잡 ${crowd}%` : ''}</title>
      </polyline>`;
    }).join('');

    // TOP3 경로를 모두 지도에 겹쳐 표시한다(GyuHyeon.md 14번).
    const allRoutes = data.routes && data.routes.length ? data.routes : (route ? [route] : []);
    const selIdx = (data.routes && data.selectedRoute) ? data.routes.indexOf(data.selectedRoute) : 0;
    const routeColors = ['#b8914e', '#2f8f83', '#b45f54'];
    let routePath = '', routeNodes = '';
    allRoutes.forEach((r, idx) => {
      const pts = (r.nodes || []).map((n) => geoProject(n.place.lat, n.place.lng, center, radius, extent));
      if (pts.length < 2) return;
      const pointString = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      routePath += `<polyline class="route-line${idx === selIdx ? ' selected' : ''}" data-route="${idx}"
        style="stroke:${routeColors[idx % 3]};stroke-width:${idx === 0 ? 3.4 : 2.2};cursor:pointer" points="${pointString}">
        <title>${idx + 1}위 경로 · ${(r.score || 0)}점 · 클릭하여 선택</title></polyline>`;
      if (idx === 0) {
        routePath += `<circle class="flow-dot" r="3.5" fill="${routeColors[idx % 3]}"><animateMotion dur="3.2s" repeatCount="indefinite"
          path="M${pointString.replace(/ /g, ' L')}"/></circle>`;
        // 모든 경유지에 일정표의 planned 시간을 라벨로 붙인다(시뮬레이션 중 강조).
        const timeline = data.scheduleTimeline || [];
        routeNodes = pts.map((p, i) => {
          const t = timeline[i];
          const clock = t && (t.estimated_start || t.planned_start);
          return `<circle class="route-node" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="9"/>
          <text class="route-num" x="${p.x.toFixed(1)}" y="${(p.y + 3).toFixed(1)}">${i + 1}</text>
          ${clock ? `<text class="route-time" x="${(p.x + 12).toFixed(1)}" y="${(p.y - 10).toFixed(1)}">${esc(clock)}</text>` : ''}`;
        }).join('');
      }
    });

    container.innerHTML = `<svg viewBox="0 0 600 600" preserveAspectRatio="xMidYMid slice" role="img" aria-label="지도에 매핑된 360도 방향 분석">
      <defs><linearGradient id="routeGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#b8914e"/><stop offset="0.5" stop-color="#2f8f83"/><stop offset="1" stop-color="#b45f54"/>
      </linearGradient>
      <radialGradient id="radiusGrad"><stop offset="0" stop-color="#4fe0c4" stop-opacity=".02"/><stop offset="1" stop-color="#b8914e" stop-opacity=".22"/></radialGradient></defs>
      <rect x="-900" y="-900" width="2400" height="2400" rx="18" style="fill:var(--panel)" opacity=".9"/>
      ${grid}${sectors}${rings}
      <path class="map-river" d="${riverPath}"/><text class="map-water-label" x="330" y="300">한강</text>
      ${labels}${dirs}${roadPath}${routePath}${routeNodes}${markers}${(data.events || []).map(e => {
        const p = geoProject(e.lat, e.lng, center, radius, extent);
        return `<g class="event-marker" data-event="${esc(e.id)}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})">
          <circle r="9" fill="#f0665a" stroke="#fff" stroke-width="2.5"/>
          <text y="3" text-anchor="middle" font-size="8" fill="#fff" font-weight="800">✦</text>
          <title>${esc(e.name)} · ${esc(e.venue)} · ${esc(e.start)}~${esc(e.end)}</title></g>`;
      }).join('')}${(data.transit || []).map(t => {
        const p = geoProject(t.lat, t.lng, center, radius, extent);
        const subway = t.type === 'subway';
        return `<g class="transit-marker" data-transit="${esc(t.id)}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})">
          ${subway
            ? `<circle r="6" fill="#2f6fd0" stroke="#fff" stroke-width="1.5"/><text y="3" text-anchor="middle" font-size="6" fill="#fff">M</text>`
            : `<rect x="-5" y="-5" width="10" height="10" rx="2" fill="#b8914e" stroke="#fff" stroke-width="1.5"/><text y="3" text-anchor="middle" font-size="6" fill="#fff">B</text>`}
          <title>${esc(t.name)} · ${esc((t.lines || t.routes || []).join(', '))} · ${t.distance_km}km</title></g>`;
      }).join('')}
      <polyline id="simTrail" class="sim-trail" points=""/>
      ${(() => { const g = data.gps || {}; const p = g.latitude != null
        ? geoProject(g.latitude, g.longitude, center, radius, extent) : { x: 300, y: 300 };
        return meMarker(p.x, p.y, data.accuracy, data.theme === 'dark'); })()}
      <circle id="simMarker" class="sim-marker" cx="300" cy="300" r="7" hidden/>
      <text id="simLiveLabel" class="sim-live-label" x="312" y="288" hidden></text>
    </svg>`;

    const legend = document.getElementById('compassLegend');
    if (legend) legend.innerHTML = NAMES.map((n, i) => `<span><i style="background:${sectorColors[i % 8]}"></i>${n}</span>`).join('')
      + '<span><i style="background:#3aa8c8"></i>한강</span>'
      + '<span class="legend-mode"><i style="background:#2f8f83"></i>도보</span>'
      + '<span class="legend-mode"><i style="background:#b8914e"></i>버스</span>'
      + '<span class="legend-mode"><i style="background:#5479b0"></i>지하철</span>';
  }

  // 시뮬레이션 마커용 좌표 계산 (renderGeo와 동일한 투영)
  function projectForSim(place, start, radiusKm) {
    const raw = start || {};
    const center = {
      lat: Number(raw.latitude != null ? raw.latitude : (raw.lat != null ? raw.lat : 37.5665)),
      lng: Number(raw.longitude != null ? raw.longitude : (raw.lng != null ? raw.lng : 126.9780))
    };
    return geoProject(place.lat, place.lng, center, Number(radiusKm) || 5, 275);
  }

  global.SeoulCompassMap = { render, renderGeo, projectForSim };
})(window);
