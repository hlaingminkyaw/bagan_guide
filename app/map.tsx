'use client';
import { useEffect, useMemo, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { divIcon } from 'leaflet';
import { MapContainer, TileLayer, Circle, CircleMarker, Marker, Polyline, Tooltip, ZoomControl, useMap, useMapEvents } from 'react-leaflet';
import type { RoutePoint } from './road-route';

type Point = { id: string; name_en: string; name_mm?: string; lat: number; lng: number; category: string };
type UserLocation = { lat: number; lng: number; accuracy: number };
type FocusTarget = { lat: number; lng: number };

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
    if (target) map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 15), { duration: 0.5 });
  }, [target, map]);
  return null;
}

function FitCategory({ filter, places }: { filter: string; places: Point[] }) {
  const map = useMap();
  const previous = useRef(filter);
  useEffect(() => {
    if (previous.current === filter) return;
    previous.current = filter;
    if (places.length === 1) map.setView([places[0].lat, places[0].lng], 15);
    else if (places.length > 1) map.fitBounds(places.map(place => [place.lat, place.lng] as [number, number]), { padding: [45, 45], maxZoom: 14 });
  }, [filter, places, map]);
  return null;
}

export default function BaganMap({
  places,
  route,
  tripStops,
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
  fullscreen,
  locationCenterTick,
  baganCenterTick,
}: {
  hotel: { id: string; name: string };
  roundTrip: boolean;
  places: Point[];
  route: Point[];
  tripStops: Point[];
  roadLines?: RoutePoint[][];
  areaBounds?: [number, number][];
  selected?: string;
  onSelect: (id: string) => void;
  origin: [number, number];
  userLocation?: UserLocation;
  focusTarget?: FocusTarget;
  filter: string;
  fullscreen: boolean;
  locationCenterTick: number;
  baganCenterTick: number;
}) {
  const line = route.length ? [origin, ...route.map(p => [p.lat, p.lng] as [number, number])] : [];
  if (roundTrip) line.push(origin);
  const selectablePlaces = [...places, ...tripStops];
  const selectedPlace = selectablePlaces.find(p => p.id === selected);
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
      <FocusPlace target={focusTarget} />
      {areaBounds ? <FitMapBounds bounds={areaBounds} /> : <FitCategory filter={filter} places={places} />}
      <TileLayer
        attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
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
        <Polyline positions={roadLines} interactive={false} pathOptions={{ className: 'road-route-line', color: '#694092', weight: 5 }} />
      </>}
      <CircleMarker
        center={origin}
        interactive={false}
        radius={9.5}
        pathOptions={{ color: '#f6f1e7', weight: 3, fillColor: '#18352d', fillOpacity: 1 }}
      >
        <Tooltip permanent direction="top">{hotel.name}</Tooltip>
      </CircleMarker>
      {places.map(place => (
        <CircleMarker
          key={place.id}
          center={[place.lat, place.lng]}
          interactive={false}
          radius={8}
          pathOptions={{
            color: '#fff',
            weight: 2,
            fillColor: colors[place.category] || '#676f87',
            fillOpacity: 1,
          }}
        />
      ))}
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
      {tripStops.map((place, index) => (
        <Marker key={place.id} position={[place.lat, place.lng]} icon={stopIcons[index]} interactive={false} keyboard={false} />
      ))}
    </MapContainer>
  );
}
