// 서울 밖 버스 (공공데이터포털, 같은 인증키 BUS_API_KEY)
// - 국토교통부_(TAGO)_버스정류소정보: 도시 목록, 이름/번호 검색, 좌표 주변 정류소 (전국, 서울 제외)
// - 국토교통부_(TAGO)_버스도착정보:   정류소별 도착 예정 (전국)
// - 경기도_버스도착정보 조회(v2):     경기 정류소(GGB…)는 이쪽이 더 자세함 (혼잡도, 빈자리, 방면)
//
// 정류소 id 형식: "도시코드:nodeId:정류소번호"  예) 34050:SSB289000086:10602
//   (서울 정류소는 기존처럼 5자리 arsId)
import { HttpError } from './http.js';

const TAGO = 'https://apis.data.go.kr/1613000';
const GG = 'https://apis.data.go.kr/6410000/busarrivalservice/v2';

const apiKey = () => (process.env.BUS_API_KEY || '').trim();
function keyParam() {
  const k = apiKey();
  return /%[0-9A-Fa-f]{2}/.test(k) ? k : encodeURIComponent(k);
}
const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);

async function getJson(url, svc) {
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  } catch (e) {
    throw new HttpError(502, `버스 정보 서버에 연결하지 못했습니다. (${e.name === 'TimeoutError' ? '시간 초과' : e.message})`);
  }
  const text = await res.text();
  try { return JSON.parse(text); } catch {
    const msg = /"?returnAuthMsg"?\s*[:>]\s*"?([^"<]+)/.exec(text)?.[1] || /"?errMsg"?\s*[:>]\s*"?([^"<]+)/.exec(text)?.[1] || `응답 오류 ${res.status}`;
    throw new HttpError(502, hint(msg, svc));
  }
}
function hint(msg, svc) {
  if (/SERVICE_KEY|등록되지 않은|인증|key/i.test(msg)) {
    return `인증키 오류: ${msg} (공공데이터포털에서 '${svc}' 활용신청 후 1~2시간 뒤부터 사용 가능)`;
  }
  if (/LIMITED|초과/i.test(msg)) return `오늘 조회 한도를 넘었습니다: ${msg}`;
  return msg;
}

const STN_SVC = '국토교통부_(TAGO)_버스정류소정보';
const ARR_SVC = '국토교통부_(TAGO)_버스도착정보';
const GG_SVC = '경기도_버스도착정보 조회';

async function tago(path, params, svc) {
  const qs = Object.entries({ ...params, _type: 'json', numOfRows: params.numOfRows || 100 })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const body = await getJson(`${TAGO}/${path}?serviceKey=${keyParam()}&${qs}`, svc);
  const h = body.response?.header || {};
  if (h.resultCode && h.resultCode !== '00') throw new HttpError(502, hint(h.resultMsg || `오류 코드 ${h.resultCode}`, svc));
  return arr(body.response?.body?.items?.item);
}

// ---------- 정류소 id ----------
export const isNationId = (id) => /^\d{2,5}:[A-Z]{2,4}\d+(:\d*)?$/.test(String(id || ''));
export function parseId(id) {
  const [city, node, no = ''] = String(id).split(':');
  return { city, node, no };
}
const makeId = (city, node, no) => `${city}:${node}:${no ?? ''}`;

// ---------- 도시 목록 ----------
const REGION = {
  12: '세종', 21: '부산', 22: '대구', 23: '인천', 24: '광주', 25: '대전', 26: '울산', 39: '제주',
  31: '경기', 32: '강원', 33: '충북', 34: '충남', 35: '전북', 36: '전남', 37: '경북', 38: '경남',
};
export async function cities() {
  const list = await tago('BusSttnInfoInqireService/getCtyCodeList', {}, STN_SVC);
  return list.map((c) => {
    const code = String(c.citycode);
    const head = code.length <= 2 ? code : code.slice(0, 2);
    return { code, name: c.cityname, region: code.length <= 2 ? '특별·광역시' : REGION[head] || '기타' };
  });
}

// ---------- 검색 (도시 하나 안에서) ----------
export async function searchStops(q, city) {
  if (!/^\d{2,5}$/.test(String(city))) throw new HttpError(400, '지역 코드가 올바르지 않습니다.');
  const byNo = /^\d{3,6}$/.test(q);
  const items = await tago('BusSttnInfoInqireService/getSttnNoList',
    { cityCode: city, ...(byNo ? { nodeNo: q } : { nodeNm: q }), numOfRows: 60 }, STN_SVC);
  const list = items.map((s) => ({
    arsId: makeId(city, s.nodeid, s.nodeno), no: s.nodeno ?? '', name: s.nodenm,
    lat: num(s.gpslati), lng: num(s.gpslong),
  }));
  const rank = (s) => (s.name === q || String(s.no) === q ? 0 : s.name.startsWith(q) ? 1 : 2);
  list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'ko'));
  return list.slice(0, 40);
}

// ---------- 주변 정류소 (반경 약 500m 고정) ----------
function distM(lat1, lng1, lat2, lng2) {
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.sqrt(h)));
}
export async function nearbyStops(lat, lng, radius) {
  const items = await tago('BusSttnInfoInqireService/getCrdntPrxmtSttnList',
    { gpsLati: lat.toFixed(6), gpsLong: lng.toFixed(6), numOfRows: 100 }, STN_SVC);
  const seen = new Set();
  return items
    .filter((s) => {
      // 같은 정류소가 여러 도시 코드로 겹쳐 나옴 (예: 대전역 = 대전/계룡/청주) → nodeno+이름으로 하나만
      const k = `${s.nodenm}|${s.nodeno ?? s.nodeid}|${s.gpslati}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((s) => ({
      arsId: makeId(s.citycode, s.nodeid, s.nodeno), no: s.nodeno ?? '', name: s.nodenm,
      lat: num(s.gpslati), lng: num(s.gpslong), dist: distM(lat, lng, num(s.gpslati), num(s.gpslong)),
    }))
    .filter((s) => s.dist <= radius + 50);
}

// ---------- 노선 색 ----------
const C = { red: '#e60012', blue: '#0075c8', navy: '#3d5bab', green: '#33a23d', lime: '#4cae3f', yellow: '#f2b70a', brown: '#a0855b', gray: '#6b7280', rural: '#8a6d3b' };
// 경기 routeTypeCd
const GG_TYPES = {
  11: ['직행좌석', C.red], 12: ['좌석', C.blue], 13: ['일반', C.green], 14: ['광역급행', C.red], 15: ['따복', C.green],
  16: ['경기순환', C.yellow], 21: ['농어촌직행', C.red], 22: ['농어촌좌석', C.blue], 23: ['농어촌', C.rural],
  30: ['마을', C.yellow], 41: ['고속시외', C.brown], 42: ['좌석시외', C.brown], 43: ['일반시외', C.brown],
  51: ['공항', C.brown], 52: ['공항', C.brown], 53: ['공항', C.brown],
};
const SEAT_TYPES = new Set([11, 12, 14, 21, 22, 41, 42, 51, 52]);
// TAGO routetp 글자 → 이름, 색
function tagoStyle(tp) {
  tp = String(tp || '').replace(/버스$/, '');
  const c =
    /급행|직행|광역/.test(tp) ? C.red :
    /좌석/.test(tp) ? C.blue :
    /간선/.test(tp) ? C.navy :
    /지선|일반/.test(tp) ? C.green :
    /마을|순환/.test(tp) ? C.yellow :
    /농어촌|읍면/.test(tp) ? C.rural :
    /공항|리무진|시외/.test(tp) ? C.brown : C.gray;
  return { type: tp || '버스', color: c };
}

// ---------- 도착정보 ----------
const GG_CROWD = { 1: '여유', 2: '보통', 3: '혼잡', 4: '매우혼잡' };

async function ggArrivals(stationId) {
  const qs = `serviceKey=${keyParam()}&stationId=${stationId}&format=json`;
  const body = await getJson(`${GG}/getBusArrivalListv2?${qs}`, GG_SVC);
  const h = body.response?.msgHeader || {};
  if (String(h.resultCode) === '4') return [];
  if (h.resultCode !== undefined && String(h.resultCode) !== '0') throw new HttpError(502, hint(h.resultMessage || `오류 코드 ${h.resultCode}`, GG_SVC));
  return arr(body.response?.msgBody?.busArrivalList).map((r) => {
    const code = num(r.routeTypeCd);
    const [type, color] = GG_TYPES[code] || ['버스', C.gray];
    const bus = (i) => {
      const sec = num(r[`predictTimeSec${i}`]) ?? (num(r[`predictTime${i}`]) != null ? num(r[`predictTime${i}`]) * 60 : null);
      if (sec == null) return { etaSec: null, stops: null, status: i === 1 ? (r.flag === 'WAIT' ? '출발대기' : '도착 정보 없음') : '' };
      const seat = num(r[`remainSeatCnt${i}`]);
      const crowd = SEAT_TYPES.has(code) && seat != null && seat >= 0 ? `빈자리 ${seat}` : GG_CROWD[num(r[`crowded${i}`])] || '';
      return {
        etaSec: sec, stops: num(r[`locationNo${i}`]), status: '',
        position: r[`stationNm${i}`] || '', plate: r[`plateNo${i}`] || '',
        lowFloor: String(r[`lowPlate${i}`]) === '1', last: false, full: false, crowd,
      };
    };
    return {
      id: String(r.routeId), name: String(r.routeName), type, color,
      towards: r.routeDestName || '', next: '', term: null, first: '', lastTm: '',
      buses: [bus(1), bus(2)],
    };
  });
}

async function tagoArrivals(city, node) {
  const items = await tago('ArvlInfoInqireService/getSttnAcctoArvlPrearngeInfoList',
    { cityCode: city, nodeId: node, numOfRows: 200 }, ARR_SVC);
  const byRoute = new Map();
  for (const r of items) {
    const k = String(r.routeid);
    if (!byRoute.has(k)) byRoute.set(k, { r, list: [] });
    byRoute.get(k).list.push(r);
  }
  const name = items[0]?.nodenm || '';
  const routes = [...byRoute.values()].map(({ r, list }) => {
    list.sort((a, b) => num(a.arrtime) - num(b.arrtime));
    const buses = list.slice(0, 2).map((b) => ({
      etaSec: num(b.arrtime), stops: num(b.arrprevstationcnt), status: '',
      position: '', plate: '', lowFloor: /저상/.test(b.vehicletp || ''), last: false, full: false, crowd: '',
    }));
    return {
      id: String(r.routeid), name: String(r.routeno), ...tagoStyle(r.routetp),
      towards: '', next: '', term: null, first: '', lastTm: '', buses,
    };
  });
  return { name, routes };
}

// 경기도 도착 API에는 정류소 이름이 없음 → 정류소 번호로 이름을 찾아 기억해 둠
const nameCache = new Map();
async function stopName(city, node, no) {
  const k = `${city}:${node}`;
  if (nameCache.has(k)) return nameCache.get(k);
  if (!no) return '';
  try {
    const items = await tago('BusSttnInfoInqireService/getSttnNoList', { cityCode: city, nodeNo: no, numOfRows: 20 }, STN_SVC);
    const nm = items.find((s) => s.nodeid === node)?.nodenm || '';
    if (nm) nameCache.set(k, nm);
    return nm;
  } catch { return ''; }
}

export async function getArrivals(id) {
  const { city, node, no } = parseId(id);
  let name = '', routes;
  if (node.startsWith('GGB')) {
    // 경기 정류소: 경기도 API (실패하면 TAGO로)
    try {
      [routes, name] = await Promise.all([ggArrivals(node.slice(3)), stopName(city, node, no)]);
    } catch (e) {
      ({ name, routes } = await tagoArrivals(city, node));
    }
  } else {
    ({ name, routes } = await tagoArrivals(city, node));
  }
  routes.sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
  return { arsId: id, no, name, direction: '', routes };
}
