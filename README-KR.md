# Neat-Cable (한국어)

[![GitHub 스타](https://img.shields.io/github/stars/Protocol314/Neat-Cable?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/stargazers)
[![GitHub 최근 커밋](https://img.shields.io/github/last-commit/Protocol314/Neat-Cable/main?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/commits/main/)

**서버 케이블 정리 물리 퍼즐.** 난장판이 된 서버실을 정리하세요 — 모든 포트에는 정확히 하나의 올바른 케이블이 있습니다. 혼돈을 질서로 바꾸고, 완성된 "NEAT!" 장면을 이미지로 공유하세요.

**[브라우저에서 Neat-Cable 플레이](https://neat-cable.jtech-co.workers.dev/)** · [로컬에서 실행](#실행-방법)

![Neat-Cable 게임 미리보기](public/og.jpg)

[English](README.md) · [V1 레거시 소스](https://github.com/Protocol314/Neat-Cable/tree/legacy-v1.0.0)

- **정적 브라우저 게임** — 진행도와 설정은 브라우저의 `localStorage`에 저장됩니다.
- **런타임 의존성 0** — 물리·렌더링·상태·오디오·공유 전부 표준 웹 API로 구현. 개발 의존성은 Vite 하나뿐입니다.
- **외부 아트 에셋 0** — 장비·소켓·커넥터·케이블 전부 Canvas 2D 프로시저럴 렌더링(브러시드 메탈, 음각 소켓, 광택 PVC, LED 점멸)의 극한 스큐어모피즘.
- **결정론적 콘텐츠 엔진** — 각 `LevelSpec`에 시드·씬 템플릿·케이블 수를 지정합니다. 재시도하면 같은 배치가 생성됩니다.

## 게임플레이

**Play**는 12스테이지 코스를 시작하고 다음 방문에서 아직 클리어하지 않은 스테이지로 이어갑니다. **Practice**는 타이머와 기록 없이 입문 3개를 연습합니다. **Levels**에서 코스와 50개 아카이브 스테이지를 선택할 수 있습니다. 입문 3개는 두 목록에 함께 표시되며, 서로 다른 스테이지는 총 59개입니다.

모든 케이블은 **서로 다른 두 장비의 지정 포트 2개**를 연결하며, 양쪽 끝 모두 잡을 수 있습니다(방향 무관 — 어느 끝이든 어느 지정 포트에나 꽂힘). 두 모드는 토폴로지를 공유하지만 시작 상태가 완전히 다릅니다:

| 모드 | 시작 상태 | 타이머 |
|---|---|---|
| **Cleaning** | 케이블이 장비에 매달린 상태: 한쪽 끝은 꽂혀 있고, 반대쪽은 오답 포트에 꽂혀 있거나 덜렁거림 | **측정** — 스테이지별 베스트 타임 |
| **Plugging** | 새 케이블이 바닥에 코일로 놓여 있음. **양쪽 끝을 모두** 직접 꽂아야 함 | **비측정** — 느긋한 배선 세션 |
| **View** | 관전 모드: 어느 티어의 어느 스테이지든 잠금 없이 팬/줌으로 둘러보기 — 조작 불가 | — |

안착 규칙(“짜증날 정도로 세밀한” 부분):

- **정답 포트** → 딸깍 소리와 함께 래치 LED 점등, 케이블 고정.
- **타입은 맞지만 오답 포트** → 잠시 꽂혔다가 흔들리고 붉게 번쩍인 뒤 **빠져서** 덜렁거림.
- **타입 불일치** → 아예 꽂히지 않고 튕겨 나옴.

생성기가 현실성을 강제합니다: 케이블이 자기 장비로 되돌아 꽂히는 일이 없고, 전원은 항상 PDU 아웃렛 → 장비 인렛, 영상/USB는 출력(source) → 입력(sink)으로만 연결됩니다(모니터가 모니터에 연결되는 일 없음).

밀집된 벽면을 읽는 것도 게임의 일부라, 렌더러가 다음을 돕습니다:

- 점유된 모든 소켓에 **링크 LED** — 초록 고정 = 정답, 빨강 점멸 = 오삽입.
- 커넥터에 호버/그랩하면 **케이블 전체가 하이라이트**되고 남은 목적지 포트에 아웃라인 표시.
- 스냅 후보 포트 위에 **확대된 라벨**이 뜨고, 미연결 커넥터에는 목적지 태그 플래그가 붙습니다.

선택 옵션인 **Monochrome(단색)** 팔레트는 모든 색 단서를 제거한 고난도 모드로, 베스트 타임이 별도 기록되고 결과 카드에 뱃지가 찍힙니다.

### 아카이브 티어

| 티어 | 케이블 수 | 씬 & 장비 |
|---|---|---|
| Easy | 1–10 | 책상 셋업 — 미니 PC, 모니터, NAS, 멀티탭 |
| Middle | 11–20 | 메이커 랩 — 아두이노, 3D 프린터, 라인트레이서 로봇, 벽면 네트워크 장비 |
| Hard | 21–30 | 라즈베리파이 클러스터 팜(파이 전용 소형 스테이지 포함), 로봇 팔 셀, 채굴기 코너 |
| Insane | 31–40 | 주사전자현미경(SEM/TEM), 휴머노이드 로봇, 진공관 앰프, 고밀도 랙 |
| **What The** | 41–100 | 전기자동차, 양자컴퓨터 크라이오스탯, 기상 슈퍼컴퓨터, 대규모 서버실 |

아카이브는 티어당 10개 스테이지를 제공합니다. What The에는 케이블이 41~100개 등장합니다. 한 티어에서 6개를 클리어하면 다음 티어를 플레이할 수 있으며, **View**에서는 모든 아카이브 티어를 둘러볼 수 있습니다.

커넥터 현실성은 티어와 함께 확장됩니다: 영상/USB는 출력→입력(PC가 아두이노에 연결, 아두이노끼리는 불가), 전원은 항상 PDU→장비, 파이버/SFP는 Hard/Insane부터 등장합니다.

### 조작

| 입력 | 동작 |
|---|---|
| 커넥터 드래그(케이블 양끝 어디든) | 해당 끝 잡기/라우팅 |
| 호환 포트 근처에서 놓기 | 안착(스냅 + 자석 이징) |
| 커넥터와 포트 순서대로 탭 / Choose connections 열기 | 포인터나 키보드로 포트를 선택해 연결 |
| 빈 공간 드래그 / Space+드래그 / 우클릭 드래그 | 카메라 팬 |
| 휠 / 핀치 | 줌(커서 기준) |
| `R` | 레벨 리셋 |
| 미니맵 클릭(대형 티어) | 카메라 점프 |

Pointer Events 기반으로 터치 완전 지원(그랩 반경 확대, 1핑거 팬, 핀치 줌). 드래그 중 화면 가장자리에 닿으면 자동 팬. 잡고 있는 케이블은 “들어올린” 상태로 처리되어 책상·선반과 장비 사이에 끼지 않습니다.

## 실행 방법

로컬 빌드에는 Node 22.12 이상을 사용합니다.

```bash
npm ci
npm start          # 개발 서버 → http://localhost:5173  (동일: npm run dev)
npm test           # 59개 스테이지의 두 모드와 게임플레이·회귀 검증
npm run build      # 프로덕션 빌드 → dist/
npm run preview    # 프로덕션 빌드 로컬 서빙
```

## 배포

`vite build`가 완전 정적인 `dist/` 폴더를 생성합니다. `vite.config.js`에 `base: './'`가 설정되어 있어 **어떤 오리진·서브패스**에도 설정 변경 없이 배포할 수 있습니다:

- **Cloudflare Workers** — `wrangler.jsonc`를 사용해 검증된 `dist/` 번들을 공개합니다. `npm run build`, `node scripts/validate-dist.mjs`를 실행한 뒤, 인증된 Wrangler 환경에서 `npx wrangler@4.151.2 deploy`를 실행합니다. [Workers 정적 에셋 문서](https://developers.cloudflare.com/workers/static-assets/)
- **GitHub Actions** — `.github/workflows/ci.yml`은 `main` 푸시와 `main`을 대상으로 하는 풀 리퀘스트에서 테스트·빌드·`dist/` 검증을 실행합니다.
- **임의의 정적 파일 서버** — `dist/`를 복사해서 서빙하면 끝.

게임은 같은 출처에서 리소스를 요청하고 시스템 폰트를 사용합니다. 배포판의 Content Security Policy는 같은 출처의 스크립트와 연결을 허용합니다. Vite 개발 서버는 핫 리로드에 필요한 WebSocket 연결을 별도로 허용합니다.

### 진행도와 공유

진행도, 최고기록, 설정은 현재 사이트의 브라우저 저장소에 보관됩니다. 이전 저장소의 호환 가능한 클리어·기록·설정을 가져올 때 원래 값은 보존합니다. **Settings → Reset**은 현재 버전의 진행도를 초기화하고 환경설정은 유지합니다. 게임은 계정, 광고 쿠키, 분석 스크립트를 사용하지 않습니다.

Cloudflare가 게임을 호스팅하고 페이지 제공에 필요한 네트워크 요청을 처리합니다. [Cloudflare 개인정보 처리 안내](https://www.cloudflare.com/privacypolicy/)

결과 카드는 기기에서 생성합니다. **Save PNG**로 카드를 저장하거나 **Copy Result & Link**로 기록과 공개 플레이 링크를 복사할 수 있습니다. 지원 브라우저에서 **Share Image**를 누르면 시스템 공유창이 열리며, 여기서 선택한 앱으로 결과를 전달합니다.

### SEO / 메타

번들에는 OG/트위터 카드, JSON-LD(`VideoGame`), 게임 자체 렌더러로 생성한 `og.jpg`(1200×630), noscript 설명, `404.html`, `robots.txt`, `sitemap.xml`, `site.webmanifest`가 포함됩니다. 공개 주소를 정할 때 `index.html`, `public/sitemap.xml`, `public/robots.txt`, `src/share/share.js`, `scripts/test-share.mjs`의 주소를 함께 갱신합니다.

## 아키텍처

```text
src/
├── config/          커넥터·팔레트·티어 파라미터·LevelSpec 매니페스트(유일한 하드코딩 콘텐츠)
├── engine/          고정 타임스텝 루프, 카메라(팬/줌/미니맵), 포인터 FSM + Seat State Machine,
│   └── physics/     Verlet 적분, 거리/표면 제약, sleep/bake
├── gen/             mulberry32 RNG, 씬 템플릿, 결정론적 레벨 빌더, 초기 케이블 배치
├── render/          레이어드 캔버스(scene/static/active), 프로시저럴 장비 스프라이트, 포트 소켓,
│                    커넥터 하우징, 5레이어 스큐어모픽 케이블 스트로크 스택, 광원/질감 유틸
├── game/            세션 store(pub/sub), 레벨 런타임 글루, 승리 판정, 타이머, 모드 메타데이터
├── ui/              라우터(스크린별 코드 스플리팅), 메뉴/레벨선택/플레이/결과/설정, HUD, 결과 카드
├── share/           장면 캡처, 시스템 공유, 텍스트 복사, PNG 다운로드
├── audio/           신시사이즈 SFX(Web Audio, 오디오 파일 없음)
└── storage/         localStorage 진행도 + 설정
```

핵심 메커니즘:

- **Verlet 케이블 물리** — 케이블은 파티클 체인(8–24개, 티어별 클램프). 중력 + 제약 8회 반복을 60Hz 고정 타임스텝으로 돌려 자연스러운 처짐·덜렁거림을 만듭니다. 케이블은 **고무줄이 아니라 전선**처럼 거동합니다: 세그먼트별 하드 신축 상한, 파티클 속도 제한, 놓는 순간의 에너지 감쇠로 잡아당겼다 놓아도 날아가지 않습니다. NaN/폭주 가드로 안정성 확보.
- **Sleep/bake** — 정지한 케이블은 시뮬레이션에서 제외되고, 스무딩된 경로(Catmull-Rom → bezier `Path2D`)가 캐시된 정적 레이어에 베이킹됩니다.
- **Seat State Machine** — 잡기 → 드래그(스냅 후보 하이라이트 + 자석 이징) → 놓기: 거부 / 정삽입 / 오삽입 후 빠짐을 명세 그대로 구현.
- **결정론적 생성** — `levelGen(spec)`이 `spec.seed`로 mulberry32를 시드하고, 씬을 조립한 후 장비 간 같은 타입의 포트를 여유 길이가 있는 케이블로 연결합니다. Cleaning은 일부 끝을 꽂은 상태에서, Plugging은 양쪽 끝이 풀린 상태에서 시작합니다.
- **레이어드 렌더링** — 룸+장비, 잠든 케이블은 캐시 캔버스로 카메라 변경/sleep·wake 시에만 재드로우. 매 프레임 active 레이어는 깨어 있는 케이블·오버레이·LED만 뷰 컬링과 함께 그립니다.

## 검증

`npm test`로 브라우저 없이 아래 항목을 검증할 수 있습니다.

- `scripts/validate-levels.mjs` — 59개 스테이지의 두 모드에서 매니페스트, 연결·도달 조건, 초기 상태, 결정론과 월드 경계를 검증합니다.
- `scripts/test-gameplay.mjs` — 런타임 엔드투엔드: 로드 시 pre-settle 휴면화, 공개 seat API를 통한 Cleaning 풀이(derangement 사이클·정착 끝 재그랩 포함), 양끝을 모두 꽂는 Plugging 풀이, 방향 무관 안착, 오삽입 → 빠짐 이젝션, 승리 후 sleep/bake.
- `scripts/test-input.mjs`, `scripts/test-intro.mjs`, `scripts/test-storage.mjs`, `scripts/test-share.mjs` — 입력 처리, 코스 진행, 레거시 데이터 이관·두 탭 기록 저장, 공유와 다운로드를 검증합니다.

## 라이선스

© Neat-Cable 2026, JTech-CO. All rights reserved. 오픈소스 라이선스를 부여하지 않으며, 소스는 플레이와 참고 목적으로만 공개됩니다.
