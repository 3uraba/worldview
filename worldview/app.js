/**
 * ╔══════════════════════════════════════════════════════╗
 * ║  WORLDVIEW — Geospatial Intelligence Dashboard      ║
 * ║  Consolidated Application (CDN-based)               ║
 * ╚══════════════════════════════════════════════════════╝
 * 
 * Dependencies loaded via CDN in index.html:
 *   - Cesium (window.Cesium)
 *   - satellite.js (window.satellite)
 */

(function () {
  'use strict';

  // ═══════════════════════════════════════
  // API CREDENTIALS
  // ═══════════════════════════════════════

  Cesium.Ion.defaultAccessToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiI3MjMzZjk2MC1jNGFmLTQxNGItODM3Zi1hYWJhNTIzYWNhNTAiLCJpZCI6NDA0NTAyLCJpYXQiOjE3NzM2NjI2OTZ9.DycErl2oi3bw_7h6zLjoZhN2AfVCdiQn-4j7MQNmSwg';

  const OPENSKY_CLIENT_ID = 'charliecopperfield-api-client';
  const OPENSKY_CLIENT_SECRET = 'du7oVfs9uzfEVFdmbVa6v3UNc2vfSann';
  let openSkyToken = null;
  let openSkyTokenExpiry = 0;

  async function getOpenSkyToken() {
    if (openSkyToken && Date.now() < openSkyTokenExpiry) return openSkyToken;
    try {
      const resp = await fetch('https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=client_credentials&client_id=${encodeURIComponent(OPENSKY_CLIENT_ID)}&client_secret=${encodeURIComponent(OPENSKY_CLIENT_SECRET)}`,
      });
      if (!resp.ok) throw new Error(`OAuth2 ${resp.status}`);
      const data = await resp.json();
      openSkyToken = data.access_token;
      openSkyTokenExpiry = Date.now() + (data.expires_in - 30) * 1000;
      console.log('[OpenSky] OAuth2 token acquired');
      return openSkyToken;
    } catch (e) {
      console.warn('[OpenSky] OAuth2 failed:', e.message);
      return null;
    }
  }

  // ═══════════════════════════════════════
  // CONSTANTS & DATA
  // ═══════════════════════════════════════

  const LANDMARKS = [
    { name: "New York", lat: 40.7128, lon: -73.996, zoom: 100000, key: "1", region: "N. America" },
    { name: "London", lat: 51.5074, lon: -0.1278, zoom: 100000, key: "2", region: "Europe" },
    { name: "Tokyo", lat: 35.6762, lon: 139.6503, zoom: 100000, key: "3", region: "Asia" },
    { name: "Dubai", lat: 25.2048, lon: 55.2708, zoom: 100000, key: "4", region: "Middle East" },
    { name: "Sydney", lat: -33.8688, lon: 151.2093, zoom: 100000, key: "5", region: "Oceania" },
    { name: "Moscow", lat: 55.7558, lon: 37.6173, zoom: 100000, key: "6", region: "Europe" },
    { name: "São Paulo", lat: -23.5505, lon: -46.6333, zoom: 100000, key: "7", region: "S. America" },
    { name: "Paris", lat: 48.8566, lon: 2.3522, zoom: 100000, key: "8", region: "Europe" },
    { name: "Beijing", lat: 39.9042, lon: 116.4074, zoom: 100000, key: "9", region: "Asia" },
    { name: "Washington DC", lat: 38.9072, lon: -77.0369, zoom: 100000, key: "0", region: "N. America" },
    { name: "Singapore", lat: 1.3521, lon: 103.8198, zoom: 50000, region: "Asia" },
    { name: "Cairo", lat: 30.0444, lon: 31.2357, zoom: 100000, region: "Africa" },
    { name: "Mumbai", lat: 19.076, lon: 72.8777, zoom: 100000, region: "Asia" },
    { name: "Los Angeles", lat: 34.0522, lon: -118.2437, zoom: 100000, region: "N. America" },
    { name: "Seoul", lat: 37.5665, lon: 126.978, zoom: 100000, region: "Asia" },
    { name: "Istanbul", lat: 41.0082, lon: 28.9784, zoom: 100000, region: "Europe" },
    { name: "Rome", lat: 41.9028, lon: 12.4964, zoom: 80000, region: "Europe" },
    { name: "Cape Town", lat: -33.9249, lon: 18.4241, zoom: 100000, region: "Africa" },
    { name: "Buenos Aires", lat: -34.6037, lon: -58.3816, zoom: 100000, region: "S. America" },
  ];

  const CCTV_FEEDS = [
    { id: "nyc-5th", name: "5th Avenue", city: "New York", country: "US", lat: 40.7484, lon: -73.9857, imageUrl: "https://webcams.nyctmc.org/api/cameras/0e1e4051-6e2f-4a0e-acb5-6e30aa4e03af/image", source: "NYC DOT" },
    { id: "nyc-times-sq", name: "Times Square", city: "New York", country: "US", lat: 40.758, lon: -73.9855, imageUrl: "https://webcams.nyctmc.org/api/cameras/3c6dc3f4-2a59-4c09-8aaf-1c8fe696725d/image", source: "NYC DOT" },
    { id: "dc-capitol", name: "Capitol Hill", city: "Washington DC", country: "US", lat: 38.8899, lon: -77.0091, imageUrl: "https://www.earthcam.com/cams/common/icons/archives/1766/current.jpg", source: "EarthCam" },
    { id: "la-hollywood", name: "Hollywood Blvd", city: "Los Angeles", country: "US", lat: 34.1017, lon: -118.3387, imageUrl: "https://www.earthcam.com/cams/common/icons/archives/1103/current.jpg", source: "EarthCam" },
    { id: "london-trafalgar", name: "Trafalgar Sq", city: "London", country: "GB", lat: 51.508, lon: -0.1281, imageUrl: "https://www.earthcam.com/cams/common/icons/archives/1667/current.jpg", source: "EarthCam" },
    { id: "tokyo-shibuya", name: "Shibuya Crossing", city: "Tokyo", country: "JP", lat: 35.6595, lon: 139.7004, imageUrl: "https://www.earthcam.com/cams/common/icons/archives/1868/current.jpg", source: "EarthCam" },
    { id: "paris-eiffel", name: "Eiffel Tower", city: "Paris", country: "FR", lat: 48.858, lon: 2.2945, imageUrl: "https://www.earthcam.com/cams/common/icons/archives/1731/current.jpg", source: "EarthCam" },
    { id: "dubai-burj", name: "Burj Khalifa", city: "Dubai", country: "AE", lat: 25.1972, lon: 55.2744, imageUrl: "https://www.earthcam.com/cams/common/icons/archives/1806/current.jpg", source: "EarthCam" },
    { id: "rome-colosseum", name: "Colosseum", city: "Rome", country: "IT", lat: 41.8902, lon: 12.4922, imageUrl: "https://www.earthcam.com/cams/common/icons/archives/1876/current.jpg", source: "EarthCam" },
    { id: "sydney-harbour", name: "Harbour Bridge", city: "Sydney", country: "AU", lat: -33.8568, lon: 151.2153, imageUrl: "https://www.earthcam.com/cams/common/icons/archives/1739/current.jpg", source: "EarthCam" },
  ];

  // GLSL Shaders
  const CRT_SHADER = `
    uniform sampler2D colorTexture; uniform float time; in vec2 v_textureCoordinates;
    void main() {
      vec2 uv = v_textureCoordinates; vec2 center = uv - 0.5; float dist = dot(center, center);
      uv = uv + center * dist * 0.15;
      float offset = 0.002 + 0.001 * sin(time * 2.0);
      float r = texture(colorTexture, vec2(uv.x + offset, uv.y)).r;
      float g = texture(colorTexture, uv).g;
      float b = texture(colorTexture, vec2(uv.x - offset, uv.y)).b;
      vec3 color = vec3(r, g, b);
      color -= sin(uv.y * 800.0) * 0.06;
      float vignette = 1.0 - dist * 1.8; color *= vignette;
      color *= vec3(0.95, 1.05, 0.95);
      color *= 0.97 + 0.03 * sin(time * 8.0);
      out_FragColor = vec4(color, 1.0);
    }`;

  const NIGHTVISION_SHADER = `
    uniform sampler2D colorTexture; uniform float time; in vec2 v_textureCoordinates;
    float rand(vec2 st) { return fract(sin(dot(st, vec2(12.9898,78.233))) * 43758.5453); }
    void main() {
      vec2 uv = v_textureCoordinates; vec3 color = texture(colorTexture, uv).rgb;
      float lum = pow(dot(color, vec3(0.299,0.587,0.114)), 0.7) * 1.4;
      vec3 nv = vec3(lum*0.15, lum, lum*0.1);
      nv += rand(uv + fract(time*0.1)) * 0.12 * vec3(0.05,0.1,0.03);
      nv *= smoothstep(0.5, 0.35, length(uv - 0.5));
      nv -= sin(uv.y * 600.0) * 0.03;
      out_FragColor = vec4(nv, 1.0);
    }`;

  const THERMAL_SHADER = `
    uniform sampler2D colorTexture; uniform float time; in vec2 v_textureCoordinates;
    vec3 thermal(float t) {
      if (t<0.15) return mix(vec3(0,0,0.1),vec3(0,0,0.6),t/0.15);
      if (t<0.35) return mix(vec3(0,0,0.6),vec3(0.6,0,0.6),(t-0.15)/0.2);
      if (t<0.55) return mix(vec3(0.6,0,0.6),vec3(0.9,0.1,0),(t-0.35)/0.2);
      if (t<0.8) return mix(vec3(0.9,0.1,0),vec3(1,0.9,0),(t-0.55)/0.25);
      return mix(vec3(1,0.9,0),vec3(1,1,1),(t-0.8)/0.2);
    }
    void main() {
      vec2 uv = v_textureCoordinates; vec3 color = texture(colorTexture, uv).rgb;
      float i = clamp(dot(color, vec3(0.299,0.587,0.114)) + texture(colorTexture, uv + vec2(sin(uv.y*50.0+time*2.0)*0.001,0)).r*0.1, 0.0, 1.0);
      out_FragColor = vec4(thermal(i) + fract(sin(dot(uv+time*0.05,vec2(12.9898,78.233)))*43758.5453)*0.04, 1.0);
    }`;

  const LAYER_COLORS = {
    satellites: '#00e5ff',
    flights: '#ffab00',
    earthquakes: '#ff6d00',
    cctv: '#39ff14',
    landmarks: '#e040fb',
  };

  // ═══════════════════════════════════════
  // GLOBE SETUP
  // ═══════════════════════════════════════

  function createStarCanvas() {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0a0e17'; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 180; i++) {
      ctx.beginPath();
      ctx.arc(Math.random()*512, Math.random()*512, Math.random()*1.2, 0, Math.PI*2);
      ctx.fillStyle = `rgba(200,220,255,${0.3+Math.random()*0.7})`;
      ctx.fill();
    }
    return c;
  }

  function createGlobe() {
    const darkTiles = new Cesium.UrlTemplateImageryProvider({
      url: 'https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
      credit: new Cesium.Credit('© CartoDB © OSM'),
      maximumLevel: 18,
    });

    const viewer = new Cesium.Viewer('cesium-container', {
      baseLayer: new Cesium.ImageryLayer(darkTiles),
      animation: false, timeline: false, fullscreenButton: false, vrButton: false,
      geocoder: false, homeButton: false, infoBox: false, sceneModePicker: false,
      selectionIndicator: false, navigationHelpButton: false, baseLayerPicker: false,
      projectionPicker: false, shadows: false, shouldAnimate: true,
      skyBox: false, skyAtmosphere: new Cesium.SkyAtmosphere(),
      terrain: undefined,
      contextOptions: { webgl: { alpha: true, antialias: true } },
    });

    const scene = viewer.scene;
    scene.backgroundColor = Cesium.Color.fromCssColorString('#0a0e17');
    if (scene.skyAtmosphere) {
      scene.skyAtmosphere.hueShift = -0.05;
      scene.skyAtmosphere.saturationShift = -0.4;
      scene.skyAtmosphere.brightnessShift = -0.4;
    }
    const globe = scene.globe;
    globe.enableLighting = false;
    globe.showGroundAtmosphere = true;
    globe.baseColor = Cesium.Color.fromCssColorString('#0a0e17');

    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(20, 20, 20000000),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-90), roll: 0 },
    });
    scene.screenSpaceCameraController.minimumZoomDistance = 250;
    scene.screenSpaceCameraController.maximumZoomDistance = 50000000;
    scene.screenSpaceCameraController.inertiaSpin = 0.9;
    scene.screenSpaceCameraController.inertiaTranslate = 0.9;
    scene.screenSpaceCameraController.inertiaZoom = 0.8;
    scene.fog.enabled = true; scene.fog.density = 2.0e-4;
    scene.sun = undefined; scene.moon = undefined;

    try {
      scene.skyBox = new Cesium.SkyBox({
        sources: { positiveX: createStarCanvas(), negativeX: createStarCanvas(), positiveY: createStarCanvas(), negativeY: createStarCanvas(), positiveZ: createStarCanvas(), negativeZ: createStarCanvas() },
      });
    } catch(e) { console.warn('SkyBox failed:', e); }

    return viewer;
  }

  function flyTo(viewer, lon, lat, alt, dur) {
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(lon, lat, alt || 1000000),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-60), roll: 0 },
      duration: dur || 2, easingFunction: Cesium.EasingFunction.CUBIC_IN_OUT,
    });
  }

  // ═══════════════════════════════════════
  // SATELLITES LAYER
  // ═══════════════════════════════════════

  function createSatellitesLayer() {
    let ds, sats = [], entities = [], animId;
    const sat = window.satellite;

    function genSimulated() {
      sats = [];
      for (let i = 0; i < 400; i++) {
        const inc = Math.random()*120*Math.PI/180;
        const alt = (200+Math.random()*35000)*1000;
        const phase = Math.random()*2*Math.PI;
        const raan = Math.random()*2*Math.PI;
        const period = 2*Math.PI*Math.sqrt(Math.pow(6371000+alt,3)/3.986e14);
        sats.push({ name: i<5 ? ['ISS','NOAA 19','GOES 16','TERRA','AQUA'][i] : `SAT-${10000+i}`, noradId: String(10000+i), sim: true, inc, alt, phase, raan, period });
      }
    }

    function computePos(s, now) {
      if (s.sim) {
        const t = now.getTime()/1000;
        const angle = s.phase + 2*Math.PI*t/s.period;
        const lat = Math.asin(Math.sin(s.inc)*Math.sin(angle))*180/Math.PI;
        const lon = ((s.raan*180/Math.PI + Math.atan2(Math.cos(s.inc)*Math.sin(angle), Math.cos(angle))*180/Math.PI) % 360 + 360) % 360 - 180;
        return { lat, lon, alt: s.alt, vel: 7.5 };
      }
      try {
        const gmst = sat.gstime(now);
        const pv = sat.propagate(s.satrec, now);
        if (!pv.position || typeof pv.position === 'boolean') return null;
        const geo = sat.eciToGeodetic(pv.position, gmst);
        const lat = sat.degreesLat(geo.latitude), lon = sat.degreesLong(geo.longitude), alt = geo.height*1000;
        if (isNaN(lat)||isNaN(lon)) return null;
        let vel = 0; if (pv.velocity) vel = Math.sqrt(pv.velocity.x**2+pv.velocity.y**2+pv.velocity.z**2);
        return { lat, lon, alt, vel };
      } catch { return null; }
    }

    return {
      visible: true,
      async init(viewer) {
        ds = new Cesium.CustomDataSource('satellites');
        viewer.dataSources.add(ds);
        try {
          const r = await fetch('https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle');
          if (!r.ok) throw new Error('fetch fail');
          const txt = await r.text();
          const lines = txt.trim().split('\n').map(l=>l.trim()).filter(l=>l);
          sats = [];
          for (let i = 0; i < lines.length-2 && sats.length < 800; i += 3) {
            try {
              if (!lines[i+1].startsWith('1 ')||!lines[i+2].startsWith('2 ')) continue;
              const sr = sat.twoline2satrec(lines[i+1], lines[i+2]);
              if (!sr||sr.error) continue;
              sats.push({ name: lines[i].trim(), satrec: sr, noradId: lines[i+1].substring(2,7).trim() });
            } catch { continue; }
          }
          if (!sats.length) genSimulated();
        } catch { genSimulated(); }
        console.log(`[SAT] ${sats.length} satellites`);

        // Create entities + start animation
        const now = new Date();
        for (const s of sats) {
          const p = computePos(s, now); if (!p) continue;
          entities.push(ds.entities.add({
            name: s.name,
            position: Cesium.Cartesian3.fromDegrees(p.lon, p.lat, p.alt),
            point: { pixelSize: 3, color: Cesium.Color.fromCssColorString('#00e5ff').withAlpha(0.85), outlineColor: Cesium.Color.fromCssColorString('#00e5ff').withAlpha(0.3), outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(1e5,1.5,5e7,0.5) },
            properties: { layerType: 'satellite', noradId: s.noradId, altitude: p.alt, velocity: p.vel },
          }));
        }
        const animate = () => {
          if (this.visible) {
            const n = new Date();
            for (let i = 0; i < sats.length && i < entities.length; i++) {
              const p = computePos(sats[i], n); if (!p) continue;
              entities[i].position = Cesium.Cartesian3.fromDegrees(p.lon, p.lat, p.alt);
            }
          }
          animId = requestAnimationFrame(animate);
        };
        animId = requestAnimationFrame(animate);
      },
      setVisible(v) { this.visible = v; ds.show = v; },
      setOpacity(o) { entities.forEach(e => { if(e.point) e.point.color = Cesium.Color.fromCssColorString('#00e5ff').withAlpha(o*0.85); }); },
      getCount() { return entities.length; },
      getInfo(entity) {
        const p = entity.properties;
        return { type:'SATELLITE', name: entity.name, noradId: p.noradId?.getValue()||'N/A', altitude: p.altitude?.getValue() ? (p.altitude.getValue()/1000).toFixed(1)+' km' : 'N/A', velocity: p.velocity?.getValue() ? p.velocity.getValue().toFixed(1)+' km/s' : 'N/A' };
      },
      destroy() { if(animId) cancelAnimationFrame(animId); }
    };
  }

  // ═══════════════════════════════════════
  // FLIGHTS LAYER
  // ═══════════════════════════════════════

  function createFlightsLayer() {
    let ds, flights = [], entities = [];

    function genSimulated() {
      flights = [];
      const routes = [
        { f:[40.6,-73.8], t:[51.5,-0.5], n:30 }, { f:[37.6,-122.4], t:[35.5,139.8], n:20 },
        { f:[48.9,2.4], t:[52.6,13.3], n:15 }, { f:[51.5,-0.5], t:[41.3,2.1], n:12 },
        { f:[25.3,55.4], t:[51.5,-0.5], n:15 }, { f:[1.4,103.9], t:[35.5,139.8], n:10 },
        { f:[40.6,-73.8], t:[34,-118.2], n:25 }, { f:[40.6,-73.8], t:[25.8,-80.3], n:15 },
        { f:[51.5,-0.5], t:[-33.9,18.6], n:8 }, { f:[1.4,103.9], t:[-33.9,151.2], n:8 },
        { f:[40.6,-73.8], t:[-23.4,-46.5], n:10 }, { f:[22.3,113.9], t:[37.5,127], n:12 },
      ];
      const al = ['AAL','UAL','DAL','BAW','DLH','AFR','UAE','SIA','QFA','ANA'];
      let fn = 100;
      for (const r of routes) for (let i=0;i<r.n;i++) {
        const t = Math.random();
        flights.push({
          callsign: al[fn%al.length]+(fn++), country: 'SIM',
          lon: r.f[1]+(r.t[1]-r.f[1])*t+(Math.random()-0.5)*4,
          lat: r.f[0]+(r.t[0]-r.f[0])*t+(Math.random()-0.5)*4,
          alt: 9000+Math.random()*3000, vel: 200+Math.random()*60,
          heading: (Math.atan2(r.t[1]-r.f[1],r.t[0]-r.f[0])*180/Math.PI+360)%360,
        });
      }
    }

    return {
      visible: true, refreshInterval: 15000,
      async init(viewer) {
        ds = new Cesium.CustomDataSource('flights'); viewer.dataSources.add(ds);
        await this.update();
      },
      async update() {
        try {
          const token = await getOpenSkyToken();
          const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
          const r = await fetch('https://opensky-network.org/api/states/all', { headers });
          if (!r.ok) throw new Error(r.status);
          const d = await r.json();
          flights = (d.states||[]).filter(s=>s[5]!=null&&s[6]!=null&&!s[8]).slice(0,2000).map(s=>({
            callsign:(s[1]||'').trim(), country:s[2], lon:s[5], lat:s[6],
            alt:s[7]||s[13]||10000, vel:s[9]||0, heading:s[10]||0,
          }));
        } catch { genSimulated(); }
        ds.entities.removeAll(); entities = [];
        for (const f of flights) {
          entities.push(ds.entities.add({
            name: f.callsign||'Unknown',
            position: Cesium.Cartesian3.fromDegrees(f.lon, f.lat, f.alt),
            point: { pixelSize: 3.5, color: Cesium.Color.fromCssColorString('#ffab00').withAlpha(0.9), outlineColor: Cesium.Color.fromCssColorString('#ffab00').withAlpha(0.25), outlineWidth: 3, disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(5e4,2,5e7,0.4) },
            properties: { layerType: 'flight', callsign: f.callsign, country: f.country, altitude: f.alt, velocity: f.vel, heading: f.heading },
          }));
        }
        console.log(`[FLT] ${flights.length} flights`);
      },
      setVisible(v) { this.visible = v; ds.show = v; },
      setOpacity(o) { entities.forEach(e => { if(e.point) e.point.color = Cesium.Color.fromCssColorString('#ffab00').withAlpha(o*0.9); }); },
      getCount() { return flights.length; },
      getInfo(entity) {
        const p = entity.properties;
        return { type:'FLIGHT', callsign: p.callsign?.getValue()||'N/A', country: p.country?.getValue()||'N/A', altitude: p.altitude?.getValue() ? Math.round(p.altitude.getValue())+' m' : 'N/A', speed: p.velocity?.getValue() ? Math.round(p.velocity.getValue())+' m/s' : 'N/A', heading: p.heading?.getValue() ? Math.round(p.heading.getValue())+'°' : 'N/A' };
      },
      destroy() {}
    };
  }

  // ═══════════════════════════════════════
  // EARTHQUAKES LAYER
  // ═══════════════════════════════════════

  function createEarthquakesLayer() {
    let ds, quakes = [], ents = [], animId;

    function magColor(m) {
      if(m>=6) return '#ff1744'; if(m>=5) return '#ff6d00'; if(m>=4) return '#ffab00';
      if(m>=3) return '#ffd600'; if(m>=2) return '#aeea00'; return '#69f0ae';
    }
    function magRadius(m) { return Math.pow(2, m) * 3000; }

    function genSimulated() {
      quakes = [];
      const zones = [
        {lat:35,lon:139,s:10,n:15},{lat:-5,lon:120,s:15,n:12},{lat:15,lon:121,s:8,n:10},
        {lat:-33,lon:-71,s:12,n:10},{lat:18,lon:-101,s:10,n:8},{lat:61,lon:-150,s:8,n:6},
        {lat:-42,lon:174,s:6,n:8},{lat:37,lon:22,s:10,n:8},{lat:64,lon:-18,s:5,n:6},
        {lat:28,lon:85,s:10,n:7},{lat:-2,lon:37,s:8,n:5},
      ];
      for (const z of zones) for (let i=0;i<z.n;i++) {
        quakes.push({ mag: 1+Math.random()*5.5, place: `${Math.abs(z.lat).toFixed(0)}°${z.lat>0?'N':'S'} ${Math.abs(z.lon).toFixed(0)}°${z.lon>0?'E':'W'}`,
          time: Date.now()-Math.random()*86400000, depth: 5+Math.random()*100,
          lat: z.lat+(Math.random()-0.5)*z.s, lon: z.lon+(Math.random()-0.5)*z.s });
      }
    }

    return {
      visible: true, refreshInterval: 60000,
      async init(viewer) {
        ds = new Cesium.CustomDataSource('earthquakes'); viewer.dataSources.add(ds);
        await this.update();
        // Pulse animation
        let phase = 0;
        const pulse = () => {
          if (this.visible) { phase += 0.03; for (const e of ents) if (e.mag > 3 && e.entity.ellipse) { const s = 1+0.3*Math.sin(phase*(e.mag/3)); e.entity.ellipse.semiMajorAxis = magRadius(e.mag)*s; e.entity.ellipse.semiMinorAxis = magRadius(e.mag)*s; } }
          animId = requestAnimationFrame(pulse);
        };
        animId = requestAnimationFrame(pulse);
      },
      async update() {
        try {
          const r = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson');
          if(!r.ok) throw new Error(r.status);
          const d = await r.json();
          quakes = d.features.filter(f=>f.geometry?.coordinates).slice(0,500).map(f=>({
            mag: f.properties.mag||0, place: f.properties.place||'Unknown',
            time: f.properties.time, depth: f.geometry.coordinates[2],
            lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
          }));
        } catch { genSimulated(); }
        ds.entities.removeAll(); ents = [];
        for (const q of quakes) {
          const m = Math.max(q.mag, 0.5), col = Cesium.Color.fromCssColorString(magColor(m)), rad = magRadius(m);
          const entity = ds.entities.add({
            name: q.place,
            position: Cesium.Cartesian3.fromDegrees(q.lon, q.lat, 0),
            ellipse: { semiMajorAxis: rad, semiMinorAxis: rad, material: col.withAlpha(0.4), outline: true, outlineColor: col.withAlpha(0.8), outlineWidth: 1, height: 0 },
            point: { pixelSize: Math.max(3, m*1.5), color: col.withAlpha(0.9), outlineColor: col.withAlpha(0.3), outlineWidth: m>4?4:2, disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(1e4,2,5e7,0.5) },
            properties: { layerType: 'earthquake', magnitude: q.mag, depth: q.depth, time: q.time, place: q.place },
          });
          ents.push({ entity, mag: m });
        }
        console.log(`[EQ] ${quakes.length} events`);
      },
      setVisible(v) { this.visible = v; ds.show = v; },
      setOpacity(o) { ents.forEach(e => { const c = Cesium.Color.fromCssColorString(magColor(e.mag)); if(e.entity.point) e.entity.point.color = c.withAlpha(o*0.9); if(e.entity.ellipse) { e.entity.ellipse.material = c.withAlpha(o*0.4); e.entity.ellipse.outlineColor = c.withAlpha(o*0.8); } }); },
      getCount() { return quakes.length; },
      getInfo(entity) {
        const p = entity.properties;
        return { type:'EARTHQUAKE', location: p.place?.getValue()||'N/A', magnitude: p.magnitude?.getValue()?.toFixed(1)||'N/A', depth: p.depth?.getValue() ? p.depth.getValue().toFixed(1)+' km' : 'N/A', time: p.time?.getValue() ? new Date(p.time.getValue()).toUTCString() : 'N/A' };
      },
      destroy() { if(animId) cancelAnimationFrame(animId); }
    };
  }

  // ═══════════════════════════════════════
  // CCTV LAYER
  // ═══════════════════════════════════════

  function createCCTVLayer() {
    let ds, entities = [], activeCam = null, refreshTimer = null;

    function camIcon() {
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#39ff14'; ctx.shadowColor = '#39ff14'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(16,16,10,0,Math.PI*2); ctx.strokeStyle='#39ff14'; ctx.lineWidth=2; ctx.stroke();
      ctx.beginPath(); ctx.arc(16,16,4,0,Math.PI*2); ctx.fill();
      ctx.lineWidth=2; ctx.strokeStyle='#39ff14';
      [[4,10,4,4,10,4],[22,4,28,4,28,10],[4,22,4,28,10,28],[22,28,28,28,28,22]].forEach(([x1,y1,x2,y2,x3,y3])=>{
        ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.lineTo(x3,y3); ctx.stroke();
      });
      return c;
    }

    function openCam(cam) {
      activeCam = cam;
      const vw = document.getElementById('cctv-viewer');
      const img = document.getElementById('cctv-image');
      const ns = document.getElementById('cctv-no-signal');
      document.getElementById('cctv-title').textContent = `${cam.city} — ${cam.name}`;
      document.getElementById('cctv-camera-id').textContent = `CAM: ${cam.id.toUpperCase()}`;
      img.style.display = 'block'; ns.classList.add('hidden');
      img.onerror = () => { img.style.display = 'none'; ns.classList.remove('hidden'); };
      img.onload = () => { img.style.display = 'block'; ns.classList.add('hidden'); };
      img.src = `${cam.imageUrl}?t=${Date.now()}`;
      const upTs = () => { document.getElementById('cctv-timestamp').textContent = new Date().toISOString().replace('T',' ').substring(0,19)+' UTC'; };
      upTs(); vw.classList.remove('hidden');
      if (refreshTimer) clearInterval(refreshTimer);
      refreshTimer = setInterval(() => { if(activeCam) { img.src = `${activeCam.imageUrl}?t=${Date.now()}`; upTs(); } }, 5000);
    }

    return {
      visible: true,
      openCamera: openCam,
      closeCam() { activeCam = null; if(refreshTimer){clearInterval(refreshTimer);refreshTimer=null;} document.getElementById('cctv-viewer').classList.add('hidden'); },
      async init(viewer) {
        ds = new Cesium.CustomDataSource('cctv'); viewer.dataSources.add(ds);
        const icon = camIcon();
        for (const cam of CCTV_FEEDS) {
          entities.push(ds.entities.add({
            name: cam.name,
            position: Cesium.Cartesian3.fromDegrees(cam.lon, cam.lat, 50),
            billboard: { image: icon, width: 24, height: 24, verticalOrigin: Cesium.VerticalOrigin.BOTTOM, disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(1e4,1.5,5e6,0.3) },
            label: { text: cam.name, font: '11px JetBrains Mono, monospace', fillColor: Cesium.Color.fromCssColorString('#39ff14').withAlpha(0.8), outlineColor: Cesium.Color.BLACK, outlineWidth: 2, style: Cesium.LabelStyle.FILL_AND_OUTLINE, verticalOrigin: Cesium.VerticalOrigin.TOP, pixelOffset: new Cesium.Cartesian2(0,8), disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(1e4,1,2e6,0), distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0,2000000) },
            properties: { layerType: 'cctv', cameraId: cam.id, city: cam.city, country: cam.country, imageUrl: cam.imageUrl, source: cam.source },
          }));
        }
        console.log(`[CCTV] ${CCTV_FEEDS.length} cameras`);
      },
      setVisible(v) { this.visible = v; ds.show = v; },
      setOpacity(o) {},
      getCount() { return CCTV_FEEDS.length; },
      getInfo(entity) {
        const p = entity.properties;
        return { type:'CCTV', name: entity.name, city: p.city?.getValue()||'N/A', source: p.source?.getValue()||'N/A', status: 'ACTIVE' };
      },
      destroy() { this.closeCam(); }
    };
  }

  // ═══════════════════════════════════════
  // LANDMARKS LAYER
  // ═══════════════════════════════════════

  function createLandmarksLayer(viewer) {
    let ds, entities = [], animId;
    return {
      visible: true,
      async init(v) {
        viewer = v; ds = new Cesium.CustomDataSource('landmarks'); v.dataSources.add(ds);
        for (const lm of LANDMARKS) {
          entities.push(ds.entities.add({
            name: lm.name,
            position: Cesium.Cartesian3.fromDegrees(lm.lon, lm.lat, 0),
            point: { pixelSize: 6, color: Cesium.Color.fromCssColorString('#e040fb').withAlpha(0.9), outlineColor: Cesium.Color.fromCssColorString('#e040fb').withAlpha(0.25), outlineWidth: 4, disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(1e4,1.5,3e7,0.6) },
            label: { text: lm.name.toUpperCase(), font: '11px JetBrains Mono, monospace', fillColor: Cesium.Color.fromCssColorString('#e0e6ed').withAlpha(0.9), outlineColor: Cesium.Color.BLACK.withAlpha(0.8), outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE, verticalOrigin: Cesium.VerticalOrigin.TOP, pixelOffset: new Cesium.Cartesian2(0,12), disableDepthTestDistance: Number.POSITIVE_INFINITY, scaleByDistance: new Cesium.NearFarScalar(5e4,1,1e7,0), distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0,5000000) },
            properties: { layerType: 'landmark', region: lm.region, key: lm.key||null, zoom: lm.zoom },
          }));
        }
        // Hotspot list
        const list = document.getElementById('hotspot-list');
        for (const lm of LANDMARKS) {
          const item = document.createElement('div'); item.className = 'hotspot-item';
          item.innerHTML = `<span class="hotspot-item-name">${lm.name}</span>${lm.key?`<span class="hotspot-item-key">${lm.key}</span>`:''}`;
          item.addEventListener('click', () => flyTo(viewer, lm.lon, lm.lat, lm.zoom));
          list.appendChild(item);
        }
        // Pulse
        let phase = 0;
        const pulse = () => { if(this.visible){phase+=0.02; const p=4+2*Math.sin(phase); entities.forEach(e=>{if(e.point)e.point.outlineWidth=p;});} animId=requestAnimationFrame(pulse); };
        animId = requestAnimationFrame(pulse);
        console.log(`[LM] ${LANDMARKS.length} hotspots`);
      },
      setVisible(v) { this.visible = v; ds.show = v; },
      setOpacity(o) { entities.forEach(e=>{if(e.point)e.point.color=Cesium.Color.fromCssColorString('#e040fb').withAlpha(o*0.9);}); },
      getCount() { return LANDMARKS.length; },
      getInfo(entity) { const p=entity.properties; return { type:'LANDMARK', name:entity.name, region:p.region?.getValue()||'N/A', shortcut:p.key?.getValue()||'—' }; },
      destroy() { if(animId) cancelAnimationFrame(animId); }
    };
  }

  // ═══════════════════════════════════════
  // POST-PROCESSING
  // ═══════════════════════════════════════

  function setupPostProcessing(viewer) {
    let activeEffect = 'default', timeVal = { t: 0 };
    const stages = viewer.scene.postProcessStages;
    // Bloom
    if (stages.bloom) { stages.bloom.enabled = true; stages.bloom.uniforms.glowOnly = false; stages.bloom.uniforms.brightness = 0; stages.bloom.uniforms.delta = 1; stages.bloom.uniforms.sigma = 2; stages.bloom.uniforms.stepSize = 1; stages.bloom.uniforms.contrast = 120; }

    const crt = new Cesium.PostProcessStage({ fragmentShader: CRT_SHADER, uniforms: { time: () => timeVal.t } }); crt.enabled = false; stages.add(crt);
    const nv = new Cesium.PostProcessStage({ fragmentShader: NIGHTVISION_SHADER, uniforms: { time: () => timeVal.t } }); nv.enabled = false; stages.add(nv);
    const th = new Cesium.PostProcessStage({ fragmentShader: THERMAL_SHADER, uniforms: { time: () => timeVal.t } }); th.enabled = false; stages.add(th);

    const fx = { crt, nightvision: nv, thermal: th };
    (function tick(){ timeVal.t = performance.now()/1000; requestAnimationFrame(tick); })();

    return {
      setEffect(name) {
        for (const s of Object.values(fx)) s.enabled = false;
        activeEffect = name;
        if (name !== 'default' && fx[name]) fx[name].enabled = true;
      },
      getActive() { return activeEffect; },
    };
  }

  // ═══════════════════════════════════════
  // MAIN INIT
  // ═══════════════════════════════════════

  const loadBar = document.getElementById('loading-bar');
  const loadSub = document.querySelector('.loading-subtext');
  function progress(msg, pct) { if(loadSub) loadSub.textContent = msg; if(loadBar) loadBar.style.width = (pct*100)+'%'; }

  async function init() {
    try {
      progress('Initializing globe renderer...', 0.1);
      const viewer = createGlobe();
      progress('Globe renderer online', 0.2);

      const pp = setupPostProcessing(viewer);
      progress('Visual effects loaded', 0.25);

      // Layers
      const layers = {
        satellites: createSatellitesLayer(),
        flights: createFlightsLayer(),
        earthquakes: createEarthquakesLayer(),
        cctv: createCCTVLayer(),
        landmarks: createLandmarksLayer(viewer),
      };

      const layerNames = { satellites:'Acquiring satellite telemetry...', flights:'Connecting to flight network...', earthquakes:'Loading seismic data...', cctv:'Establishing surveillance links...', landmarks:'Mapping global hotspots...' };
      let i = 0, total = Object.keys(layers).length;
      for (const [id, layer] of Object.entries(layers)) {
        progress(layerNames[id], 0.3 + (i/total)*0.5);
        try { await layer.init(viewer); } catch(e) { console.error(`[${id}] init failed:`, e); }
        i++;
        // Set up refresh intervals
        if (layer.refreshInterval) setInterval(() => { try { layer.update(); } catch(e) { console.warn(`[${id}] update error:`, e); } }, layer.refreshInterval);
      }
      progress('Data layers online', 0.85);

      // ── UI Wiring ──
      // Sidebar toggles
      document.querySelectorAll('.layer-control').forEach(ctrl => {
        const id = ctrl.dataset.layer, cb = ctrl.querySelector('input[type="checkbox"]'), sl = ctrl.querySelector('.opacity-slider');
        if (cb) cb.addEventListener('change', () => layers[id]?.setVisible(cb.checked));
        if (sl) sl.addEventListener('input', () => layers[id]?.setOpacity(sl.value/100));
      });
      // Style presets
      document.querySelectorAll('.preset-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          pp.setEffect(btn.dataset.effect);
        });
      });
      // Sidebar toggle
      const sidebar = document.getElementById('sidebar'), sidebarBtn = document.getElementById('sidebar-toggle');
      let sidebarOpen = true;
      sidebarBtn.addEventListener('click', () => { sidebarOpen = !sidebarOpen; sidebar.classList.toggle('sidebar-collapsed', !sidebarOpen); document.body.classList.toggle('sidebar-collapsed', !sidebarOpen); sidebarBtn.textContent = sidebarOpen ? '◀' : '▶'; });
      // CCTV close
      document.getElementById('cctv-close').addEventListener('click', () => layers.cctv.closeCam());

      // ── Tooltip & Click ──
      const tooltipEl = document.getElementById('tooltip'), tHead = document.getElementById('tooltip-header'), tBody = document.getElementById('tooltip-body');
      const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

      handler.setInputAction((mv) => {
        const picked = viewer.scene.pick(mv.endPosition);
        if (picked?.id?.properties) {
          const lt = picked.id.properties.layerType?.getValue();
          const layer = layers[lt === 'earthquake' ? 'earthquakes' : lt === 'flight' ? 'flights' : lt === 'satellite' ? 'satellites' : lt === 'landmark' ? 'landmarks' : lt];
          if (layer?.getInfo) {
            const info = layer.getInfo(picked.id);
            tHead.textContent = `${info.type}${info.name ? ': '+info.name : ''}`;
            tBody.innerHTML = Object.entries(info).filter(([k])=>k!=='type'&&k!=='name').map(([k,v])=>`<div class="tooltip-row"><span class="tooltip-label">${k}</span><span class="tooltip-value">${v}</span></div>`).join('');
            tooltipEl.style.left = Math.min(mv.endPosition.x+16, window.innerWidth-300)+'px';
            tooltipEl.style.top = Math.min(mv.endPosition.y-10, window.innerHeight-200)+'px';
            tooltipEl.classList.remove('hidden');
            viewer.scene.canvas.style.cursor = 'pointer';
            return;
          }
        }
        tooltipEl.classList.add('hidden');
        viewer.scene.canvas.style.cursor = 'default';
      }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

      handler.setInputAction((click) => {
        const picked = viewer.scene.pick(click.position);
        if (picked?.id?.properties) {
          const lt = picked.id.properties.layerType?.getValue();
          if (lt === 'cctv') { const cid = picked.id.properties.cameraId?.getValue(); if(cid) layers.cctv.openCamera(CCTV_FEEDS.find(c=>c.id===cid)); }
          else if (lt === 'landmark') { const z = picked.id.properties.zoom?.getValue()||100000; const c = Cesium.Cartographic.fromCartesian(picked.id.position?.getValue?picked.id.position.getValue(Cesium.JulianDate.now()):picked.id.position); if(c) flyTo(viewer, Cesium.Math.toDegrees(c.longitude), Cesium.Math.toDegrees(c.latitude), z); }
        }
      }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

      // ── HUD ──
      progress('Activating HUD...', 0.9);
      setInterval(() => {
        document.getElementById('hud-clock').textContent = new Date().toISOString().substring(11,19)+' UTC';
        try {
          const c = viewer.camera.positionCartographic;
          document.getElementById('hud-coords').textContent = `LAT ${Cesium.Math.toDegrees(c.latitude).toFixed(4)}  LON ${Cesium.Math.toDegrees(c.longitude).toFixed(4)}`;
          document.getElementById('hud-zoom').textContent = `ALT ${(c.height/1000).toFixed(1)} km`;
        } catch {}
        // Layer status
        let total = 0;
        document.getElementById('hud-layer-status').innerHTML = Object.entries(layers).map(([id, l]) => {
          const cnt = l.getCount(); total += cnt;
          return `<div class="layer-indicator ${l.visible?'active':''}"><span class="layer-indicator-dot" style="background:${l.visible?LAYER_COLORS[id]:'var(--text-dim)'}"></span>${id.toUpperCase().substring(0,4)}</div>`;
        }).join('');
        document.getElementById('hud-object-count').textContent = `OBJECTS: ${total.toLocaleString()}`;
      }, 1000);

      // ── Keyboard ──
      document.addEventListener('keydown', (e) => {
        if (e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA') return;
        if (e.key === 'Tab') { e.preventDefault(); sidebarBtn.click(); }
        else if (e.key === 'Escape') { layers.cctv.closeCam(); tooltipEl.classList.add('hidden'); }
        else if (e.key.toLowerCase() === 'r') { viewer.camera.flyTo({ destination:Cesium.Cartesian3.fromDegrees(20,20,20000000), orientation:{heading:0,pitch:Cesium.Math.toRadians(-90),roll:0}, duration:2 }); }
        else if (e.key.toLowerCase() === 'f') { if(!document.fullscreenElement) document.documentElement.requestFullscreen(); else document.exitFullscreen(); }
        else { const lm = LANDMARKS.find(l=>l.key===e.key); if(lm) flyTo(viewer, lm.lon, lm.lat, lm.zoom); }
      });

      progress('WORLDVIEW ONLINE', 1.0);
      console.log('[WorldView] ✓ All systems operational');
      setTimeout(() => { const ls = document.getElementById('loading-screen'); if(ls){ls.classList.add('fade-out'); setTimeout(()=>ls.remove(),800);} }, 600);

    } catch (err) {
      console.error('[WorldView] Init failed:', err);
      progress(`ERROR: ${err.message}`, 0);
      document.querySelector('.loading-text').textContent = 'INITIALIZATION FAILED';
      loadSub.style.color = '#ff1744';
    }
  }

  init();
})();
