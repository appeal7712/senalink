# 안전하게 고치는 법 · 자주 빠지는 함정 — AGENTS.md §14.1

> AGENTS.md에서 분리한 상세 문서 (원문 그대로, 절 번호 § 동일). 공통 금지 · 데이터 보호는 항상 루트 `AGENTS.md` §2.1이 우선.
> CSS 이동 · 큰 정리 · 브라우저 확인 전에 열 것.

### 14.1 안전하게 고치는 법 · 자주 빠지는 함정 (실제로 겪은 것)

- **유리 블러는 `backdrop-filter`만 쓸 것 — `-webkit-backdrop-filter`를 뒤에 붙이지 말 것.** 둘 다 쓰면 빌드(lightningcss)가 표준 줄을 버려 크롬 · 엣지 라이브에서만 블러가 사라짐(로컬은 정상이라 안 보임). 표준만 쓰면 빌드가 사파리용을 알아서 붙임. 확인: `dist/assets/*.css`에서 두 속성 개수가 같아야 함.
- **차분한 화면 기준(2026-12-24, 전 화면 적용):** 하늘 그림은 맨 위만 옅게, 아래는 단색(`--page-bg`) · 구역 하나 = 판 하나, 판 안에 판 금지(안쪽은 가는 선 `rgba(255,255,255,.07~.09)`) · 강조색은 금색 하나(진행 중) · 정보 라벨은 알약 대신 색 글자나 옅은 바탕(`.kind-pill--soft`), 진한 색은 누르는 토글만 · 구역 제목 앞 아이콘 · 카드 왼쪽 굵은 색 띠 · 눌리는 3D 버튼 금지 · 흰 버튼(`.btn-ops`)은 그 화면의 주요 동작 하나, 나머지는 `.btn-quiet` · 빈 목록은 `.list-empty`. 공용 조각 = `src/styles/sharedUi.css`, 길드 허브 = `hubPage.css`, 메인 = `mainPage.css`. **창(모달):** 배경 = `--glass-modal`(불투명, 두 테마 각각), 안쪽 구역은 상자 대신 가는 선 · 닫기 X는 `sharedUi.css`가 흰색으로 바꿈(원본 PNG는 빨강, 창마다 따로 칠하지 말 것) · 덱 편성 창 칸은 테두리 없이 옅은 면. 접힌 공략 줄의 세로 막대(`community-pvp-card-rule` · `gw-counter-rule`)는 숨김. 팀 빌더 분석 칸 바탕은 중립색, 칸 색은 제목 · 숫자 · 뱃지에만(VS 대결 바 · 전력 비교는 그대로). 페이지 좌우 여백은 0으로 덮지 말 것(421~980에서 판이 화면 끝에 붙었음).
- **화면 마감 기준(2026-12-24):** 그냥 담는 패널은 마우스에 반응하지 않음(누를 수 있는 것만) · 장식용 영어 라벨(제목 위 작은 글씨) 금지 · 네온 글로우 · 무지개 테두리 금지 · 상단 버튼 「아직 안 함」은 금색 점 하나 · 12px 이하 글씨는 굵기 700까지 · 메인 구역 제목 PC 22px · 폰 19px(`.main-section-title`) · 화면 좌우 여백 28px(PC, 상단 메뉴 · 푸터와 같은 선).

**CSS**
- 같은 우선순위면 **뒤에 쓴 규칙이 이김**. 미디어 블록을 기본 규칙보다 앞에 두면 조용히 무시됨(예: 메타 덱 캐러셀이 기본 `display:none`에 덮여 안 보였음). CSS를 옮기거나 새 블록을 넣을 땐 기본 규칙 **뒤**인지 확인.
- 파일 순서도 같음: `main.jsx`에서 `index.css` → `styles/settingOverview.css` → `deckEditScrollModal.css` → `hoverGate.css` → `themeSolidDark.css`. 이 순서를 바꾸지 말 것.
- 폰(≤980) `.glass-modal`에 `max-height · max-width !important`가 있음 → 모달 안 특정 상태(공유 PNG 등)를 바꾸려면 선택자를 더 구체적으로.

**큰 정리(파일 나누기 · CSS 옮기기)**
- 옮기기 전 `%TEMP%`에 백업 → 여러 폭(390 · 600 · 900 · 1440)에서 화면 요소 계산 스타일을 저장 → 옮긴 뒤 같은 방법으로 다시 저장해 **완전히 같은지 비교**(2026-11-08 세팅 확인 분리는 12화면 동일 확인 후 진행). 눈으로만 보지 말 것.
- 비교하려고 작업 파일을 임시로 바꿔치기하지 말 것(자동 검토가 막음 · 작업 내용이 꼬일 수 있음). 백업은 `%TEMP%`에만.
- `InGameDeckCard.jsx` 등 일부 파일은 줄바꿈이 CRLF. 스크립트로 줄을 자를 땐 `/\r?\n/`로 나누고 원래 줄바꿈으로 다시 붙일 것.
- 편집 도구가 쓰기 오류(예: `ftruncate`)를 내면 바로 파일 끝 · 바꾼 줄을 확인하고 다시 적용.
- ESLint 기준선: 2026-11-08 오류 77개(대부분 React hooks 규칙 — 일부러 안 건드림). **늘리지 말 것.** 안 쓰는 변수는 지우거나 `_` 접두사.

**브라우저로 확인할 때**
- 뒤로 가기 · 모달 닫기 확인은 **새 탭**에서(`newTab: true`). 오래 쓴 탭은 방문 기록이 50개 한도에 차서 브라우저가 중간 기록을 버림 → 모달을 닫았는데 메인으로 튕기는 것처럼 보임(앱 버그 아님, 2026-11-08 새 탭에서 정상 확인).
- 화면 크기 바꾸기(`Emulation.setDeviceMetricsOverride`)와 다른 CDP 호출을 **동시에** 보내지 말 것(순서가 꼬임). 끝나면 `Emulation.clearDeviceMetricsOverride`.
- 크기를 바꾼 상태의 `browser_take_screenshot`은 잘려 보일 수 있음 → `Page.captureScreenshot`(clip) 결과를 node로 `%TEMP%`에 png 저장해서 보기.
- 스크립트 `el.click()`은 사람 클릭이 아님(사용자 동작 없음). 기록 · 팝업 관련 확인은 `browser_click`(실제 입력). 좌표 클릭(`browser_mouse_click_xy`)은 스크린샷 좌표 기준, 가로 · 세로 배율이 다를 수 있음.
- 모달 바깥(스크림) 닫기는 pointer 이벤트(pointerdown/up) 기준 — mouse 이벤트만 보내면 안 닫힘.
- 콘솔에서 `import('/src/…')`는 예전 모듈을 돌려줄 수 있음 → 주소 뒤에 `?v=숫자`.

---

- **스크롤 칸에 `overflow: hidden` 금지 · 잘림 검사 `dev/clip-audit.js`(2026-12-24):** 도감 상세 칸(`.hero-db-detail`)은 안에서 스크롤하는 칸인데 원화를 자르려고 `overflow: hidden`을 줬다가 스킬 설명을 못 내리게 됨. 자를 것은 그 안쪽 요소에서 자를 것. 화면 구조 · 높이 · overflow를 바꾸면 미리보기 허브 탭에서 `const { open, audit } = await import('/dev/clip-audit.js'); audit(await open('/dex', 1440, 900))` — 닿을 수 없는 글씨 · 버튼이 목록으로 나옴(빈 배열 = 정상). 화면은 한 번에 2개까지만(더 띄우면 에뮬레이터 연결이 밀림), 도는 동안 파일을 고치면 새로고침돼 결과가 사라짐.

- **문서 하나를 구독할 때는 `onSnapshot` 대신 `lib/confirmedDoc.js` `onConfirmedDoc`** — 연결이 끊기면 `onSnapshot`은 못 읽은 문서도 `exists() === false`로 알려서, 그대로 저장하면 라이브 데이터를 빈 값으로 덮음. 시험: DevTools 프로토콜 `Network.setBlockedURLs`로 `*127.0.0.1:8080*`을 막고 12초쯤 기다리면 재현됨.
- **새 창은 `ModalScrim` + `backdropDismissProps(닫기)`** 면 뒤로 가기가 저절로 됨. 거기에 `pushOverlay`를 또 부르면 두 칸이 쌓이니, 직접 부를 땐 `ownBack`.
