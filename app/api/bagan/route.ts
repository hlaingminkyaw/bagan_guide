import data from '../../../data/bagan.json';
export const dynamic = 'force-static';
export function GET() { return Response.json(data, { headers: { 'Cache-Control': 'public, max-age=86400' } }); }
