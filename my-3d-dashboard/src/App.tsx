import { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import vnGeoJson from './assets/vn_geo.json';
import './App.css';

gsap.registerPlugin(useGSAP);

type Position = [number, number];
type Ring = Position[];
type PolygonCoordinates = Ring[];
type MultiPolygonCoordinates = PolygonCoordinates[];
type GeoGeometry =
  | { type: 'Polygon'; coordinates: PolygonCoordinates }
  | { type: 'MultiPolygon'; coordinates: MultiPolygonCoordinates };
type GeoFeature = {
  type: 'Feature';
  properties: {
    name?: string;
    oldName?: string;
    slug?: string;
  };
  geometry: GeoGeometry;
};
type GeoFeatureCollection = {
  type: 'FeatureCollection';
  features: GeoFeature[];
};

type Metric = {
  label: string;
  value: string;
  trend: string;
};

type BarItem = {
  label: string;
  value: number;
};

const TARGET_PROVINCE = 'Gia Lai';
const MAP_WIDTH = 18;
const EXTRUDE_DEPTH = 1.6;
const INITIAL_CAMERA = new THREE.Vector3(0, -29, 32);

const provinceFeatures = (vnGeoJson as unknown as GeoFeatureCollection).features.filter(
  (feature) => feature.properties.name === TARGET_PROVINCE,
);
const mergedOldNames = provinceFeatures
  .map((feature) => feature.properties.oldName)
  .filter((name): name is string => Boolean(name));

const metrics: Metric[] = [
  { label: 'Đơn vị gộp', value: '02', trend: '+100%' },
  { label: 'Trục Đông - Tây', value: 'Biển - Cao nguyên', trend: 'Mở rộng' },
  { label: 'Lớp dữ liệu', value: '3D', trend: 'Realtime' },
];

const economyBars: BarItem[] = [
  { label: 'Công nghiệp', value: 86 },
  { label: 'Dịch vụ', value: 74 },
  { label: 'Nông nghiệp', value: 68 },
  { label: 'Du lịch', value: 62 },
];

const districtBars: BarItem[] = [
  { label: 'Pleiku', value: 92 },
  { label: 'Quy Nhơn', value: 88 },
  { label: 'An Khê', value: 71 },
  { label: 'Ayun Pa', value: 64 },
  { label: 'Tây Sơn', value: 59 },
];

const radarValues = [82, 70, 88, 66, 76, 92];
const heatPoints = [
  { left: 42, top: 38, size: 62, label: 'Pleiku' },
  { left: 58, top: 46, size: 52, label: 'An Khê' },
  { left: 68, top: 42, size: 46, label: 'Quy Nhơn' },
  { left: 48, top: 56, size: 72, label: 'Ayun Pa' },
  { left: 36, top: 52, size: 50, label: 'Chư Sê' },
  { left: 61, top: 61, size: 44, label: 'Tây Sơn' },
  { left: 30, top: 66, size: 58, label: 'Chư Prông' },
  { left: 53, top: 35, size: 48, label: 'Kbang' },
];

function getPolygons(geometry: GeoGeometry): MultiPolygonCoordinates {
  return geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
}

function getBounds(features: GeoFeature[]) {
  const bounds = {
    minLng: Number.POSITIVE_INFINITY,
    maxLng: Number.NEGATIVE_INFINITY,
    minLat: Number.POSITIVE_INFINITY,
    maxLat: Number.NEGATIVE_INFINITY,
  };

  features.forEach((feature) => {
    getPolygons(feature.geometry).forEach((polygon) => {
      polygon.forEach((ring) => {
        ring.forEach(([lng, lat]) => {
          bounds.minLng = Math.min(bounds.minLng, lng);
          bounds.maxLng = Math.max(bounds.maxLng, lng);
          bounds.minLat = Math.min(bounds.minLat, lat);
          bounds.maxLat = Math.max(bounds.maxLat, lat);
        });
      });
    });
  });

  return bounds;
}

function projectPosition([lng, lat]: Position, centerLng: number, centerLat: number, scale: number) {
  return new THREE.Vector2((lng - centerLng) * scale, (lat - centerLat) * scale);
}

function createRingPath(ring: Ring, centerLng: number, centerLat: number, scale: number) {
  const path = new THREE.Path();

  ring.forEach((position, index) => {
    const point = projectPosition(position, centerLng, centerLat, scale);

    if (index === 0) {
      path.moveTo(point.x, point.y);
    } else {
      path.lineTo(point.x, point.y);
    }
  });

  return path;
}

function RadarChart() {
  const points = useMemo(() => {
    const center = 50;
    const radius = 38;
    return radarValues
      .map((value, index) => {
        const angle = (Math.PI * 2 * index) / radarValues.length - Math.PI / 2;
        const distance = radius * (value / 100);
        return `${center + Math.cos(angle) * distance},${center + Math.sin(angle) * distance}`;
      })
      .join(' ');
  }, []);

  return (
    <svg className="radar" viewBox="0 0 100 100" role="img" aria-label="Radar chỉ số phát triển">
      {[18, 30, 42].map((radius) => (
        <circle key={radius} cx="50" cy="50" r={radius} />
      ))}
      {radarValues.map((_, index) => {
        const angle = (Math.PI * 2 * index) / radarValues.length - Math.PI / 2;
        return <line key={index} x1="50" y1="50" x2={50 + Math.cos(angle) * 42} y2={50 + Math.sin(angle) * 42} />;
      })}
      <polygon points={points} />
    </svg>
  );
}

function HeaderFrame() {
  return (
    <svg className="header-frame" viewBox="0 0 1920 82" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id="headerGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff" stopOpacity="1" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask id="lineLeft"><circle r="90" cx="0" cy="0" fill="url(#headerGlow)"><animateMotion dur="3s" path="M0,60 L620,60 L670,80 L960,80" repeatCount="indefinite" /></circle></mask>
        <mask id="lineRight"><circle r="90" cx="0" cy="0" fill="url(#headerGlow)"><animateMotion dur="3s" path="M1920,60 L1300,60 L1250,80 L960,80" repeatCount="indefinite" /></circle></mask>
      </defs>
      <path d="M0,0 L1920,0 L1920,60 L1300,60 L1250,80 L670,80 L620,60 L0,60 Z" fill="rgba(255,245,232,.92)" />
      <path d="M0,60 L620,60 L670,80 L1250,80 L1300,60 L1920,60" fill="none" stroke="#ea580c" strokeWidth="1" />
      <path d="M0,60 L620,60 L670,80 L960,80" fill="none" stroke="#ff6715" strokeWidth="4" mask="url(#lineLeft)" />
      <path d="M1920,60 L1300,60 L1250,80 L960,80" fill="none" stroke="#ff6715" strokeWidth="4" mask="url(#lineRight)" />
    </svg>
  );
}

export default function App() {
  const appRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  useGSAP(
    () => {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      gsap.from('.datav-panel', {
        autoAlpha: 0,
        y: reduceMotion ? 0 : 18,
        duration: reduceMotion ? 0 : 0.7,
        ease: 'power3.out',
        stagger: 0.08,
      });

      gsap.from('.metric-card, .bar-fill, .timeline-item', {
        autoAlpha: 0,
        x: reduceMotion ? 0 : -18,
        duration: reduceMotion ? 0 : 0.65,
        ease: 'power2.out',
        stagger: 0.05,
        delay: 0.2,
      });

      gsap.to('.orbit-ring', {
        rotation: reduceMotion ? 0 : 360,
        duration: 18,
        ease: 'none',
        repeat: reduceMotion ? 0 : -1,
      });
    },
    { scope: appRef },
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container || provinceFeatures.length === 0) return;

    const scene = new THREE.Scene();
    scene.background = null;
    scene.fog = new THREE.Fog('#fff6ea', 34, 72);

    const camera = new THREE.PerspectiveCamera(44, container.clientWidth / container.clientHeight, 0.1, 1000);
    camera.position.copy(INITIAL_CAMERA);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.minDistance = 13;
    controls.maxDistance = 58;
    controls.target.set(0, 0, 0.8);
    controls.update();

    scene.add(new THREE.AmbientLight('#ffffff', 1.25));

    const keyLight = new THREE.DirectionalLight('#fff3cf', 2.1);
    keyLight.position.set(12, 18, 30);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#ffb36a', 1.25);
    rimLight.position.set(-18, -14, 24);
    scene.add(rimLight);

    const bounds = getBounds(provinceFeatures);
    const centerLng = (bounds.minLng + bounds.maxLng) / 2;
    const centerLat = (bounds.minLat + bounds.maxLat) / 2;
    const scale = MAP_WIDTH / Math.max(bounds.maxLng - bounds.minLng, bounds.maxLat - bounds.minLat);

    const shapes: THREE.Shape[] = [];
    const linePointsArrays: THREE.Vector3[][] = [];

    provinceFeatures.forEach((feature) => {
      getPolygons(feature.geometry).forEach((polygon) => {
        const [outerRing, ...holes] = polygon;
        if (!outerRing) return;

        const shape = new THREE.Shape();
        const points: THREE.Vector3[] = [];

        outerRing.forEach((position, index) => {
          const point = projectPosition(position, centerLng, centerLat, scale);

          if (index === 0) {
            shape.moveTo(point.x, point.y);
          } else {
            shape.lineTo(point.x, point.y);
          }

          points.push(new THREE.Vector3(point.x, point.y, EXTRUDE_DEPTH + 0.18));
        });

        holes.forEach((hole) => {
          shape.holes.push(createRingPath(hole, centerLng, centerLat, scale));
        });

        shapes.push(shape);
        linePointsArrays.push(points);
      });
    });

    const mapGroup = new THREE.Group();
    const geometry = new THREE.ExtrudeGeometry(shapes, {
      depth: EXTRUDE_DEPTH,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.08,
      bevelThickness: 0.09,
    });

    const material = new THREE.MeshStandardMaterial({
      color: '#6f8d76',
      emissive: '#182a1c',
      roughness: 0.64,
      metalness: 0.08,
    });

    const mapMesh = new THREE.Mesh(geometry, material);
    mapGroup.add(mapMesh);

    const lineMaterial = new THREE.LineBasicMaterial({ color: '#ffffff' });
    linePointsArrays.forEach((points) => {
      const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);
      mapGroup.add(new THREE.Line(lineGeometry, lineMaterial));
    });

    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(12.8, 14.4, 0.18, 96),
      new THREE.MeshStandardMaterial({ color: '#fff0d2', emissive: '#ffe8b4', metalness: 0.05, roughness: 0.72 }),
    );
    platform.rotation.x = Math.PI / 2;
    platform.position.z = -0.2;
    mapGroup.add(platform);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(10.8, 11.15, 128),
      new THREE.MeshBasicMaterial({ color: '#f9c760', transparent: true, opacity: 0.34, side: THREE.DoubleSide }),
    );
    halo.position.z = -0.06;
    mapGroup.add(halo);

    scene.add(mapGroup);

    let animationFrameId = 0;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      halo.rotation.z -= 0.004;
      mapGroup.rotation.z += 0.0007;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      geometry.dispose();
      material.dispose();
      lineMaterial.dispose();
      renderer.dispose();
      cameraRef.current = null;
      controlsRef.current = null;
      container.innerHTML = '';
    };
  }, []);

  const resetCamera = () => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    camera.position.copy(INITIAL_CAMERA);
    controls.target.set(0, 0, 0.8);
    controls.update();
  };

  return (
    <main ref={appRef} className="screen">
      <div className="bg-grid" />
      <header className="top-frame">
        <HeaderFrame />
        <div className="title-box">
          <h1>Bộ não dữ liệu thông minh tỉnh Gia Lai</h1>
          <span>GIA LAI SMART BRAIN</span>
        </div>
      </header>

      <section className="center-stage">
        <div className="orbit-ring" />
        <div ref={containerRef} className="map-canvas" aria-label="Bản đồ 3D tỉnh Gia Lai mới" />
        <div className="heat-layer" aria-hidden="true">
          {heatPoints.map((point) => (
            <i
              key={point.label}
              className="heat-point"
              style={{ left: `${point.left}%`, top: `${point.top}%`, width: point.size, height: point.size }}
            >
              <span>{point.label}</span>
            </i>
          ))}
        </div>
        <div className="map-caption">
          <b>{mergedOldNames.join(' + ')}</b>
          <span>Kéo để xoay • Cuộn để zoom • Chuột phải để pan</span>
        </div>
      </section>

      <aside className="datav-column left-column">
        <section className="datav-panel tall">
          <div className="panel-title"><span /> Tổng quan sáp nhập</div>
          <div className="metric-grid">
            {metrics.map((metric) => (
              <article className="metric-card" key={metric.label}>
                <span>{metric.label}</span>
                <strong>{metric.value}</strong>
                <em>{metric.trend}</em>
              </article>
            ))}
          </div>
        </section>

        <section className="datav-panel">
          <div className="panel-title"><span /> Cơ cấu phát triển</div>
          <div className="bar-chart">
            {economyBars.map((item) => (
              <div className="bar-row" key={item.label}>
                <label>{item.label}</label>
                <div><i className="bar-fill" style={{ width: `${item.value}%` }} /></div>
                <b>{item.value}</b>
              </div>
            ))}
          </div>
        </section>
      </aside>

      <aside className="datav-column right-column">
        <section className="datav-panel radar-panel">
          <div className="panel-title"><span /> Chỉ số cân bằng vùng</div>
          <RadarChart />
        </section>

        <section className="datav-panel">
          <div className="panel-title"><span /> Cụm đô thị trọng điểm</div>
          <div className="rank-list">
            {districtBars.map((item, index) => (
              <div className="rank-item" key={item.label}>
                <em>{String(index + 1).padStart(2, '0')}</em>
                <span>{item.label}</span>
                <div><i style={{ width: `${item.value}%` }} /></div>
              </div>
            ))}
          </div>
        </section>
      </aside>

      <footer className="bottom-frame">
        <div className="timeline-item active">01  Nạp vn_geo.json</div>
        <div className="timeline-item active">02  Lọc Gia Lai + Bình Định</div>
        <div className="timeline-item active">03  Dựng khối 3D</div>
        <button type="button" onClick={resetCamera}>RESET CAMERA</button>
      </footer>
    </main>
  );
}
