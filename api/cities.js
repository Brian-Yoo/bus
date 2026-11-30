import { cityList } from '../lib/bus.js';
import { handle } from '../lib/http.js';

// GET /api/cities → [{ code:'seoul', name:'서울' }, { code:'34050', name:'서산시', region:'충남' }, …]
// 검색창 옆 지역 선택용. 거의 안 바뀌므로 하루 캐시
export default async function handler(req, res) {
  await handle(res, () => cityList(), 86400);
}
