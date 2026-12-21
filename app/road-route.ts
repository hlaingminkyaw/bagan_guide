export const travelModes = {
  ebike: 'E-Bike',
  motorcycle: 'ဆိုင်ကယ်',
  auto: 'ကား',
  bicycle: 'စက်ဘီး',
  pedestrian: 'လမ်းလျှောက်',
};

export type TravelMode = keyof typeof travelModes;
export type RoutePoint = [number, number];
export type RoadLeg = { distanceKm: number; durationSeconds: number; points: RoutePoint[] };
export type RoadRoute = { distanceKm: number; durationSeconds: number; legs: RoadLeg[] };
export const maxRoadStops = 19;

export function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!hours) return `${remainder} မိနစ်`;
  return remainder ? `${hours} နာရီ ${remainder} မိနစ်` : `${hours} နာရီ`;
}

export function travelTime(seconds: number) {
  return formatMinutes(Math.max(1, Math.ceil(seconds / 60)));
}

export function totalLegMinutes(legs: RoadLeg[]) {
  return legs.reduce((sum, leg) => sum + (leg.durationSeconds > 0 ? Math.max(1, Math.ceil(leg.durationSeconds / 60)) : 0), 0);
}
