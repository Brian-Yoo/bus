# 기능 INDEX (어디를 고치고, 무엇을 확인할지)

기능을 추가·수정·삭제하기 전에 여기서 **수정 범위**를 정하고, 끝나면 이 표도 맞춰 고침.
기능 목록(Tree)은 `CLAUDE.md`, 변경 기록은 `LOG.md`.

줄 번호는 금방 바뀌므로 함수 이름·요소 id로 찾음. 화면 함수는 `public/app.js`, 화면 요소는 `public/index.html`, 버스 전용 스타일은 `public/bus.css`(공통은 `public/style.css`).

## 화면 기능

| 기능 | 화면 함수 (app.js) | 요소 id | 서버·라이브러리 | 확인할 것 |
|---|---|---|---|---|
| 지역 선택 | `loadCities` `fillCitySelect` `setCity` | `city` `scity` | `api/cities.js` → `lib/bus.js` `cityList`, `lib/nation.js` `cities` | 지역을 바꾸면 검색 결과와 안내 문구가 바뀜 |
| 정류소 검색 | `makeSearch` `searchApi` | `q` `suggest` | `api/search.js` → `lib/bus.js` `searchStops`, `lib/nation.js` `searchStops` | 이름·번호 검색, 길 건너편 표시, 📍 |
| 버스 번호 검색 | `makeSearch` `routeSearchApi` | `q` `suggest` | `api/route.js` → `lib/route.js` `searchRoutes` | 노선 결과가 뜨고 누르면 노선도 |
| 처음 화면·바로가기 | `showHome` `renderFavViews` | `home` `quick` `quickEmpty` `favs` `nearBtn` | - | 저장 0개 / 있을 때 |
| 도착 화면 | `openStop` `load` `render` `renderHead` | `result` `groups` `meta` `warn` `refreshBtn` | `api/arrivals.js` → `lib/bus.js` `getArrivals`, `lib/nation.js` `getArrivals` | 서울·서울 밖 정류소, 1시간 범위, 30초 갱신 |
| 노선 버튼 | `renderRouteTabs` `selectRoute` | `routeTabs` | - | 한 노선만 보기, 전체로 복귀 |
| ☆ 저장 | `addFav` `saveFavs` `favLabel` | `favBtn` | `localStorage bus.favs` | 저장·해제, 6개 제한, 중복 |
| 지도 (주변 정류소) | `openMap` `makeMap` `searchAt` `selectStop` `renderPickCard` `getLocation` | `mapSheet` `map` `mapList` `mapPick` `myLocBtn` `mapResearch` | `api/nearby.js` → `lib/bus.js` `nearbyStops`, `lib/nation.js` `nearbyStops`; `api/config.js` | 핀·목록 선택, 내 위치, 다시 찾기, 지도 없을 때 목록 |
| 노선도 | `openRoute` `makeRouteMap` `renderRouteList` `selectRouteStop` `loadBusPos` `drawBuses` | `routeSheet` `rmap` `rsList` `rsPick` `rsLoc` `rsRefresh` | `api/route.js` → `lib/route.js` `routeDetail` `busPositions` | 정류소 순서, 버스 위치, 15초 갱신, 즐겨찾기·도착정보 버튼 |
| 설정 열기·닫기 | `openSettings` `closeSettings` | `settings` `settingsBtn` | - | 뒤로가기로 닫힘 |
| 아이콘 사진 변경 | `renderIconEditor` `applyIcon` `resetCrop` `drawCrop` `zoomTo` | `photoBtn` `cropBox` `cropSave` `iconReset` | `api/upload-icon.js` `api/icon-img.js` `api/manifest.js` → `lib/storage.js` | 자르기, 저장, 기본으로 되돌리기 |
| 홈 화면 설치 | `renderInstall` | `installMsg` `installBtn` `installSteps` | `public/manifest.webmanifest`, `vercel.json` | 브라우저별 안내 |
| 자주 가는 정류소 관리 | `renderFavSettings` `pickAdd` `renderAddRoutes` `resetAdd` | `addBox` `sq` `addBtn` `favList` | 검색·도착 API 같이 씀 | 추가(검색·지도), 순서, 삭제 |
| 앱 주소 복사 | `copyUrlBtn.onclick` | `appUrl` `copyUrlBtn` | - | 복사 |
| 버전 표시 | `APP_VERSION` `APP_DATE` | `appVersion` | `public/sw.js` `CACHE` | 두 숫자가 같음 |
| 사용 방법 | `openHelp` `closeHelp` | `help` `helpBtn` `helpToSettings` | - | 열기·닫기, 설정으로 이동 |
| 뒤로가기·주소로 열기 | `popstate` 처리, 맨 아래 "시작" 블록 | - | - | `?stop=&route=`, 시트가 뒤로가기로 닫힘 |

## 공통 (고치면 여러 기능에 영향)

| 대상 | 영향 범위 |
|---|---|
| `lib/bus.js` | 검색·주변·도착·지역 목록 (서울 밖은 여기서 `lib/nation.js`를 부름) |
| `lib/nation.js` | 서울 밖 검색·주변·도착·지역 목록 |
| `lib/route.js` | 버스 번호 검색, 노선도, 버스 위치 |
| `lib/mock.js` | 인증키가 없을 때의 예시 데이터 (서울만) |
| `lib/http.js` | 모든 API 응답·캐시 |
| `public/app.js`의 `getJson` `store` `toast` `esc` | 화면 전체 |
| `makeSearch` | 상단 검색 + 설정의 정류소 추가 검색 |
| `getLocation` `loadNaver` | 지도 + 노선도 |
| 도착 표시 범위 | `lib/bus.js` `WINDOW_MIN` + `public/app.js` `WINDOW_SEC` (같이 바꿈) |
| `public/sw.js` | 오프라인 캐시, 새 버전 반영 |
| `server.js` | 로컬 실행만 (배포와 무관, `vercel.json`의 rewrites와 같게 유지) |

## 새 기능을 넣을 때

1. 위 표에서 가까운 기능을 찾아 같은 파일·방식으로 만듦
2. API가 필요하면 `api/route.js`처럼 묶는 것을 먼저 검토 (Vercel Hobby 함수 12개 제한, 지금 `api/`에 9개)
3. 새 화면 파일을 만들면 `public/sw.js`의 `SHELL`에 추가
4. 이 INDEX, `CLAUDE.md`의 Tree, `LOG.md`를 갱신. 사용자에게 보이는 기능이면 `README.md`와 사용 방법(`index.html`의 `help`)도
