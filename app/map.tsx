'use client';
import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, Circle, CircleMarker, Polyline, Tooltip, ZoomControl, useMap } from 'react-leaflet';

type Point = { id: string; name_en: string; name_mm?: string; lat: number; lng: number; category: string };
type UserLocation = { lat: number; lng: number; accuracy: number };
type FocusTarget = { lat: number; lng: number };
const colors: Record<string,string> = {temple:'#a14b34',viewpoint:'#714aa0',restaurant:'#d68726',hotel:'#176b59',ebike_hub:'#2279a8',landmark:'#676f87'};
const categoryLabels: Record<string,string> = {temple:'ဘုရား',viewpoint:'ရှုခင်း',restaurant:'စားသောက်ဆိုင်',hotel:'ဟိုတယ်',ebike_hub:'E-bike',landmark:'အထင်ကရနေရာ'};
function FollowLocation({location,enabled}: {location?:UserLocation;enabled:boolean}) {
  const map = useMap();
  useEffect(() => { if (location && enabled) map.panTo([location.lat, location.lng]); }, [location, enabled, map]);
  return null;
}
function FocusPlace({target}: {target?:FocusTarget}) {
  const map = useMap();
  useEffect(() => { if (target) map.flyTo([target.lat,target.lng], Math.max(map.getZoom(),15), {duration:.5}); }, [target,map]);
  return null;
}
function FitCategory({filter,places}: {filter:string;places:Point[]}) {
  const map=useMap();
  const previous=useRef(filter);
  useEffect(()=>{
    if (previous.current===filter) return;
    previous.current=filter;
    if (places.length===1) map.setView([places[0].lat,places[0].lng],15);
    else if (places.length>1) map.fitBounds(places.map(place=>[place.lat,place.lng] as [number,number]),{padding:[45,45],maxZoom:14});
  },[filter,places,map]);
  return null;
}
export default function BaganMap({ places, route, selected, onSelect, origin, hotel, roundTrip, userLocation, focusTarget, filter }: { hotel: {id:string; name:string}; roundTrip:boolean; places: Point[]; route: Point[]; selected?: string; onSelect: (id: string) => void; origin: [number, number]; userLocation?: UserLocation; focusTarget?: FocusTarget; filter: string }) {
  const line = route.length ? [origin, ...route.map(p => [p.lat, p.lng] as [number, number])] : [];
  if (roundTrip) line.push(origin);
  return <MapContainer bounds={line} boundsOptions={{padding:[45,70],maxZoom:14}} scrollWheelZoom zoomControl={false} className="map-canvas" aria-label="Bagan map">
    <ZoomControl position="bottomright" />
    <FollowLocation location={userLocation} enabled={!focusTarget} />
    <FocusPlace target={focusTarget} />
    <FitCategory filter={filter} places={places} />
    <TileLayer attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
    {userLocation && <><Circle center={[userLocation.lat,userLocation.lng]} radius={userLocation.accuracy} pathOptions={{color:'#2673c7',weight:1,fillColor:'#2673c7',fillOpacity:.12}} /><CircleMarker center={[userLocation.lat,userLocation.lng]} radius={8} pathOptions={{color:'#fff',weight:3,fillColor:'#2673c7',fillOpacity:1}}><Tooltip permanent direction="top">ကျွန်ုပ်၏တည်နေရာ</Tooltip></CircleMarker></>}
    {filter==='all' && line.length > 1 && <Polyline positions={line} pathOptions={{ color: '#d58245', weight: 4, opacity: .9 }} />}
    <CircleMarker center={origin} eventHandlers={{click:()=>onSelect(hotel.id)}} radius={9} pathOptions={{ color:'#f6f1e7', weight:3, fillColor:'#18352d', fillOpacity:1 }}><Tooltip permanent direction="top">{hotel.name}</Tooltip></CircleMarker>
    {places.map(place => <CircleMarker key={`${place.id}-${selected===place.id?'selected':'normal'}`} center={[place.lat, place.lng]} radius={selected === place.id ? 11 : 7} pathOptions={{ color:selected===place.id?'#18352d':'#fff', weight:selected===place.id?4:2, fillColor:colors[place.category] || '#676f87', fillOpacity:1 }} eventHandlers={{ click: () => onSelect(place.id) }}><Tooltip permanent={selected===place.id} direction="top">{place.name_mm || place.name_en} · {categoryLabels[place.category] || 'နေရာ'}</Tooltip></CircleMarker>)}
  </MapContainer>;
}
