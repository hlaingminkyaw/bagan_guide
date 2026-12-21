export const travelModes = {
  auto: 'ကား',
  motorcycle: 'ဆိုင်ကယ်',
  pedestrian: 'လမ်းလျှောက်',
  bicycle: 'စက်ဘီး',
};

export type TravelMode = keyof typeof travelModes;
export type RoutePoint = [number, number];
export type RoadLeg = { distanceKm: number; durationSeconds: number; points: RoutePoint[] };
export type RoadRoute = { distanceKm: number; durationSeconds: number; legs: RoadLeg[] };
export const maxRoadStops = 19;

export function travelTime(seconds: number) {
  const minutes = Math.ceil(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!hours) return `${remainder} မိနစ်`;
  return remainder ? `${hours} နာရီ ${remainder} မိနစ်` : `${hours} နာရီ`;
}
