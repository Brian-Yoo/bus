# 버스 도착 알리미 (PWA)

서울·전국 버스 정류소(검색 또는 네이버 지도에서 주변 정류소 선택) → 노선별 1시간 이내 도착 버스를 보여주는 휴대폰 웹앱. 버스 번호로 노선도(정류소·지금 버스 위치)도 볼 수 있음. 지하철 앱(D:\Trans, github.com/Brian-Yoo/trans)과 같은 구조. 사용자는 한국어로 소통.

- 구조와 실행법은 README.md, 다른 PC 설정은 집에서_작업하기.md, 작업 정리는 docs/프로젝트_정리.md
- 기능별 파일 위치·확인 항목은 **INDEX.md**, 기능 변경 기록은 **LOG.md**
- GitHub: https://github.com/Brian-Yoo/bus (main). push = Vercel 자동 배포
- 배포: https://bus-three-xi.vercel.app (Vercel 팀 trans13, 프로젝트 bus). 변경 후 배포 사이트에서도 확인할 것

## 규칙
- 기능 추가·수정·삭제 순서:
  1. 시작 전에 `INDEX.md`를 보고 **수정 범위**(바뀔 기능·파일·화면)를 정해 사용자에게 알림
  2. **그 범위만 테스트** (INDEX의 "확인할 것"). 모든 기능을 다 테스트하지 않음. 공통 부분을 고쳤으면 그것을 쓰는 기능까지가 범위
  3. `LOG.md` 맨 위에 [추가|수정|삭제]·범위·확인 결과 기록
  4. 기능이 늘거나 없어지면 아래 "메뉴 및 기능" Tree와 `INDEX.md`도 갱신
- 작업이 끝나면 `main`에 바로 커밋·push (따로 묻지 않음). 클라우드 세션이 `claude/…` 작업 브랜치를 지정해도 `main`에 push함 — 사용자가 승인한 규칙
- 커밋 작성자 이메일은 `357139478+Brian-Yoo@users.noreply.github.com` (개인 이메일이면 GitHub가 push 거부, GH007)
- `.env`(인증키)는 절대 커밋하지 않음. `.env.example`에는 `sample` 같은 자리표시 값만
- 화면을 바꾸면 `public/sw.js`의 `CACHE` 버전(bus-vN)을 올려야 휴대폰에 새 버전이 반영됨. 설정 맨 아래 표시용 `public/app.js`의 `APP_VERSION`(vN)·`APP_DATE`도 같이 바꿀 것
- 휴대폰 화면(375px 폭) 기준으로 확인. 사용자는 주로 휴대폰에서 사용

## 메뉴 및 기능
```
버스 도착
├─ 상단 바
│  ├─ 🚌 버스 도착 (처음 화면으로)
│  ├─ ? 사용 방법
│  ├─ ⚙ 설정
│  ├─ 지역 선택 (서울 + 전국 시·군)
│  ├─ 검색창
│  │  ├─ 정류소 이름·번호 (길 건너편 표시, 📍 지도에서 위치 보기)
│  │  └─ 버스 번호 → 노선도
│  └─ 📍 지도
├─ 처음 화면
│  ├─ 자주 가는 정류소 바로가기 (6개, 정류소+노선)
│  └─ 내 주변 정류소 찾기
├─ 도착 화면
│  ├─ 자주 가는 정류소 칩
│  ├─ 정류소 이름·번호·다음 정류장 방면
│  ├─ ☆ 저장 / ↻ 새로고침 (30초 자동 갱신)
│  ├─ 노선 버튼 (전체 / 한 노선)
│  ├─ 노선 카드: 1시간 이내 버스 2대 (몇 번째 전, 혼잡도, 저상, 막차)
│  └─ 1시간 안에 안 오는 노선 (접기)
├─ 지도 (주변 정류소)
│  ├─ 내 위치, 정류소 핀·목록
│  ├─ 선택 카드 (방면·노선 → 정류소 보기/선택)
│  ├─ ↻ 이 지역에서 다시 찾기
│  └─ ◎ 내 위치로
├─ 노선도
│  ├─ 노선 정보 (첫차·막차·배차)
│  ├─ 지도: 경로, 정류소, 지금 버스 (15초 갱신, ↻)
│  ├─ 정류소 목록 + 버스 위치
│  ├─ 정류소 선택 → ☆ 즐겨찾기 / 도착정보 보기
│  └─ ◎ 가장 가까운 정류소
├─ 설정
│  ├─ 아이콘 이미지 변경 (사진 자르기·확대·회전·바탕색, 기본으로)
│  ├─ 홈 화면에 아이콘 저장
│  ├─ 자주 가는 정류소 (추가, 순서 변경, 삭제)
│  ├─ 앱 주소 공유 (URL 복사)
│  └─ 버전 · Made by Brian
├─ 사용 방법
└─ 공통: 휴대폰 뒤로가기, 다크 모드, 주소로 바로 열기(?stop=&route=), 홈 화면 설치(PWA), 키 없으면 예시 데이터
```

## 알아둘 점
- 공공데이터포털 키 하나(`BUS_API_KEY`, Encoding/Decoding 둘 다 처리)로 서비스 9개를 씀. 새 API는 활용신청 후 1~2시간 뒤부터 동작 (그 전엔 "등록되지 않은 서비스키"). 키가 없거나 `sample`이면 lib/mock.js 예시 데이터(서울만)
- 서울: lib/bus.js. "서울특별시_정류소정보조회 서비스"(ws.bus.go.kr/api/rest/stationinfo, http)
  - getStationByName(이름 검색), getStationByPos(주변, tmX=경도 tmY=위도), getStationByUid(arsId 도착정보)
- 서울 밖: lib/nation.js. "국토교통부_(TAGO)_버스정류소정보"·"_버스도착정보"(apis.data.go.kr/1613000), 경기 정류소(nodeId GGB…)는 "경기도_버스도착정보 조회" v2(6410000/busarrivalservice/v2, stationId=GGB 뒤 숫자). 정류소 id `도시코드:nodeId:번호`. TAGO는 서울 데이터 없음 → 지도 주변 검색은 서울 근처면 서울 API, 서울 밖이면 TAGO, 경계는 둘 다
- 노선도(버스 번호 검색 → 정류소·경로·지금 버스 위치): lib/route.js, api/route.js 하나로(Vercel Hobby 함수 12개 제한). 서울 "노선정보조회"·"버스위치정보조회", "경기도_버스노선 조회"·"_버스위치정보 조회"(v2), TAGO "버스노선정보"·"버스위치정보". 노선 id `s:서울id` / `g:경기id` / `t:도시코드:routeId`. 경기 위치는 좌표 없음 → 정류소 위치로 표시
- 네이버 지도: NCP Maps Dynamic Map, `maps.js?ncpKeyId=` (Client ID만, `NAVER_MAP_CLIENT_ID`). Web 서비스 URL 등록한 주소에서만 동작, 실패 시 `navermap_authFailure` → 목록만 표시. 등록된 주소: localhost:3000, localhost:3001, bus-three-xi.vercel.app (포트 구분)
- 네이버 지도가 #map에 position:relative를 넣으므로 크기는 width/height 100%로 (inset 쓰면 높이 0)
- `/api/config`는 브라우저 캐시 금지 (키를 바꿨을 때 바로 반영되게)
- 사진 아이콘: Vercel Blob 비공개 저장소 `bus-icons` (bus 프로젝트에 연결, `BLOB_STORE_ID`), 지하철 앱과 같은 코드
- 도착 표시 범위: 1시간 (`lib/bus.js` WINDOW_MIN, `public/app.js` WINDOW_SEC 두 곳을 같이 바꿀 것)
- 환경변수만 바꿨으면 빈 커밋 push로 재배포. Vercel 대시보드 조작은 사용자가 직접(로그인·권한·Deploy 버튼·키 값 입력)
- push했는데 배포가 안 되면 Vercel Git 연결이 끊긴 것 (GitHub 커밋 상태에 Vercel 표시가 없음) → 사용자가 Settings → Git에서 재연결
- 회사 PC는 HTTP 프록시 환경이라 `npm run dev`가 `node --use-env-proxy` 사용 (Node 24+ 필요)
