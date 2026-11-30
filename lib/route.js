// 버스 노선: 번호 검색 → 노선도(정류소 + 경로) → 지금 버스 위치
// - 서울:   "서울특별시_노선정보조회 서비스"(busRouteInfo), "서울특별시_버스위치정보조회 서비스"(buspos)
// - 경기:   "경기도_버스노선 조회"(busrouteservice v2), "경기도_버스위치정보 조회"(buslocationservice v2)
// - 그 밖:  "국토교통부_(TAGO)_버스노선정보", "국토교통부_(TAGO)_버스위치정보"
// 모두 같은 인증키 BUS_API_KEY.
//
// 노선 id: "s:<서울 busRouteId>" / "g:<경기 routeId>" / "t:<도시코드>:<TAGO routeId>"
// 정류소 id(즐겨찾기·도착정보용)는 기존 형식 그대로: 서울 5자리 arsId, 그 밖 "도시코드:nodeId:번호"
import { HttpError } from './http.js';
import { routeStyle } from './bus.js';
import * as nation from './nation.js';

const SEOUL = 'http://ws.bus.go.kr/api/rest';
const TAGO = 'https://apis.data.go.kr/1613000';
const GG = 'https://apis.data.go.kr/6410000';

const SVC = {
  sRoute: '서울특별시_노선정보조회 서비스', sPos: '서울특별시_버스위치정보조회 서비스',
  gRoute: '경기도_버스노선 조회', gPos: '경기도_버스위치정보 조회',
  tRoute: '국토교통부_(TAGO)_버스노선정보', tPos: '국토교통부_(TAGO)_버스위치정보',
};

const apiKey = () => (process.env.BUS_API_KEY || '').trim();
const isDemo = () => !apiKey() || apiKey() === 'sample';
function keyParam() {
  const k = apiKey();
  return /%[0-9A-Fa-f]{2}/.test(k) ? k : encodeURIComponent(k);
}
const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const qs = (o) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

function hint(msg, svc) {
  if (/SERVICE_KEY|등록되지 않은|인증|key|Unauthorized/i.test(msg)) {
    return `인증키 오류: ${msg} (공공데이터포털에서 '${svc}' 활용신청 후 1~2시간 뒤부터 사용 가능)`;
  }
  if (/LIMITED|초과/i.test(msg)) return `오늘 조회 한도를 넘었습니다: ${msg}`;
  return msg;
}
async function getJson(url, svc) {
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(9000) });
  } catch (e) {
    throw new HttpError(502, `버스 정보 서버에 연결하지 못했습니다. (${e.name === 'TimeoutError' ? '시간 초과' : e.message})`);
  }
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch {
    const msg = /returnAuthMsg"?\s*[:>]\s*"?([^"<]+)/.exec(text)?.[1] || /errMsg"?\s*[:>]\s*"?([^"<]+)/.exec(text)?.[1] || `응답 오류 ${res.status}`;
    throw new HttpError(502, hint(msg, svc));
  }
  if (!res.ok) throw new HttpError(502, hint(body.message || body.error || `응답 오류 ${res.status}`, svc));
  return body;
}

async function seoul(op, params, svc) {
  const body = await getJson(`${SEOUL}/${op}?serviceKey=${keyParam()}&${qs({ ...params, resultType: 'json' })}`, svc);
  const h = body.msgHeader || {};
  const cd = String(h.headerCd ?? '0');
  if (cd === '4') return [];
  if (cd !== '0') throw new HttpError(502, hint(h.headerMsg || `오류 코드 ${cd}`, svc));
  return arr(body.msgBody?.itemList);
}
async function tago(path, params, svc) {
  const body = await getJson(`${TAGO}/${path}?serviceKey=${keyParam()}&${qs({ numOfRows: 300, ...params, _type: 'json' })}`, svc);
  const h = body.response?.header || {};
  if (h.resultCode && h.resultCode !== '00') throw new HttpError(502, hint(h.resultMsg || `오류 코드 ${h.resultCode}`, svc));
  return arr(body.response?.body?.items?.item);
}
async function gg(path, params, svc, key) {
  const body = await getJson(`${GG}/${path}?serviceKey=${keyParam()}&${qs({ ...params, format: 'json' })}`, svc);
  const h = body.response?.msgHeader || {};
  if (String(h.resultCode) === '4') return [];
  if (h.resultCode !== undefined && String(h.resultCode) !== '0') throw new HttpError(502, hint(h.resultMessage || `오류 코드 ${h.resultCode}`, svc));
  return arr(body.response?.msgBody?.[key]);
}

const isGgCity = (c) => /^31\d{3}$/.test(String(c));

// ---------- 노선 색·이름 ----------
const C = { red: '#e60012', blue: '#0075c8', navy: '#3d5bab', green: '#33a23d', yellow: '#f2b70a', brown: '#a0855b', gray: '#6b7280', rural: '#8a6d3b' };
const GG_TYPES = {
  11: ['직행좌석', C.red], 12: ['좌석', C.blue], 13: ['일반', C.green], 14: ['광역급행', C.red], 15: ['따복', C.green],
  16: ['경기순환', C.yellow], 21: ['농어촌직행', C.red], 22: ['농어촌좌석', C.blue], 23: ['농어촌', C.rural],
  30: ['마을', C.yellow], 41: ['고속시외', C.brown], 42: ['좌석시외', C.brown], 43: ['일반시외', C.brown],
  51: ['공항', C.brown], 52: ['공항', C.brown], 53: ['공항', C.brown],
};
const ggStyle = (cd) => { const [type, color] = GG_TYPES[num(cd)] || ['버스', C.gray]; return { type, color }; };
function tagoStyle(tp) {
  tp = String(tp || '').replace(/버스$/, '');
  const color =
    /급행|직행|광역/.test(tp) ? C.red : /좌석/.test(tp) ? C.blue : /간선/.test(tp) ? C.navy :
    /지선|일반/.test(tp) ? C.green : /마을|순환/.test(tp) ? C.yellow : /농어촌|읍면/.test(tp) ? C.rural :
    /공항|리무진|시외/.test(tp) ? C.brown : C.gray;
  return { type: tp || '버스', color };
}
const hhmm = (s) => { const m = /(\d{2}):?(\d{2})$/.exec(String(s ?? '').trim().replace(/\D/g, '').padStart(4, '0').slice(-4)); return m ? `${m[1]}:${m[2]}` : ''; };

// ---------- 노선 검색 ----------
export async function searchRoutes(q, city = 'seoul') {
  q = String(q || '').trim().replace(/번$/, '');
  if (!q) return [];
  city = String(city || 'seoul');
  if (isDemo()) throw new HttpError(400, '버스 노선 검색은 인증키를 설정해야 쓸 수 있어요.');
  let list;
  if (city === 'seoul') {
    const items = await seoul('busRouteInfo/getBusRouteList', { strSrch: q }, SVC.sRoute);
    list = items.map((r) => ({
      id: `s:${r.busRouteId}`, name: r.busRouteNm, ...routeStyle(r.routeType, r.busRouteNm),
      start: r.stStationNm || '', end: r.edStationNm || '', area: '서울',
    }));
  } else if (isGgCity(city)) {
    const items = await gg('busrouteservice/v2/getBusRouteListv2', { keyword: q }, SVC.gRoute, 'busRouteList');
    list = items.map((r) => ({
      id: `g:${r.routeId}`, name: String(r.routeName), ...ggStyle(r.routeTypeCd),
      start: r.startStationName || '', end: r.endStationName || '',
      area: String(r.adminName || '').replace(/^경기도\s*/, '') || '경기',
    }));
  } else if (/^\d{2,5}$/.test(city)) {
    const items = await tago('BusRouteInfoInqireService/getRouteNoList', { cityCode: city, routeNo: q, numOfRows: 100 }, SVC.tRoute);
    list = items.map((r) => ({
      id: `t:${city}:${r.routeid}`, name: String(r.routeno), ...tagoStyle(r.routetp),
      start: r.startnodenm || '', end: r.endnodenm || '', area: '',
    }));
  } else {
    throw new HttpError(400, '지역 코드가 올바르지 않습니다.');
  }
  const rank = (r) => (r.name === q ? 0 : r.name.startsWith(q) ? 1 : 2);
  list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'ko', { numeric: true }));
  return list.slice(0, 30);
}

// ---------- 노선 id ----------
function parseRouteId(id) {
  const m = /^(s|g):(\d{5,12})$/.exec(String(id || '')) || /^(t):(\d{2,5}):([A-Z]{2,4}\d+)$/.exec(String(id || ''));
  if (!m) throw new HttpError(400, '노선 id가 올바르지 않습니다.');
  return m[1] === 't' ? { kind: 't', city: m[2], rid: m[3] } : { kind: m[1], rid: m[2] };
}

// 지도 선은 점이 너무 많으면 줄임 (화면에서는 차이 없음)
function thin(points, max = 900) {
  if (points.length <= max) return points;
  const step = points.length / max;
  const out = [];
  for (let i = 0; i < max; i++) out.push(points[Math.floor(i * step)]);
  out.push(points[points.length - 1]);
  return out;
}
const pt = (lat, lng) => [Math.round(lat * 1e6) / 1e6, Math.round(lng * 1e6) / 1e6];

// 경기 정류소의 TAGO 도시 코드: adminName "경기도 화성시" → 화성시 코드
let cityCache = null, cityAt = 0;
async function cityCodeByName(adminName) {
  if (!cityCache || Date.now() - cityAt > 86_400_000) {
    try { cityCache = await nation.cities(); cityAt = Date.now(); } catch { cityCache = cityCache || []; }
  }
  const nm = String(adminName || '').split(/\s+/)[1] || '';
  return cityCache.find((c) => nm && c.name.split('/').includes(nm))?.code || null;
}

// ---------- 노선도: 정보 + 정류소 + 경로 ----------
// stops: [{ seq, id(정류소 id, 저장 불가면 null), no, name, lat, lng, turn }]
export async function routeDetail(id) {
  if (isDemo()) throw new HttpError(400, '버스 노선도는 인증키를 설정해야 쓸 수 있어요.');
  const r = parseRouteId(id);
  if (r.kind === 's') {
    const [info, stops, path] = await Promise.all([
      seoul('busRouteInfo/getRouteInfo', { busRouteId: r.rid }, SVC.sRoute),
      seoul('busRouteInfo/getStaionByRoute', { busRouteId: r.rid }, SVC.sRoute),
      seoul('busRouteInfo/getRoutePath', { busRouteId: r.rid }, SVC.sRoute).catch(() => []),
    ]);
    const i = info[0] || stops[0];
    if (!i) throw new HttpError(404, '노선 정보를 찾지 못했어요.');
    return {
      id, name: i.busRouteNm, ...routeStyle(i.routeType, i.busRouteNm),
      start: i.stStationNm || stops[0]?.stationNm || '', end: i.edStationNm || '',
      term: num(i.term), first: hhmm(String(i.firstBusTm || '').slice(8, 12)), last: hhmm(String(i.lastBusTm || '').slice(8, 12)),
      stops: stops.map((s) => ({
        seq: num(s.seq), key: String(s.station),
        id: /^\d{5}$/.test(s.arsId) ? s.arsId : null, no: /^\d{5}$/.test(s.arsId) ? s.arsId : '',
        name: s.stationNm, lat: num(s.gpsY), lng: num(s.gpsX), turn: s.transYn === 'Y', towards: s.direction || '',
      })),
      path: thin(path.map((p) => pt(num(p.gpsY), num(p.gpsX)))),
    };
  }
  if (r.kind === 'g') {
    const [info, stops, line] = await Promise.all([
      gg('busrouteservice/v2/getBusRouteInfoItemv2', { routeId: r.rid }, SVC.gRoute, 'busRouteInfoItem'),
      gg('busrouteservice/v2/getBusRouteStationListv2', { routeId: r.rid }, SVC.gRoute, 'busRouteStationList'),
      gg('busrouteservice/v2/getBusRouteLineListv2', { routeId: r.rid }, SVC.gRoute, 'busRouteLineList').catch(() => []),
    ]);
    const i = info[0];
    if (!i) throw new HttpError(404, '노선 정보를 찾지 못했어요.');
    const routeCity = await cityCodeByName(i.adminName);
    const codes = new Map();
    for (const s of stops) {
      const an = s.adminName || '';
      if (!codes.has(an)) codes.set(an, /^경기/.test(an) ? await cityCodeByName(an) : null);
    }
    const half = stops.findIndex((s) => s.turnYn === 'Y');
    return {
      id, name: String(i.routeName), ...ggStyle(i.routeTypeCd),
      start: i.startStationName || '', end: i.endStationName || '',
      term: null, first: i.upFirstTime || '', last: i.upLastTime || '',
      stops: stops.map((s, k) => {
        const no = String(s.mobileNo || '').trim();
        const c = codes.get(s.adminName || '') || routeCity;
        // 서울 구간 정류소는 번호가 서울 5자리면 서울 정류소로, 아니면 경기 API로 도착정보를 봄 (도시 코드를 못 찾으면 31=경기)
        const sid = /^서울/.test(s.adminName || '') && /^\d{5}$/.test(no) ? no : `${c || '31'}:GGB${s.stationId}:${no}`;
        return {
          seq: num(s.stationSeq), key: String(s.stationId), id: /미정차/.test(s.stationName) ? null : sid, no,
          name: s.stationName, lat: num(s.y), lng: num(s.x), turn: s.turnYn === 'Y',
          towards: half < 0 ? i.endStationName : k < half ? i.endStationName : i.startStationName,
        };
      }),
      path: thin(line.map((p) => pt(num(p.y), num(p.x)))),
    };
  }
  // TAGO
  const [info, stops] = await Promise.all([
    tago('BusRouteInfoInqireService/getRouteInfoIem', { cityCode: r.city, routeId: r.rid }, SVC.tRoute),
    tago('BusRouteInfoInqireService/getRouteAcctoThrghSttnList', { cityCode: r.city, routeId: r.rid, numOfRows: 500 }, SVC.tRoute),
  ]);
  const i = info[0] || {};
  stops.sort((a, b) => num(a.nodeord) - num(b.nodeord));
  const turnAt = stops.findIndex((s, k) => k > 0 && String(s.updowncd) !== String(stops[k - 1].updowncd));
  return {
    id, name: String(i.routeno ?? ''), ...tagoStyle(i.routetp),
    start: i.startnodenm || stops[0]?.nodenm || '', end: i.endnodenm || '',
    term: num(i.intervaltime), first: hhmm(i.startvehicletime), last: hhmm(i.endvehicletime),
    stops: stops.map((s, k) => ({
      seq: num(s.nodeord), key: String(s.nodeid), id: `${r.city}:${s.nodeid}:${s.nodeno ?? ''}`, no: String(s.nodeno ?? ''),
      name: s.nodenm, lat: num(s.gpslati), lng: num(s.gpslong), turn: k === turnAt - 1,
      towards: turnAt < 0 || k < turnAt ? i.endnodenm || '' : i.startnodenm || '',
    })),
    path: stops.map((s) => pt(num(s.gpslati), num(s.gpslong))),
  };
}

// ---------- 지금 버스 위치 ----------
// [{ seq(지나온/서 있는 정류소 순번), at(정류소에 서 있음), lat, lng, plate, low, crowd }]
const S_CROWD = { 3: '여유', 4: '보통', 5: '혼잡', 6: '매우혼잡' };
const G_CROWD = { 1: '여유', 2: '보통', 3: '혼잡', 4: '매우혼잡' };
export async function busPositions(id) {
  if (isDemo()) throw new HttpError(400, '버스 위치는 인증키를 설정해야 볼 수 있어요.');
  const r = parseRouteId(id);
  if (r.kind === 's') {
    const items = await seoul('buspos/getBusPosByRtid', { busRouteId: r.rid }, SVC.sPos);
    return items.map((b) => ({
      seq: num(b.sectOrd), at: String(b.stopFlag) === '1', lat: num(b.gpsY), lng: num(b.gpsX),
      plate: b.plainNo || '', low: String(b.busType) === '1', crowd: S_CROWD[num(b.congetion)] || '',
      full: String(b.isFullFlag) === '1', last: String(b.islastyn) === '1',
    }));
  }
  if (r.kind === 'g') {
    const items = await gg('buslocationservice/v2/getBusLocationListv2', { routeId: r.rid }, SVC.gPos, 'busLocationList');
    return items.map((b) => ({
      seq: num(b.stationSeq), at: String(b.stateCd) === '1', lat: null, lng: null, // 좌표 없음 → 화면에서 정류소 위치로
      plate: b.plateNo || '', low: String(b.lowPlate) === '1',
      crowd: num(b.remainSeatCnt) > 0 ? `빈자리 ${b.remainSeatCnt}` : G_CROWD[num(b.crowded)] || '', full: false, last: false,
    }));
  }
  const items = await tago('BusLcInfoInqireService/getRouteAcctoBusLcList', { cityCode: r.city, routeId: r.rid, numOfRows: 200 }, SVC.tPos);
  return items.map((b) => ({
    seq: num(b.nodeord), at: false, lat: num(b.gpslati), lng: num(b.gpslong),
    plate: b.vehicleno || '', low: false, crowd: '', full: false, last: false,
  }));
}
