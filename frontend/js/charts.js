/* 고급 시각화 모듈: KPI, 도넛, 막대, 히트맵 (외부 라이브러리 없음) */
(function (global) {
  'use strict';

  // 절제된 라이트 톤: 골드·네이비·세이지 기반의 고급 팔레트
  const COLORS = {
    hiking:'#4f9d69', shower:'#4a8fb8', meeting:'#c07a3c', restaurant:'#b45f54',
    bowling:'#7d6bb5', international_tourism_area:'#2f8f83', subway_station:'#5479b0',
    shopping:'#b8914e', attraction:'#a86a8f', night_view:'#6b5ba8', park:'#5d9b6f',
    cafe:'#b8805e', culture:'#8a76ad', bar:'#a85a55'
  };
  const SECTOR_COLORS = ['#b45f54','#c08a4a','#b8914e','#6f9b6a','#2f8f83','#5479b0','#6b5ba8','#9b6aa0'];
  const NAMES_KO = { hiking:'등산', shower:'샤워', meeting:'약속', restaurant:'식사', bowling:'볼링',
    international_tourism_area:'국제관광', subway_station:'지하철', shopping:'쇼핑', attraction:'명소',
    night_view:'야경', park:'공원', cafe:'카페', culture:'문화', bar:'주점' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]);

  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return Math.abs(h); }

  function spark(values, color) {
    if (!values || !values.length) return '';
    const w = 120, h = 32, min = Math.min(...values, 0), max = Math.max(...values, 1);
    const pts = values.map((v, i) => [i * w / Math.max(1, values.length - 1), h - (v - min) / (max - min || 1) * (h - 4) - 2]);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 ${w} ${h}"><path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
      <path d="${line} L${w},${h} L0,${h} Z" fill="${color}" opacity=".12"/></svg>`;
  }

  function kpis(container, data) {
    if (!container) return;
    const { places = [], routes = [], conflicts = 0, scores = {} } = data;
    const counts = {};
    places.forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });
    const values = Object.values(counts);
    const confidence = routes.length
      ? Math.round(routes[0].data_confidence * 100) : 0;
    const cards = [
      { label:'검색 장소', value:places.length, sub:`${Object.keys(counts).length}개 업종`, color:'#4fe0c4', spark:values },
      { label:'분석 방향', value:Object.keys(scores).length, sub:'8구역 · 45도', color:'#7c5cff', spark:Object.values(scores) },
      { label:'추천 경로', value:routes.length, sub:'TOP 3', color:'#ffc857', spark:routes.map((r) => r.score) },
      { label:'일정 충돌', value:conflicts, sub:conflicts ? '확인 필요' : '충돌 없음', color:conflicts ? '#ff6b8a' : '#7cd992', spark:[1, conflicts || 0, 1] },
      { label:'데이터 신뢰도', value:confidence + '%', sub:'최상위 경로', color:'#58c8ff', spark:[40, 70, confidence] }
    ];
    container.innerHTML = cards.map((c) => `<div class="kpi" style="--kpi-color:${c.color}">
      <div class="kpi-label">${esc(c.label)}</div><div class="kpi-value">${esc(c.value)}</div>
      <div class="kpi-sub">${esc(c.sub)}</div>${spark(c.spark.map(Number), c.color)}</div>`).join('');
  }

  function donut(container, places) {
    if (!container) return;
    const counts = {};
    places.forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const total = places.length || 1, R = 54, C = 2 * Math.PI * R;
    let offset = 0;
    const arcs = entries.map(([cat, n]) => {
      const frac = n / total, dash = `${(frac * C).toFixed(2)} ${(C - frac * C).toFixed(2)}`;
      const arc = `<circle cx="75" cy="75" r="${R}" fill="none" stroke="${COLORS[cat] || '#8a8bff'}" stroke-width="17"
        stroke-dasharray="${dash}" stroke-dashoffset="${(-offset * C).toFixed(2)}" transform="rotate(-90 75 75)">
        <title>${esc(NAMES_KO[cat] || cat)} ${n}곳</title></circle>`;
      offset += frac; return arc;
    }).join('');
    container.innerHTML = `<div class="donut-wrap"><svg viewBox="0 0 150 150">
      <circle cx="75" cy="75" r="${R}" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="17"/>${arcs}</svg>
      <div class="donut-center"><strong>${places.length}</strong><small>SPOTS</small></div></div>
      <div class="legend">${entries.map(([cat, n]) => `<span><i style="background:${COLORS[cat] || '#8a8bff'}"></i>${esc(NAMES_KO[cat] || cat)} ${n}</span>`).join('')}</div>`;
  }

  function bars(container, scores) {
    if (!container) return;
    const entries = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    const max = Math.max(...entries.map((e) => e[1]), 1);
    container.innerHTML = entries.map(([name, value], i) => `<div class="bar-row">
      <span>${esc(name)}</span><div class="bar-track"><div class="bar-fill" style="width:${(value / max * 100).toFixed(1)}%;--bar-color:${SECTOR_COLORS[i % 8]}"></div></div>
      <span>${value}점</span></div>`).join('');
  }

  function heat(container, route) {
    if (!container) return;
    const key = route ? route.nodes.map((n) => n.place.id).join('-') : 'default';
    let html = '';
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 12; c++) {
        const v = hash(key + r + c) % 100;
        html += `<div class="heat-cell" style="--v:${v};--heat-color:${v > 66 ? '#ff6b8a' : v > 33 ? '#ffc857' : '#4fe0c4'}" title="${8 + c}시 · ${v}%"></div>`;
      }
    }
    container.innerHTML = html + `<div class="heat-scale"><span>여유</span><i></i><span>붐빔</span></div>`;
  }

  /* 색다른 시각화 3종 */

  // 경로 프로필: 방문 노드별 누적 거리/이동시간을 면적 그래프로 표현
  function routeProfile(container, route) {
    if (!container) return;
    const nodes = (route && route.nodes) || [];
    if (!nodes.length) { container.innerHTML = '<p class="hint">경로를 선택하면 표시됩니다.</p>'; return; }
    const w = 240, h = 96, pad = 8;
    let acc = 0;
    const vals = nodes.map((n) => { acc += n.distance_km || 0; return acc; });
    const max = Math.max(...vals, 1);
    const pts = vals.map((v, i) => [pad + i * (w - pad * 2) / Math.max(1, vals.length - 1),
      h - pad - (v / max) * (h - pad * 2)]);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    container.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto">
      <defs><linearGradient id="profileGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#b8914e" stop-opacity=".42"/><stop offset="1" stop-color="#2f8f83" stop-opacity=".02"/>
      </linearGradient></defs>
      <line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="rgba(22,35,60,.14)"/>
      <path d="${line} L${pts[pts.length - 1][0]},${h - pad} L${pad},${h - pad} Z" fill="url(#profileGrad)"/>
      <path d="${line}" fill="none" stroke="#b8914e" stroke-width="2" stroke-linecap="round"/>
      ${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="#2f8f83"><title>${i + 1}번지 ${vals[i].toFixed(1)}km</title></circle>`).join('')}
      </svg><div class="legend">${nodes.map((n, i) => `<span>${i + 1} · ${esc(n.place.name)} ${n.distance_km}km</span>`).join('')}</div>`;
  }

  // 시간대 리본: 활동별 소요시간을 색 띠로 표시
  function timelineRibbon(container, schedule) {
    if (!container) return;
    const rows = (schedule && schedule.timeline) || [];
    if (!rows.length) { container.innerHTML = '<p class="hint">일정이 없습니다.</p>'; return; }
    const total = rows.reduce((s, r) => s + (r.duration_minutes || 60), 0) || 1;
    container.innerHTML = rows.map((r) => {
      const pct = Math.max(4, (r.duration_minutes || 60) / total * 100);
      return `<div style="display:flex;align-items:center;gap:6px;margin:5px 0">
        <span style="width:70px;font-size:8px;color:var(--muted)">${esc(r.estimated_start)}–${esc(r.estimated_end)}</span>
        <div style="flex:1;height:14px;background:var(--line);border-radius:7px;overflow:hidden">
          <div style="width:${pct.toFixed(1)}%;height:100%;background:${COLORS[r.category] || '#b8914e'};opacity:.85"></div>
        </div><span style="width:54px;font-size:8px;color:var(--muted)">${esc(r.place || '')}</span></div>`;
    }).join('');
  }

  // 방향 로즈 차트: 부채꼴과 다른 방사형 막대 표현
  function rose(container, scores) {
    if (!container) return;
    const entries = Object.entries(scores || {});
    if (!entries.length) { container.innerHTML = '<p class="hint">분석 후 표시됩니다.</p>'; return; }
    const cx = 80, cy = 80, max = Math.max(...entries.map((e) => e[1]), 1);
    const bars = entries.map(([name, v], i) => {
      const deg = i * 45 * Math.PI / 180;
      const len = 12 + v / max * 52;
      const x2 = cx + Math.sin(deg) * len, y2 = cy - Math.cos(deg) * len;
      return `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"
        stroke="${SECTOR_COLORS[i % 8]}" stroke-width="9" stroke-linecap="round"><title>${esc(name)} ${v}점</title></line>`;
    }).join('');
    container.innerHTML = `<svg viewBox="0 0 160 160" style="width:100%;max-width:160px;display:block;margin:auto">
      <circle cx="${cx}" cy="${cy}" r="62" fill="none" stroke="var(--line)" stroke-dasharray="2 6"/>
      ${bars}<circle cx="${cx}" cy="${cy}" r="6" fill="var(--navy)"/></svg>`;
  }

  // 경로 점수 게이지 (270도 아크)
  function gauge(container, score) {
    if (!container) return;
    const value = Math.max(0, Math.min(100, Number(score || 0)));
    const r = 42, circ = 2 * Math.PI * r, arc = circ * 0.75;
    const dash = `${(value / 100 * arc).toFixed(2)} ${(arc - value / 100 * arc).toFixed(2)} ${circ - arc}`;
    container.innerHTML = `<svg viewBox="0 0 110 110" style="width:110px;height:110px">
      <circle cx="55" cy="55" r="${r}" fill="none" stroke="var(--line)" stroke-width="9" stroke-linecap="round"
        stroke-dasharray="${arc} ${circ - arc}" transform="rotate(135 55 55)"/>
      <circle cx="55" cy="55" r="${r}" fill="none" stroke="url(#gaugeGrad)" stroke-width="9" stroke-linecap="round"
        stroke-dasharray="${dash}" transform="rotate(135 55 55)"/>
      <defs><linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#b8914e"/><stop offset="1" stop-color="#2f8f83"/></linearGradient></defs>
      <text x="55" y="58" text-anchor="middle" font-family="ui-monospace,monospace" font-size="22" font-weight="700" fill="var(--navy)">${value.toFixed(1)}</text>
      <text x="55" y="72" text-anchor="middle" font-size="8" fill="var(--muted)">ROUTE SCORE</text>
    </svg>`;
  }

  /* 관측 데스크용 고급 시각화 */

  // TOP3 경로를 4개 축으로 겹쳐 비교하는 레이더
  function routeRadar(container, routes) {
    if (!container) return;
    if (!routes || !routes.length) { container.innerHTML = '<p class="hint">분석 후 표시됩니다.</p>'; return; }
    const axes = ['관심사', '시간', '비용', '품질'];
    const cx = 90, cy = 90, R = 58;
    const pt = (i, v) => {
      const a = (-90 + i * 90) * Math.PI / 180;
      return [cx + R * v * Math.cos(a), cy + R * v * Math.sin(a)];
    };
    const rings = [0.25, 0.5, 0.75, 1].map((k) => `<polygon points="${[0,1,2,3].map(i=>pt(i,k).map(n=>n.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="var(--line)"/>`).join('');
    const colors = ['#b8914e', '#2f8f83', '#b45f54'];
    const shapes = routes.slice(0, 3).map((r, idx) => {
      const vals = [
        Math.min(1, r.score / 100),
        Math.max(0.15, 1 - r.total_travel_minutes / 400),
        Math.max(0.15, 1 - r.estimated_cost_krw / 100000),
        Math.min(1, r.data_confidence || 0)
      ];
      return `<polygon points="${vals.map((v,i)=>pt(i,v).map(n=>n.toFixed(1)).join(',')).join(' ')}"
        fill="${colors[idx]}" fill-opacity=".10" stroke="${colors[idx]}" stroke-width="1.6">
        <title>${idx+1}위 경로 ${r.score}점</title></polygon>`;
    }).join('');
    const labels = axes.map((a,i)=>{ const [x,y]=pt(i,1.22); return `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}" text-anchor="middle" font-size="8" fill="var(--muted)">${a}</text>`; }).join('');
    container.innerHTML = `<svg viewBox="0 0 180 180" style="width:100%;max-width:180px;display:block;margin:auto">${rings}${shapes}${labels}</svg>
      <div class="legend">${routes.slice(0,3).map((r,i)=>`<span><i style="background:${colors[i]}"></i>${i+1}위 ${r.score}점</span>`).join('')}</div>`;
  }

  // 활동 간 이동 흐름도 (단순 새니키 리본)
  function flowRibbon(container, route) {
    if (!container) return;
    const nodes = (route && route.nodes) || [];
    if (nodes.length < 2) { container.innerHTML = '<p class="hint">경로가 없습니다.</p>'; return; }
    const w = 260, h = 110, pad = 8;
    const segs = nodes.slice(1).map((n, i) => {
      const prev = nodes[i];
      const y = pad + i * (h - pad * 2) / Math.max(1, nodes.length - 2);
      const thickness = Math.max(6, Math.min(24, (n.distance_km || 0) * 3));
      return { y, thickness, name: `${prev.place.name} → ${n.place.name}`, km: n.distance_km };
    });
    container.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto">
      ${segs.map((s,i)=>`<path d="M${pad} ${s.y} C${w/2} ${s.y - 10} ${w/2} ${s.y + 12} ${w-pad} ${s.y + s.thickness}"
        fill="none" stroke="${SECTOR_COLORS[i % 8]}" stroke-width="${s.thickness}" opacity=".35" stroke-linecap="round">
        <title>${esc(s.name)} · ${s.km}km</title></path>`).join('')}
      </svg><div class="legend">${segs.map(s=>`<span>${esc(s.name)} ${s.km}km</span>`).join('')}</div>`;
  }

  // 시간대 혼잡 호라이즌 차트 (겹친 면적 그래프)
  function horizon(container, route) {
    if (!container) return;
    const key = route ? route.nodes.map(n=>n.place.id).join('-') : 'default';
    const layers = [0, 1, 2].map((layer) => {
      const vals = Array.from({ length: 12 }, (_, i) => (hash(key + layer + i) % 100));
      const pts = vals.map((v, i) => [i * 260 / 11, 70 - (v / 100) * (46 - layer * 10)]);
      const line = pts.map((p,i)=>`${i?'L':'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      return `<path d="${line} L260,70 L0,70 Z" fill="${['#2f8f83','#b8914e','#b45f54'][layer]}" opacity="${0.34 - layer*0.06}"/>`;
    }).join('');
    container.innerHTML = `<svg viewBox="0 0 260 76" style="width:100%;height:auto">
      <line x1="0" y1="70" x2="260" y2="70" stroke="var(--line)"/>${layers}</svg>
      <div class="legend"><span>08시</span><span>13시</span><span>19시</span></div>`;
  }

  // 방향 오빗 링: 회전하는 세그먼트 링
  function orbit(container, scores) {
    if (!container) return;
    const entries = Object.entries(scores || {});
    if (!entries.length) { container.innerHTML = '<p class="hint">분석 후 표시됩니다.</p>'; return; }
    const cx = 80, cy = 80;
    const segs = entries.map(([name, v], i) => {
      const a0 = i * 45 + 2, a1 = a0 + 41;
      const r0 = 36, r1 = r0 + Math.max(4, v / 90 * 32);
      const p = (r,a)=>[cx+r*Math.cos(a*Math.PI/180), cy+r*Math.sin(a*Math.PI/180)];
      const [x0,y0]=p(r0,a0), [x1,y1]=p(r1,a0), [x2,y2]=p(r1,a1), [x3,y3]=p(r0,a1);
      return `<path d="M${x0.toFixed(1)},${y0.toFixed(1)} L${x1.toFixed(1)},${y1.toFixed(1)} A${r1},${r1} 0 0 1 ${x2.toFixed(1)},${y2.toFixed(1)} L${x3.toFixed(1)},${y3.toFixed(1)} Z"
        fill="${SECTOR_COLORS[i%8]}" opacity=".78"><title>${esc(name)} ${v}점</title></path>`;
    }).join('');
    container.innerHTML = `<svg viewBox="0 0 160 160" style="width:100%;max-width:160px;display:block;margin:auto">
      <circle cx="${cx}" cy="${cy}" r="30" fill="none" stroke="var(--line)" stroke-dasharray="2 5"/>
      <g style="transform-origin:80px 80px;animation:spin 26s linear infinite">${segs}</g>
      <circle cx="${cx}" cy="${cy}" r="4" fill="var(--gold)"/>
      <text x="${cx}" y="${cy-38}" text-anchor="middle" font-size="8" fill="var(--muted)">N</text>
      </svg><style>@keyframes spin{to{transform:rotate(360deg)}}</style>`;
  }

  /* 실제 데이터 기반 추가 시각화 */

  // 가격대별 장소 분포
  function priceDistribution(container, places) {
    if (!container) return;
    const buckets = [
      { label:'무료', min:0, max:0, color:'#2f8f83' },
      { label:'~5천원', min:1, max:5000, color:'#6f9b6a' },
      { label:'~2만원', min:5001, max:20000, color:'#b8914e' },
      { label:'2만원+', min:20001, max:Infinity, color:'#b45f54' }
    ];
    const counts = buckets.map(b => (places || []).filter(p => {
      const v = Number(p.fee_krw || 0); return v >= b.min && v <= b.max;
    }).length);
    const max = Math.max(...counts, 1);
    container.innerHTML = buckets.map((b, i) => `<div class="bar-row">
      <span>${b.label}</span><div class="bar-track"><div class="bar-fill" style="width:${counts[i]/max*100}%;--bar-color:${b.color}"></div></div>
      <span>${counts[i]}곳</span></div>`).join('');
  }

  // 평점 상위 장소
  function ratingRanking(container, places) {
    if (!container) return;
    const top = (places || []).slice().sort((a,b) => Number(b.rating||0) - Number(a.rating||0)).slice(0,8);
    container.innerHTML = top.map(p => `<div class="bar-row">
      <span>${esc(p.name.length > 8 ? p.name.slice(0,8)+'…' : p.name)}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${(Number(p.rating)||0)*20}%;--bar-color:${COLORS[p.category]||'#b8914e'}"></div></div>
      <span>★${p.rating}</span></div>`).join('') || '<p class="hint">데이터 없음</p>';
  }

  // 시간대별 평균 혼잡 곡선
  function congestionCurve(container, places) {
    if (!container) return;
    const hours = Array.from({length:15}, (_,i) => i+8);
    const values = hours.map(h => {
      const vals = (places || []).map(p => Number((p.crowd_by_hour||{})[String(h)] || 0)).filter(Boolean);
      return vals.length ? Math.round(vals.reduce((a,b)=>a+b,0)/vals.length) : 0;
    });
    const max = Math.max(...values, 1);
    const pts = values.map((v,i) => [i*260/(hours.length-1), 70 - v/max*58]);
    const line = pts.map((p,i)=>`${i?'L':'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    container.innerHTML = `<svg viewBox="0 0 260 76" style="width:100%;height:auto">
      <line x1="0" y1="70" x2="260" y2="70" stroke="var(--line)"/>
      <path d="${line} L260,70 L0,70 Z" fill="#b45f54" opacity=".16"/>
      <path d="${line}" fill="none" stroke="#b45f54" stroke-width="2"/>
      ${pts.map((p,i)=>`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2" fill="#b8914e"><title>${hours[i]}시 ${values[i]}%</title></circle>`).join('')}
      </svg><div class="legend"><span>08시</span><span>14시</span><span>22시</span><span>최고 ${max}%</span></div>`;
  }

  // 경로 구간별 이동/활동 시간 스택
  function segmentTimeStack(container, route) {
    if (!container) return;
    const rows = ((route && route.schedule) || {}).timeline || [];
    if (!rows.length) { container.innerHTML = '<p class="hint">경로 없음</p>'; return; }
    container.innerHTML = rows.map((r,i) => {
      const travel = (route.nodes[i] && route.nodes[i].travel_minutes) || 0;
      const act = r.duration_minutes || 60;
      const total = Math.max(1, travel + act);
      return `<div class="bar-row"><span>${esc(r.category)}</span>
        <div class="bar-track" style="display:flex">
          <div style="width:${travel/total*100}%;background:#2f8f83"></div>
          <div style="width:${act/total*100}%;background:#b8914e"></div>
        </div><span>${travel}+${act}분</span></div>`;
    }).join('') + '<div class="legend"><span><i style="background:#2f8f83"></i>이동</span><span><i style="background:#b8914e"></i>활동</span></div>';
  }

  /* 추가 시각화 9종 */

  function arcPath(cx, cy, r0, r1, a0, a1) {
    const p = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return `M${x0.toFixed(1)},${y0.toFixed(1)} A${r1},${r1} 0 ${large} 1 ${x1.toFixed(1)},${y1.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)} A${r0},${r0} 0 ${large} 0 ${x3.toFixed(1)},${y3.toFixed(1)} Z`;
  }

  // 1. 트리맵: 업종 → 장소 면적
  function treemap(container, places) {
    if (!container) return;
    const groups = {};
    (places || []).forEach(p => { (groups[p.category] = groups[p.category] || []).push(p); });
    const entries = Object.entries(groups).sort((a,b) => b[1].length - a[1].length);
    const total = (places || []).length || 1;
    container.innerHTML = `<div class="treemap">${entries.map(([cat, items]) => `
      <div class="tm-group" style="flex:${items.length} 1 0px;border-color:${COLORS[cat]||'#b8914e'}">
        <b>${esc(NAMES_KO[cat]||cat)} ${items.length}</b>
        <div class="tm-items">${items.map(p=>`<span style="background:${COLORS[cat]||'#b8914e'};opacity:.75" title="${esc(p.name)}">${esc(p.name.slice(0,6))}</span>`).join('')}</div>
      </div>`).join('')}</div>`;
  }

  // 2. 선버스트: 업종 내부 링 + 장소 외부 링
  function sunburst(container, places) {
    if (!container) return;
    const groups = {};
    (places || []).forEach(p => { (groups[p.category] = groups[p.category] || []).push(p); });
    const entries = Object.entries(groups); const total = (places || []).length || 1;
    let a = -Math.PI / 2;
    const inner = entries.map(([cat, items]) => {
      const a0 = a, a1 = a + items.length / total * Math.PI * 2; a = a1;
      return `<path d="${arcPath(80,80,30,52,a0+.01,a1-.01)}" fill="${COLORS[cat]||'#b8914e'}" opacity=".85"><title>${esc(cat)} ${items.length}</title></path>`;
    }).join('');
    a = -Math.PI / 2;
    const outer = entries.map(([cat, items]) => {
      const share = items.length / total * Math.PI * 2;
      return items.map(p => { const a0=a, a1=a+share/items.length; a=a1;
        return `<path d="${arcPath(80,80,54,72,a0+.01,a1-.01)}" fill="${COLORS[cat]||'#b8914e'}" opacity=".45"><title>${esc(p.name)}</title></path>`;
      }).join('');
    }).join('');
    container.innerHTML = `<svg viewBox="0 0 160 160" style="width:100%;max-width:180px">${inner}${outer}<text x="80" y="84" text-anchor="middle" font-size="12" fill="var(--ink)">${total}</text></svg>`;
  }

  // 3. 네트워크 그래프: 경로 장소 연결
  function networkGraph(container, route) {
    if (!container) return;
    const nodes = (route && route.nodes) || [];
    if (!nodes.length) { container.innerHTML = '<p class="hint">경로 없음</p>'; return; }
    const pts = nodes.map((n,i)=>{ const a = -Math.PI/2 + i*2*Math.PI/nodes.length;
      return { x:90+58*Math.cos(a), y:90+58*Math.sin(a), name:n.place.name }; });
    const edges = pts.map((p,i)=>{ const q=pts[(i+1)%pts.length]; return `<line x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}" stroke="#2f8f83" stroke-width="2" opacity=".6"/>`; }).join('');
    container.innerHTML = `<svg viewBox="0 0 180 180" style="width:100%;max-width:200px">${edges}${pts.map(p=>`<g><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="7" fill="#b8914e"/><text x="${p.x.toFixed(1)}" y="${(p.y-10).toFixed(1)}" font-size="7" text-anchor="middle" fill="var(--ink)">${esc(p.name.slice(0,6))}</text></g>`).join('')}</svg>`;
  }

  // 4. 패러렐 좌표: TOP 경로 다축 비교
  function parallelCoords(container, routes) {
    if (!container) return;
    const rs=(routes||[]).slice(0,3); if(!rs.length){container.innerHTML='<p class="hint">경로 없음</p>';return;}
    const axes=[['관심','score'],['시간','total_travel_minutes'],['비용','estimated_cost_krw'],['품질','data_confidence'],['혼잡','crowd']];
    const xs=axes.map((_,i)=>20+i*55);
    const val=(r,k)=> k==='crowd' ? 50 : k==='total_travel_minutes' ? Math.max(0,100-r[k]/6) : k==='estimated_cost_krw' ? Math.max(0,100-r[k]/500) : k==='data_confidence' ? (r[k]||0)*100 : (r[k]||0);
    container.innerHTML=`<svg viewBox="0 0 260 130" style="width:100%">
      ${axes.map((a,i)=>`<line x1="${xs[i]}" y1="10" x2="${xs[i]}" y2="110" stroke="var(--line)"/><text x="${xs[i]}" y="125" font-size="8" text-anchor="middle" fill="var(--muted)">${a[0]}</text>`).join('')}
      ${rs.map((r,i)=>`<polyline points="${axes.map((a,j)=>`${xs[j]},${(110-val(r,a[1])).toFixed(1)}`).join(' ')}" fill="none" stroke="${['#b8914e','#2f8f83','#b45f54'][i]}" stroke-width="2"/>`).join('')}</svg>`;
  }

  // 5. 워터폴: 시간/비용 분해
  function waterfall(container, route) {
    if (!container) return;
    const tl=((route&&route.schedule)||{}).timeline||[];
    const travel=(route&&route.nodes||[]).reduce((s,n)=>s+(n.travel_minutes||0),0);
    const act=tl.reduce((s,t)=>s+(t.duration_minutes||0),0);
    const items=[['이동',travel],['활동',act],['총계',travel+act]];
    const max=Math.max(1,travel+act);
    container.innerHTML=items.map(([k,v],i)=>`<div class="bar-row"><span>${k}</span><div class="bar-track"><div class="bar-fill" style="width:${v/max*100}%;--bar-color:${['#2f8f83','#b8914e','#b45f54'][i]}"></div></div><span>${v}분</span></div>`).join('');
  }

  // 6. 캘린더 히트맵
  function calendarHeat(container, weather) {
    if (!container) return;
    const today=new Date(); const cells=[];
    for(let i=0;i<14;i++){ const d=new Date(today); d.setDate(today.getDate()-7+i);
      const v=weather&&weather.rainy ? 45+(hash(String(i))%55) : 10+(hash(String(i))%50);
      cells.push(`<div class="heat-cell" style="--v:${v};--heat-color:${v>60?'#b45f54':v>30?'#b8914e':'#4fe0c4'}" title="${d.getMonth()+1}/${d.getDate()} ${v}%">${d.getDate()}</div>`); }
    container.innerHTML=`<div class="calendar-grid">${cells.join('')}</div>`;
  }

  // 7. 간트 차트
  function gantt(container, route) {
    if (!container) return;
    const tl=((route&&route.schedule)||{}).timeline||[]; if(!tl.length){container.innerHTML='<p class="hint">일정 없음</p>';return;}
    const mins=v=>{const p=String(v||'09:00').split(':');return +p[0]*60+(+p[1]||0);};
    const lo=Math.min(...tl.map(t=>mins(t.estimated_start))), hi=Math.max(...tl.map(t=>mins(t.estimated_end)));
    const span=Math.max(1,hi-lo);
    container.innerHTML=tl.map(t=>`<div class="gantt-row"><span>${esc(t.category)}</span><div class="gantt-track"><i style="left:${(mins(t.estimated_start)-lo)/span*100}%;width:${(mins(t.estimated_end)-mins(t.estimated_start))/span*100}%;background:${COLORS[t.category]||'#b8914e'}"></i></div><span>${esc(t.estimated_start)}</span></div>`).join('');
  }

  // 8. 박스플롯(가격 분포)
  function boxplot(container, places) {
    if (!container) return;
    const vals=(places||[]).map(p=>Number(p.fee_krw||0)).sort((a,b)=>a-b);
    if(!vals.length){container.innerHTML='<p class="hint">데이터 없음</p>';return;}
    const q=f=>vals[Math.floor((vals.length-1)*f)];
    const min=q(0), q1=q(.25), med=q(.5), q3=q(.75), max=q(1), rng=Math.max(1,max-min);
    const pos=v=>(v-min)/rng*100;
    container.innerHTML=`<div class="boxplot"><div class="box-line" style="left:${pos(min)}%;right:${100-pos(max)}%"></div>
      <div class="box-body" style="left:${pos(q1)}%;width:${pos(q3)-pos(q1)}%"></div>
      <div class="box-med" style="left:${pos(med)}%"></div></div>
      <div class="legend"><span>min ${min}</span><span>Q1 ${q1}</span><span>중앙 ${med}</span><span>Q3 ${q3}</span><span>max ${max}</span></div>`;
  }

  // 9. 슬로프그래프(경로 점수→비용)
  function slopegraph(container, routes) {
    if (!container) return;
    const rs=(routes||[]).slice(0,3); if(!rs.length){container.innerHTML='<p class="hint">경로 없음</p>';return;}
    const maxCost=Math.max(...rs.map(r=>r.estimated_cost_krw||0),1);
    container.innerHTML=`<svg viewBox="0 0 260 130" style="width:100%">
      <text x="30" y="14" font-size="8" fill="var(--muted)">점수</text><text x="210" y="14" font-size="8" fill="var(--muted)">비용</text>
      ${rs.map((r,i)=>{const y1=25+i*35, y2=25+(1-(r.estimated_cost_krw||0)/maxCost)*80; const c=['#b8914e','#2f8f83','#b45f54'][i];
        return `<line x1="40" y1="${y1}" x2="215" y2="${y2.toFixed(1)}" stroke="${c}" stroke-width="2"/><circle cx="40" cy="${y1}" r="4" fill="${c}"/><circle cx="215" cy="${y2.toFixed(1)}" r="4" fill="${c}"/>
        <text x="8" y="${y1+3}" font-size="8" fill="${c}">${i+1}위 ${r.score}</text><text x="222" y="${y2+3}" font-size="8" fill="${c}">${r.estimated_cost_krw||0}원</text>`;}).join('')}</svg>`;
  }

  /* 고급 시각화 3종 추가 */

  // 산키 흐름도: 장소 간 이동을 곡선 폭으로 표현
  function sankeyFlow(container, route) {
    if (!container) return;
    const nodes = ((route && route.nodes) || []).map(n => n.place);
    if (nodes.length < 2) { container.innerHTML = '<p class="hint">경로 없음</p>'; return; }
    const w = 260, h = 130, colors = COLORS || {};
    const lanes = nodes.map((p, i) => ({ x: 18 + i * (w - 36) / (nodes.length - 1),
      y: 40 + (i % 2) * 42, name: p.name }));
    const paths = lanes.slice(0, -1).map((a, i) => {
      const b = lanes[i + 1], mx = (a.x + b.x) / 2;
      const weight = Math.max(2, Math.min(9, (route.nodes[i].distance_km || 1) * 2));
      return `<path d="M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}"
        fill="none" stroke="${COLORS[nodes[i].category] || '#b8914e'}" stroke-width="${weight}"
        stroke-opacity=".55" stroke-linecap="round"><title>${esc(a.name)} → ${esc(b.name)} · ${route.nodes[i].distance_km}km</title></path>`;
    }).join('');
    container.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="width:100%">${paths}
      ${lanes.map((l, i) => `<g><circle cx="${l.x}" cy="${l.y}" r="7" fill="#fff" stroke="${COLORS[nodes[i].category] || '#b8914e'}" stroke-width="2"/>
        <text x="${l.x}" y="${l.y + 3}" text-anchor="middle" font-size="7" font-weight="700" fill="var(--ink)">${i + 1}</text>
        <title>${esc(l.name)}</title></g>`).join('')}</svg>`;
  }

  // 원형 타임라인: 하루 일정을 시계 원형으로 배치
  function radialTimeline(container, route) {
    if (!container) return;
    const tl = (((route && route.schedule) || {}).timeline) || [];
    if (!tl.length) { container.innerHTML = '<p class="hint">일정 없음</p>'; return; }
    const cx = 110, cy = 110, R = 82;
    const arcs = tl.map((t, i) => {
      const a0 = i * 2 * Math.PI / tl.length - Math.PI / 2 + 0.04;
      const a1 = (i + 1) * 2 * Math.PI / tl.length - Math.PI / 2 - 0.04;
      return `<path d="${arcPath(cx, cy, 54, R, a0, a1)}" fill="${SECTOR_COLORS[i % 8]}" opacity=".8">
        <title>${esc(t.category)} · ${esc(t.estimated_start)}~${esc(t.estimated_end)}</title></path>`;
    }).join('');
    const labels = tl.map((t, i) => {
      const a = (i + 0.5) * 2 * Math.PI / tl.length - Math.PI / 2;
      return `<text x="${(cx + 68 * Math.cos(a)).toFixed(1)}" y="${(cy + 68 * Math.sin(a)).toFixed(1)}"
        text-anchor="middle" font-size="7" fill="#fff" font-weight="700">${esc(t.estimated_start)}</text>`;
    }).join('');
    container.innerHTML = `<svg viewBox="0 0 220 220" style="width:100%;max-width:220px">${arcs}${labels}
      <circle cx="${cx}" cy="${cy}" r="46" fill="var(--solid)" stroke="var(--line)"/>
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="11" font-weight="800" fill="var(--gold)">${tl.length}</text>
      <text x="${cx}" y="${cy + 12}" text-anchor="middle" font-size="7" fill="var(--muted)">활동</text></svg>`;
  }

  // 스트림 프로필: 시간대별 업종 혼잡 흐름
  function streamProfile(container, places) {
    if (!container) return;
    const cats = [...new Set((places || []).map(p => p.category))].slice(0, 5);
    if (!cats.length) { container.innerHTML = '<p class="hint">데이터 없음</p>'; return; }
    const hours = Array.from({ length: 15 }, (_, i) => i + 8);
    const w = 260, h = 130, band = h / cats.length;
    const rows = cats.map((cat, ci) => {
      const pts = hours.map((hr, i) => {
        const list = places.filter(p => p.category === cat && p.crowd_by_hour);
        const avg = list.length ? list.reduce((s, p) => s + (p.crowd_by_hour[hr] || 0), 0) / list.length : 0;
        return `${(i * w / (hours.length - 1)).toFixed(1)},${(ci * band + band / 2 - avg / 100 * band * .8).toFixed(1)}`;
      });
      return `<polyline points="${pts.join(' ')}" fill="none" stroke="${COLORS[cat] || '#b8914e'}"
        stroke-width="2" opacity=".9"><title>${esc(cat)} 시간대 흐름</title></polyline>`;
    }).join('');
    container.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="width:100%">${rows}
      ${cats.map((c, i) => `<text x="2" y="${(i * band + 9).toFixed(1)}" font-size="7" fill="${COLORS[c] || '#b8914e'}">${esc(NAMES_KO[c] || c)}</text>`).join('')}</svg>`;
  }

  global.SeoulCharts = { COLORS, SECTOR_COLORS, NAMES_KO, kpis, donut, bars, heat, routeProfile, timelineRibbon, rose, gauge, routeRadar, flowRibbon, horizon, orbit, priceDistribution, ratingRanking, congestionCurve, segmentTimeStack, treemap, sunburst, networkGraph, parallelCoords, waterfall, calendarHeat, gantt, boxplot, slopegraph, sankeyFlow, radialTimeline, streamProfile };
})(window);
