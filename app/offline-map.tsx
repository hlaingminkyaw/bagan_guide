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

const W = 600;
const H = 420;
const COS_LAT = Math.cos((21.17 * Math.PI) / 180);
const BASE_MIN_LAT = 21.120;
const BASE_MAX_LAT = 21.212;
const BASE_MIN_LNG = 94.844;
const BASE_MAX_LNG = 94.952;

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
  const meters = 0.1 * 111320 * COS_LAT;
  return meters / Math.abs(x2 - x1);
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
}) {
  const fitPoints = useMemo(() => {
    const pts: [number, number][] = [origin];
    if (filter === 'all' && route.length) {
      route.forEach(p => pts.push([p.lat, p.lng]));
    } else if (places.length) {
      places.forEach(p => pts.push([p.lat, p.lng]));
    }
    if (userLocation) pts.push([userLocation.lat, userLocation.lng]);
    return pts;
  }, [origin, route, places, filter, userLocation]);

  const [view, setView] = useState(() => computeFit(fitPoints));
  const dragRef = useRef<{ id: number; startX: number; startY: number; tx: number; ty: number; moved: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setView(computeFit(fitPoints));
  }, [hotel.id, filter, route]);

  useEffect(() => {
    if (!focusTarget) return;
    const [fx, fy] = toBaseXY(focusTarget.lat, focusTarget.lng);
    setView(current => {
      const zoom = Math.max(current.zoom, 2.4);
      return { zoom, tx: W / 2 - fx * zoom, ty: H / 2 - fy * zoom };
    });
  }, [focusTarget]);

  function zoomBy(factor: number) {
    setView(current => {
      const nextZoom = Math.max(0.85, Math.min(5, current.zoom * factor));
      const ratio = nextZoom / current.zoom;
      return {
        zoom: nextZoom,
        tx: W / 2 - (W / 2 - current.tx) * ratio,
        ty: H / 2 - (H / 2 - current.ty) * ratio,
      };
    });
  }

  function onPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, tx: view.tx, ty: view.ty, moved: false };
  }

  function onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const dxPx = e.clientX - drag.startX;
    const dyPx = e.clientY - drag.startY;
    if (Math.hypot(dxPx, dyPx) > 6) drag.moved = true;
    const scaleX = W / Math.max(rect.width, 1);
    const scaleY = H / Math.max(rect.height, 1);
    setView(current => ({ ...current, tx: drag.tx + dxPx * scaleX, ty: drag.ty + dyPx * scaleY }));
  }

  function onPointerUp(e: React.PointerEvent<SVGSVGElement>) {
    if (dragRef.current?.id === e.pointerId) {
      setTimeout(() => { dragRef.current = null; }, 0);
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
  const returnFromXY = returnOrigin ? project(returnOrigin[0], returnOrigin[1]) : null;

  const userXY = userLocation ? project(userLocation.lat, userLocation.lng) : null;
  const accuracyPx = userLocation ? Math.min(80, Math.max(10, (userLocation.accuracy / metersPerBaseUnit()) * view.zoom)) : 0;

  return (
    <div className="offline-map-shell">
      <div className="offline-map-stage">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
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

          {/* Zone labels */}
          {ZONES.map(zone => {
            const [zx, zy] = project(zone.lat, zone.lng);
            return <text key={zone.label} x={zx} y={zy} fill="#76847c" fontSize={12} fontWeight={600} textAnchor="middle" opacity={0.8}>{zone.label}</text>;
          })}

          {/* Selected route polyline */}
          {filter === 'all' && routeCoords.length > 1 && (
            <polyline points={routePolyline} fill="none" stroke="#d58245" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />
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
              opacity={0.75}
            />
          )}

          {/* Visible places */}
          {places.map(place => {
            const [px, py] = project(place.lat, place.lng);
            const isSelected = selected === place.id;
            return (
              <g
                key={place.id}
                style={{ cursor: 'pointer' }}
                onClick={() => { if (!dragRef.current?.moved) onSelect(place.id); }}
              >
                <circle cx={px} cy={py} r={16} fill="transparent" />
                <circle
                  cx={px}
                  cy={py}
                  r={isSelected ? 9 : 6}
                  fill={COLORS[place.category] || '#676f87'}
                  stroke={isSelected ? '#18352d' : '#fff'}
                  strokeWidth={isSelected ? 3 : 2}
                />
              </g>
            );
          })}

          {/* Hotel pin */}
          <g style={{ cursor: 'pointer' }} onClick={() => { if (!dragRef.current?.moved) onSelect(hotel.id); }}>
            <circle cx={hotelX} cy={hotelY} r={16} fill="transparent" />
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
            const width = Math.min(180, Math.max(76, label.length * 8 + 20));
            return (
              <g pointerEvents="none">
                <rect x={sx - width / 2} y={sy - 33} width={width} height={21} rx={5} fill="#fffdf8" stroke="#18352d" strokeWidth={1.2} />
                <text x={sx} y={sy - 19} fill="#18352d" fontSize={11} fontWeight={600} textAnchor="middle">{label}</text>
              </g>
            );
          })()}

          {/* User live GPS pin (works offline via hardware GPS) */}
          {userXY && (
            <g pointerEvents="none">
              <circle cx={userXY[0]} cy={userXY[1]} r={accuracyPx} fill="#2673c7" fillOpacity={0.14} stroke="#2673c7" strokeWidth={1} />
              <circle cx={userXY[0]} cy={userXY[1]} r={7} fill="#2673c7" stroke="#fff" strokeWidth={2.5} />
            </g>
          )}
        </svg>

        <div className="offline-compass" aria-hidden="true">N ↑</div>
        <div className="offline-zoom-controls" aria-label="မြေပုံချဲ့/ချုံ့">
          <button type="button" onClick={() => zoomBy(1.35)} aria-label="ချဲ့ရန်">+</button>
          <button type="button" onClick={() => zoomBy(1 / 1.35)} aria-label="ချုံ့ရန်">−</button>
          <button type="button" onClick={() => setView(computeFit(fitPoints))} aria-label="အစပြန်ချိန်ရန်">⟲</button>
        </div>
      </div>

      <div className="offline-map-info">
        <div className="offline-return-row">
          <strong>Offline မြေပုံ · မျဉ်းဖြောင့်ဦးတည်ချက်</strong>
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
    </div>
  );
}
