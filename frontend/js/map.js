/* 위치 도우미: GPS(브라우저 Geolocation) + 권한 거부 시 IP 기반 폴백 */
(function (global) {
  'use strict';

  function ipFallback() {
    // 외부 키 없이 사용하는 IP 기반 추정 (정확도 낮음). 429 대비 이중 폴백.
    return fetch('https://ipwho.is/')
      .then((r) => { if (!r.ok) throw new Error('IP 위치 조회 실패'); return r.json(); })
      .then((d) => {
        if (d.success === false) throw new Error(d.message || 'IP 위치 조회 실패');
        return { latitude: Number(d.latitude), longitude: Number(d.longitude),
                 accuracy: 5000, source: 'ip', city: d.city || '' };
      })
      .catch(() => fetch('https://ipapi.co/json/')
        .then((r) => { if (!r.ok) throw new Error('IP 위치 조회 실패(요청 제한)'); return r.json(); })
        .then((d) => ({ latitude: Number(d.latitude), longitude: Number(d.longitude),
                        accuracy: 5000, source: 'ip', city: d.city || '' })));
  }

  function getCurrentPosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) { reject(new Error('이 브라우저는 위치 기능을 지원하지 않습니다.')); return; }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
          source: 'gps', city: ''
        }),
        (err) => reject(new Error(err.code === 1 ? '위치 권한이 거부되었습니다.' : 'GPS 신호를 받지 못했습니다.')),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
      );
    });
  }

  function useCurrentLocation(onSuccess, onError, onStatus) {
    if (onStatus) onStatus('GPS 위치 확인 중…', 'wait');
    getCurrentPosition()
      .then((pos) => { if (onStatus) onStatus('GPS 위치 확인 완료', 'ok'); onSuccess(pos); })
      .catch((gpsError) => {
        if (onStatus) onStatus(gpsError.message + ' · IP 위치로 대체 중…', 'warn');
        ipFallback()
          .then((pos) => { if (onStatus) onStatus('IP 기반 추정 위치 (정확도 낮음)', 'warn'); onSuccess(pos); })
          .catch(() => { if (onStatus) onStatus('위치를 확인할 수 없습니다.', 'warn'); onError(gpsError.message); });
      });
  }

  function watchPosition(onUpdate, onError) {
    if (!navigator.geolocation) { onError('이 브라우저는 위치 기능을 지원하지 않습니다.'); return null; }
    return navigator.geolocation.watchPosition(
      (pos) => onUpdate({
        latitude: pos.coords.latitude, longitude: pos.coords.longitude,
        accuracy: Math.round(pos.coords.accuracy), source: 'gps', city: ''
      }),
      (err) => onError(err.message),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
    );
  }

  function stopWatch(id) {
    if (id != null && navigator.geolocation) navigator.geolocation.clearWatch(id);
  }

  function screenToLatLng(clickX, clickY, svgWidth, startLat, startLng, radiusKm) {
    const cx = svgWidth / 2, cy = svgWidth / 2;
    const dx = (clickX - cx) / (svgWidth * 0.4);
    const dy = (cy - clickY) / (svgWidth * 0.4);
    return {
      latitude: startLat - dy * radiusKm / 111,
      longitude: startLng + dx * radiusKm / (111 * Math.cos(startLat * Math.PI / 180)),
      source: 'map', city: ''
    };
  }

  /* 카카오맵 JS SDK 연동 (키가 있을 때만 사용, 없으면 SVG 지도 폴백) */
  let kakaoMap = null;
  let kakaoOverlays = [];

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const old = document.querySelector(`script[src="${src}"]`);
      if (old && window.kakao) { resolve(); return; }
      if (old) old.remove(); // 이전 실패 응답이 남아 있으면 제거
      const s = document.createElement('script');
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function useKakaoMap(container, key, center, data, onFallback) {
    if (!key || !container) return false;
    const lat = Number(center.latitude) || 37.5665;
    const lng = Number(center.longitude) || 126.9780;
    // 이미 SDK가 로드됐으면 스크립트를 다시 넣지 않는다(중복 로드 시 429/오버레이 누락).
    const sdkReady = !!(window.kakao && window.kakao.maps);
    const sdk = sdkReady
      ? Promise.resolve()
      : loadScript(`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&autoload=false&_=${Date.now()}`);
    sdk.then(() => {
        if (!window.kakao || !window.kakao.maps) throw new Error('카카오맵 SDK 로드 실패');
        const draw = () => {
        const km = window.kakao.maps;
        const pos = new km.LatLng(lat, lng);
        // 항상 새 자식 컨테이너에 지도를 생성해 재전환 시 DOM 충돌을 피한다.
        container.innerHTML = '<div class="kakao-map" style="width:100%;height:100%"></div>';
        const mapEl = container.firstElementChild;
        kakaoMap = new km.Map(mapEl, { center: pos, level: 3 });
        kakaoOverlays.forEach(o => o.setMap(null));
        kakaoOverlays = [];
        // 검색 반경 원
        const circle = new km.Circle({ center: pos, radius: (Number(data.radius_km) || 5) * 1000,
          strokeColor:'#b8914e', strokeOpacity:.5, fillColor:'#b8914e', fillOpacity:.08 });
        circle.setMap(kakaoMap); kakaoOverlays.push(circle);
        // 장소 마커
        (data.places || []).forEach(p => {
          const marker = new km.Marker({ position: new km.LatLng(p.lat, p.lng) });
          marker.setMap(kakaoMap); kakaoOverlays.push(marker);
        });
        // 모든 경유지에 일정표의 planned 시간을 오버레이로 표시한다.
        const timeline = data.scheduleTimeline || [];
        const routeNodes = (data.route && data.route.nodes) || [];
        timeline.forEach((t, i) => {
          const node = routeNodes[i];
          const clock = t.estimated_start || t.planned_start;
          if (!node || !clock) return;
          const el = document.createElement('div');
          el.className = 'kakao-time-label';
          el.textContent = clock;
          const overlay = new km.CustomOverlay({
            position: new km.LatLng(node.place.lat, node.place.lng),
            content: el, yAnchor: 1.5 });
          overlay.setMap(kakaoMap); kakaoOverlays.push(overlay);
        });
        // 실제 경로 API 좌표가 있으면 도로를 따라 폴리라인을 그린다.
        const segments = data.pathSegments || [];
        if (segments.length) {
          const modeColors = { walking: '#2f8f83', bus: '#b8914e', subway: '#5479b0' };
          segments.forEach((seg) => {
            const path = (seg.path || []).map(c => new km.LatLng(c[0], c[1]));
            if (path.length < 2) return;
            const mode = seg.mode || 'walking';
            const crowd = Number(seg.crowd);
            const line = new km.Polyline({
              path, strokeColor: modeColors[mode] || '#2f8f83',
              strokeOpacity: seg.verified ? .95 : .6,
              strokeStyle: seg.verified ? 'solid' : 'dash',
              strokeWeight: !Number.isFinite(crowd) ? (seg.verified ? 5 : 3)
                : (crowd >= 70 ? 8 : crowd >= 40 ? 6 : 4) });
            line.setMap(kakaoMap); kakaoOverlays.push(line);
            if (Number.isFinite(crowd)) {
              const mid = path[Math.floor(path.length / 2)];
              const el = document.createElement('div');
              el.className = 'kakao-crowd-label';
              el.textContent = `혼잡 ${crowd}%`;
              const ov = new km.CustomOverlay({ position: mid, content: el, yAnchor: 1.4 });
              ov.setMap(kakaoMap); kakaoOverlays.push(ov);
            }
          });
        } else {
          // 좌표가 없으면 기존 직선 추정 경로(TOP3 색상)를 표시한다.
          const colors = ['#b8914e','#2f8f83','#b45f54'];
          (data.routes || []).forEach((r, i) => {
            const path = (r.nodes || []).map(n => new km.LatLng(n.place.lat, n.place.lng));
            if (path.length < 2) return;
            const line = new km.Polyline({ path, strokeColor: colors[i % 3], strokeOpacity:.9, strokeWeight:4 });
            line.setMap(kakaoMap); kakaoOverlays.push(line);
          });
        }
      };
        // 이미 SDK가 초기화됐으면 load() 대신 바로 그린다.
        if (window.kakao.maps.Map) draw();
        else window.kakao.maps.load(draw);
      })
      .catch((err) => { if (onFallback) onFallback('카카오맵 로드 실패 → SVG 지도로 전환합니다. [' + ((err && err.message) || err) + ']'); });
    return true;
  }

  global.SeoulMapHelper = { useCurrentLocation, watchPosition, stopWatch, screenToLatLng, ipFallback, useKakaoMap };
})(window);
