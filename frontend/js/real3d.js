/* 실사 3D 엔진 어댑터
 * - google : CesiumJS + Google Photorealistic 3D Tiles (API 키 필요)
 * - vworld : CesiumJS + V-World 3D 타일 (공공 API 키 필요)
 * - osm    : 기존 MapLibre/OSM 3D (키 불필요) — 호출측이 처리
 * - splat  : GaussianSplats3D (.splat/.ply 업로드)
 */
(function (global) {
  'use strict';
  const CESIUM_JS = 'https://unpkg.com/cesium@1.124.0/Build/Cesium/Cesium.js';
  const CESIUM_CSS = 'https://unpkg.com/cesium@1.124.0/Build/Cesium/Widgets/widgets.css';
  const SPLAT_MODULE = 'https://unpkg.com/@mkkellogg/gaussian-splats-3d@0.4.7/build/gaussian-splats-3d.module.js';
  let viewer = null, splat = null, active = null;

  function injectScript(src) {
    if (document.querySelector(`script[src="${src}"]`)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script'); s.src = src;
      s.onload = resolve; s.onerror = reject; document.head.appendChild(s);
    });
  }
  function injectCss(href) {
    if (document.querySelector(`link[href="${href}"]`)) return;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href;
    document.head.appendChild(l);
  }

  async function openGoogle(container, key, center) {
    injectCss(CESIUM_CSS);
    await injectScript(CESIUM_JS);
    if (!global.Cesium) throw new Error('CesiumJS 로드 실패');
    if (viewer) viewer.destroy();
    viewer = new Cesium.Viewer(container, {
      globe: false, geocoder: false, baseLayerPicker: false,
      animation: false, timeline: false, homeButton: false,
      sceneModePicker: false, navigationHelpButton: false,
      requestRenderMode: true, showCreditsOnScreen: true
    });
    Cesium.RequestScheduler.requestsByServer['tile.googleapis.com:443'] = 18;
    const tileset = await Cesium.createGooglePhotorealistic3DTileset({
      key, onlyUsingWithGoogleGeocoder: false });
    viewer.scene.primitives.add(tileset);
    viewer.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(
      center.lng || 126.978, center.lat || 37.5665, 700),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-35), roll: 0 } });
    active = 'google';
    return 'Google Photorealistic 3D Tiles 연결됨';
  }

  async function openVWorld(container, key, center) {
    injectCss(CESIUM_CSS);
    await injectScript(CESIUM_JS);
    if (!global.Cesium) throw new Error('CesiumJS 로드 실패');
    if (viewer) viewer.destroy();
    viewer = new Cesium.Viewer(container, {
      globe: false, geocoder: false, baseLayerPicker: false,
      animation: false, timeline: false, showCreditsOnScreen: true });
    const url = `https://api.vworld.kr/req/3dtiles?service=3D&TILESKEY=${encodeURIComponent(key)}`;
    const tileset = await Cesium.Cesium3DTileset.fromUrl(url);
    viewer.scene.primitives.add(tileset);
    viewer.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(
      center.lng || 126.978, center.lat || 37.5665, 700),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-35), roll: 0 } });
    active = 'vworld';
    return 'V-World 3D 타일 연결됨';
  }

  async function openSplat(container, file) {
    if (!file) throw new Error('.splat 또는 .ply 파일을 선택하세요.');
    const url = URL.createObjectURL(file);
    const mod = await import(SPLAT_MODULE);
    const GS = mod.GaussianSplats3D || mod.default;
    if (splat) splat.dispose();
    splat = new GS({ rootElement: container, sceneRevealMode: GS.SceneRevealMode?.Instant });
    await splat.addSplatScene(url);
    active = 'splat';
    return `${file.name} 3D 스캔 로드됨`;
  }

  function close() {
    if (viewer) { viewer.destroy(); viewer = null; }
    if (splat) { splat.dispose(); splat = null; }
    active = null;
  }

  global.SeoulReal3D = {
    openGoogle, openVWorld, openSplat, close,
    status: () => active,
    providers: [
      { id: 'osm', label: 'OSM 3D (기본, 키 없음)' },
      { id: 'google', label: 'Google 실사 3D 타일 (키 필요)' },
      { id: 'vworld', label: 'V-World 국내 실사 3D (키 필요)' },
      { id: 'splat', label: '3DGS 실내 스캔 (.splat/.ply)' },
    ]
  };
})(window);
