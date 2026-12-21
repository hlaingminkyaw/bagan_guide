import data from '../../../data/bagan.json';
import { maxRoadStops, travelModes } from '../../road-route';
import type { RoadLeg, RoadRoute, RoutePoint } from '../../road-route';

const places = new Map(data.places.map(place => [place.id, place]));
const demoRouteUrl = 'https://valhalla1.openstreetmap.de/route';
let lastDemoRequest = -Infinity;

function error(code: string, status: number) {
  return Response.json({ error: code }, { status });
}

function decodeShape(shape: string): RoutePoint[] {
  let offset = 0;
  let lat = 0;
  let lng = 0;
  const points: RoutePoint[] = [];

  function readDelta() {
    let result = 0;
    for (let shift = 0; shift <= 25 && offset < shape.length; shift += 5) {
      const chunk = shape.charCodeAt(offset++) - 63;
      if (chunk < 0 || chunk > 63) break;
      result |= (chunk & 31) << shift;
      if (chunk < 32) return (result & 1) ? ~(result >>> 1) : result >>> 1;
    }
    throw new Error('Invalid Valhalla polyline6');
  }

  while (offset < shape.length) {
    lat += readDelta();
    lng += readDelta();
    if (Math.abs(lat) > 90e6 || Math.abs(lng) > 180e6) throw new Error('Invalid Valhalla coordinates');
    points.push([lat / 1e6, lng / 1e6]);
  }
  if (points.length < 2) throw new Error('Missing Valhalla geometry');
  return points;
}

type ValhallaResponse = {
  trip?: {
    legs?: { shape?: string; summary?: { length?: number; time?: number } }[];
  };
};

function readLeg(leg: NonNullable<NonNullable<ValhallaResponse['trip']>['legs']>[number]): RoadLeg {
  const distanceKm = leg.summary?.length;
  const durationSeconds = leg.summary?.time;
  if (typeof leg.shape !== 'string' || typeof distanceKm !== 'number' || !Number.isFinite(distanceKm) ||
      distanceKm < 0 || typeof durationSeconds !== 'number' || !Number.isFinite(durationSeconds) || durationSeconds < 0) {
    throw new Error('Incomplete Valhalla leg');
  }
  return { distanceKm, durationSeconds, points: decodeShape(leg.shape) };
}

export async function POST(request: Request) {
  const body: { ids?: unknown; mode?: unknown } | null = await request.json().catch(() => null);
  const ids = body?.ids;
  const mode = body?.mode;
  if (!Array.isArray(ids) || ids.length < 2 || ids.length > maxRoadStops + 1 ||
      !ids.every(id => typeof id === 'string' && places.has(id)) ||
      typeof mode !== 'string' || !Object.hasOwn(travelModes, mode)) {
    return error('invalid-trip', 400);
  }

  const distinctVisits = ids.filter((id, index) => index === 0 || id !== ids[index - 1]);
  const legsFromService: RoadLeg[] = [];

  try {
    if (distinctVisits.length > 1) {
      const endpoint = new URL(process.env.VALHALLA_ROUTE_URL || demoRouteUrl);
      endpoint.searchParams.set('json', JSON.stringify({
        locations: distinctVisits.map(id => {
          const place = places.get(id)!;
          return { lat: place.lat, lon: place.lng, type: 'break' };
        }),
        costing: mode === 'ebike' ? 'bicycle' : mode,
        units: 'kilometers',
        directions_type: 'none',
      }));
      if (endpoint.hostname === new URL(demoRouteUrl).hostname) {
        const now = Date.now();
        if (now - lastDemoRequest < 1000) return error('busy', 429);
        lastDemoRequest = now;
      }
      const upstream = await fetch(endpoint, {
        headers: { 'X-Client-Id': 'bagan-field-guide' },
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(12000)]),
        cache: 'no-store',
      });
      if (upstream.status === 429) return error('busy', 429);
      if (upstream.status === 400 || upstream.status === 422) return error('no-route', 422);
      if (!upstream.ok) return error('unavailable', 502);

      const { trip }: ValhallaResponse = await upstream.json();
      if (!Array.isArray(trip?.legs) || trip.legs.length !== distinctVisits.length - 1) return error('unavailable', 502);
      legsFromService.push(...trip.legs.map(readLeg));
    }

    let legIndex = 0;
    const legs = ids.slice(1).map((id, index) => id === ids[index]
      ? { distanceKm: 0, durationSeconds: 0, points: [] }
      : legsFromService[legIndex++]);
    const result: RoadRoute = {
      legs,
      distanceKm: legs.reduce((total, leg) => total + leg.distanceKm, 0),
      durationSeconds: legs.reduce((total, leg) => total + leg.durationSeconds, 0),
    };
    return Response.json(result);
  } catch {
    return error('unavailable', 502);
  }
}
