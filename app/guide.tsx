'use client';
import dynamic from 'next/dynamic';
import data from '../data/bagan.json';
import { RegisterSW } from './register-sw';
import OfflineMap from './offline-map';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatMinutes, maxRoadStops, totalLegMinutes, travelModes, travelTime } from './road-route';
import type { RoadRoute, RoutePoint, TravelMode } from './road-route';
import { computeOfflineRoadRoute } from './offline-router';

const BaganMap = dynamic(() => import('./map'), { ssr: false, loading: () => <div className="map-loading">မြေပုံ ဖွင့်နေသည်…</div> });
type Category = 'all'|'temple'|'viewpoint'|'restaurant'|'hotel'|'ebike_hub'|'landmark'|'favorites';
type Place = typeof data.places[number];
type RouteSource = 'online' | 'cached' | 'offline';
type RoadRequest =
  | { key: string; status: 'loading' }
  | { key: string; status: 'ready'; route: RoadRoute; source: RouteSource; fallbackNotice?: boolean }
  | { key: string; status: 'error'; code: string };
type CachedRoadEntry = { route: RoadRoute; savedAt: number };
type RouteOriginMode = 'stops' | 'gps' | 'start';
const roadErrors: Record<string, string> = {
  'no-route': 'ဒီသွားလာပုံအတွက် လမ်းကြောင်း မတွေ့ပါ။ တခြားသွားလာပုံကို ရွေးပြီး စမ်းကြည့်ပါ။',
  'outside-bagan': 'လက်ရှိ GPS သည် ပုဂံဧရိယာပြင်ပတွင် ရှိနေပါသည်။ ပုဂံရောက်သည့်အခါ လက်ရှိတည်နေရာမှ တိုက်ရိုက်တွက်နိုင်ပါမည်။',
  busy: 'လမ်းကြောင်းဝန်ဆောင်မှု အလုပ်များနေပါတယ်။ ခဏစောင့်ပြီး ပြန်တွက်ပါ။',
  unavailable: 'လမ်းကြောင်း မတွက်နိုင်သေးပါ။ ခဏနေမှ ပြန်စမ်းပါ။',
};
function inBaganArea(point: { lat: number; lng: number }) {
  return point.lat >= 20.9 && point.lat <= 21.35 && point.lng >= 94.65 && point.lng <= 95.15;
}
const placesById = new Map(data.places.map(place => [place.id, place]));
const noRoute: Place[] = [];
const personalTripKey = 'bagan-personal-trip';
const personalStartKey = 'bagan-personal-start';
const roadCacheKey = 'bagan-road-cache-v1';
const travelModeKey = 'bagan-travel-mode';
const originModeKey = 'bagan-origin-mode';
const maxCachedRoadRoutes = 15;
const categories: {id:Category; label:string}[] = [
  {id:'all',label:'အားလုံး'}, {id:'temple',label:'ဘုရား'}, {id:'viewpoint',label:'ရှုခင်း'},
  {id:'restaurant',label:'စားသောက်ဆိုင်'}, {id:'hotel',label:'ဟိုတယ်'},
  {id:'ebike_hub',label:'E-bike'}, {id:'landmark',label:'အထင်ကရနေရာ'}, {id:'favorites',label:'သိမ်းထားသောနေရာ'},
];
const categoryColors: Partial<Record<Category,string>> = {temple:'#a14b34',viewpoint:'#714aa0',restaurant:'#d68726',hotel:'#176b59',ebike_hub:'#2279a8',landmark:'#676f87'};
const restaurantDirectory = [
  {name:'Sanon Restaurant', area:'ညောင်ဦး · Pyu Saw Hti လမ်း', mapQuery:'Sanon Restaurant Bagan Myanmar'},
  {name:'Mahar Bagan Restaurant', area:'ပုဂံမြို့သစ် · Khayee လမ်း', mapQuery:'Mahar Bagan Restaurant Bagan Myanmar'},
  {name:'Queen Restaurant', area:'ညောင်ဦးနှင့် ပုဂံဟောင်းကြား · Wetkyi-Inn', mapQuery:'Queen Restaurant Bagan Myanmar'},
];
const routeTitles: Record<string, string> = {
  four_tooth_relics: 'စွယ်တော်လေးဆူ ဘုရားဖူးခရီးစဉ်',
};
const routeNotes: Record<string, string> = {
  four_tooth_relics: 'Bagan Sense Hotel မှ စတင်၍ စွယ်တော်လေးဆူ ဖူးမြော်ရန် ခရီးစဉ်။ တန့်ကြည့်တောင်စေတီသည် ဧရာဝတီမြစ်တစ်ဖက်ကမ်းတွင် ရှိသဖြင့် မြစ်ကူးစက်လှေ/ကားလမ်းနှင့် တောင်တက်ချိန်ကို ကြိုတင်စီစဉ်ပါ။',
};
function routeTitle(id: string, title: string) { return routeTitles[id] || title; }
function routeNote(id: string, note: string) { return routeNotes[id] || note; }
const zoneLabels: Record<string, string> = {
  nyaung_u: 'ညောင်ဦး',
  old_bagan: 'ပုဂံဟောင်း',
  minnanthu: 'မင်းနန်သူ',
  myinkaba: 'မြင်းကပါ',
  new_bagan: 'ပုဂံမြို့သစ်',
};
const categoryLabels: Record<string, string> = {
  temple: 'ဘုရား',
  viewpoint: 'ရှုခင်း',
  restaurant: 'စားသောက်ဆိုင်',
  hotel: 'ဟိုတယ်',
  ebike_hub: 'E-bike',
  landmark: 'အထင်ကရနေရာ',
};
const timeLabels: Record<string,string> = {'Check with reception':'ဧည့်ကြိုကောင်တာမှာ မေးရန်',Daylight:'နေ့ခင်းဘက်', 'Late afternoon':'ညနေပိုင်း',Morning:'မနက်ပိုင်း','Early morning':'မနက်စောစော',Sunset:'နေဝင်ချိန်','Sunrise or dusk':'နေထွက်ချိန် သို့မဟုတ် ညနေစောင်း'};
function km(a:[number,number], b:[number,number]) { const r=6371, dLat=(b[0]-a[0])*Math.PI/180, dLng=(b[1]-a[1])*Math.PI/180; const x=Math.sin(dLat/2)**2+Math.cos(a[0]*Math.PI/180)*Math.cos(b[0]*Math.PI/180)*Math.sin(dLng/2)**2; return 2*r*Math.atan2(Math.sqrt(x),Math.sqrt(1-x)); }
function routeProximity(point: [number, number], lines: RoutePoint[][]) {
  const cosLat = Math.cos(point[0] * Math.PI / 180);
  const kx = 111.32 * cosLat;
  const ky = 111.32;
  let bestDistSq = Infinity;
  let bestOrder = 0;
  for (let legIdx = 0; legIdx < lines.length; legIdx++) {
    const leg = lines[legIdx];
    for (let i = 0; i < leg.length - 1; i++) {
      const [aLat, aLng] = leg[i];
      const [bLat, bLng] = leg[i + 1];
      const dx = (bLng - aLng) * kx;
      const dy = (bLat - aLat) * ky;
      const px = (point[1] - aLng) * kx;
      const py = (point[0] - aLat) * ky;
      const lenSq = dx * dx + dy * dy;
      const t = lenSq > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq)) : 0;
      const cx = px - t * dx;
      const cy = py - t * dy;
      const dSq = cx * cx + cy * cy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestOrder = legIdx * 10000 + i + t;
      }
    }
  }
  return { distKm: Math.sqrt(bestDistSq), order: bestOrder };
}
function directionsTo(destination: Place, origin?: { lat: number; lng: number }) {
  const start = origin && (origin.lat !== destination.lat || origin.lng !== destination.lng)
    ? `&origin=${origin.lat},${origin.lng}`
    : '';
  return `https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}${start}`;
}
export default function Guide() {
  const [hotelId, setHotelId] = useState(data.meta.default_hotel_id); const [routeId, setRouteId] = useState(data.ebike_routes[0].id); const [selectedId, setSelectedId] = useState(data.ebike_routes[0].stops[0].place_id); const [filter, setFilter] = useState<Category>('all');
  const [query, setQuery] = useState('');
  const [online, setOnline] = useState(true);
  const [userLocation, setUserLocation] = useState<{lat:number;lng:number;accuracy:number}>();
  const [focusTarget, setFocusTarget] = useState<{lat:number;lng:number;tick:number}>();
  const [locationMessage, setLocationMessage] = useState('');
  const [locating, setLocating] = useState(false);
  const [locationCenterTick, setLocationCenterTick] = useState(0);
  const [baganCenterTick, setBaganCenterTick] = useState(0);
  const [categoryFitTick, setCategoryFitTick] = useState(0);
  const [mapFullscreen, setMapFullscreen] = useState(false);
  const locationWatch = useRef<number | null>(null);
  const gotFirstLock = useRef(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [visited, setVisited] = useState<string[]>([]);
  const [personal, setPersonal] = useState(false);
  const [startId, setStartId] = useState<string>();
  const [radiusKm, setRadiusKm] = useState(0);
  const [tripIds, setTripIds] = useState<string[]>([]);
  const [routeOriginMode, setRouteOriginMode] = useState<RouteOriginMode>('stops');
  const [showWholeTrip, setShowWholeTrip] = useState(false);
  const [travelMode, setTravelMode] = useState<TravelMode>('ebike');
  const [roadRequest, setRoadRequest] = useState<RoadRequest>();
  const [roadCache, setRoadCache] = useState<Record<string, CachedRoadEntry>>({});
  const roadController = useRef<AbortController | null>(null);
  useEffect(() => () => roadController.current?.abort(), []);
  useEffect(() => {
    try { setFavorites(JSON.parse(localStorage.getItem('bagan-favorites') || '[]')); } catch { setFavorites([]); }
    try { setVisited(JSON.parse(localStorage.getItem('bagan-visited') || '[]')); } catch { setVisited([]); }
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(personalTripKey) || '[]');
      if (Array.isArray(saved)) {
        setTripIds(Array.from(new Set(saved.filter((id): id is string => typeof id === 'string' && placesById.has(id)))));
      }
    } catch {}
    try {
      const savedStart = localStorage.getItem(personalStartKey);
      if (savedStart && placesById.has(savedStart)) setStartId(savedStart);
    } catch {}
    try {
      const savedMode = localStorage.getItem(travelModeKey);
      if (savedMode && Object.hasOwn(travelModes, savedMode)) setTravelMode(savedMode as TravelMode);
    } catch {}
    try {
      const savedOrigin = localStorage.getItem(originModeKey);
      if (savedOrigin === 'stops' || savedOrigin === 'gps' || savedOrigin === 'start') setRouteOriginMode(savedOrigin);
    } catch {}
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(roadCacheKey) || '{}');
      if (parsed && typeof parsed === 'object') setRoadCache(parsed as Record<string, CachedRoadEntry>);
    } catch {}
  }, []);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  useEffect(() => {
    if (!mapFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setMapFullscreen(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mapFullscreen]);
  useEffect(() => () => { if (locationWatch.current !== null) navigator.geolocation.clearWatch(locationWatch.current); }, []);
  function stopLocation() {
    if (locationWatch.current !== null) {
      navigator.geolocation.clearWatch(locationWatch.current);
      locationWatch.current = null;
    }
    gotFirstLock.current = false;
    setLocating(false);
    setUserLocation(undefined);
    setLocationMessage('');
  }
  function startLocationWatch(highAccuracy: boolean) {
    if (locationWatch.current !== null) {
      navigator.geolocation.clearWatch(locationWatch.current);
      locationWatch.current = null;
    }
    locationWatch.current = navigator.geolocation.watchPosition(
      position => {
        setUserLocation({lat:position.coords.latitude,lng:position.coords.longitude,accuracy:position.coords.accuracy});
        setLocationMessage('');
        if (!gotFirstLock.current) {
          gotFirstLock.current = true;
          setLocationCenterTick(tick => tick + 1);
        }
      },
      error => {
        if (error.code === 1) {
          stopLocation();
          setLocationMessage('တည်နေရာခွင့်ပြုချက် ပိတ်ထားသည်။ iPhone Settings → Privacy → Location Services → Safari တွင် Allow ဖွင့်ပါ။');
          return;
        }
        if (highAccuracy) {
          setLocationMessage('GPS ချိတ်ဆက်နေသည်…');
          startLocationWatch(false);
          return;
        }
        stopLocation();
        setLocationMessage('GPS signal မရသေးပါ။ အပြင်ဘက် (မိုးကောင်းကင်မြင်ရသည့်နေရာ) တွင် ပြန်စမ်းပါ။');
      },
      highAccuracy
        ? {enableHighAccuracy:true,maximumAge:30000,timeout:12000}
        : {enableHighAccuracy:false,maximumAge:120000,timeout:20000}
    );
  }
  function enableLocation() {
    if (locating || locationWatch.current !== null) return;
    if (!navigator.geolocation) { setLocationMessage('ဤ browser တွင် တည်နေရာမရနိုင်ပါ။'); return; }
    if (!window.isSecureContext) { setLocationMessage('HTTPS ဖြင့် ဖွင့်မှသာ တည်နေရာ ရနိုင်ပါမည်။'); return; }
    setFocusTarget(undefined);
    setLocating(true);
    gotFirstLock.current = false;
    setLocationMessage('တည်နေရာ ရယူနေသည်…');
    startLocationWatch(true);
  }
  function toggleLocation() {
    if (locating || locationWatch.current !== null) {
      stopLocation();
      return;
    }
    enableLocation();
  }
  function toggleFavorite(id: string) {
    setFavorites(current => {
      const next = current.includes(id) ? current.filter(value => value !== id) : [...current, id];
      localStorage.setItem('bagan-favorites', JSON.stringify(next));
      return next;
    });
  }
  function toggleVisited(id: string) {
    setVisited(current => {
      const next = current.includes(id) ? current.filter(value => value !== id) : [...current, id];
      localStorage.setItem('bagan-visited', JSON.stringify(next));
      return next;
    });
  }
  const hotel = data.hotels.find(h => h.id === hotelId)!; const ride = data.ebike_routes.find(r => r.id === routeId); const route = ride ?? data.reference_routes.find(r=>r.id===routeId)!;
  const routePlaces = useMemo(() => route.stops.map(s => data.places.find(p => p.id === s.place_id)!).filter(Boolean), [route]);
  const selected = placesById.get(selectedId) || routePlaces[0];
  const tripStart = placesById.get(startId ?? hotelId)!;
  const tripStops = useMemo(() => tripIds.map(id => placesById.get(id)!), [tripIds]);
  const gpsInBagan = !!(userLocation && inBaganArea(userLocation));
  const effectiveOriginMode: RouteOriginMode =
    tripIds.length === 1 && routeOriginMode === 'stops'
      ? (gpsInBagan ? 'gps' : 'start')
      : routeOriginMode;
  const useGpsStart = effectiveOriginMode === 'gps';
  const useStartPlace = effectiveOriginMode === 'start';
  const hasOriginLeg = useGpsStart || useStartPlace;
  const routeIds = useMemo(
    () => (useStartPlace ? [tripStart.id, ...tripIds] : tripIds),
    [useStartPlace, tripStart.id, tripIds]
  );
  const roadKey = JSON.stringify([travelMode, effectiveOriginMode, ...routeIds]);
  const cachedRoad = personal && effectiveOriginMode !== 'gps' ? roadCache[roadKey]?.route : undefined;
  const currentRoad: RoadRequest | undefined = personal
    ? (roadRequest?.key === roadKey
        ? roadRequest
        : cachedRoad
          ? { key: roadKey, status: 'ready', route: cachedRoad, source: 'cached' }
          : undefined)
    : undefined;
  const roadRoute = currentRoad?.status === 'ready' ? currentRoad.route : undefined;
  const roadSource = currentRoad?.status === 'ready' ? currentRoad.source : undefined;
  const roadLines = useMemo(() => roadRoute?.legs.map(leg => leg.points).filter(points => points.length > 1), [roadRoute]);
  const areaBounds = useMemo<[number, number][] | undefined>(() => {
    if (!personal) return;
    if (radiusKm <= 0) {
      return data.places.map(place => [place.lat, place.lng] as [number, number]);
    }
    const latOffset = radiusKm * 180 / (6371 * Math.PI);
    const lngOffset = latOffset / Math.cos(tripStart.lat * Math.PI / 180);
    return [
      [tripStart.lat - latOffset, tripStart.lng - lngOffset],
      [tripStart.lat + latOffset, tripStart.lng + lngOffset],
    ];
  }, [personal, radiusKm, tripStart]);
  const mapBounds = useMemo<[number, number][] | undefined>(() => {
    if (personal && showWholeTrip && tripStops.length) {
      const boundCoords: [number, number][] = [
        ...(useStartPlace ? [[tripStart.lat, tripStart.lng] as [number, number]] : []),
        ...tripStops.map(place => [place.lat, place.lng] as [number, number]),
      ];
      return roadLines ? boundCoords.concat(roadLines.flat()) : boundCoords;
    }
    return areaBounds;
  }, [personal, showWholeTrip, useStartPlace, tripStops, tripStart, areaBounds, roadLines]);
  const categoryPlaces = useMemo(() => data.places.filter(p =>
    filter === 'all' || (filter === 'favorites' ? favorites.includes(p.id) : p.category === filter)
  ), [filter, favorites]);
  const searchMatches = useMemo(() => {
    const raw = query.trim().toLocaleLowerCase();
    if (!raw) return data.places;
    const compact = raw.replace(/\s+/g, '');
    return data.places.filter(p => {
      const hay = `${p.name_mm || ''} ${p.name_en}`.toLocaleLowerCase();
      return hay.includes(raw) || hay.replace(/\s+/g, '').includes(compact);
    });
  }, [query]);
  const visible = categoryPlaces;
  const nearby = useMemo(() => {
    const origin = personal ? tripStart : userLocation ?? hotel;
    const results = visible
      .filter(place => place.id !== (personal ? tripStart.id : hotelId) && (filter !== 'all' || place.category !== 'hotel'))
      .map(place => ({place, distance: km([origin.lat, origin.lng], [place.lat, place.lng])}))
      .sort((a,b) => a.distance - b.distance);
    if (!personal) return results.slice(0,6);
    return radiusKm > 0 ? results.filter(result => result.distance <= radiusKm) : results;
  }, [visible, personal, tripStart, userLocation, hotel, hotelId, radiusKm, filter]);
  const mapPlaces = useMemo(() => {
    const base = personal ? [tripStart, ...visible] : visible;
    const withSelected = selected ? [...base, selected] : base;
    const seen = new Set<string>();
    return withSelected.filter(place => {
      if (place.id === hotelId || seen.has(place.id)) return false;
      seen.add(place.id);
      return true;
    });
  }, [personal, tripStart, visible, selected, hotelId]);
  const alongRoutePlaces = useMemo(() => {
    if (!personal || !roadLines || roadLines.length === 0) return noRoute;
    const excluded = new Set<string>(routeIds);
    return visible
      .filter(place => !excluded.has(place.id) && (filter !== 'all' || place.category !== 'hotel'))
      .map(place => ({ place, ...routeProximity([place.lat, place.lng], roadLines) }))
      .filter(item => item.distKm <= 0.25)
      .sort((a, b) => a.order - b.order)
      .map(item => item.place);
  }, [personal, roadLines, visible, routeIds, filter]);
  const mapRoute = personal ? noRoute : routePlaces;
  function selectRoute(id: string) {
    if (personal) setFocusTarget(undefined);
    setPersonal(false);
    setRouteId(id);
  }
  function selectTripStart(id: string) {
    setStartId(id);
    try { localStorage.setItem(personalStartKey, id); } catch {}
    setSelectedId(id);
    setFilter('all');
    setQuery('');
    setFocusTarget(undefined);
    setShowWholeTrip(false);
  }
  function selectMapPlace(id: string) {
    setSelectedId(id);
  }
  function openPersonalTrip() {
    if (personal) return;
    setPersonal(true);
    selectTripStart(tripStart.id);
  }
  function persistRoadCache(key: string, route: RoadRoute) {
    setRoadCache(current => {
      const next: Record<string, CachedRoadEntry> = { ...current, [key]: { route, savedAt: Date.now() } };
      const keys = Object.keys(next);
      if (keys.length > maxCachedRoadRoutes) {
        keys
          .sort((a, b) => next[a].savedAt - next[b].savedAt)
          .slice(0, keys.length - maxCachedRoadRoutes)
          .forEach(oldKey => { delete next[oldKey]; });
      }
      try { localStorage.setItem(roadCacheKey, JSON.stringify(next)); } catch {}
      return next;
    });
  }
  function chooseTravelMode(mode: TravelMode) {
    setTravelMode(mode);
    try { localStorage.setItem(travelModeKey, mode); } catch {}
  }
  function chooseRouteOriginMode(mode: RouteOriginMode) {
    setRouteOriginMode(mode);
    try { localStorage.setItem(originModeKey, mode); } catch {}
    if (mode === 'gps' && !userLocation) enableLocation();
  }
  async function calculateRoadRoute() {
    if (useGpsStart) {
      if (!userLocation) {
        enableLocation();
        return;
      }
      if (!gpsInBagan) {
        setRoadRequest({ key: roadKey, status: 'error', code: 'outside-bagan' });
        return;
      }
    }
    const waypoints: [number, number][] = [
      ...(useGpsStart && userLocation ? [[userLocation.lat, userLocation.lng] as [number, number]] : []),
      ...(useStartPlace ? [[tripStart.lat, tripStart.lng] as [number, number]] : []),
      ...tripStops.map(place => [place.lat, place.lng] as [number, number]),
    ];
    if (waypoints.length < 2) return;

    roadController.current?.abort();
    setFocusTarget(undefined);
    setShowWholeTrip(true);

    if (!online) {
      if (cachedRoad) {
        setRoadRequest({ key: roadKey, status: 'ready', route: cachedRoad, source: 'cached' });
        return;
      }
      const offlineRoute = computeOfflineRoadRoute(waypoints, travelMode);
      setRoadRequest({ key: roadKey, status: 'ready', route: offlineRoute, source: 'offline' });
      return;
    }

    const controller = new AbortController();
    roadController.current = controller;
    setRoadRequest({ key: roadKey, status: 'loading' });

    try {
      const payload = useGpsStart && userLocation
        ? { start: { lat: userLocation.lat, lng: userLocation.lng }, ids: tripIds, mode: travelMode }
        : { ids: routeIds, mode: travelMode };
      const response = await fetch('/api/road-route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (response.ok) {
        const route: RoadRoute = await response.json();
        if (!controller.signal.aborted) {
          if (effectiveOriginMode !== 'gps') persistRoadCache(roadKey, route);
          setRoadRequest({ key: roadKey, status: 'ready', route, source: 'online' });
        }
      } else {
        const result = await response.json().catch(() => ({}));
        if (!controller.signal.aborted) {
          if (result.error === 'outside-bagan' || result.error === 'invalid-trip' || result.error === 'busy') {
            setRoadRequest({ key: roadKey, status: 'error', code: result.error });
          } else {
            const fallback = cachedRoad ?? computeOfflineRoadRoute(waypoints, travelMode);
            setRoadRequest({
              key: roadKey,
              status: 'ready',
              route: fallback,
              source: cachedRoad ? 'cached' : 'offline',
              fallbackNotice: true,
            });
          }
        }
      }
    } catch {
      if (!controller.signal.aborted) {
        const fallback = cachedRoad ?? computeOfflineRoadRoute(waypoints, travelMode);
        setRoadRequest({
          key: roadKey,
          status: 'ready',
          route: fallback,
          source: cachedRoad ? 'cached' : 'offline',
          fallbackNotice: true,
        });
      }
    }
  }
  function saveTrip(next: string[]) {
    setTripIds(next);
    if (next.length === 0) setShowWholeTrip(false);
    try { localStorage.setItem(personalTripKey, JSON.stringify(next)); } catch {}
  }
  function toggleTripStop(id: string) {
    saveTrip(tripIds.includes(id) ? tripIds.filter(stopId => stopId !== id) : [...tripIds, id]);
  }
  function moveTripStop(index: number, offset: number) {
    const next = [...tripIds];
    const [id] = next.splice(index, 1);
    next.splice(index + offset, 0, id);
    saveTrip(next);
  }
  function showPlaceDetails(id: string) {
    setSelectedId(id);
    requestAnimationFrame(() => document.querySelector('.drawer')?.scrollIntoView({block:'nearest',behavior:'smooth'}));
  }
  function showPlaceOnMap(id:string) {
    const place=data.places.find(item=>item.id===id);
    if (!place) return;
    if (filter !== 'all' && (filter === 'favorites' ? !favorites.includes(id) : place.category !== filter)) {
      setFilter('all');
    }
    setSelectedId(id);
    setFocusTarget({lat:place.lat,lng:place.lng,tick:Date.now()});
    if (window.matchMedia('(max-width: 600px)').matches) requestAnimationFrame(()=>document.querySelector('.map-wrap')?.scrollIntoView({block:'start',behavior:'smooth'}));
  }
  function chooseCategory(next:Category) {
    setFilter(next);
    setQuery('');
    setFocusTarget(undefined);
    setCategoryFitTick(t => t + 1);
    const first=data.places.find(place=>next==='favorites'?favorites.includes(place.id):next==='all'||place.category===next);
    if (!personal && first && next!=='all') setSelectedId(first.id);
  }
  function loopDistance(loop: typeof data.ebike_routes[number]) {
    const points = [hotel, ...loop.stops.map(stop => data.places.find(p => p.id === stop.place_id)!), hotel];
    return points.slice(1).reduce((total, point, i) =>
      total + km([points[i].lat, points[i].lng], [point.lat, point.lng]), 0).toFixed(1);
  }
  const returnLink = `https://www.google.com/maps/dir/?api=1&destination=${hotel.lat},${hotel.lng}`;
  const mapsLink = personal
    ? directionsTo(selected, useGpsStart && userLocation ? userLocation : useStartPlace ? tripStart : undefined)
    : `https://www.google.com/maps/dir/?api=1&origin=${(gpsInBagan && userLocation ? userLocation : hotel).lat},${(gpsInBagan && userLocation ? userLocation : hotel).lng}&destination=${selected.lat},${selected.lng}&travelmode=bicycling`;
  return <main>
    <header className="app-header"><h1>ပုဂံခရီးလမ်းညွှန်</h1><span>တက်ရောက်ခွင့်ရှိသောဘုရားများသာ တက်ပါ</span></header>
    <div className="warning-banner" role="alert"><strong>⚠️ သတိပေးချက် —</strong> ည ၇:၀၀ နာရီနောက်ပိုင်း တစ်ယောက်တည်း အပြင်မသွားပါနှင့်။ လုံခြုံရေးအရ အန္တရာယ်ရှိနိုင်သောကြောင့် လမ်းမီးမရှိသော နေရာများနှင့် သဲလမ်းများကို ရှောင်၍ မမှောင်မီ ဟိုတယ်သို့ ပြန်ပါ။</div>
    <RegisterSW />
    {!online && <div className="offline-banner" role="status">အင်တာနက်မရှိပါ။ Offline မြေပုံ၊ ကိုယ်ပိုင်ခရီးစဉ်၊ ဟိုတယ်ပြန်ဦးတည်ချက်နှင့် နေရာမှတ်စုများကို ဆက်သုံးနိုင်သည်။</div>}
    <section className="controls">
      <div className="trip-mode">
        <div className="segmented" role="group" aria-label="ခရီးစဉ်ပုံစံ">
          {data.ebike_routes.map(r => <button key={r.id} type="button" className={!personal && r.id===routeId?'active':''} aria-pressed={!personal && r.id===routeId} onClick={()=>selectRoute(r.id)}>စွယ်တော်လေးဆူ</button>)}
          <button type="button" className={personal?'active':''} aria-pressed={personal} onClick={openPersonalTrip}>ကိုယ်ပိုင်ခရီးစဉ်</button>
        </div>
      </div>
      {personal ? <div className="trip-start">
        <label htmlFor="trip-start">စတင်မည့်နေရာ</label>
        <select id="trip-start" value={tripStart.id} onChange={e => selectTripStart(e.target.value)}>
          {data.places.map(place => <option key={place.id} value={place.id}>{place.name_mm || place.name_en}{place.name_mm && ` · ${place.name_en}`}</option>)}
        </select>
        <a className="hotel-return-link" href={returnLink} target="_blank" rel="noreferrer">{hotel.name} သို့ လမ်းညွှန် ↗</a>
      </div> : <>
        <div className="hotel-control">
          <label htmlFor="hotel">စတင်မည့်ဟိုတယ်</label>
          <select id="hotel" value={hotelId} onChange={e => setHotelId(e.target.value)}>{data.hotels.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select>
          <a className="hotel-return-link" href={returnLink} target="_blank" rel="noreferrer">ဟိုတယ်သို့ လမ်းညွှန် ↗</a>
        </div>
        {ride && <>
          <div className="ride-stat"><b>{loopDistance(ride)} ကီလိုမီတာ</b><span>အသွားအပြန် မျဉ်းဖြောင့်အကွာအဝေး</span></div>
          <div className="ride-stat"><b>စေတီ {ride.stops.length} ဆူ</b><span>တစ်နေ့တာ · မွန်းမတည့်မီ ဖူးမြော်ရန်</span></div>
        </>}
      </>}
    </section>
    <section className="place-search" aria-label="နေရာရှာဖွေရန်">
      <label htmlFor="place-query">နေရာရှာရန်</label>
      <input
        id="place-query"
        type="search"
        value={query}
        onChange={e=>setQuery(e.target.value)}
        onKeyDown={e=>{
          if (e.key === 'Enter' && query.trim() && searchMatches.length > 0) {
            e.preventDefault();
            showPlaceOnMap(searchMatches[0].id);
            setQuery('');
          }
        }}
        placeholder={personal ? 'နေရာရှာရန်' : 'ဘုရားအမည် (မြန်မာ / English)'}
      />
      <span>{searchMatches.length} နေရာ</span>
      {query.trim() && <div className="search-results">
        {(personal ? searchMatches : searchMatches.slice(0,8)).map(p=><button key={p.id} type="button" onClick={()=>{
          showPlaceOnMap(p.id);
          setQuery('');
        }}>{p.name_mm || p.name_en}{p.name_mm && <small>{p.name_en}</small>}</button>)}
        {searchMatches.length===0 && <p>ရှာဖွေမှုနှင့် ကိုက်ညီသည့်နေရာ မရှိပါ။</p>}
      </div>}
    </section>
    <section className="nearby" aria-label="အနီးဆုံးနေရာများ">
      <div className="nearby-title">
        <div>
          <strong>အနီးဆုံးနေရာများ</strong>
          <small>{personal ? `${tripStart.name_mm || tripStart.name_en} မှ · ${nearby.length} နေရာ` : userLocation ? 'လက်ရှိ GPS မှ' : 'ဟိုတယ်မှ'} · မျဉ်းဖြောင့်အကွာအဝေး</small>
        </div>
        {personal && <div className="segmented" role="group" aria-label="အနီးပတ်ဝန်းကျင် အကွာအဝေး">
          {[0,2,5].map(radius => <button key={radius} type="button" className={radius===radiusKm?'active':''} aria-pressed={radius===radiusKm} onClick={()=>{setFocusTarget(undefined);setShowWholeTrip(false);setRadiusKm(radius)}}>{radius===0?'အားလုံး':`${radius} km`}</button>)}
        </div>}
      </div>
      <div className="nearby-list">
        {nearby.map(({place,distance})=> personal ? (
          <div key={place.id} className="nearby-chip">
            <button type="button" className="nearby-chip-main" onClick={()=>showPlaceDetails(place.id)}><span>{place.name_mm || place.name_en}</span><small>{distance.toFixed(1)} km</small></button>
            <button type="button" className="nearby-chip-add" aria-pressed={tripIds.includes(place.id)} aria-label={tripIds.includes(place.id) ? `${place.name_mm || place.name_en} ကို ဖယ်ရန်` : `${place.name_mm || place.name_en} ကို စာရင်းထဲ ထည့်ရန်`} onClick={()=>toggleTripStop(place.id)}>{tripIds.includes(place.id) ? '✓' : '+'}</button>
          </div>
        ) : (
          <button key={place.id} type="button" onClick={()=>showPlaceOnMap(place.id)}><span>{place.name_mm || place.name_en}</span><small>{distance.toFixed(1)} km</small></button>
        ))}
        {nearby.length===0 && <span className="nearby-empty">{personal ? 'ရွေးထားသည့် အကွာအဝေးနှင့် အမျိုးအစားအတွင်း နေရာမရှိပါ။' : 'ဤစစ်ထုတ်မှုတွင် နေရာမရှိပါ။'}</span>}
      </div>
    </section>
    <section className="content-grid">
    <div className="left-column">
      {personal ? <section className="personal-plan" aria-labelledby="personal-plan-title">
        <h2 id="personal-plan-title">ကိုယ်ပိုင်ခရီးစဉ် ({tripStops.length})</h2>
        {tripStops.length === 0 ? <p>အနီးဆုံးနေရာမှ <strong>+</strong> နှိပ်၍ သို့မဟုတ် မြေပုံပေါ်မှ နေရာရွေးပြီး ထည့်နိုင်ပါသည်။</p> :
          <>
          <div className="road-panel-inline">
            <div className="road-modes" role="group" aria-label="သွားလာပုံ">
              {(Object.keys(travelModes) as TravelMode[]).map(mode => (
                <button key={mode} type="button" aria-pressed={travelMode === mode} onClick={() => chooseTravelMode(mode)}>
                  {travelModes[mode]}
                </button>
              ))}
            </div>
            <div className="road-origin-modes" role="group" aria-label="လမ်းကြောင်း စတင်မည့်ပုံစံ">
              {tripStops.length >= 2 && (
                <button type="button" aria-pressed={effectiveOriginMode === 'stops'} onClick={() => chooseRouteOriginMode('stops')}>
                  1 → 2 → 3
                </button>
              )}
              <button type="button" aria-pressed={effectiveOriginMode === 'gps'} onClick={() => chooseRouteOriginMode('gps')}>
                ◎ လက်ရှိနေရာမှ
              </button>
              <button type="button" aria-pressed={effectiveOriginMode === 'start'} onClick={() => chooseRouteOriginMode('start')}>
                စတင်မည့်နေရာမှ
              </button>
            </div>
            <div className="road-action-row">
              <button className="calculate-route" type="button" disabled={tripStops.length > maxRoadStops || currentRoad?.status === 'loading' || (useGpsStart && !gpsInBagan)} onClick={calculateRoadRoute}>
                {currentRoad?.status === 'loading' ? 'တွက်နေသည်…' : roadRoute ? (online && roadSource !== 'online' ? 'အွန်လိုင်း ပြန်တွက်ရန်' : 'ပြန်တွက်ရန်') : online ? 'လမ်းကြောင်းဖော်ရန်' : 'Offline လမ်းကြောင်းဖော်ရန်'}
              </button>
              <button className="trip-fit-toggle" type="button" aria-pressed={showWholeTrip} onClick={() => {
                setFocusTarget(undefined);
                setShowWholeTrip(value => !value);
              }}>{showWholeTrip ? 'အနီးပတ်ဝန်းကျင်' : 'ခရီးစဉ်တစ်ခုလုံး'}</button>
            </div>
            <div className="road-status" role="status">
              {roadRoute && (
                <p className="road-summary">
                  <strong>
                    {roadSource === 'offline' ? 'Offline ခန့်မှန်း' : roadSource === 'cached' ? 'သိမ်းထားသည့်လမ်းကြောင်း' : 'လမ်းအတိုင်း'} {roadRoute.distanceKm.toFixed(1)} km
                  </strong>
                  <span>ခန့်မှန်း {formatMinutes(totalLegMinutes(roadRoute.legs))}</span>
                </p>
              )}
              {roadRoute && roadSource === 'offline' && (
                <p className="road-source-note">
                  {currentRoad?.status === 'ready' && currentRoad.fallbackNotice
                    ? 'အင်တာနက်မတည်ငြိမ်သဖြင့် Offline လမ်းကြောင်း ခန့်မှန်းပြထားပါသည်။'
                    : 'Offline လမ်းမကြီးများအတိုင်း ခန့်မှန်းတွက်ထားပါသည်။ အွန်လိုင်းပြန်ရလျှင် တိကျသောလမ်းကြောင်း ပြန်တွက်နိုင်ပါသည်။'}
                </p>
              )}
              {!roadRoute && !online && <p className="road-source-note">Offline ဖြစ်နေသော်လည်း ခလုတ်နှိပ်၍ ခန့်မှန်းလမ်းကြောင်း ဖော်ကြည့်နိုင်ပါသည်။</p>}
              {useGpsStart && locating && !userLocation && <p>◎ လက်ရှိ GPS တည်နေရာ ရယူနေသည်…</p>}
              {useGpsStart && !locating && !userLocation && <p>{locationMessage || 'လက်ရှိတည်နေရာမှ တွက်ရန် GPS ခွင့်ပြုချက် ဖွင့်ပေးပါ။'}</p>}
              {useGpsStart && userLocation && !gpsInBagan && <p>{roadErrors['outside-bagan']}</p>}
              {tripStops.length > maxRoadStops && <p>လမ်းကြောင်းတွက်ရန် သွားမယ့်နေရာ {maxRoadStops} ခုအထိ ရွေးပါ။</p>}
              {currentRoad?.status === 'error' && !(useGpsStart && userLocation && !gpsInBagan) && <p>{roadErrors[currentRoad.code] || roadErrors.unavailable}</p>}
            </div>
          </div>
          {roadRoute && alongRoutePlaces.length > 0 && (
            <div className="along-route-box" aria-label="လမ်းတစ်လျှောက် နေရာများ">
              <strong>လမ်းတစ်လျှောက် နေရာများ ({alongRoutePlaces.length})</strong>
              <div className="along-route-list">
                {alongRoutePlaces.map(place => (
                  <div key={place.id} className={`nearby-chip${selectedId === place.id ? ' is-selected' : ''}`}>
                    <button type="button" className="nearby-chip-main" onClick={() => setSelectedId(place.id)}>
                      <span>{place.name_mm || place.name_en}</span>
                    </button>
                    <button type="button" className="nearby-chip-add" aria-label={`${place.name_mm || place.name_en} ကို စာရင်းထဲ ထည့်ရန်`} onClick={() => toggleTripStop(place.id)}>+</button>
                  </div>
                ))}
              </div>
            </div>
          )}
          <p>{roadRoute ? 'တစ်ဆင့်ချင်း လမ်းအတိုင်း အကွာအဝေးနှင့် ခန့်မှန်းကြာချိန်' : 'တစ်ဆင့်ချင်း မျဉ်းဖြောင့်အကွာအဝေး'}</p>
          {useStartPlace && (
            <div className="plan-start-row">
              <span>စတင်:</span>
              <button type="button" onClick={() => showPlaceDetails(tripStart.id)}>{tripStart.name_mm || tripStart.name_en}</button>
            </div>
          )}
          {useGpsStart && (
            <div className="plan-start-row is-gps">
              <span>စတင်:</span>
              <strong>◎ လက်ရှိတည်နေရာ{userLocation ? ` (±${Math.round(userLocation.accuracy)}m)` : ''}</strong>
            </div>
          )}
          <ol>{tripStops.map((place,index) => {
            const name = place.name_mm || place.name_en;
            const from: { lat: number; lng: number } | undefined =
              index === 0
                ? (useGpsStart ? userLocation : useStartPlace ? tripStart : undefined)
                : tripStops[index - 1];
            const leg = hasOriginLeg ? roadRoute?.legs[index] : (index > 0 ? roadRoute?.legs[index - 1] : undefined);
            const fromLabel = index === 0
              ? (useGpsStart ? 'လက်ရှိတည်နေရာမှ' : `${tripStart.name_mm || tripStart.name_en} မှ`)
              : `နေရာ ${index} မှ`;
            return <li key={place.id}>
              <button type="button" className="plan-place" onClick={()=>showPlaceDetails(place.id)}>{name}</button>
              <small className="plan-leg">{!from ? (useGpsStart ? 'လက်ရှိတည်နေရာ ရယူနေသည်…' : 'စတင်နေရာ') : `${fromLabel} · ${(leg?.distanceKm ?? km([from.lat,from.lng], [place.lat,place.lng])).toFixed(1)} km${leg ? ` · ${travelTime(leg.durationSeconds)}` : ''}`}</small>
              <div className="plan-actions">
                <a href={directionsTo(place, from)} target="_blank" rel="noreferrer" aria-label={`${name} သို့ လမ်းညွှန်`}>လမ်းညွှန် ↗</a>
                <button type="button" disabled={index===0} onClick={()=>moveTripStop(index,-1)} aria-label={`${name} ကို အပေါ်ရွှေ့ရန်`}>↑</button>
                <button type="button" disabled={index===tripStops.length-1} onClick={()=>moveTripStop(index,1)} aria-label={`${name} ကို အောက်ရွှေ့ရန်`}>↓</button>
                <button type="button" onClick={()=>toggleTripStop(place.id)} aria-label={`${name} ကို စာရင်းမှ ဖယ်ရန်`}>ဖယ်ရန်</button>
              </div>
            </li>;
          })}</ol>
          </>}
      </section> : <>
        <div className="section-label"><span>{routeTitle(route.id, route.title)}</span><small>စေတီ {route.stops.length} ဆူ</small></div>
        {ride && <p className="route-summary-note">{routeNote(ride.id, ride.terrain_note)}</p>}
        <div className="pilgrimage-stops">{route.stops.map((s,i)=>{
          const p=data.places.find(x=>x.id===s.place_id)!;
          const prev = i === 0 ? hotel : data.places.find(x=>x.id===route.stops[i-1].place_id)!;
          const dist = km([prev.lat, prev.lng], [p.lat, p.lng]).toFixed(1);
          const stopNote = 'note' in s ? s.note : '';
          return <div key={p.id} className={'pilgrimage-stop' + (selectedId===p.id?' selected':'')}>
            <button type="button" className="pilgrimage-stop-main" onClick={()=>showPlaceDetails(p.id)}>
              <em>{visited.includes(p.id)?'✓':String(i+1).padStart(2,'0')}</em>
              <div>
                <strong>{p.name_mm || p.name_en}</strong>
                {stopNote && <p>{stopNote}</p>}
                <small>{i === 0 ? `${hotel.name} မှ` : `နေရာ ${i} မှ`} · {dist} km</small>
              </div>
            </button>
            <div className="pilgrimage-stop-actions">
              <a href={directionsTo(p, prev)} target="_blank" rel="noreferrer">လမ်းညွှန် ↗</a>
              <button type="button" onClick={()=>toggleVisited(p.id)} aria-pressed={visited.includes(p.id)}>{visited.includes(p.id)?'✓ ဖူးပြီး':'○ ဖူးပြီးမှတ်ရန်'}</button>
            </div>
          </div>;
        })}</div>
        <div className="pilgrimage-belief-box" lang="my">
          <h3>ဖူးမြော်ခြင်းဆိုင်ရာ ယုံကြည်ချက်နှင့် မှတ်သားဖွယ်ရာ</h3>
          <ul>
            <li>တစ်နေ့တာအတွင်း (အချို့အယူအဆအရ နေ့မွန်းမတည့်မီ) စေတီလေးဆူစလုံးကို စုံအောင်ဖူးမြော်နိုင်ရန် ကြိုးစားကြပါသည်။</li>
            <li>ဆုတောင်းပြည့်စေရန် တစ်ဆူချင်းစီတွင် လှူဖွယ်ပစ္စည်းပမာဏ အညီအမျှ ကပ်လှူပြီး တူညီသောဆုကို တောင်းကြသည်ဟု ယုံကြည်ကြပါသည်။</li>
          </ul>
          <a href="https://yoyarlay.com/ptnbuhdy/" target="_blank" rel="noreferrer">စွယ်တော်လေးဆူ အကြောင်းအရာ ရင်းမြစ် (Yoyarlay) ↗</a>
        </div>
      </>}
      <div className="safety"><b>မထွက်ခင် စစ်ရန်</b><p>ဘရိတ်၊ မီး၊ ဘက်ထရီနှင့် အငှား E-bike ပြန်အပ်ချိန် စစ်ဆေးပါ။</p></div>
    </div>
    <div className={[online ? 'map-wrap' : 'map-wrap map-wrap-offline', mapFullscreen ? 'map-wrap-fullscreen' : ''].filter(Boolean).join(' ')}>
      <div className="map-filter">{categories.map(f=><button key={f.id} className={filter===f.id?'active':''} onClick={()=>chooseCategory(f.id)} aria-pressed={filter===f.id}>{categoryColors[f.id] && <span className="category-dot" style={{backgroundColor:categoryColors[f.id]}} />}{f.label}</button>)}</div>
      <div className="location-control">
        <button type="button" onClick={toggleLocation} aria-pressed={locating}>{locating ? '● တည်နေရာ · ပိတ်' : '◎ တည်နေရာ'}</button>
        {userLocation && <button type="button" onClick={()=>{setFocusTarget(undefined);setLocationCenterTick(t=>t+1)}}>◎ ကျွန်ုပ်နေရာ</button>}
        {userLocation && <button type="button" onClick={()=>{setFocusTarget(undefined);setBaganCenterTick(t=>t+1)}}>⌂ ပုဂံ</button>}
        <button type="button" className="fullscreen-toggle" onClick={()=>setMapFullscreen(v=>!v)} aria-pressed={mapFullscreen}>{mapFullscreen ? '✕ ပိတ်ရန်' : '⛶ အပြည့်'}</button>
        {locationMessage && <span role="status">{locationMessage}</span>}
        {userLocation && !locationMessage && <span role="status">GPS ±{Math.round(userLocation.accuracy)}m · ဟိုတယ်မှ {km([userLocation.lat,userLocation.lng],[hotel.lat,hotel.lng]).toFixed(1)} km</span>}
      </div>
      {visible.length===0 && filter!=='all' && <div className="map-empty">ဤအမျိုးအစားတွင် နေရာမရှိပါ။</div>}
      {online ? <BaganMap key={hotelId+(personal?'personal':routeId)} hotel={hotel} roundTrip={!personal && !!ride} places={mapPlaces} route={mapRoute} tripStops={personal ? tripStops : routePlaces} routeStart={personal && useStartPlace ? tripStart : undefined} alongRoutePlaces={alongRoutePlaces} areaBounds={mapBounds} roadLines={roadLines} selected={selected.id} onSelect={selectMapPlace} origin={[hotel.lat,hotel.lng]} userLocation={userLocation} focusTarget={focusTarget} filter={filter} categoryFitTick={categoryFitTick} fullscreen={mapFullscreen} locationCenterTick={locationCenterTick} baganCenterTick={baganCenterTick} onTileOffline={() => setOnline(false)} /> : <OfflineMap hotel={hotel} routeId={personal?'personal':route.id} roundTrip={!personal && !!ride} places={mapPlaces} route={mapRoute} tripStops={personal ? tripStops : routePlaces} routeStart={personal && useStartPlace ? tripStart : undefined} alongRoutePlaces={alongRoutePlaces} areaBounds={mapBounds} roadLines={roadLines} selected={selected.id} onSelect={selectMapPlace} origin={[hotel.lat,hotel.lng]} userLocation={userLocation} focusTarget={focusTarget} filter={filter} locationCenterTick={locationCenterTick} baganCenterTick={baganCenterTick} fullscreen={mapFullscreen} />}
      {selected && <div className="fullscreen-selected-bar"><span><strong>{selected.name_mm || selected.name_en}</strong><small>{selected.name_en} · ဟိုတယ်မှ {km([selected.lat,selected.lng],[hotel.lat,hotel.lng]).toFixed(1)} km</small></span><div className="selected-bar-actions">{personal && <button type="button" className="selected-bar-add" aria-pressed={tripIds.includes(selected.id)} onClick={()=>toggleTripStop(selected.id)}>{tripIds.includes(selected.id) ? '✓ ပြီး' : '+ ထည့်'}</button>}<button type="button" onClick={()=>{setMapFullscreen(false);requestAnimationFrame(()=>document.querySelector('.drawer')?.scrollIntoView({block:'start',behavior:'smooth'}))}}>အသေးစိတ်</button></div></div>}
      <p className="map-caption"><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · လမ်းအခြေအနေကို ဒေသခံများထံ စစ်ဆေးပါ။</p>
    </div>
    <aside className="drawer">{selected && <>{selected.verified && <div className="drawer-top"><span className="badge verified">စစ်ဆေးပြီး</span></div>}<p className="eyebrow">{zoneLabels[selected.zone] || selected.zone} · {categoryLabels[selected.category] || 'နေရာ'}</p><h2>{selected.name_mm || selected.name_en}</h2>{selected.name_mm && <p className="burmese secondary-name">{selected.name_en}</p>}<div className="place-actions">
      {personal && <>
        <button type="button" className="favorite-button primary-action" onClick={()=>toggleTripStop(selected.id)} aria-pressed={tripIds.includes(selected.id)}>{tripIds.includes(selected.id) ? '✓ စာရင်းထဲ ထည့်ပြီး' : '+ စာရင်းထဲ ထည့်ရန်'}</button>
        {selected.id !== tripStart.id && <button type="button" className="favorite-button" onClick={()=>{
          selectTripStart(selected.id);
          document.querySelector('.nearby')?.scrollIntoView({block:'start',behavior:'smooth'});
        }}>ဒီနေရာမှ စတင်ရန်</button>}
      </>}
      <button className="favorite-button" onClick={()=>toggleFavorite(selected.id)} aria-pressed={favorites.includes(selected.id)}>{favorites.includes(selected.id)?'★ သိမ်းပြီး':'☆ သိမ်းရန်'}</button><button className="favorite-button" onClick={()=>toggleVisited(selected.id)} aria-pressed={visited.includes(selected.id)}>{visited.includes(selected.id)?'✓ သွားပြီး':'○ သွားပြီး'}</button></div>{selected.photo && <figure className="my-4">
      <img className="w-full rounded" src={selected.photo.src} alt={selected.id==='myazedi_pagoda'?'Myazedi inscription':selected.name_en}/>
    <figcaption className="mt-1 text-xs"><a className="underline" href={selected.photo.source} target="_blank" rel="noreferrer">{selected.photo.author} · မူရင်းပုံ</a> · <a className="underline" href={selected.photo.license_url} target="_blank" rel="noreferrer">{selected.photo.license}</a></figcaption>
    </figure>}
    {selected.history_mm ? <section lang="my" className="place-summary">
      <p className="font-semibold">{[selected.era_mm,selected.patron_mm].filter(Boolean).join(' · ')}</p>
      <p>{selected.history_mm}</p>
      {'folklore_mm' in selected && selected.folklore_mm && <div className="folklore-box"><b>ဒေသခံ ပါးစပ်ရာဇဝင်</b><p>{selected.folklore_mm}</p></div>}
      {selected.history_review && <p className="text-xs text-amber-800">သမိုင်းအချက်အလက် ထပ်စစ်ရန်</p>}
      {selected.history_sources.some(url => !url.includes('raw.githubusercontent.com')) && <details className="source-details"><summary>ကိုးကားချက်များ</summary>{selected.history_sources.filter(url => !url.includes('raw.githubusercontent.com')).map((url,i)=><a key={url} className="underline mr-2" href={url} target="_blank" rel="noreferrer">ရင်းမြစ် {i+1} ↗</a>)}</details>}
    </section> : selected.category==='temple' && <p lang="my">သမိုင်းအချက်အလက် စစ်ဆေးဆဲ</p>}
    {selected.website && <a className="underline text-sm" href={selected.website} target="_blank" rel="noreferrer">ဟိုတယ်ဝက်ဘ်ဆိုက် ↗</a>}<dl><div><dt>သွားရန်အချိန်</dt><dd>{timeLabels[selected.best_time] || 'ရောက်မှ စစ်ဆေးပါ'}</dd></div><div><dt>ဘုရားပေါ်</dt><dd className="no">{selected.category==='temple' ? 'မတက်ပါနှင့်' : '—'}</dd></div></dl><div className="etiquette"><b>မသွားမှီ သိထားရန်</b><p>{selected.category==='temple' ? 'ပခုံးနှင့် ဒူးဖုံးပြီး သတ်မှတ်နေရာတွင် ဖိနပ်၊ ခြေအိတ်ချွတ်ပါ။ ဝင်ခွင့်ကို ရောက်မှ စစ်ဆေးပါ။' : 'ဖွင့်ချိန်နှင့် ဈေးနှုန်းကို ရောက်မှ စစ်ဆေးပါ။'}</p></div><a className="directions" href={selected.id===hotelId ? returnLink : mapsLink} target="_blank" rel="noreferrer">{selected.id===hotelId ? 'ဟိုတယ်သို့ လမ်းညွှန်' : 'Google Maps လမ်းညွှန်'} ↗</a>{!selected.source.includes('raw.githubusercontent.com') && <p className="verified-date"><a className="underline" href={selected.source} target="_blank" rel="noreferrer">မြေပုံရင်းမြစ် ↗</a></p>}</>}</aside></section>
    <section className="restaurant-directory"><h2>စားသောက်ဆိုင်များ</h2><p>ဖွင့်ချိန်နှင့် ဈေးနှုန်းကို မသွားမှီ စစ်ဆေးပါ။</p><div>{restaurantDirectory.map(item=><article key={item.name}><strong>{item.name}</strong><span>{item.area}</span><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.mapQuery)}`} target="_blank" rel="noreferrer">တည်နေရာကြည့်ရန် (Google Maps) ↗</a></article>)}</div></section>
    <section className="rates"><div><p className="eyebrow">ခန့်မှန်းနှုန်း</p><h2>သွားလာရေးအချက်အလက်</h2><p>အောက်ပါနှုန်းများမှာ ခန့်မှန်းချက်ဖြစ်ပြီး ဆိုင်တွင် ပြန်မေးရန်လိုပါသည်။</p></div><div className="rate-table">{data.transport_rates.map(r=><div key={r.mode}><b>{r.mode==='ebike'?'E-bike':r.mode==='horse_cart'?'မြင်းလှည်း':'ကား'}</b><span>{r.price_mmk_approx ? `${r.price_mmk_approx.toLocaleString()}${'price_mmk_max_approx' in r ? `–${r.price_mmk_max_approx?.toLocaleString()}` : ' မှစ'} ကျပ်` : 'ဈေးနှုန်း မသိရသေး'}</span></div>)}</div></section>
    <footer>
      <p>ပုဂံခရီးလမ်းညွှန် · ဒေတာရက်စွဲ {data.meta.data_version}</p>
      <p className="powered-by" lang="en">
        <span>Powered by</span>{' '}
        <strong>Hlaing Min Kyaw</strong>{' '}
        <span className="powered-by-alias">( Winter Solider )</span>
      </p>
    </footer>
  </main>;
}
