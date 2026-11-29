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
  let kakaoSimMarker = null, kakaoSimLabel = null;
  let kakaoPlaceMarkers = [];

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
        // 지도를 드래그/줌하면 캐릭터 위치도 다시 계산한다.
        if (km.event && km.event.addListener) {
          ['center_changed', 'zoom_changed', 'dragend'].forEach(evt => {
            km.event.addListener(kakaoMap, evt, () => {
              if (global.SeoulMapHelper.onMapMove) global.SeoulMapHelper.onMapMove();
            });
          });
        }
        kakaoOverlays.forEach(o => o.setMap(null));
        kakaoOverlays = [];
        clearSimMarker();
        // 검색 반경 원
        const circle = new km.Circle({ center: pos, radius: (Number(data.radius_km) || 5) * 1000,
          strokeColor:'#b8914e', strokeOpacity:.5, fillColor:'#b8914e', fillOpacity:.08 });
        circle.setMap(kakaoMap); kakaoOverlays.push(circle);
        // 실시간 내 위치 마커(GPS 정확도 원 포함)
        const gps = data.gps || {};
        if (gps.latitude != null && gps.longitude != null) {
          const mePos = new km.LatLng(gps.latitude, gps.longitude);
          if (gps.accuracy) {
            const acc = new km.Circle({ center: mePos, radius: gps.accuracy,
              strokeColor: '#4a6fa5', strokeOpacity: .45,
              fillColor: '#4a6fa5', fillOpacity: .12 });
            acc.setMap(kakaoMap); kakaoOverlays.push(acc);
          }
          const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">'
            + '<circle cx="14" cy="14" r="12" fill="#4a6fa5" fill-opacity=".22"/>'
            + '<circle cx="14" cy="14" r="7" fill="#2f8f83" stroke="#fff" stroke-width="2.5"/></svg>';
          const image = new km.MarkerImage('data:image/svg+xml;charset=utf-8,'
            + encodeURIComponent(svg), new km.Size(28, 28), { offset: new km.Point(14, 14) });
          const me = new km.Marker({ position: mePos, image, title: '내 위치 · 드래그하여 이동', draggable: true });
          if (km.event && km.event.addListener) km.event.addListener(me, 'dragend', () => {
            const p = me.getPosition();
            if (global.SeoulMapHelper.onMovePosition)
              global.SeoulMapHelper.onMovePosition(p.lat(), p.lng());
          });
          me.setMap(kakaoMap); kakaoOverlays.push(me);
          const openMe = (ev) => {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            if (global.SeoulMapHelper.onMeClick) global.SeoulMapHelper.onMeClick();
          };
          if (km.event && km.event.addListener) km.event.addListener(me, 'click', openMe);
          setTimeout(() => {
            const icons = Array.from(mapEl.querySelectorAll('img'))
              .filter(i => i.src.indexOf('data:image/svg') >= 0 && i.width === 28);
            icons.forEach(img => { if (!img.dataset.meBound) {
              img.dataset.meBound = '1'; img.style.cursor = 'pointer';
              img.addEventListener('click', openMe);
            }});
          }, 350);
        }
        // 장소 마커
        kakaoPlaceMarkers = [];
        (data.places || []).forEach(p => {
          const marker = new km.Marker({ position: new km.LatLng(p.lat, p.lng) });
          marker.setMap(kakaoMap); kakaoOverlays.push(marker);
          const open = (ev) => {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            if (global.SeoulMapHelper.onPlaceClick) global.SeoulMapHelper.onPlaceClick(p);
          };
          if (km.event && km.event.addListener) km.event.addListener(marker, 'click', open);
          // 카카오 이벤트가 DOM 클릭으로 전달되지 않는 경우가 있어 노드에도 직접 붙인다.
          kakaoPlaceMarkers.push({ marker, place: p });
        });
        // 카카오 Marker는 DOM 노드를 노출하지 않으므로, 생성된 마커 이미지에
        // 순서대로 장소를 매칭해 직접 클릭 이벤트를 붙인다.
        const bindMarkerNodes = () => {
          const imgs = Array.from(mapEl.querySelectorAll('img'))
            .filter(i => i.src.indexOf('marker.png') >= 0);
          imgs.forEach((img, i) => {
            const p = (data.places || [])[i];
            if (!p || img.dataset.placeBound) return;
            img.dataset.placeBound = '1';
            img.style.cursor = 'pointer';
            img.addEventListener('click', (ev) => {
              if (ev && ev.stopPropagation) ev.stopPropagation();
              if (global.SeoulMapHelper.onPlaceClick) global.SeoulMapHelper.onPlaceClick(p);
            });
            // 카카오 기본 라벨 대신 클릭 가능한 앱 라벨을 마커 노드에 붙인다.
            const holder = img.parentElement;
            if (holder && !holder.querySelector('.kakao-place-label')) {
              const lab = document.createElement('button');
              lab.type = 'button'; lab.className = 'kakao-place-label';
              lab.textContent = p.name; lab.dataset.place = p.id;
              lab.addEventListener('click', (ev) => {
                if (ev && ev.stopPropagation) ev.stopPropagation();
                if (global.SeoulMapHelper.onPlaceLabelClick)
                  global.SeoulMapHelper.onPlaceLabelClick(p);
              });
              holder.appendChild(lab);
            }
          });
        };
        setTimeout(bindMarkerNodes, 300);
        if (km.event && km.event.addListener) km.event.addListener(kakaoMap, 'idle', bindMarkerNodes);
        // 지도(기본 라벨 포함) 클릭 시 좌표를 앱으로 전달해 가장 가까운 장소 상세를 연다.
        if (km.event && km.event.addListener) km.event.addListener(kakaoMap, 'click', (mouseEvent) => {
          const ll = mouseEvent && mouseEvent.getLatLng && mouseEvent.getLatLng();
          if (!ll || !global.SeoulMapHelper.onMapClick) return;
          global.SeoulMapHelper.onMapClick(ll.getLat ? ll.getLat() : ll.lat(),
                                          ll.getLng ? ll.getLng() : ll.lng());
        });
        // 행사 마커 (빨간 별) — 클릭 시 상세 팝업
        (data.events || []).forEach(ev => {
          const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26">'
            + '<circle cx="13" cy="13" r="11" fill="#f0665a" stroke="#fff" stroke-width="2.5"/>'
            + '<text x="13" y="17" text-anchor="middle" font-size="12" fill="#fff">★</text></svg>';
          const image = new km.MarkerImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg),
            new km.Size(26, 26), { offset: new km.Point(13, 13) });
          const marker = new km.Marker({ position: new km.LatLng(ev.lat, ev.lng), image, title: ev.name });
          marker.setMap(kakaoMap); kakaoOverlays.push(marker);
          const open = (e) => {
            if (e && e.stopPropagation) e.stopPropagation();
            if (global.SeoulMapHelper.onEventClick) global.SeoulMapHelper.onEventClick(ev);
          };
          if (km.event && km.event.addListener) km.event.addListener(marker, 'click', open);
          setTimeout(() => {
            const icons = Array.from(mapEl.querySelectorAll('img'))
              .filter(i => i.src.indexOf('data:image/svg') >= 0 && i.width === 26);
            const idx = (data.events || []).indexOf(ev);
            const img = icons[idx];
            if (img && !img.dataset.eventBound) {
              img.dataset.eventBound = '1'; img.style.cursor = 'pointer';
              img.addEventListener('click', open);
            }
          }, 350);
        });
        // 시간/혼잡도는 앱의 정보 스트립에서 표시한다(카카오 CustomOverlay는
        // 지도 생성 직후 반영되지 않아 경로 색상만 여기서 처리한다).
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
        // 검색 반경 전체가 보이도록 축척을 맞춘 뒤 오버레이를 갱신한다.
        if (global.SeoulMapHelper.fitRadius) global.SeoulMapHelper.fitRadius(data.radius_km);
        if (global.SeoulMapHelper.onMapMove) global.SeoulMapHelper.onMapMove();
      };
        // 이미 SDK가 초기화됐으면 load() 대신 바로 그린다.
        if (window.kakao.maps.Map) draw();
        else window.kakao.maps.load(draw);
      })
      .catch((err) => { if (onFallback) onFallback('카카오맵 로드 실패 → SVG 지도로 전환합니다. [' + ((err && err.message) || err) + ']'); });
    return true;
  }

  // 시뮬레이션: 카카오맵 위 이동 마커 + 실시간 텍스트 라벨
  function updateSimMarker(lat, lng, text) {
    if (!kakaoMap || !window.kakao || !window.kakao.maps) return false;
    const km = window.kakao.maps;
    const pos = new km.LatLng(lat, lng);
    if (!kakaoSimMarker) {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30">'
        + '<circle cx="15" cy="15" r="13" fill="#2f8f83" fill-opacity=".25"/>'
        + '<circle cx="15" cy="15" r="8" fill="#b8914e" stroke="#fff" stroke-width="3"/></svg>';
      const image = new km.MarkerImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg),
        new km.Size(30, 30), { offset: new km.Point(15, 15) });
      kakaoSimMarker = new km.Marker({ position: pos, image, title: text, zIndex: 100 });
      kakaoSimMarker.setMap(kakaoMap);
    } else kakaoSimMarker.setPosition(pos);

    if (!kakaoSimLabel) {
      const el = document.createElement('div');
      el.className = 'kakao-sim-label';
      kakaoSimLabel = new km.CustomOverlay({ position: pos, content: el, yAnchor: 1.6, zIndex: 101 });
      kakaoSimLabel.setMap(kakaoMap);
    }
    kakaoSimLabel.setPosition(pos);
    const content = kakaoSimLabel.getContent();
    if (content) { content.className = 'kakao-sim-label'; content.textContent = text; }
    else kakaoSimLabel.setContent(`<div class="kakao-sim-label">${text}</div>`);
    return true;
  }

  function clearSimMarker() {
    if (kakaoSimMarker) { kakaoSimMarker.setMap(null); kakaoSimMarker = null; }
    if (kakaoSimLabel) { kakaoSimLabel.setMap(null); kakaoSimLabel = null; }
  }

  global.SeoulMapHelper = { useCurrentLocation, watchPosition, stopWatch, screenToLatLng, ipFallback, useKakaoMap,
    onPlaceClick: null, onEventClick: null, onMeClick: null, updateSimMarker, clearSimMarker,
    focusPlace: (lat, lng) => { if (kakaoMap) kakaoMap.setCenter(new window.kakao.maps.LatLng(lat, lng)); },
    isKakao: () => !!kakaoMap,
    getMap: () => kakaoMap,
    getCenter: () => {
      if (!kakaoMap || !kakaoMap.getCenter) return null;
      const c = kakaoMap.getCenter();
      return { lat: c.getLat ? c.getLat() : c.lat(), lng: c.getLng ? c.getLng() : c.lng() };
    },
    onMapMove: null,
    fitRadius: (km) => {
      if (!kakaoMap || !window.kakao) return;
      // 반경 전체가 화면에 들어오도록 축척을 맞춘다(5km → level 8 근처).
      const level = Math.max(3, Math.min(14,
        Math.round(5 + Math.log2(Math.max(0.5, Number(km) || 5)) * 1.2)));
      kakaoMap.setLevel(level);
    } };
})(window);
