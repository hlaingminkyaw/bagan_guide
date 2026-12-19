import { readFileSync } from 'node:fs';
import data from '../data/bagan.json' with { type: 'json' };

const errors = [];
const required = ['id', 'name_en', 'zone', 'category', 'lat', 'lng', 'climb_allowed', 'history_short', 'best_time', 'entry_fee_note', 'source', 'verified', 'last_verified'];
const validZones = new Set(['nyaung_u', 'old_bagan', 'minnanthu', 'myinkaba', 'new_bagan']);
const validCategories = new Set(['temple', 'viewpoint', 'restaurant', 'hotel', 'ebike_hub', 'landmark']);
const ids = new Set();
for (const place of data.places) {
  for (const field of required) if (place[field] === undefined || place[field] === '') errors.push(`places.${place.id || '?'} missing ${field}`);
  if (place.verified && !place.last_verified) errors.push('Undated confirmation: '+place.id);
  if (place.history_mm && (!place.history_sources?.length || !place.history_sources.every(url=>url.startsWith('https://')))) errors.push('Missing history source: '+place.id);
  if (place.photo) {
    const {src, source, author, license, license_url} = place.photo;
    if (!source || !author || !license || !license_url || src !== '/'+place.id+'.jpg') errors.push('Invalid photo credit: '+place.id);
    else if (readFileSync(new URL('../public'+src,import.meta.url)).readUInt16BE(0)!==0xffd8) errors.push('Invalid JPEG: '+place.id);
  }
  if (ids.has(place.id)) errors.push(`duplicate place id: ${place.id}`); ids.add(place.id);
  if (!validZones.has(place.zone)) errors.push(`invalid zone on ${place.id}`);
  if (!validCategories.has(place.category)) errors.push(`invalid category on ${place.id}`);
  if (typeof place.lat !== 'number' || place.lat < 20.9 || place.lat > 21.35 || typeof place.lng !== 'number' || place.lng < 94.65 || place.lng > 95.15) errors.push(`coordinates outside Bagan bounds: ${place.id}`);
}
const hotelIds = new Set();
for (const hotel of data.hotels) {
  if (!hotel.id || !hotel.name || !validZones.has(hotel.zone)) errors.push(`invalid hotel: ${hotel.id || '?'}`);
  if (hotelIds.has(hotel.id)) errors.push(`duplicate hotel id: ${hotel.id}`); hotelIds.add(hotel.id);
}
const routes = [...data.ebike_routes,...data.reference_routes];
if (new Set(routes.map(r=>r.id)).size !== routes.length) errors.push('Duplicate route ID');
for (const route of data.reference_routes) {
  if (!route.title || !route.id || !route.stops.length || route.stops.some(s=>!ids.has(s.place_id))) errors.push('Invalid itinerary '+route.id);
}
for (const route of data.ebike_routes) {
  if (!hotelIds.has(route.from_hotel_id)) errors.push(`route ${route.id} refers to missing hotel ${route.from_hotel_id}`);
  for (const stop of route.stops) if (!ids.has(stop.place_id)) errors.push(`route ${route.id} refers to missing place ${stop.place_id}`);
}
if (errors.length) { console.error('Bagan data validation failed:\n' + errors.map(e => `- ${e}`).join('\n')); process.exit(1); }
console.log(`Bagan data valid: ${data.places.length} places, ${data.hotels.length} hotels, ${data.ebike_routes.length } rides, ${data.reference_routes.length} reference routes.`);
