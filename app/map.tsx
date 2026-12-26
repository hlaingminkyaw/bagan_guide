'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { divIcon } from 'leaflet';
import { MapContainer, TileLayer, Circle, CircleMarker, Marker, Polyline, Tooltip, ZoomControl, useMap, useMapEvents } from 'react-leaflet';
import type { RoutePoint } from './road-route';

type Point = { id: string; name_en: string; name_mm?: string; lat: number; lng: number; category: string };
type UserLocation = { lat: number; lng: number; accuracy: number };
type FocusTarget = { lat: number; lng: number; tick?: number };

const colors: Record<string, string> = {
  temple: '#a14b34',
  viewpoint: '#714aa0',
  restaurant: '#d68726',
  hotel: '#176b59',
  ebike_hub: '#2279a8',
  landmark: '#676f87',
};
const categoryLabels: Record<string, string> = {
  temple: 'ဘုရား',
  viewpoint: 'ရှုခင်း',
  restaurant: 'စားသောက်ဆိုင်',
  hotel: 'ဟိုတယ်',
  ebike_hub: 'E-bike',
  landmark: 'အထင်ကရနေရာ',
};

function ResizeMap({ fullscreen }: { fullscreen: boolean }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    const timer = setTimeout(() => map.invalidateSize(), 180);
    return () => clearTimeout(timer);
  }, [fullscreen, map]);
  return null;
}

function MapTapSelect({
  places,
  hotel,
  origin,
  onSelect,
}: {
  places: Point[];
  hotel: { id: string; name: string };
  origin: [number, number];
  onSelect: (id: string) => void;
}) {
  const map = useMapEvents({
    click(e) {
      const tapPt = map.latLngToContainerPoint(e.latlng);
      let bestId: string | null = null;
      let bestDist = 34; // generous 34px touch radius for effortless 1-tap selection on iPhone/Android

      const hotelPt = map.latLngToContainerPoint(origin);
      const hotelDist = tapPt.distanceTo(hotelPt);
      if (hotelDist <= bestDist) {
        bestDist = hotelDist;
        bestId = hotel.id;
      }

      for (const place of places) {
        const pt = map.latLngToContainerPoint([place.lat, place.lng]);
        const d = tapPt.distanceTo(pt);
        if (d < bestDist) {
          bestDist = d;
          bestId = place.id;
        }
      }

      if (bestId) onSelect(bestId);
    },
  });
  return null;
}

function FollowLocation({ location, tick }: { location?: UserLocation; tick: number }) {
  const map = useMap();
  const lastTick = useRef(0);
  useEffect(() => {
    if (!location || !tick || tick === lastTick.current) return;
    lastTick.current = tick;
    map.flyTo([location.lat, location.lng], Math.max(map.getZoom(), 15), { duration: 0.6 });
  }, [location, tick, map]);
  return null;
}

function CenterBagan({ origin, route, tick, areaBounds }: { origin: [number, number]; route: Point[]; tick: number; areaBounds?: [number, number][] }) {
  const map = useMap();
  const lastTick = useRef(0);
  useEffect(() => {
    if (!tick || tick === lastTick.current) return;
    lastTick.current = tick;
    const pts = areaBounds ?? [origin, ...route.map(p => [p.lat, p.lng] as [number, number])];
    if (pts.length > 1) map.fitBounds(pts, { padding: [45, 70], maxZoom: 14 });
    else map.setView(origin, 14);
  }, [origin, route, tick, areaBounds, map]);
  return null;
}

function FitMapBounds({ bounds }: { bounds: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(bounds, { padding: [24, 48], maxZoom: 15, animate: false });
  }, [bounds, map]);
  return null;
}

function FocusPlace({ target }: { target?: FocusTarget }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    map.invalidateSize();
    map.setView([target.lat, target.lng], Math.max(map.getZoom(), 15), { animate: false });
  }, [target, map]);
  return null;
}

function FitCategory({ tick, places }: { tick: number; places: Point[] }) {
  const map = useMap();
  const lastTick = useRef(tick);
  useEffect(() => {
    if (!tick || lastTick.current === tick) return;
    lastTick.current = tick;
    if (places.length === 1) map.setView([places[0].lat, places[0].lng], 15);
    else if (places.length > 1) map.fitBounds(places.map(place => [place.lat, place.lng] as [number, number]), { padding: [45, 45], maxZoom: 14 });
  }, [tick, places, map]);
  return null;
}

function escapeHtml(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function RoutePlaceLabels({
  tripStops,
  alongRoutePlaces,
  selectedId,
  selectedPoint,
  hotelId,
  origin,
}: {
  tripStops: Point[];
  alongRoutePlaces: Point[];
  selectedId?: string;
  selectedPoint?: [number, number];
  hotelId: string;
  origin: [number, number];
}) {
  const [viewTick, setViewTick] = useState(0);
  const map = useMapEvents({
    zoomend() { setViewTick(t => t + 1); },
    moveend() { setViewTick(t => t + 1); },
  });

  const visibleLabels = useMemo(() => {
    const candidates: { place: Point; label: string; isStop: boolean }[] = [];
    const seen = new Set<string>();
    tripStops.forEach((place, idx) => {
      if (place.id === selectedId || place.id === hotelId || seen.has(place.id)) return;
      seen.add(place.id);
      candidates.push({ place, label: `${idx + 1}. ${place.name_mm || place.name_en}`, isStop: true });
    });
    alongRoutePlaces.forEach(place => {
      if (place.id === selectedId || place.id === hotelId || seen.has(place.id)) return;
      seen.add(place.id);
      candidates.push({ place, label: place.name_mm || place.name_en, isStop: false });
    });
    if (candidates.length === 0) return [];

    type Box = { x1: number; y1: number; x2: number; y2: number };
    const occupied: Box[] = [];
    const addBlocked = (latlng: [number, number], halfW: number, topH: number, botH: number) => {
      const pt = map.latLngToContainerPoint(latlng);
      occupied.push({ x1: pt.x - halfW, y1: pt.y - topH, x2: pt.x + halfW, y2: pt.y + botH });
    };
    addBlocked(origin, 72, 36, 12);
    if (selectedPoint) addBlocked(selectedPoint, 88, 42, 14);

    const overlaps = (a: Box, b: Box) => !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
    const placed: { id: string; position: [number, number]; icon: ReturnType<typeof divIcon> }[] = [];

    for (const item of candidates) {
      const pt = map.latLngToContainerPoint([item.place.lat, item.place.lng]);
      const shortLabel = item.label.length > 18 ? item.label.slice(0, 17) + '…' : item.label;
      const w = Math.max(54, Math.min(156, shortLabel.length * 7.2 + 16));
      const h = 21;
      const box: Box = {
        x1: pt.x + 12,
        y1: pt.y - h / 2,
        x2: pt.x + 12 + w,
        y2: pt.y + h / 2,
      };
      if (occupied.some(o => overlaps(o, box))) continue;
      occupied.push({ x1: box.x1 - 4, y1: box.y1 - 3, x2: box.x2 + 4, y2: box.y2 + 3 });
      placed.push({
        id: `${item.isStop ? 'stop' : 'along'}-${item.place.id}`,
        position: [item.place.lat, item.place.lng],
        icon: divIcon({
          className: item.isStop ? 'map-route-label is-stop' : 'map-route-label',
          html: `<span>${escapeHtml(shortLabel)}</span>`,
          iconSize: [0, 0],
          iconAnchor: [-12, 10],
        }),
      });
    }
    return placed;
  }, [map, tripStops, alongRoutePlaces, selectedId, selectedPoint, hotelId, origin, viewTick]);

  return (
    <>
      {visibleLabels.map(item => (
        <Marker key={item.id} position={item.position} icon={item.icon} interactive={false} keyboard={false} />
      ))}
    </>
  );
}

export default function BaganMap({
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
  hotel,
  roundTrip,
  userLocation,
  focusTarget,
  filter,
  categoryFitTick = 0,
  fullscreen,
  locationCenterTick,
  baganCenterTick,
  onTileOffline,
}: {
  hotel: { id: string; name: string };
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
  categoryFitTick?: number;
  fullscreen: boolean;
  locationCenterTick: number;
  baganCenterTick: number;
  onTileOffline?: () => void;
}) {
  const tileStats = useRef({ loaded: 0, errors: 0, tripped: false });
  const line = route.length ? [origin, ...route.map(p => [p.lat, p.lng] as [number, number])] : [];
  if (roundTrip) line.push(origin);
  const selectablePlaces = [...places, ...tripStops, ...(routeStart ? [routeStart] : [])];
  const selectedPlace = selectablePlaces.find(p => p.id === selected);
  const alongIds = useMemo(() => new Set(alongRoutePlaces.map(p => p.id)), [alongRoutePlaces]);
  const startIcon = useMemo(() => divIcon({
    className: 'trip-stop-marker is-start',
    html: 'စ',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  }), []);
  const stopIcons = useMemo(() => tripStops.map((_, index) => divIcon({
    className: 'trip-stop-marker',
    html: String(index + 1),
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })), [tripStops]);

  return (
    <MapContainer
      bounds={areaBounds ?? line}
      boundsOptions={{ padding: [45, 70], maxZoom: 14 }}
      scrollWheelZoom
      touchZoom
      dragging
      doubleClickZoom
      zoomControl={false}
      attributionControl={false}
      tapTolerance={24}
      className="map-canvas"
      aria-label="Bagan map"
    >
      <ZoomControl position="bottomright" />
      <ResizeMap fullscreen={fullscreen} />
      <MapTapSelect places={selectablePlaces} hotel={hotel} origin={origin} onSelect={onSelect} />
      <FollowLocation location={userLocation} tick={locationCenterTick} />
      <CenterBagan origin={origin} route={route} tick={baganCenterTick} areaBounds={areaBounds} />
      {areaBounds ? <FitMapBounds bounds={areaBounds} /> : <FitCategory tick={categoryFitTick} places={places} />}
      <FocusPlace target={focusTarget} />
      <TileLayer
        attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        eventHandlers={{
          tileload() {
            tileStats.current.loaded += 1;
          },
          tileerror() {
            tileStats.current.errors += 1;
            if (!tileStats.current.tripped && tileStats.current.loaded === 0 && tileStats.current.errors >= 4) {
              tileStats.current.tripped = true;
              onTileOffline?.();
            }
          },
        }}
      />
      {userLocation && (
        <>
          <Circle
            center={[userLocation.lat, userLocation.lng]}
            radius={userLocation.accuracy}
            interactive={false}
            pathOptions={{ color: '#2673c7', weight: 1, fillColor: '#2673c7', fillOpacity: 0.12 }}
          />
          <CircleMarker
            center={[userLocation.lat, userLocation.lng]}
            radius={8}
            interactive={false}
            pathOptions={{ color: '#fff', weight: 3, fillColor: '#2673c7', fillOpacity: 1 }}
          >
            <Tooltip permanent direction="top">ကျွန်ုပ်၏တည်နေရာ</Tooltip>
          </CircleMarker>
        </>
      )}
      {filter === 'all' && line.length > 1 && <Polyline positions={line} interactive={false} pathOptions={{ color: '#d58245', weight: 4, opacity: 0.9 }} />}
      {roadLines && roadLines.length > 0 && <>
        <Polyline positions={roadLines} interactive={false} pathOptions={{ color: '#fffdf8', weight: 9 }} />
        <Polyline positions={roadLines} interactive={false} pathOptions={{ className: 'road-route-line', color: '#a14b34', weight: 5 }} />
      </>}
      <CircleMarker
        center={origin}
        interactive={false}
        radius={9.5}
        pathOptions={{ color: '#f6f1e7', weight: 3, fillColor: '#18352d', fillOpacity: 1 }}
      >
        <Tooltip permanent direction="top">{hotel.name}</Tooltip>
      </CircleMarker>
      {places.map(place => {
        const isAlong = alongIds.has(place.id);
        return (
          <CircleMarker
            key={place.id}
            center={[place.lat, place.lng]}
            interactive={false}
            radius={isAlong ? 9 : 8}
            pathOptions={{
              color: isAlong ? '#fffdf8' : '#fff',
              weight: isAlong ? 2.5 : 2,
              fillColor: colors[place.category] || '#676f87',
              fillOpacity: 1,
            }}
          />
        );
      })}
      {(tripStops.length > 0 || alongRoutePlaces.length > 0) && (
        <RoutePlaceLabels
          tripStops={tripStops}
          alongRoutePlaces={alongRoutePlaces}
          selectedId={selected}
          selectedPoint={selectedPlace ? [selectedPlace.lat, selectedPlace.lng] : undefined}
          hotelId={hotel.id}
          origin={origin}
        />
      )}
      {selectedPlace && (
        <CircleMarker
          key={`selected-${selectedPlace.id}`}
          center={[selectedPlace.lat, selectedPlace.lng]}
          interactive={false}
          radius={11.5}
          pathOptions={{
            color: '#18352d',
            weight: 3.5,
            fillColor: colors[selectedPlace.category] || '#676f87',
            fillOpacity: 1,
          }}
        >
          <Tooltip permanent direction="top">
            {selectedPlace.name_mm || selectedPlace.name_en} · {categoryLabels[selectedPlace.category] || 'နေရာ'}
          </Tooltip>
        </CircleMarker>
      )}
      {routeStart && routeStart.id !== hotel.id && !tripStops.some(p => p.id === routeStart.id) && (
        <Marker key={`start-${routeStart.id}`} position={[routeStart.lat, routeStart.lng]} icon={startIcon} interactive={false} keyboard={false} />
      )}
      {tripStops.map((place, index) => (
        <Marker key={place.id} position={[place.lat, place.lng]} icon={stopIcons[index]} interactive={false} keyboard={false} />
      ))}
    </MapContainer>
  );
}
