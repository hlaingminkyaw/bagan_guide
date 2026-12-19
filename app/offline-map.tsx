'use client';
import { useEffect, useMemo, useRef, useState } from 'react';

type Point = { id: string; name_en: string; name_mm?: string; lat: number; lng: number; category: string };
type UserLocation = { lat: number; lng: number; accuracy: number };
type FocusTarget = { lat: number; lng: number };

const COLORS: Record<string, string> = {
  temple: '#a14b34',
  viewpoint: '#714aa0',
  restaurant: '#d68726',
  hotel: '#176b59',
  ebike_hub: '#2279a8',
  landmark: '#676f87',
};

const ZONES: { label: string; lat: number; lng: number }[] = [
  { label: 'ညောင်ဦး', lat: 21.196, lng: 94.906 },
  { label: 'ပုဂံဟောင်း', lat: 21.173, lng: 94.863 },
  { label: 'မင်းနန်သူ', lat: 21.158, lng: 94.892 },
  { label: 'မြင်းကပါ', lat: 21.151, lng: 94.861 },
  { label: 'ပုဂံမြို့သစ်', lat: 21.132, lng: 94.859 },
];

// Schematic Irrawaddy River centerline anchored west/north of Bagan's riverside landmarks
const RIVER_POINTS: [number, number][] = [
  [21.116, 94.841],
  [21.128, 94.846],
  [21.142, 94.849],
  [21.156, 94.850],
  [21.167, 94.849],
  [21.179, 94.854],
  [21.188, 94.867],
  [21.196, 94.882],
  [21.204, 94.901],
  [21.214, 94.922],
];

// Schematic main road corridors connecting Bagan's major zones & landmarks
const MAIN_ROADS: [number, number][][] = [
  // Anawrahta Road: Nyaung U -> Shwezigon -> Htilominlo -> Ananda -> Old Bagan
  [[21.195, 94.912], [21.194, 94.899], [21.193, 94.894], [21.179, 94.880], [21.174, 94.870], [21.172, 94.864], [21.174, 94.859]],
  // Old Bagan -> Myinkaba -> New Bagan -> Lawkananda
  [[21.172, 94.864], [21.166, 94.864], [21.160, 94.861], [21.153, 94.859], [21.145, 94.858], [21.133, 94.860], [21.128, 94.852]],
  // Nyaung U / Airport Road -> Bagan Sense -> Heritage -> Minnanthu -> New Bagan
  [[21.194, 94.900], [21.184, 94.910], [21.176, 94.917], [21.172, 94.923], [21.164, 94.906], [21.158, 94.892], [21.146, 94.885], [21.135, 94.865]],
  // Central Plain Connector: Ananda -> Dhammayangyi -> Sulamani -> Minnanthu
  [[21.171, 94.868], [21.163, 94.873], [21.165, 94.881], [21.160, 94.890], [21.162, 94.903]],
  // Southern link: Shwesandaw -> Dhammayangyi -> Dhammayazika
  [[21.164, 94.866], [21.162, 94.873], [21.146, 94.883]],
];

const W = 600;
const H = 440;
const COS_LAT = Math.cos((21.17 * Math.PI) / 180);
const BASE_MIN_LAT = 21.120;
const BASE_MAX_LAT = 21.212;
const BASE_MIN_LNG = 94.844;
const BASE_MAX_LNG = 94.952;
const MIN_ZOOM = 0.7;
const MAX_ZOOM = 8;

function toBaseXY(lat: number, lng: number): [number, number] {
  const spanX = (BASE_MAX_LNG - BASE_MIN_LNG) * COS_LAT;
  const spanY = BASE_MAX_LAT - BASE_MIN_LAT;
  const scale = Math.min((W - 60) / spanX, (H - 60) / spanY);
  const padX = (W - spanX * scale) / 2;
  const padY = (H - spanY * scale) / 2;
  const x = padX + (lng - BASE_MIN_LNG) * COS_LAT * scale;
  const y = padY + (BASE_MAX_LAT - lat) * scale;
  return [x, y];
}

function metersPerBaseUnit() {
  const [x1] = toBaseXY(21.17, 94.85);
  const [x2] = toBaseXY(21.17, 94.95);
  return (0.1 * 111320 * COS_LAT) / Math.abs(x2 - x1);
}

function haversineKm(a: [number, number], b: [number, number]) {
  const r = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function compassMM(from: [number, number], to: [number, number]) {
  const dLng = ((to[1] - from[1]) * Math.PI) / 180;
  const lat1 = (from[0] * Math.PI) / 180;
  const lat2 = (to[0] * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const dirs = ['မြောက်', 'အရှေ့မြောက်', 'အရှေ့', 'အရှေ့တောင်', 'တောင်', 'အနောက်တောင်', 'အနောက်', 'အနောက်မြောက်'];
  return dirs[Math.round(deg / 45) % 8];
}

function computeFit(points: [number, number][]) {
  if (!points.length) return { zoom: 1, tx: 0, ty: 0 };
  const coords = points.map(([lat, lng]) => toBaseXY(lat, lng));
  const minX = Math.min(...coords.map(c => c[0]));
  const maxX = Math.max(...coords.map(c => c[0]));
  const minY = Math.min(...coords.map(c => c[1]));
  const maxY = Math.max(...coords.map(c => c[1]));
  const spanX = Math.max(maxX - minX, 70);
  const spanY = Math.max(maxY - minY, 70);
  const zoom = Math.max(1, Math.min(3.5, Math.min((W - 96) / spanX, (H - 96) / spanY)));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return { zoom, tx: W / 2 - cx * zoom, ty: H / 2 - cy * zoom };
}

export default function OfflineMap({
  hotel,
  roundTrip,
  places,
  route,
  selected,
  onSelect,
  origin,
  userLocation,
  focusTarget,
  filter,
  locationCenterTick,
  baganCenterTick,
  fullscreen,
}: {
  hotel: { id: string; name: string };
  roundTrip: boolean;
  places: Point[];
  route: Point[];
  selected?: string;
  onSelect: (id: string) => void;
  origin: [number, number];
  userLocation?: UserLocation;
  focusTarget?: FocusTarget;
  filter: string;
  locationCenterTick: number;
  baganCenterTick: number;
  fullscreen: boolean;
}) {
  const userInBagan = userLocation ? haversineKm([userLocation.lat, userLocation.lng], origin) <= 25 : false;

  const fitPoints = useMemo(() => {
    const pts: [number, number][] = [origin];
    if (filter === 'all' && route.length) {
      route.forEach(p => pts.push([p.lat, p.lng]));
    } else if (places.length) {
      places.forEach(p => pts.push([p.lat, p.lng]));
    }
    if (userLocation && userInBagan) pts.push([userLocation.lat, userLocation.lng]);
    return pts;
  }, [origin, route, places, filter, userLocation, userInBagan]);

  const [view, setView] = useState(() => computeFit(fitPoints));
  const viewRef = useRef(view);
  viewRef.current = view;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    mode: 'pan' | 'pinch';
    startX: number;
    startY: number;
    startDist: number;
    startView: { zoom: number; tx: number; ty: number };
    moved: boolean;
  } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  useEffect(() => {
    setView(computeFit(fitPoints));
  }, [hotel.id, filter, route, baganCenterTick]);

  useEffect(() => {
    if (!focusTarget) return;
    const [fx, fy] = toBaseXY(focusTarget.lat, focusTarget.lng);
    setView(current => {
      const zoom = Math.max(current.zoom, 2.8);
      return { zoom, tx: W / 2 - fx * zoom, ty: H / 2 - fy * zoom };
    });
  }, [focusTarget]);

  useEffect(() => {
    if (!locationCenterTick || !userLocation || !userInBagan) return;
    const [ux, uy] = toBaseXY(userLocation.lat, userLocation.lng);
    setView(current => {
      const zoom = Math.max(current.zoom, 2.8);
      return { zoom, tx: W / 2 - ux * zoom, ty: H / 2 - uy * zoom };
    });
  }, [locationCenterTick, userLocation, userInBagan]);

  // Mouse wheel / trackpad zoom on desktop
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * W;
      const sy = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * H;
      const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
      setView(current => {
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current.zoom * factor));
        const ratio = nextZoom / current.zoom;
        return {
          zoom: nextZoom,
          tx: sx - (sx - current.tx) * ratio,
          ty: sy - (sy - current.ty) * ratio,
        };
      });
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  function clientToSvg(clientX: number, clientY: number): [number, number] {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return [W / 2, H / 2];
    return [((clientX - rect.left) / rect.width) * W, ((clientY - rect.top) / rect.height) * H];
  }

  function zoomAt(factor: number, anchorX = W / 2, anchorY = H / 2) {
    setView(current => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current.zoom * factor));
      const ratio = nextZoom / current.zoom;
      return {
        zoom: nextZoom,
        tx: anchorX - (anchorX - current.tx) * ratio,
        ty: anchorY - (anchorY - current.ty) * ratio,
      };
    });
  }

  function initGesture() {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 1) {
      gestureRef.current = {
        mode: 'pan',
        startX: pts[0].x,
        startY: pts[0].y,
        startDist: 0,
        startView: { ...viewRef.current },
        moved: false,
      };
    } else if (pts.length >= 2) {
      const mx = (pts[0].x + pts[1].x) / 2;
      const my = (pts[0].y + pts[1].y) / 2;
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      gestureRef.current = {
        mode: 'pinch',
        startX: mx,
        startY: my,
        startDist: dist,
        startView: { ...viewRef.current },
        moved: true,
      };
    } else {
      gestureRef.current = null;
    }
  }

  function onPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    initGesture();
  }

  function onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gesture = gestureRef.current;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!gesture || !rect || !rect.width || !rect.height) return;

    const pts = Array.from(pointersRef.current.values());
    if (gesture.mode === 'pinch' && pts.length >= 2) {
      const mx = (pts[0].x + pts[1].x) / 2;
      const my = (pts[0].y + pts[1].y) / 2;
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const [startSvgX, startSvgY] = clientToSvg(gesture.startX, gesture.startY);
      const [curSvgX, curSvgY] = clientToSvg(mx, my);
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, gesture.startView.zoom * (dist / gesture.startDist)));
      const ratio = nextZoom / gesture.startView.zoom;
      setView({
        zoom: nextZoom,
        tx: curSvgX - (startSvgX - gesture.startView.tx) * ratio,
        ty: curSvgY - (startSvgY - gesture.startView.ty) * ratio,
      });
    } else if (gesture.mode === 'pan' && pts.length === 1) {
      const dxPx = pts[0].x - gesture.startX;
      const dyPx = pts[0].y - gesture.startY;
      if (Math.hypot(dxPx, dyPx) > 7) gesture.moved = true;
      const scaleX = W / rect.width;
      const scaleY = H / rect.height;
      setView({
        zoom: gesture.startView.zoom,
        tx: gesture.startView.tx + dxPx * scaleX,
        ty: gesture.startView.ty + dyPx * scaleY,
      });
    }
  }

  function onPointerUp(e: React.PointerEvent<SVGSVGElement>) {
    const wasTap = gestureRef.current?.mode === 'pan' && !gestureRef.current.moved;
    pointersRef.current.delete(e.pointerId);

    if (wasTap && pointersRef.current.size === 0 && !(e.target as Element).closest('[data-pin="true"]')) {
      const now = Date.now();
      const prev = lastTapRef.current;
      if (prev && now - prev.time < 320 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 36) {
        const [ax, ay] = clientToSvg(e.clientX, e.clientY);
        zoomAt(1.65, ax, ay);
        lastTapRef.current = null;
      } else {
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
      }
    }

    if (pointersRef.current.size > 0) {
      initGesture();
    } else {
      setTimeout(() => { gestureRef.current = null; }, 0);
    }
  }

  function project(lat: number, lng: number): [number, number] {
    const [bx, by] = toBaseXY(lat, lng);
    return [bx * view.zoom + view.tx, by * view.zoom + view.ty];
  }

  const riverPath = RIVER_POINTS.map(([lat, lng], i) => {
    const [x, y] = project(lat, lng);
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  const roadPaths = MAIN_ROADS.map(road =>
    road.map(([lat, lng], i) => {
      const [x, y] = project(lat, lng);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ')
  );

  const routeCoords: [number, number][] = route.length ? [origin, ...route.map(p => [p.lat, p.lng] as [number, number])] : [];
  if (roundTrip && routeCoords.length) routeCoords.push(origin);
  const routePolyline = routeCoords.map(([lat, lng]) => project(lat, lng).map(n => n.toFixed(1)).join(',')).join(' ');

  const [hotelX, hotelY] = project(origin[0], origin[1]);
  const selectedPlace = places.find(p => p.id === selected) || route.find(p => p.id === selected);
  const returnOrigin: [number, number] | null = userLocation
    ? [userLocation.lat, userLocation.lng]
    : selectedPlace && selectedPlace.id !== hotel.id
      ? [selectedPlace.lat, selectedPlace.lng]
      : null;

  const returnDistance = returnOrigin ? haversineKm(returnOrigin, origin) : null;
  const returnBearing = returnOrigin ? compassMM(returnOrigin, origin) : null;
  const returnFromXY = returnOrigin && (!userLocation || userInBagan) ? project(returnOrigin[0], returnOrigin[1]) : null;

  const userXY = userLocation && userInBagan ? project(userLocation.lat, userLocation.lng) : null;
  const accuracyPx = userLocation && userInBagan ? Math.min(80, Math.max(10, (userLocation.accuracy / metersPerBaseUnit()) * view.zoom)) : 0;

  return (
    <div className={fullscreen ? 'offline-map-shell offline-map-shell-full' : 'offline-map-shell'}>
      <div className="offline-map-stage">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="xMidYMid slice"
          className="offline-svg"
          role="img"
          aria-label="Offline Bagan map"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <rect x={0} y={0} width={W} height={H} fill="#ebe6d8" />

          {/* Subtle coordinate grid */}
          {[21.13, 21.15, 21.17, 21.19, 21.21].map(lat => {
            const [, y] = project(lat, 94.88);
            return <line key={`lat-${lat}`} x1={0} y1={y} x2={W} y2={y} stroke="#ded8c7" strokeWidth={1} />;
          })}
          {[94.85, 94.87, 94.89, 94.91, 94.93, 94.95].map(lng => {
            const [x] = project(21.17, lng);
            return <line key={`lng-${lng}`} x1={x} y1={0} x2={x} y2={H} stroke="#ded8c7" strokeWidth={1} />;
          })}

          {/* Schematic Irrawaddy River */}
          <path d={riverPath} fill="none" stroke="#b9d4dd" strokeWidth={Math.max(18, 22 * view.zoom)} strokeLinecap="round" strokeLinejoin="round" />
          <path d={riverPath} fill="none" stroke="#9fc3d0" strokeWidth={2} strokeDasharray="6 6" />
          {(() => {
            const [rx, ry] = project(21.168, 94.849);
            return <text x={rx} y={ry} fill="#3f6b7a" fontSize={11} fontWeight={600} textAnchor="middle" transform={`rotate(-72 ${rx} ${ry})`}>ဧရာဝတီမြစ်</text>;
          })()}

          {/* Schematic main paved corridors */}
          {roadPaths.map((d, i) => (
            <g key={`road-${i}`}>
              <path d={d} fill="none" stroke="#d4cbb8" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
              <path d={d} fill="none" stroke="#fffaf0" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          ))}

          {/* Zone labels */}
          {ZONES.map(zone => {
            const [zx, zy] = project(zone.lat, zone.lng);
            return <text key={zone.label} x={zx} y={zy} fill="#76847c" fontSize={12} fontWeight={600} textAnchor="middle" opacity={0.85}>{zone.label}</text>;
          })}

          {/* Selected route polyline */}
          {filter === 'all' && routeCoords.length > 1 && (
            <polyline points={routePolyline} fill="none" stroke="#d58245" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" opacity={0.92} />
          )}

          {/* Return-to-hotel dashed straight-line bearing */}
          {returnFromXY && (
            <line
              x1={returnFromXY[0]}
              y1={returnFromXY[1]}
              x2={hotelX}
              y2={hotelY}
              stroke="#18352d"
              strokeWidth={2}
              strokeDasharray="6 5"
              opacity={0.78}
            />
          )}

          {/* Visible places */}
          {places.map(place => {
            const [px, py] = project(place.lat, place.lng);
            const isSelected = selected === place.id;
            return (
              <g
                key={place.id}
                data-pin="true"
                style={{ cursor: 'pointer' }}
                onClick={() => { if (!gestureRef.current?.moved) onSelect(place.id); }}
              >
                <circle cx={px} cy={py} r={18} fill="transparent" />
                <circle
                  cx={px}
                  cy={py}
                  r={isSelected ? 9 : 6.5}
                  fill={COLORS[place.category] || '#676f87'}
                  stroke={isSelected ? '#18352d' : '#fff'}
                  strokeWidth={isSelected ? 3 : 2}
                />
              </g>
            );
          })}

          {/* Hotel pin */}
          <g data-pin="true" style={{ cursor: 'pointer' }} onClick={() => { if (!gestureRef.current?.moved) onSelect(hotel.id); }}>
            <circle cx={hotelX} cy={hotelY} r={18} fill="transparent" />
            <circle cx={hotelX} cy={hotelY} r={9} fill="#18352d" stroke="#f6f1e7" strokeWidth={3} />
            <rect x={hotelX - 64} y={hotelY - 34} width={128} height={20} rx={5} fill="#18352d" opacity={0.92} />
            <text x={hotelX} y={hotelY - 20} fill="#f8f2e8" fontSize={10} fontWeight={600} textAnchor="middle">
              {hotel.name.length > 20 ? hotel.name.slice(0, 19) + '…' : hotel.name}
            </text>
          </g>

          {/* Selected place label */}
          {selectedPlace && selectedPlace.id !== hotel.id && (() => {
            const [sx, sy] = project(selectedPlace.lat, selectedPlace.lng);
            const label = selectedPlace.name_mm || selectedPlace.name_en;
            const width = Math.min(188, Math.max(78, label.length * 8 + 20));
            return (
              <g pointerEvents="none">
                <rect x={sx - width / 2} y={sy - 34} width={width} height={22} rx={5} fill="#fffdf8" stroke="#18352d" strokeWidth={1.3} />
                <text x={sx} y={sy - 19} fill="#18352d" fontSize={11} fontWeight={600} textAnchor="middle">{label}</text>
              </g>
            );
          })()}

          {/* User live GPS pin (when inside Bagan area) */}
          {userXY && (
            <g pointerEvents="none">
              <circle cx={userXY[0]} cy={userXY[1]} r={accuracyPx} fill="#2673c7" fillOpacity={0.14} stroke="#2673c7" strokeWidth={1} />
              <circle cx={userXY[0]} cy={userXY[1]} r={7.5} fill="#2673c7" stroke="#fff" strokeWidth={2.5} />
              <rect x={userXY[0] - 46} y={userXY[1] - 32} width={92} height={19} rx={5} fill="#2673c7" opacity={0.94} />
              <text x={userXY[0]} y={userXY[1] - 19} fill="#fff" fontSize={10} fontWeight={600} textAnchor="middle">ကျွန်ုပ်၏နေရာ</text>
            </g>
          )}
        </svg>

        <div className="offline-compass" aria-hidden="true">N ↑ · {view.zoom.toFixed(1)}×</div>
        {userLocation && !userInBagan && (
          <div className="offline-outside-badge" role="status">
            GPS ရပြီး · ပုဂံပြင်ပ (ဟိုတယ်သို့ {returnBearing} · {returnDistance?.toFixed(1)} km)
          </div>
        )}
        <div className="offline-zoom-controls" aria-label="မြေပုံချဲ့/ချုံ့">
          <button type="button" onClick={() => zoomAt(1.4)} aria-label="ချဲ့ရန်">+</button>
          <button type="button" onClick={() => zoomAt(1 / 1.4)} aria-label="ချုံ့ရန်">−</button>
          <button type="button" onClick={() => setView(computeFit(fitPoints))} aria-label="အစပြန်ချိန်ရန်">⟲</button>
        </div>
      </div>

      {!fullscreen && (
        <div className="offline-map-info">
          <div className="offline-return-row">
            <strong>Offline မြေပုံ · လက်နှစ်ချောင်းဖြင့် ချဲ့/ချုံ့နိုင်</strong>
            {returnDistance !== null && returnBearing && (
              <span className="offline-return-pill">
                ဟိုတယ်သို့ ({userLocation ? 'GPS မှ' : 'ရွေးထားရာမှ'}): {returnBearing} · {returnDistance.toFixed(1)} km
              </span>
            )}
          </div>
          <p className="offline-route-line">{route.map(p => p.name_mm || p.name_en).join(' → ')}</p>
          <small>
            ဟိုတယ် GPS: {origin[0].toFixed(5)}, {origin[1].toFixed(5)}
            {userLocation && ` · လက်ရှိ GPS: ${userLocation.lat.toFixed(5)}, ${userLocation.lng.toFixed(5)} (±${Math.round(userLocation.accuracy)}m)`}
          </small>
        </div>
      )}
    </div>
  );
}
