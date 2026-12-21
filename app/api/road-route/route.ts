import data from '../../../data/bagan.json';
import { maxRoadStops, travelModes } from '../../road-route';
import type { RoadLeg, RoadRoute, RoutePoint, TravelMode } from '../../road-route';

const places = new Map(data.places.map(place => [place.id, place]));
const demoRouteUrl = 'https://valhalla1.openstreetmap.de/route';
const maxLocationsPerRequest = 10;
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

type ValhallaManeuver = {
  type?: number;
  ferry?: boolean;
  travel_type?: string;
};

type ValhallaLeg = {
  shape?: string;
  summary?: { length?: number; time?: number };
  maneuvers?: ValhallaManeuver[];
};

type ValhallaResponse = {
  trip?: {
    legs?: ValhallaLeg[];
  };
};

type ValhallaCosting = 'motorcycle' | 'auto' | 'bicycle' | 'pedestrian';

function costingForMode(mode: TravelMode): {
  costing: ValhallaCosting;
  costing_options: Record<string, Record<string, number>>;
} {
  switch (mode) {
    case 'ebike':
      return {
        costing: 'motorcycle',
        costing_options: {
          motorcycle: {
            use_ferry: 0,
            use_rail_ferry: 0,
            top_speed: 25,
            use_tracks: 0.7,
            use_trails: 0.5,
          },
        },
      };
    case 'motorcycle':
      return {
        costing: 'motorcycle',
        costing_options: { motorcycle: { use_ferry: 0, use_rail_ferry: 0 } },
      };
    case 'auto':
      return {
        costing: 'auto',
        costing_options: { auto: { use_ferry: 0, use_rail_ferry: 0 } },
      };
    case 'bicycle':
      return {
        costing: 'bicycle',
        costing_options: { bicycle: { use_ferry: 0, use_rail_ferry: 0 } },
      };
    case 'pedestrian':
      return {
        costing: 'pedestrian',
        costing_options: { pedestrian: { use_ferry: 0, use_rail_ferry: 0 } },
      };
  }
}

function hasFerryManeuver(leg: ValhallaLeg): boolean {
  return (leg.maneuvers ?? []).some(
    maneuver =>
      maneuver.ferry === true ||
      maneuver.type === 28 ||
      maneuver.type === 29 ||
      maneuver.travel_type === 'ferry'
  );
}

function readLeg(leg: ValhallaLeg): RoadLeg {
  const distanceKm = leg.summary?.length;
  const durationSeconds = leg.summary?.time;
  if (typeof leg.shape !== 'string' || typeof distanceKm !== 'number' || !Number.isFinite(distanceKm) ||
      distanceKm < 0 || typeof durationSeconds !== 'number' || !Number.isFinite(durationSeconds) || durationSeconds < 0) {
    throw new Error('Incomplete Valhalla leg');
  }
  return { distanceKm, durationSeconds, points: decodeShape(leg.shape) };
}

function buildLocation(id: string, strictRoadOnly: boolean) {
  const place = places.get(id)!;
  return {
    lat: place.lat,
    lon: place.lng,
    type: 'break',
    radius: 100,
    search_filter: strictRoadOnly
      ? { exclude_ferry: true, min_road_class: 'residential' }
      : { exclude_ferry: true },
  };
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

class RouteApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

async function fetchValhallaChunk(
  endpoint: URL,
  isDemoServer: boolean,
  chunkIds: string[],
  mode: TravelMode,
  strictIndices: Set<number>,
  signal: AbortSignal,
  allowWaitForDemoGap: boolean
): Promise<ValhallaLeg[]> {
  if (isDemoServer) {
    const elapsed = Date.now() - lastDemoRequest;
    if (elapsed < 1000) {
      if (!allowWaitForDemoGap) throw new RouteApiError('busy', 429);
      await wait(1050 - elapsed, signal);
    }
    lastDemoRequest = Date.now();
  }

  const { costing, costing_options } = costingForMode(mode);
  const payload = {
    locations: chunkIds.map((id, index) => buildLocation(id, strictIndices.has(index))),
    costing,
    costing_options,
    units: 'kilometers',
    directions_type: 'maneuvers',
  };

  const upstream = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Client-Id': 'bagan-field-guide',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    cache: 'no-store',
  });
  if (upstream.status === 429) throw new RouteApiError('busy', 429);
  if (upstream.status === 400 || upstream.status === 422) throw new RouteApiError('no-route', 422);
  if (!upstream.ok) throw new RouteApiError('unavailable', 502);

  const { trip }: ValhallaResponse = await upstream.json();
  if (!Array.isArray(trip?.legs) || trip.legs.length !== chunkIds.length - 1) {
    throw new RouteApiError('unavailable', 502);
  }
  return trip.legs;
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

  const travelMode = mode as TravelMode;
  const distinctVisits = ids.filter((id, index) => index === 0 || id !== ids[index - 1]);
  const legsFromService: RoadLeg[] = [];

  try {
    if (distinctVisits.length > 1) {
      const endpoint = new URL(process.env.VALHALLA_ROUTE_URL || demoRouteUrl);
      const isDemoServer = endpoint.hostname === new URL(demoRouteUrl).hostname;

      const chunks: string[][] = [];
      for (let start = 0; start < distinctVisits.length - 1; start += maxLocationsPerRequest - 1) {
        chunks.push(distinctVisits.slice(start, start + maxLocationsPerRequest));
      }

      for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
        const chunk = chunks[chunkIndex];
        let rawLegs = await fetchValhallaChunk(
          endpoint,
          isDemoServer,
          chunk,
          travelMode,
          new Set<number>(),
          request.signal,
          chunkIndex > 0
        );

        const ferryIndices = new Set<number>();
        rawLegs.forEach((leg, legIndex) => {
          if (hasFerryManeuver(leg)) {
            ferryIndices.add(legIndex);
            ferryIndices.add(legIndex + 1);
          }
        });

        if (ferryIndices.size > 0) {
          rawLegs = await fetchValhallaChunk(
            endpoint,
            isDemoServer,
            chunk,
            travelMode,
            ferryIndices,
            request.signal,
            true
          );
          if (rawLegs.some(hasFerryManeuver)) {
            return error('no-route', 422);
          }
        }

        legsFromService.push(...rawLegs.map(readLeg));
      }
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
  } catch (err) {
    if (err instanceof RouteApiError) return error(err.code, err.status);
    return error('unavailable', 502);
  }
}
