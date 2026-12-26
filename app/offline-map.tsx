'use client';
import { useEffect, useRef, useState } from 'react';
import type { RoutePoint } from './road-route';
import { OFFLINE_ROAD_CORRIDORS } from './offline-router';

type Point = { id: string; name_en: string; name_mm?: string; lat: number; lng: number; category: string };
type UserLocation = { lat: number; lng: number; accuracy: number };
type FocusTarget = { lat: number; lng: number; tick?: number };
type Camera = { centerLat: number; centerLng: number; scale: number };

const COLORS: Record<string, string> = {
  temple: '#a14b34',
  viewpoint: '#714aa0',
  restaurant: '#d68726',
  hotel: '#176b59',
  ebike_hub: '#2279a8',
  landmark: '#676f87',
};

const MAJOR_PLACE_IDS = new Set([
  'shwezigon',
  'ananda',
  'bu_hpaya',
  'thatbyinnyu',
  'dhammayangyi',
  'sulamani',
  'htilominlo',
  'lawkananda',
  'shwesandaw',
  'manuha',
  'tant_kyi_taung',
  'tu_ywin_taung_pagoda',
  'nat_thamee_kan_bar',
  'tha_beik_hmauk',
  'hgnet_pyit_taung_temple',
  'mingalarzedi_pagoda',
]);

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

// Bagan road corridors shared with offline-router.ts so offline routes align on-road
const MAIN_ROADS: [number, number][][] = OFFLINE_ROAD_CORRIDORS;

const COS_LAT = Math.cos((21.17 * Math.PI) / 180);
const MIN_SCALE = 1500; // px per deg lat
const MAX_SCALE = 60000;
const BASE_SCALE = 3600;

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

function projectPoint(lat: number, lng: number, cam: Camera, w: number, h: number): [number, number] {
  return [
    w / 2 + (lng - cam.centerLng) * COS_LAT * cam.scale,
    h / 2 - (lat - cam.centerLat) * cam.scale,
  ];
}

function unprojectPoint(x: number, y: number, cam: Camera, w: number, h: number): [number, number] {
  return [
    cam.centerLat - (y - h / 2) / cam.scale,
    cam.centerLng + (x - w / 2) / (COS_LAT * cam.scale),
  ];
}

function fitCamera(points: [number, number][], w: number, h: number): Camera {
  if (!points.length) return { centerLat: 21.168, centerLng: 94.885, scale: BASE_SCALE };
  const lats = points.map(p => p[0]);
  const lngs = points.map(p => p[1]);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const spanLat = Math.max(maxLat - minLat, 0.015);
  const spanLng = Math.max((maxLng - minLng) * COS_LAT, 0.015);
  const usableW = Math.max(120, w - 108);
  const usableH = Math.max(120, h - 116);
  const scale = Math.max(MIN_SCALE, Math.min(14000, Math.min(usableW / spanLng, usableH / spanLat)));
  return {
    centerLat: (minLat + maxLat) / 2,
    centerLng: (minLng + maxLng) / 2,
    scale,
  };
}

export default function OfflineMap({
  hotel,
  routeId,
  roundTrip,
  places,
  route,
  tripStops,
  routeStart,
  alongRoutePlaces = [],
  roadLines,
  areaBounds,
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
  routeId: string;
  roundTrip: boolean;
  places: Point[];
  route: Point[];
  tripStops: Point[];
  routeStart?: Point;
  alongRoutePlaces?: Point[];
  roadLines?: RoutePoint[][];
  areaBounds?: [number, number][];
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
  const stageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [size, setSize] = useState({ w: 360, h: 380 });
  const sizeRef = useRef(size);
  sizeRef.current = size;

  const userInBagan = userLocation ? haversineKm([userLocation.lat, userLocation.lng], origin) <= 25 : false;

  function currentFitPoints(): [number, number][] {
    if (areaBounds) return areaBounds;
    const pts: [number, number][] = [origin];
    if (filter === 'all' && route.length) {
      route.forEach(p => pts.push([p.lat, p.lng]));
    } else if (places.length) {
      places.forEach(p => pts.push([p.lat, p.lng]));
    }
    return pts;
  }

  const [camera, setCamera] = useState<Camera>(() => fitCamera(currentFitPoints(), 360, 380));
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  // Measure actual stage pixel dimensions 1:1 (eliminates aspect/slice misalignment on iPhone portrait & fullscreen)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize(prev =>
          Math.abs(prev.w - rect.width) > 1 || Math.abs(prev.h - rect.height) > 1
            ? { w: Math.round(rect.width), h: Math.round(rect.height) }
            : prev
        );
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fullscreen]);

  // Refit ONLY when hotel, routeId, filter, or explicit Reset changes — NEVER when tapping a pin!
  const didInitialFit = useRef(false);
  useEffect(() => {
    const { w, h } = sizeRef.current;
    setCamera(fitCamera(currentFitPoints(), w, h));
    didInitialFit.current = true;
  }, [hotel.id, routeId, filter, areaBounds, baganCenterTick]);

  // One-time refit once real ResizeObserver width is known on mount
  const didResizeFit = useRef(false);
  useEffect(() => {
    if (!didResizeFit.current && size.w !== 360) {
      didResizeFit.current = true;
      setCamera(fitCamera(currentFitPoints(), size.w, size.h));
    }
  }, [size.w, size.h]);

  // Center on external focusTarget (search result or nearby card tap)
  useEffect(() => {
    if (!focusTarget) return;
    setCamera(current => ({
      centerLat: focusTarget.lat,
      centerLng: focusTarget.lng,
      scale: Math.max(current.scale, 11000),
    }));
  }, [focusTarget]);

  // Center on live GPS when locked or user taps "ကျွန်ုပ်နေရာ"
  useEffect(() => {
    if (!locationCenterTick || !userLocation || !userInBagan) return;
    setCamera(current => ({
      centerLat: userLocation.lat,
      centerLng: userLocation.lng,
      scale: Math.max(current.scale, 11000),
    }));
  }, [locationCenterTick, userLocation, userInBagan]);

  // Mouse wheel / trackpad zoom
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.25 : 1 / 1.25;
      zoomAround(factor, x, y);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  function zoomAround(factor: number, x: number, y: number) {
    const { w, h } = sizeRef.current;
    setCamera(current => {
      const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, current.scale * factor));
      const [anchorLat, anchorLng] = unprojectPoint(x, y, current, w, h);
      return {
        scale: nextScale,
        centerLat: anchorLat + (y - h / 2) / nextScale,
        centerLng: anchorLng - (x - w / 2) / (COS_LAT * nextScale),
      };
    });
  }

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    mode: 'pan' | 'pinch';
    startX: number;
    startY: number;
    startDist: number;
    anchorLat: number;
    anchorLng: number;
    startCam: Camera;
    moved: boolean;
  } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  function localXY(clientX: number, clientY: number): [number, number] {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return [sizeRef.current.w / 2, sizeRef.current.h / 2];
    return [clientX - rect.left, clientY - rect.top];
  }

  function initGesture() {
    const pts = Array.from(pointersRef.current.values());
    const { w, h } = sizeRef.current;
    const cam = cameraRef.current;
    if (pts.length === 1) {
      const [lx, ly] = localXY(pts[0].x, pts[0].y);
      const [anchorLat, anchorLng] = unprojectPoint(lx, ly, cam, w, h);
      gestureRef.current = {
        mode: 'pan',
        startX: lx,
        startY: ly,
        startDist: 0,
        anchorLat,
        anchorLng,
        startCam: { ...cam },
        moved: false,
      };
    } else if (pts.length >= 2) {
      const [x0, y0] = localXY(pts[0].x, pts[0].y);
      const [x1, y1] = localXY(pts[1].x, pts[1].y);
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      const dist = Math.max(10, Math.hypot(x1 - x0, y1 - y0));
      const [anchorLat, anchorLng] = unprojectPoint(mx, my, cam, w, h);
      gestureRef.current = {
        mode: 'pinch',
        startX: mx,
        startY: my,
        startDist: dist,
        anchorLat,
        anchorLng,
        startCam: { ...cam },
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
    const g = gestureRef.current;
    if (!g) return;
    const { w, h } = sizeRef.current;
    const pts = Array.from(pointersRef.current.values());

    if (g.mode === 'pinch' && pts.length >= 2) {
      const [x0, y0] = localXY(pts[0].x, pts[0].y);
      const [x1, y1] = localXY(pts[1].x, pts[1].y);
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      const dist = Math.max(10, Math.hypot(x1 - x0, y1 - y0));
      const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, g.startCam.scale * (dist / g.startDist)));
      setCamera({
        scale: nextScale,
        centerLat: g.anchorLat + (my - h / 2) / nextScale,
        centerLng: g.anchorLng - (mx - w / 2) / (COS_LAT * nextScale),
      });
    } else if (g.mode === 'pan' && pts.length === 1) {
      const [lx, ly] = localXY(pts[0].x, pts[0].y);
      const dx = lx - g.startX;
      const dy = ly - g.startY;
      if (Math.hypot(dx, dy) > 8) g.moved = true;
      setCamera({
        scale: g.startCam.scale,
        centerLat: g.startCam.centerLat + dy / g.startCam.scale,
        centerLng: g.startCam.centerLng - dx / (COS_LAT * g.startCam.scale),
      });
    }
  }

  function findClosestPin(tapX: number, tapY: number): string | null {
    const { w, h } = sizeRef.current;
    const cam = cameraRef.current;
    let bestId: string | null = null;
    let bestDist = 34; // generous 34px touch radius for effortless 1-tap selection

    const [hx, hy] = projectPoint(origin[0], origin[1], cam, w, h);
    const hotelDist = Math.hypot(hx - tapX, hy - tapY);
    if (hotelDist <= bestDist) {
      bestDist = hotelDist;
      bestId = hotel.id;
    }

    for (const place of [...places, ...tripStops]) {
      const [px, py] = projectPoint(place.lat, place.lng, cam, w, h);
      const d = Math.hypot(px - tapX, py - tapY);
      if (d < bestDist) {
        bestDist = d;
        bestId = place.id;
      }
    }
    return bestId;
  }

  function onPointerUp(e: React.PointerEvent<SVGSVGElement>) {
    const wasTap = gestureRef.current?.mode === 'pan' && !gestureRef.current.moved;
    pointersRef.current.delete(e.pointerId);

    if (wasTap && pointersRef.current.size === 0) {
      const [tapX, tapY] = localXY(e.clientX, e.clientY);
      const hitId = findClosestPin(tapX, tapY);
      if (hitId) {
        onSelect(hitId);
        lastTapRef.current = null;
      } else {
        const now = Date.now();
        const prev = lastTapRef.current;
        if (prev && now - prev.time < 320 && Math.hypot(tapX - prev.x, tapY - prev.y) < 36) {
          zoomAround(1.75, tapX, tapY);
          lastTapRef.current = null;
        } else {
          lastTapRef.current = { time: now, x: tapX, y: tapY };
        }
      }
    }

    if (pointersRef.current.size > 0) {
      initGesture();
    } else {
      gestureRef.current = null;
    }
  }

  const { w, h } = size;
  const project = (lat: number, lng: number) => projectPoint(lat, lng, camera, w, h);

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
  const roadPath = roadLines?.map(points => points.map(([lat, lng], index) => {
    const [x, y] = project(lat, lng);
    return `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ')).join(' ');

  const [hotelX, hotelY] = project(origin[0], origin[1]);
  const selectedPlace = places.find(p => p.id === selected) || route.find(p => p.id === selected) || tripStops.find(p => p.id === selected);
  const returnOrigin: [number, number] | null = userLocation
    ? [userLocation.lat, userLocation.lng]
    : selectedPlace && selectedPlace.id !== hotel.id
      ? [selectedPlace.lat, selectedPlace.lng]
      : null;

  const returnDistance = returnOrigin ? haversineKm(returnOrigin, origin) : null;
  const returnBearing = returnOrigin ? compassMM(returnOrigin, origin) : null;
  const returnFromXY = returnOrigin && (!userLocation || userInBagan) ? project(returnOrigin[0], returnOrigin[1]) : null;

  const userXY = userLocation && userInBagan ? project(userLocation.lat, userLocation.lng) : null;
  const accuracyPx = userLocation && userInBagan ? Math.min(80, Math.max(10, (userLocation.accuracy / 111320) * camera.scale)) : 0;

  // Render unselected pins first, selected pin last so it is always on top
  const orderedPlaces = places.filter(p => p.id !== selected);
  if (selectedPlace && selectedPlace.id !== hotel.id && places.some(p => p.id === selectedPlace.id)) {
    orderedPlaces.push(selectedPlace);
  }

  return (
    <div className={fullscreen ? 'offline-map-shell offline-map-shell-full' : 'offline-map-shell'}>
      <div ref={stageRef} className="offline-map-stage">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${w} ${h}`}
          className="offline-svg"
          role="img"
          aria-label="Offline Bagan map"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <rect x={0} y={0} width={w} height={h} fill="#ebe6d8" />

          {/* Subtle coordinate grid */}
          {[21.13, 21.15, 21.17, 21.19, 21.21].map(lat => {
            const [, y] = project(lat, 94.88);
            return <line key={`lat-${lat}`} x1={0} y1={y} x2={w} y2={y} stroke="#ded8c7" strokeWidth={1} />;
          })}
          {[94.85, 94.87, 94.89, 94.91, 94.93, 94.95].map(lng => {
            const [x] = project(21.17, lng);
            return <line key={`lng-${lng}`} x1={x} y1={0} x2={x} y2={h} stroke="#ded8c7" strokeWidth={1} />;
          })}

          {/* Schematic Irrawaddy River */}
          <path d={riverPath} fill="none" stroke="#b9d4dd" strokeWidth={Math.max(18, Math.min(64, (camera.scale / BASE_SCALE) * 20))} strokeLinecap="round" strokeLinejoin="round" />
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
          {roadPath && <g fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
            <path d={roadPath} stroke="#fffdf8" strokeWidth={8} />
            <path d={roadPath} className="road-route-line" stroke="#a14b34" strokeWidth={5} />
          </g>}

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

          {/* Visible places (nearest-pin hit testing handled in onPointerUp — zero overlapping hit traps) */}
          {orderedPlaces.map(place => {
            const [px, py] = project(place.lat, place.lng);
            const isSelected = selected === place.id;
            return (
              <circle
                key={place.id}
                cx={px}
                cy={py}
                r={isSelected ? 9.5 : 6.5}
                fill={COLORS[place.category] || '#676f87'}
                stroke={isSelected ? '#18352d' : '#fff'}
                strokeWidth={isSelected ? 3 : 2}
                pointerEvents="none"
              />
            );
          })}

          {/* Hotel pin */}
          <g pointerEvents="none">
            <circle cx={hotelX} cy={hotelY} r={9} fill="#18352d" stroke="#f6f1e7" strokeWidth={3} />
            {(() => {
              const label = hotel.name.length > 20 ? hotel.name.slice(0, 19) + '…' : hotel.name;
              const boxW = 128;
              const bx = Math.max(8, Math.min(w - boxW - 8, hotelX - boxW / 2));
              const by = Math.max(8, hotelY - 34);
              return (
                <>
                  <rect x={bx} y={by} width={boxW} height={20} rx={5} fill="#18352d" opacity={0.92} />
                  <text x={bx + boxW / 2} y={by + 14} fill="#f8f2e8" fontSize={10} fontWeight={600} textAnchor="middle">{label}</text>
                </>
              );
            })()}
          </g>

          {routeStart && routeStart.id !== hotel.id && !tripStops.some(p => p.id === routeStart.id) && (() => {
            const [sx, sy] = project(routeStart.lat, routeStart.lng);
            return <g className="offline-trip-stop-marker is-start" pointerEvents="none">
              <circle cx={sx} cy={sy} r={13} />
              <text x={sx} y={sy} textAnchor="middle" dominantBaseline="central">စ</text>
            </g>;
          })()}

          {tripStops.map((place, index) => {
            const [x, y] = project(place.lat, place.lng);
            return <g key={place.id} className="offline-trip-stop-marker" pointerEvents="none">
              <circle cx={x} cy={y} r={13} />
              <text x={x} y={y} textAnchor="middle" dominantBaseline="central">{index + 1}</text>
            </g>;
          })}

          {/* Non-overlapping labels for trip stops, along-route places, and visible Bagan pagodas */}
          {(() => {
            type Box = { x1: number; y1: number; x2: number; y2: number };
            const occupied: Box[] = [
              { x1: hotelX - 70, y1: hotelY - 38, x2: hotelX + 70, y2: hotelY + 12 },
              // Reserve top-right compass badge and bottom-right zoom controls
              { x1: w - 110, y1: 0, x2: w, y2: 38 },
              { x1: w - 58, y1: h - 144, x2: w, y2: h },
            ];
            if (selectedPlace && selectedPlace.id !== hotel.id) {
              const [sx, sy] = project(selectedPlace.lat, selectedPlace.lng);
              occupied.push({ x1: sx - 80, y1: sy - 40, x2: sx + 80, y2: sy + 16 });
            }
            const overlaps = (a: Box, b: Box) => !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
            const items: { id: string; place: Point; text: string; isStop: boolean; subtle?: boolean }[] = [];
            const seen = new Set<string>();
            tripStops.forEach((p, i) => {
              if (p.id === selected || p.id === hotel.id || seen.has(p.id)) return;
              seen.add(p.id);
              items.push({ id: `s-${p.id}`, place: p, text: `${i + 1}. ${p.name_mm || p.name_en}`, isStop: true });
            });
            alongRoutePlaces.forEach(p => {
              if (p.id === selected || p.id === hotel.id || seen.has(p.id)) return;
              seen.add(p.id);
              items.push({ id: `a-${p.id}`, place: p, text: p.name_mm || p.name_en, isStop: false });
            });
            // Show major Bagan pagodas & viewpoints first, then remaining visible places as user zooms in
            places.forEach(p => {
              if (!MAJOR_PLACE_IDS.has(p.id) || p.id === selected || p.id === hotel.id || seen.has(p.id)) return;
              seen.add(p.id);
              items.push({ id: `m-${p.id}`, place: p, text: p.name_mm || p.name_en, isStop: false, subtle: true });
            });
            places.forEach(p => {
              if (p.id === selected || p.id === hotel.id || seen.has(p.id)) return;
              seen.add(p.id);
              items.push({ id: `p-${p.id}`, place: p, text: p.name_mm || p.name_en, isStop: false, subtle: true });
            });
            return items.map(item => {
              const [px, py] = project(item.place.lat, item.place.lng);
              if (px < 10 || px > w - 30 || py < 14 || py > h - 14) return null;
              const label = item.text.length > 15 ? item.text.slice(0, 14) + '…' : item.text;
              const boxW = Math.min(132, Math.max(52, label.length * 7.0 + 12));
              const bx = Math.max(6, Math.min(w - boxW - 6, px + 12));
              const by = Math.max(6, Math.min(h - 24, py - 10));
              const box: Box = { x1: bx, y1: by, x2: bx + boxW, y2: by + 18 };
              if (occupied.some(o => overlaps(o, box))) return null;
              occupied.push({ x1: box.x1 - 4, y1: box.y1 - 4, x2: box.x2 + 4, y2: box.y2 + 4 });
              return (
                <g key={item.id} pointerEvents="none">
                  <rect x={bx} y={by} width={boxW} height={18} rx={5} fill={item.isStop ? '#18352d' : '#fffdf8'} fillOpacity={item.subtle ? 0.88 : 0.94} stroke={item.isStop ? '#fffdf8' : '#18352d'} strokeOpacity={item.isStop ? 0.85 : item.subtle ? 0.22 : 0.35} strokeWidth={1} />
                  <text x={bx + boxW / 2} y={by + 12.5} fill={item.isStop ? '#f8f2e8' : '#18352d'} fontSize={item.subtle ? 9.5 : 10} fontWeight={item.subtle ? 500 : 600} textAnchor="middle">{label}</text>
                </g>
              );
            });
          })()}

          {/* Selected place label (clamped inside stage so never cut off on narrow iPhones) */}
          {selectedPlace && selectedPlace.id !== hotel.id && (() => {
            const [sx, sy] = project(selectedPlace.lat, selectedPlace.lng);
            const label = selectedPlace.name_mm || selectedPlace.name_en;
            const boxW = Math.min(w - 16, Math.max(84, label.length * 8.2 + 22));
            const bx = Math.max(8, Math.min(w - boxW - 8, sx - boxW / 2));
            const by = sy < 44 ? sy + 14 : sy - 35;
            return (
              <g pointerEvents="none">
                <rect x={bx} y={by} width={boxW} height={22} rx={5} fill="#fffdf8" stroke="#18352d" strokeWidth={1.4} />
                <text x={bx + boxW / 2} y={by + 15} fill="#18352d" fontSize={11} fontWeight={600} textAnchor="middle">{label}</text>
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

        <div className="offline-compass" aria-hidden="true">N ↑ · {(camera.scale / BASE_SCALE).toFixed(1)}×</div>
        {userLocation && !userInBagan && (
          <div className="offline-outside-badge" role="status">
            GPS ရပြီး · ပုဂံပြင်ပ (ဟိုတယ်သို့ {returnBearing} · {returnDistance?.toFixed(1)} km)
          </div>
        )}
        <div className="offline-zoom-controls" aria-label="မြေပုံချဲ့/ချုံ့">
          <button type="button" onClick={() => zoomAround(1.45, w / 2, h / 2)} aria-label="ချဲ့ရန်">+</button>
          <button type="button" onClick={() => zoomAround(1 / 1.45, w / 2, h / 2)} aria-label="ချုံ့ရန်">−</button>
          <button type="button" onClick={() => setCamera(fitCamera(currentFitPoints(), w, h))} aria-label="အစပြန်ချိန်ရန်">⟲</button>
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
          {route.length > 0 && <p className="offline-route-line">{route.map(p => p.name_mm || p.name_en).join(' → ')}</p>}
          <small>
            ဟိုတယ် GPS: {origin[0].toFixed(5)}, {origin[1].toFixed(5)}
            {userLocation && ` · လက်ရှိ GPS: ${userLocation.lat.toFixed(5)}, ${userLocation.lng.toFixed(5)} (±${Math.round(userLocation.accuracy)}m)`}
          </small>
        </div>
      )}
    </div>
  );
}
