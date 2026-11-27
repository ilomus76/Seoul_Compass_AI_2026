/* 거리뷰(로드뷰) — 카카오맵 JS SDK Roadview 사용
 * 네이버 로드뷰와 동일한 방식의 360도 거리 panorama를 제공한다.
 */
(function (global) {
  'use strict';
  let rv = null, client = null, current = null;

  function ready() {
    return !!(window.kakao && window.kakao.maps && window.kakao.maps.Roadview);
  }

  function open(container, lat, lng, label, onStatus) {
    current = { lat: Number(lat), lng: Number(lng), label: label || '현재 위치' };
    if (!ready()) {
      if (onStatus) onStatus('카카오맵 SDK가 로드되지 않아 거리뷰를 사용할 수 없습니다.');
      return false;
    }
    if (!client) client = new kakao.maps.RoadviewClient();
    if (!rv) rv = new kakao.maps.Roadview(container);
    const status = (msg) => { if (onStatus) onStatus(msg); };
    status('가장 가까운 파노라마를 찾는 중…');
    client.getNearestPanoId(new kakao.maps.LatLng(current.lat, current.lng), 100, (panoId) => {
      if (panoId == null) { status('이 위치에는 거리뷰 데이터가 없습니다.'); return; }
      rv.setPanoId(panoId, new kakao.maps.LatLng(current.lat, current.lng));
      status(`${current.label} · 거리뷰 연결됨`);
    });
    return true;
  }

  function close() { if (rv) rv.setPanoId(null); }

  global.SeoulRoadview = { open, close, ready, status: () => current };
})(window);
