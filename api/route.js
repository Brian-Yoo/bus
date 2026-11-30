import { searchRoutes, routeDetail, busPositions } from '../lib/route.js';
import { getQuery, handle } from '../lib/http.js';

// 버스 노선 (Vercel 함수 수 제한 때문에 하나로 묶음)
// GET /api/route?q=650&city=seoul   노선 번호 검색
// GET /api/route?id=s:100100097      노선도 (정보·정류소·경로) — 자주 안 바뀌므로 1시간 캐시
// GET /api/route?id=...&pos=1        지금 버스 위치 — 10초 캐시
export default async function handler(req, res) {
  const { q = '', city = 'seoul', id = '', pos = '' } = getQuery(req);
  if (id && pos) return handle(res, () => busPositions(id), 10);
  if (id) return handle(res, () => routeDetail(id), 3600);
  await handle(res, () => searchRoutes(q, city), 300);
}
