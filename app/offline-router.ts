import type { RoadLeg, RoadRoute, RoutePoint, TravelMode } from './road-route';

type NodeId = string;
type LatLng = [number, number];

const NODES: Record<NodeId, LatLng> = {
  tha_kya_muni_jct: [21.2076, 94.9243],
  nyaung_u_east: [21.1965, 94.9155],
  hgnet_pyit_taung_jct: [21.1925, 94.9112],
  nyaung_u_center: [21.1942, 94.9000],
  shwezigon_jct: [21.1945, 94.8942],
  wetkyi_inn: [21.1865, 94.8870],
  htilominlo_jct: [21.1795, 94.8798],
  alo_taw_pyi_jct: [21.1765, 94.8832],
  anawratha_north: [21.1748, 94.8712],
  tharabar_gate: [21.1736, 94.8655],
  ananda_jct: [21.1704, 94.8678],
  ananda_south: [21.1685, 94.8665],
  old_bagan_center: [21.1725, 94.8615],
  thatbyinnyu_jct: [21.1688, 94.8626],
  bu_hpaya_road: [21.1759, 94.8579],
  old_bagan_west: [21.1718, 94.8575],
  gawdawpalin_jct: [21.1690, 94.8574],
  thiripyitsaya_jct: [21.1643, 94.8548],
  mingalarzedi_jct: [21.1616, 94.8586],
  shwesandaw_jct: [21.1650, 94.8658],
  myinkaba_north: [21.1573, 94.8603],
  manuha_jct: [21.1530, 94.8594],
  nagayon_jct: [21.1480, 94.8588],
  seinnyet_jct: [21.1418, 94.8592],
  new_bagan_center: [21.1328, 94.8605],
  lawkananda_road: [21.1275, 94.8511],
  zfreeti_jct: [21.1904, 94.9008],
  airport_north: [21.1835, 94.9102],
  bagan_sense_jct: [21.1760, 94.9165],
  heritage_jct: [21.1715, 94.9225],
  nan_myint_jct: [21.1722, 94.9035],
  dhammayangyi_jct: [21.1623, 94.8732],
  myouk_gu_ni_jct: [21.1592, 94.8712],
  sulamani_jct: [21.1645, 94.8812],
  minnanthu_west: [21.1610, 94.8902],
  minnanthu_center: [21.1628, 94.9022],
  dhammayazika_jct: [21.1460, 94.8835],
  thitsawadi_jct: [21.1455, 94.8902],
  tuywin_road: [21.1470, 94.9360],
  tuywin_taung_jct: [21.1246, 94.9462],
};

const EDGES: [NodeId, NodeId][] = [
  // Nyaung-U -> Old Bagan main road
  ['tha_kya_muni_jct', 'nyaung_u_east'],
  ['nyaung_u_east', 'hgnet_pyit_taung_jct'],
  ['nyaung_u_east', 'nyaung_u_center'],
  ['hgnet_pyit_taung_jct', 'nyaung_u_center'],
  ['nyaung_u_center', 'shwezigon_jct'],
  ['shwezigon_jct', 'wetkyi_inn'],
  ['wetkyi_inn', 'htilominlo_jct'],
  ['htilominlo_jct', 'anawratha_north'],
  ['anawratha_north', 'tharabar_gate'],
  ['tharabar_gate', 'old_bagan_center'],
  ['old_bagan_center', 'bu_hpaya_road'],

  // Old Bagan inner grid & riverfront road
  ['bu_hpaya_road', 'old_bagan_west'],
  ['old_bagan_west', 'old_bagan_center'],
  ['old_bagan_west', 'gawdawpalin_jct'],
  ['gawdawpalin_jct', 'thiripyitsaya_jct'],
  ['gawdawpalin_jct', 'thatbyinnyu_jct'],
  ['old_bagan_center', 'thatbyinnyu_jct'],
  ['tharabar_gate', 'ananda_jct'],
  ['anawratha_north', 'ananda_jct'],
  ['ananda_jct', 'ananda_south'],
  ['thatbyinnyu_jct', 'ananda_south'],
  ['ananda_south', 'shwesandaw_jct'],
  ['thatbyinnyu_jct', 'shwesandaw_jct'],
  ['thiripyitsaya_jct', 'mingalarzedi_jct'],
  ['gawdawpalin_jct', 'mingalarzedi_jct'],
  ['shwesandaw_jct', 'mingalarzedi_jct'],

  // Bagan-Chauk road -> Myinkaba -> New Bagan -> Lawkananda
  ['mingalarzedi_jct', 'myinkaba_north'],
  ['myinkaba_north', 'manuha_jct'],
  ['manuha_jct', 'nagayon_jct'],
  ['nagayon_jct', 'seinnyet_jct'],
  ['seinnyet_jct', 'new_bagan_center'],
  ['new_bagan_center', 'lawkananda_road'],

  // Nyaung-U -> Airport / Bagan Sense -> Heritage -> Minnanthu
  ['nyaung_u_center', 'zfreeti_jct'],
  ['zfreeti_jct', 'airport_north'],
  ['hgnet_pyit_taung_jct', 'airport_north'],
  ['airport_north', 'bagan_sense_jct'],
  ['bagan_sense_jct', 'heritage_jct'],
  ['bagan_sense_jct', 'nan_myint_jct'],
  ['nan_myint_jct', 'alo_taw_pyi_jct'],
  ['alo_taw_pyi_jct', 'htilominlo_jct'],
  ['alo_taw_pyi_jct', 'ananda_jct'],

  // Central plain & Minnanthu temple corridors
  ['shwesandaw_jct', 'dhammayangyi_jct'],
  ['ananda_south', 'dhammayangyi_jct'],
  ['dhammayangyi_jct', 'myouk_gu_ni_jct'],
  ['myouk_gu_ni_jct', 'myinkaba_north'],
  ['dhammayangyi_jct', 'sulamani_jct'],
  ['alo_taw_pyi_jct', 'sulamani_jct'],
  ['sulamani_jct', 'minnanthu_west'],
  ['minnanthu_west', 'minnanthu_center'],
  ['minnanthu_center', 'nan_myint_jct'],
  ['minnanthu_center', 'heritage_jct'],

  // Southern plain & Tuywin Taung
  ['dhammayangyi_jct', 'dhammayazika_jct'],
  ['myouk_gu_ni_jct', 'dhammayazika_jct'],
  ['dhammayazika_jct', 'thitsawadi_jct'],
  ['thitsawadi_jct', 'minnanthu_west'],
  ['dhammayazika_jct', 'new_bagan_center'],
  ['heritage_jct', 'tuywin_road'],
  ['thitsawadi_jct', 'tuywin_road'],
  ['tuywin_road', 'tuywin_taung_jct'],
];

export const OFFLINE_ROAD_CORRIDORS: RoutePoint[][] = EDGES.map(([a, b]) => [NODES[a], NODES[b]]);

const MODE_SPEED_KMH: Record<TravelMode, number> = {
  ebike: 17,
  motorcycle: 28,
  auto: 30,
  bicycle: 13,
  pedestrian: 4.5,
};

function haversineKm(a: LatLng, b: LatLng) {
  const r = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function projectToSegment(point: LatLng, a: LatLng, b: LatLng): { snap: LatLng; distKm: number } {
  const cosLat = Math.cos((point[0] * Math.PI) / 180);
  const kx = 111.32 * cosLat;
  const ky = 111.32;
  const dx = (b[1] - a[1]) * kx;
  const dy = (b[0] - a[0]) * ky;
  const px = (point[1] - a[1]) * kx;
  const py = (point[0] - a[0]) * ky;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq)) : 0;
  const snap: LatLng = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  return { snap, distKm: haversineKm(point, snap) };
}

type SnapResult = {
  snap: LatLng;
  edgeA: NodeId;
  edgeB: NodeId;
  distKm: number;
};

function snapToRoadGraph(point: LatLng): SnapResult {
  let best: SnapResult = {
    snap: NODES.ananda_jct,
    edgeA: 'ananda_jct',
    edgeB: 'ananda_south',
    distKm: Infinity,
  };
  for (const [edgeA, edgeB] of EDGES) {
    const { snap, distKm } = projectToSegment(point, NODES[edgeA], NODES[edgeB]);
    if (distKm < best.distKm) {
      best = { snap, edgeA, edgeB, distKm };
    }
  }
  return best;
}

function buildAdjacency(): Map<string, { to: string; weight: number }[]> {
  const adj = new Map<string, { to: string; weight: number }[]>();
  const add = (u: string, v: string, w: number) => {
    const list = adj.get(u);
    if (list) list.push({ to: v, weight: w });
    else adj.set(u, [{ to: v, weight: w }]);
  };
  for (const [a, b] of EDGES) {
    const w = haversineKm(NODES[a], NODES[b]);
    add(a, b, w);
    add(b, a, w);
  }
  return adj;
}

const BASE_ADJ = buildAdjacency();

function dedupePoints(points: RoutePoint[]): RoutePoint[] {
  const out: RoutePoint[] = [];
  for (const pt of points) {
    const prev = out[out.length - 1];
    if (!prev || haversineKm(prev, pt) > 0.005) out.push(pt);
  }
  return out.length >= 2 ? out : points.slice(0, 2);
}

function routeLegOffline(from: LatLng, to: LatLng, mode: TravelMode): RoadLeg {
  const straight = haversineKm(from, to);
  if (straight < 0.005) {
    return { distanceKm: 0, durationSeconds: 0, points: [] };
  }

  const speedKmh = MODE_SPEED_KMH[mode];
  if (straight < 0.35) {
    const distanceKm = straight * 1.15;
    return {
      distanceKm,
      durationSeconds: Math.max(60, Math.round((distanceKm / speedKmh) * 3600)),
      points: [from, to],
    };
  }

  const startSnap = snapToRoadGraph(from);
  const endSnap = snapToRoadGraph(to);

  // Build temporary adjacency with virtual __start and __end nodes
  const coords = new Map<string, LatLng>();
  Object.keys(NODES).forEach(id => coords.set(id, NODES[id]));
  coords.set('__start', startSnap.snap);
  coords.set('__end', endSnap.snap);

  const extra = new Map<string, { to: string; weight: number }[]>();
  const addExtra = (u: string, v: string, w: number) => {
    const list = extra.get(u);
    if (list) list.push({ to: v, weight: w });
    else extra.set(u, [{ to: v, weight: w }]);
  };

  addExtra('__start', startSnap.edgeA, haversineKm(startSnap.snap, NODES[startSnap.edgeA]));
  addExtra('__start', startSnap.edgeB, haversineKm(startSnap.snap, NODES[startSnap.edgeB]));
  addExtra(endSnap.edgeA, '__end', haversineKm(NODES[endSnap.edgeA], endSnap.snap));
  addExtra(endSnap.edgeB, '__end', haversineKm(NODES[endSnap.edgeB], endSnap.snap));

  // If snapped onto the same road edge, allow direct travel along that edge
  if (
    (startSnap.edgeA === endSnap.edgeA && startSnap.edgeB === endSnap.edgeB) ||
    (startSnap.edgeA === endSnap.edgeB && startSnap.edgeB === endSnap.edgeA)
  ) {
    addExtra('__start', '__end', haversineKm(startSnap.snap, endSnap.snap));
  }

  // Dijkstra shortest path
  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const visited = new Set<string>();
  dist.set('__start', 0);

  while (true) {
    let current: string | null = null;
    let bestD = Infinity;
    dist.forEach((d, node) => {
      if (!visited.has(node) && d < bestD) {
        bestD = d;
        current = node;
      }
    });
    if (!current || current === '__end') break;
    visited.add(current);

    const neighbors = [
      ...(BASE_ADJ.get(current) ?? []),
      ...(extra.get(current) ?? []),
    ];
    for (const edge of neighbors) {
      if (visited.has(edge.to)) continue;
      const alt = bestD + edge.weight;
      if (alt < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, alt);
        prev.set(edge.to, current);
      }
    }
  }

  const pathCoords: RoutePoint[] = [];
  if (prev.has('__end')) {
    const chain: string[] = [];
    let cur: string | undefined = '__end';
    while (cur) {
      chain.push(cur);
      cur = prev.get(cur);
    }
    chain.reverse();
    pathCoords.push(from);
    for (const id of chain) {
      const c = coords.get(id);
      if (c) pathCoords.push(c);
    }
    pathCoords.push(to);
  } else {
    pathCoords.push(from, to);
  }

  const points = dedupePoints(pathCoords);
  let distanceKm = 0;
  for (let i = 1; i < points.length; i++) {
    distanceKm += haversineKm(points[i - 1], points[i]);
  }
  const durationSeconds = Math.max(60, Math.round((distanceKm / speedKmh) * 3600));
  return { distanceKm, durationSeconds, points };
}

export function computeOfflineRoadRoute(waypoints: LatLng[], mode: TravelMode): RoadRoute {
  const legs: RoadLeg[] = [];
  for (let i = 1; i < waypoints.length; i++) {
    legs.push(routeLegOffline(waypoints[i - 1], waypoints[i], mode));
  }
  return {
    legs,
    distanceKm: legs.reduce((sum, leg) => sum + leg.distanceKm, 0),
    durationSeconds: legs.reduce((sum, leg) => sum + leg.durationSeconds, 0),
  };
}
