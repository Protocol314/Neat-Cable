# Neat-Cable (한국어)

[![웹 정식 출시 v2.3.0](https://img.shields.io/badge/release-v2.3.0-238636?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/releases/tag/v2.3.0)
[![GitHub 스타](https://img.shields.io/github/stars/Protocol314/Neat-Cable?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/stargazers)
[![GitHub 최근 커밋](https://img.shields.io/github/last-commit/Protocol314/Neat-Cable/main?style=flat&logo=github)](https://github.com/Protocol314/Neat-Cable/commits/main/)

**복잡한 전선을 정리하는 게임.** 얽힌 케이블을 풀고 양쪽 끝을 맞는 포트에 꽂으세요. 책상에서 양자 연구실까지 이어지는 스테이지를 클리어하고 "NEAT!" 결과를 공유할 수 있습니다.

**[브라우저에서 Neat-Cable 플레이](https://neat-cable.jtech-co.workers.dev/)** · [로컬에서 실행](#실행-방법)

![Neat-Cable 표지. 엉킨 케이블과 맞는 포트에 연결하려는 플러그](public/og.jpg)

[English](README.md) · [V1 레거시 소스](https://github.com/Protocol314/Neat-Cable/tree/legacy-v1.0.0)

- **정적 브라우저 게임** · 진행도와 설정은 브라우저의 `localStorage`에 저장됩니다.
- **런타임 의존성 0** · 물리·렌더링·상태·오디오·공유 전부 표준 웹 API로 구현. 개발 의존성은 Vite 하나뿐입니다.
- **절차적 게임 렌더링** · 장비와 음각 소켓, 광택 케이블, 상태 표시 LED를 Canvas 2D에서 그립니다.
- **결정론적 콘텐츠 엔진** · 각 `LevelSpec`에 시드·씬 템플릿·케이블 수를 지정합니다. 재시도하면 같은 배치가 생성됩니다.

## 게임플레이

**PLAY**를 누르면 아직 클리어하지 않은 첫 단계부터 시작합니다. **PRACTICE**에서는 시간 측정과 기록 저장 없이 1~3단계를 연습할 수 있습니다. 한 단계씩 고르려면 **LEVELS**, 여러 단계를 연속으로 플레이하려면 **TIME ATTACK**을 선택하세요.

| LEVELS 모드 | 목표 | 시간 측정 |
|---|---|---|
| **Cleaning** | 잘못 꽂힌 플러그를 옮기고 느슨한 끝을 연결합니다. | 단계별 최고 기록 저장 |
| **Plugging** | 바닥에 감겨 있는 케이블의 양쪽 끝을 모두 꽂습니다. | 없음 |
| **View** | 화면을 옮기거나 확대해 장비 배치를 살펴봅니다. | 조작 및 기록 저장 없음 |

케이블 하나는 서로 다른 두 장비를 연결합니다. 양쪽 끝을 어느 방향으로 꽂아도 됩니다. 맞는 포트에 꽂으면 딸깍 소리와 함께 고정됩니다. 모양만 맞는 다른 포트에 꽂으면 빨간색으로 깜박이다가 빠집니다. 모양이 다르거나 이미 사용 중인 포트, 고장 난 포트에는 꽂을 수 없습니다.

연결이 끝나면 스위치의 링크 표시등이 켜지고 모니터가 부팅되며 전자현미경의 시료가 선명해집니다. 연구실에서는 **POWER**, **CONTROL**, **DATA**별로 남은 연결을 확인할 수 있습니다. 어느 그룹부터 끝내도 됩니다.

### 구간 타임어택

**TIME ATTACK**에서 **COLOR** 또는 **MONO**를 고른 뒤 코스를 선택합니다. 도전 중에는 색상이 고정됩니다.

| 코스 | 단계 | 주요 퍼즐 |
|---|---|---|
| **Desk Run** | 01~06 | 케이블 태그를 읽고 다른 플러그가 차지한 포트를 비웁니다. |
| **Maker Run** | 07~12 | 잘못 꽂힌 플러그를 차례로 옮기거나 두 플러그의 자리를 바꿉니다. |
| **Rack Run** | 13~18 | 랙 사이의 연결을 추적하고 고장 난 포트 대신 예비 포트를 사용합니다. |
| **Research Run** | 19~24 | 전원·제어·데이터 연결을 완성해 연구 장비를 가동합니다. |
| **Full Run** | 01~24 | 네 구간을 순서대로 모두 완주합니다. |

각 Cleaning 단계에서 처음 케이블을 조작한 시점부터 마지막 연결이 끝날 때까지의 시간만 더합니다. 로딩, 장비 기동 연출, 결과 화면 대기 시간은 제외합니다. 단계 사이에는 **Continue**로 이어가고, 완주 후에는 **Stage times**를 펼쳐 단계별 시간과 도전 결과를 확인하세요.

**RESTART**를 누르면 해당 코스의 첫 단계부터 다시 시작합니다. 도중에 나가도 완료한 단계의 기록은 남습니다. 구간 최고 기록은 완주했을 때만 저장됩니다.

### 개인 최고 기록과 Perfect Neat

플레이 중에는 0.1초, 결과 화면에서는 0.001초 단위로 시간을 표시합니다. 첫 클리어, 최고 기록과 동률, 기록 경신을 구분합니다. 기록을 경신하면 직전 최고 기록과 단축 시간이 표시되고 공유 카드에도 단축 시간이 들어갑니다.

메인 메뉴의 **SETTINGS → Cable Color**에서 **COLOR**와 **MONO**를 전환할 수 있습니다. 선택은 새로고침 후에도 유지됩니다. 같은 배치와 색상에서 세운 기록끼리 비교합니다. 개별 Cleaning 단계 도중 색상을 바꾸면 클리어는 인정하지만 시간은 최고 기록에 반영하지 않습니다.

한 번의 플레이에서 해당 단계의 모든 도전 조건을 충족하면 **★ PERFECT NEAT**를 획득합니다. 선택 도전과 관계없이 단계를 클리어하면 다음 단계로 넘어갈 수 있습니다.

| 도전 | 달성 조건 |
|---|---|
| **NO MISTAKES** | 잘못된 포트에 꽂거나 다른 트레이를 선택하지 않습니다. |
| **MINIMAL MOVES** | 최소 조작으로 완료합니다. 서로 포트를 막고 있어 먼저 플러그 하나를 빼야 하는 경우에는 그 한 번도 최소 조작에 포함됩니다. |
| **CLEAN CHAIN** | Cleaning 8·12·15·20·23·24단계에서 연쇄로 연결된 플러그를 각각 제 포트로 바로 옮깁니다. |
| **PERFECT ROUTING** | 보너스 보드의 정리 클립 4개를 모두 고정합니다. |
| **MONO CLEAR** | 처음부터 끝까지 MONO를 유지합니다. |

**LEVELS → BONUS → Cable Tray**는 24단계 코스와 별개로 즐기는 보너스 퍼즐입니다. 시간 제한 없이 케이블 태그 4개를 DATA와 POWER 트레이에 맞춰 정리하세요. 태그를 끌어 놓거나 태그와 트레이를 차례로 선택합니다. **Undo clip**으로 마지막 클립을 풀 수 있습니다.

### 조작

| 입력 | 동작 |
|---|---|
| 케이블 한쪽 끝을 끌어 호환 포트 근처에서 놓기 | 플러그를 이동하고 연결합니다. |
| 커넥터나 분리된 태그를 누른 뒤 포트 선택 | 드래그 없이 연결합니다. 작은 화면에서는 포트 라벨을 누르거나 화살표로 화면 밖 포트를 찾을 수 있습니다. |
| **Other end**, **Unplug**, **Cancel** | 반대쪽 끝 선택, 플러그 분리, 선택 취소 |
| **Choose connections** | 키보드나 포인터로 케이블과 포트를 선택합니다. |
| 빈 공간 드래그, Space를 누른 채 드래그, 마우스 오른쪽 버튼 드래그 | 화면 이동 |
| 휠, 핀치, 모바일 `+` / `−` | 확대·축소 |
| `R` | 현재 단계 초기화 또는 타임어택 코스 전체 재시작 |
| 미니맵에서 위치 선택 | 해당 지점으로 이동 |

## 실행 방법

로컬 빌드에는 Node 22.12 이상을 사용합니다.

```bash
npm ci
npm start          # 개발 서버 → http://localhost:5173  (동일: npm run dev)
npm test           # 코스 풀이, 레벨 생성, 게임플레이와 회귀 검증
npm run build      # 프로덕션 빌드 → dist/
node scripts/validate-dist.mjs  # 배포 파일과 버전 일치 여부 확인
npm run preview    # 프로덕션 빌드 로컬 서빙
```

## 배포

Vite는 정적 파일을 `dist/`에 생성합니다. 상대 경로를 사용하므로 도메인의 루트와 하위 경로에 모두 배포할 수 있습니다.

- **Cloudflare Workers** · `wrangler.jsonc`를 사용해 검증된 `dist/` 번들을 공개합니다. `npm run build`, `node scripts/validate-dist.mjs`를 실행한 뒤, 인증된 Wrangler 환경에서 `npx wrangler@4.151.2 deploy`를 실행합니다. [Workers 정적 에셋 문서](https://developers.cloudflare.com/workers/static-assets/)
- **GitHub Actions** · `.github/workflows/ci.yml`은 `main` 푸시와 `main`을 대상으로 하는 풀 리퀘스트에서 테스트·빌드·`dist/` 검증을 실행합니다.
- **임의의 정적 파일 서버** · `dist/`를 복사해서 서빙하면 끝.

게임은 같은 출처에서 리소스를 요청하고 시스템 폰트를 사용합니다. 배포판의 Content Security Policy는 같은 출처의 스크립트와 연결을 허용합니다. Vite 개발 서버는 핫 리로드에 필요한 WebSocket 연결을 별도로 허용합니다.

### 진행도와 공유

현재 사이트의 브라우저 저장소에 진행도, 단계·구간별 최고 기록, 도전 배지와 설정을 저장합니다. 이전 형식의 호환 기록과 설정은 원본을 보존한 채 가져옵니다. 배치가 바뀐 단계도 기존 클리어는 인정하며, 변경된 단계와 해당 단계가 포함된 구간의 최고 기록은 별도로 집계합니다. **SETTINGS → Reset Progress**는 진행도, 기록, 배지를 지우고 환경설정은 유지합니다. 게임은 계정, 광고 쿠키, 분석 스크립트를 사용하지 않습니다.

Cloudflare가 게임을 호스팅하고 페이지 제공에 필요한 네트워크 요청을 처리합니다. [Cloudflare 개인정보 처리 안내](https://www.cloudflare.com/privacypolicy/)

결과 카드는 기기에서 생성합니다. **Save PNG**로 카드를 저장하거나 **Copy Result & Link**로 기록과 공개 플레이 링크를 복사할 수 있습니다. 지원 브라우저에서 **Share Image**를 누르면 시스템 공유창이 열리며, 여기서 선택한 앱으로 결과를 전달합니다.

### SEO / 메타

README와 소셜 미리보기는 `public/og.jpg`의 동일한 1200×630 표지를 사용합니다. 번들에는 JSON-LD(`VideoGame`), noscript 설명, `404.html`, `robots.txt`, `sitemap.xml`, `site.webmanifest`도 들어 있습니다. 공개 주소를 정할 때 `index.html`, `public/sitemap.xml`, `public/robots.txt`, `src/share/share.js`, `scripts/test-share.mjs`의 주소를 함께 갱신합니다.

## 아키텍처

```text
src/
├── config/          커넥터, 팔레트, 난이도 설정, 단계별 배치와 퍼즐 규칙
├── engine/          고정 타임스텝 루프, 카메라(팬/줌/미니맵), 포인터 FSM + Seat State Machine,
│   └── physics/     Verlet 적분, 거리/표면 제약, sleep/bake
├── gen/             mulberry32 RNG, 씬 템플릿, 결정론적 레벨 빌더, 초기 케이블 배치
├── render/          캔버스 레이어, 장비 기동 효과, 케이블과 포트, 트레이 렌더링
├── game/            세션, 장비 상태, 클리어와 정밀 도전 판정, 타이머, 구간별 기록 합산
├── ui/              화면 전환, 단계 및 구간 선택, 연결 도우미, 트레이, HUD, 결과 카드
├── share/           장면 캡처, 시스템 공유, 텍스트 복사, PNG 다운로드
├── audio/           신시사이즈 SFX(Web Audio, 오디오 파일 없음)
└── storage/         브라우저 진행도, 도전 배지, 단계·구간별 기록, 환경설정
```

### 동작 원리

- **케이블 물리** · 60Hz 고정 시간 간격으로 Verlet 적분을 수행합니다. 세그먼트 길이와 속도를 제한하고 놓는 순간에 속도를 줄입니다. 정지한 케이블의 곡선은 정적 레이어에 캐시합니다.
- **장비 상태** · 필요한 연결이 끝난 장비만 작동합니다. 마지막 플러그가 연결되는 순간에 시간을 확정한 뒤 기동 연출을 재생합니다.
- **재도전** · 같은 시드로 배치를 다시 생성합니다. 개별 단계의 배치 버전과 구간을 구성하는 단계 순서를 기준으로 기록을 구분합니다.

## 검증

`npm test`로 브라우저 없이 아래 항목을 검증할 수 있습니다.

- `scripts/validate-levels.mjs` · 두 모드에서 매니페스트, 연결·도달 조건, 초기 상태, 결정론과 월드 경계를 검증합니다.
- `scripts/test-gameplay.mjs`, `scripts/test-input.mjs` · 플러그 연결과 분리, 오삽입, 취소한 제스처, 타이머 시작과 종료를 검증합니다.
- `scripts/test-intro.mjs` · 24단계의 두 모드, 최소 조작 풀이, 장비 작동, 연쇄 퍼즐, 예비 포트와 트레이 클립을 검증합니다.
- `scripts/test-storage.mjs`, `scripts/test-share.mjs` · 5개 코스의 시간 합산, 최고 기록 비교, 배지, 이전 데이터 이관, 동시 저장, 공유와 다운로드를 검증합니다.
- 빌드 후 `node scripts/validate-dist.mjs`로 배포 파일과 보안 헤더를 검사하고 패키지, 두 README의 릴리스 배지, 게임 메뉴 및 구조화 데이터의 버전이 일치하는지 확인합니다.

## 라이선스

© Neat-Cable 2026, JTech-CO. All rights reserved. 오픈소스 라이선스를 부여하지 않으며, 소스는 플레이와 참고 목적으로만 공개됩니다.
