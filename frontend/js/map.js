/* 카카오맵과 출발지 좌표 처리. */
(function (global) {
  'use strict';

  const directionNames = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const directionKeys = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
  const directionColors = ['#7158d9', '#c14ec2', '#d97421', '#ad8205', '#43973f', '#00886f', '#097ac9', '#5a64ae'];
  const radiusColor = '#E53935';
  const radians = Math.PI / 180;
  const earthRadiusKm = 6371;

  function destination(center, km, bearing) {
    const angle = km / earthRadiusKm;
    const heading = bearing * radians;
    const lat = center.latitude * radians;
    const lng = center.longitude * radians;
    const nextLat = Math.asin(Math.sin(lat) * Math.cos(angle)
      + Math.cos(lat) * Math.sin(angle) * Math.cos(heading));
    const nextLng = lng + Math.atan2(Math.sin(heading) * Math.sin(angle) * Math.cos(lat),
      Math.cos(angle) - Math.sin(lat) * Math.sin(nextLat));
    return {latitude: nextLat / radians, longitude: ((nextLng / radians + 540) % 360) - 180};
  }

  function loadSdk(key) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(() => reject(new Error('카카오맵 로딩 시간이 초과되었습니다.')), 8000);
      const finish = (callback, value) => { clearTimeout(timer); callback(value); };
      script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&autoload=false`;
      script.onerror = () => finish(reject, new Error('카카오맵 SDK를 불러올 수 없습니다.'));
      script.onload = () => {
        if (!global.kakao?.maps?.load) {
          finish(reject, new Error('카카오맵 키와 웹 도메인 설정을 확인해 주세요.'));
          return;
        }
        global.kakao.maps.load(() => finish(resolve, global.kakao.maps));
      };
      document.head.append(script);
    });
  }

  async function createMap(container, key, start, onPick) {
    const api = await loadSdk(key);
    const latLng = (p) => new api.LatLng(p.latitude ?? p.lat, p.longitude ?? p.lng);
    container.hidden = false;
    const map = new api.Map(container, {center:latLng(start), level:7});
    let overlays = [];
    api.event.addListener(map, 'click', (event) => onPick(event.latLng.getLat(), event.latLng.getLng()));
    const add = (overlay) => { overlay.setMap(map); overlays.push(overlay); return overlay; };
    function label(text, coordinates, className) {
      const content = document.createElement('span');
      content.className = `map-label ${className}`;
      content.textContent = text;
      add(new api.CustomOverlay({position:latLng(coordinates), content, zIndex:4}));
    }

    return {
      render(data, fit) {
        overlays.forEach((overlay) => overlay.setMap(null));
        overlays = [];
        const {center, start, places, stops, segments, scores, radius_km:radius} = data;
        if (!center) return;
        const bounds = new api.LatLngBounds();
        directionNames.forEach((name, index) => {
          const bearing = index * 45;
          const arc = Array.from({length:13}, (_, step) => destination(center, radius, bearing - 22.5 + step * 3.75));
          const path = [center, ...arc].map(latLng);
          path.forEach((point) => bounds.extend(point));
          add(new api.Polygon({
            path, strokeWeight:1, strokeColor:directionColors[index], strokeOpacity:0.5,
            fillColor:directionColors[index], fillOpacity:0.08 + (scores[directionKeys[index]] || 0) * 0.003
          }));
          label(name, destination(center, radius * 0.86, bearing), 'map-direction');
        });
        add(new api.Circle({center:latLng(center), radius:radius * 1000, strokeColor:radiusColor,
          strokeWeight:3, strokeOpacity:1, fillOpacity:0}));

        const stopIds = new Set(stops.map((place) => place.id));
        places.filter((place) => !stopIds.has(place.id)).forEach((place) => {
          const marker = add(new api.Marker({position:latLng(place), title:place.name, clickable:true}));
          api.event.addListener(marker, 'click', () => data.onSelect(place));
          if (place.id === data.selectedId) label(place.name, place, 'map-selected map-direction');
        });
        const points = [start, ...stops];
        points.forEach((point, index) => {
          const position = latLng(point);
          bounds.extend(position);
          const previous = index && latLng(points[index - 1]);
          if (previous && previous.getLat() === position.getLat() && previous.getLng() === position.getLng()) return;
          const title = index === 0 ? `출발 · ${start.name || '선택 위치'}`
            : `${index} · ${point.name}`;
          label(title, point, point.id === data.selectedId ? 'map-selected' : 'map-stop');
          if (!index) return;
          const segment = segments[index - 1];
          const paths = segment?.paths?.map((path) => path.map(([latitude, longitude]) => latLng({latitude, longitude})))
            || [[latLng(points[index - 1]), latLng(point)]];
          paths.forEach((path) => {
            path.forEach((coordinate) => bounds.extend(coordinate));
            add(new api.Polyline({path, strokeWeight:4, strokeColor:segment ? '#135bd8' : '#5543a5',
              strokeOpacity:0.95, strokeStyle:segment ? 'solid' : 'shortdash'}));
          });
        });
        if (center.latitude !== start.latitude || center.longitude !== start.longitude) {
          label(`검색 기준 · ${center.name || '선택 위치'}`, center, 'map-stop');
        }
        if (fit) map.setBounds(bounds, 34, 24, 40, 24);
      }
    };
  }

  function useCurrentLocation(onSuccess, onError) {
    if (!navigator.geolocation) {
      onError('이 브라우저는 위치 기능을 지원하지 않습니다.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => onSuccess(pos.coords.latitude, pos.coords.longitude),
      () => onError('위치 권한이 거부되었습니다. 직접 좌표를 입력해 주세요.'),
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  // 화면 좌표를 출발지 위경도로 바꾸는 단순 역투영 (데모용)
  function screenToLatLng(clickX, clickY, radiusPixels, startLat, startLng, radiusKm) {
    const dx = (clickX - 300) / radiusPixels;
    const dy = (300 - clickY) / radiusPixels;
    return {
      latitude: startLat + dy * radiusKm / 111,
      longitude: startLng + dx * radiusKm / (111 * Math.cos(startLat * Math.PI / 180))
    };
  }

  global.SeoulMapHelper = { createMap, useCurrentLocation, screenToLatLng, directionNames, directionKeys };
})(window);
