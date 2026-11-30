import { searchStops } from '../lib/bus.js';
import { getQuery, handle } from '../lib/http.js';

// GET /api/search?q=강남역              → 서울 [{ arsId, name, lat, lng }]
// GET /api/search?q=터미널&city=34050   → 그 도시(TAGO 도시 코드) [{ arsId:"34050:SSB…:10602", no, name, lat, lng }]
export default async function handler(req, res) {
  const { q = '', city = 'seoul' } = getQuery(req);
  await handle(res, () => searchStops(q, city), 86400);
}
