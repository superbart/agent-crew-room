# 에이전트 크루 톡방 — 독립 웹앱 (PWA)

아리(Pickle)·듀엣·모두의AI·뮤즈·닷츠·Kiro Crew가 한 방에서 답하는 멀티 에이전트 채팅입니다.
**서버가 필요 없는 순수 정적 웹앱**이라 GitHub Pages, Netlify, Cloudflare Pages, Vercel, 사내 웹서버 어디에나
폴더째 올리면 바로 동작합니다.

- 라이브 예시: <https://superbart.github.io/agent-crew-room/>
- 백엔드(Flask) 없음 · 데이터베이스 없음 · `localStorage` 영구 저장
- API 키가 없어도 각 에이전트가 자기 페르소나에 맞춰 **체험 모드**로 즉시 답변
- 키를 넣으면 해당 에이전트만 **브라우저에서 직접** OpenAI · Anthropic · Gemini · OpenAI 호환 · 웹훅 호출
- iPhone/Android **홈 화면에 추가**해 앱처럼 실행, Service Worker로 오프라인 지원

## 파일 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 화면 마크업, PWA/iOS 메타 태그 |
| `styles.css` | 디자인 토큰·라이트/다크 테마·레이아웃 |
| `app.js` | 상태(localStorage), 렌더링, API 호출, 체험 응답 엔진 |
| `manifest.webmanifest` | PWA 이름·아이콘·시작 경로·바로가기 |
| `sw.js` | 오프라인 캐시 (모든 경로가 `self.registration.scope` 기준 상대 경로) |
| `icon-192.png`, `icon-512.png` | PWA 아이콘 |
| `icon-maskable-512.png` | Android 마스커블 아이콘 (안전 영역 축소) |
| `apple-touch-icon.png` | iOS 홈 화면 아이콘 (180×180) |
| `favicon.png` | 브라우저 탭 아이콘 |

> 모든 참조는 `./index.html`, `./manifest.webmanifest`처럼 **상대 경로**입니다.
> `https://example.com/` 루트든 `https://example.com/agent-crew-room/` 하위 경로든 그대로 동작합니다.

## 로컬에서 확인

```bash
# 폴더 안에서 정적 서버 실행 (Service Worker는 file:// 에서 동작하지 않습니다)
python3 -m http.server 8080
# http://localhost:8080/ 접속
```

`file://`로 열어도 채팅·저장·복사는 되지만, PWA 설치와 오프라인 캐시는 http(s)에서만 동작합니다.

## 배포

### GitHub Pages

```bash
# 저장소 루트에 이 폴더의 파일을 그대로 올린다 (main 브랜치)
git init
git add .
git commit -m "feat: agent crew room static PWA"
git branch -M main
git remote add origin https://github.com/<USER>/<REPO>.git
git push -u origin main
```

저장소 → Settings → Pages → Source: **Deploy from a branch**, Branch: `main`, Folder: `/ (root)`.
잠시 뒤 `https://<USER>.github.io/<REPO>/` 에서 열립니다.

### Netlify / Cloudflare Pages / Vercel

- Build command: 없음
- Publish directory: 이 폴더 (`.`) — 프레임워크 프리셋 없이 정적 배포
- `manifest.webmanifest`의 MIME 타입이 `application/manifest+json`으로 나가는지 확인 (대부분 자동)

## iPhone 홈 화면 설치

1. **Safari**로 주소를 연다. (Chrome·네이버 앱에서는 홈 화면 추가가 제한될 수 있음)
2. 하단 **공유(□↑)** → **홈 화면에 추가** → **추가**
3. 홈 화면 아이콘으로 실행하면 주소창 없이 앱처럼 열리고, 한 번 열어 둔 화면은 오프라인에서도 뜹니다.

Android Chrome은 상단 **⬇ 앱 설치** 버튼으로 설치합니다.

## 에이전트 API 연결

상단 **⚙ API**에서 에이전트별로 형식을 고르고 키를 넣습니다. 키는 서버로 보내지 않고
**이 브라우저의 localStorage에만** 저장됩니다.

| 형식 | 호출 | 필요한 값 | 비고 |
| --- | --- | --- | --- |
| 체험 모드 | 없음 | – | 페르소나별 한국어 시뮬레이션 응답 |
| OpenAI | `POST https://api.openai.com/v1/chat/completions` | API 키, 모델(기본 `gpt-4o-mini`) | 브라우저 직접 호출 |
| Anthropic | `POST https://api.anthropic.com/v1/messages` | API 키, 모델 | `anthropic-version` + **`anthropic-dangerous-direct-browser-access: true`** 헤더 전송 (설정에서 끌 수 있음) |
| Gemini | `POST .../v1beta/models/{model}:generateContent` | API 키, 모델(기본 `gemini-2.0-flash`) | 키는 `x-goog-api-key` 헤더로 전송 |
| OpenAI 호환 | 사용자 지정 URL | 엔드포인트 + 모델 (+키 선택) | Groq·OpenRouter·Ollama 프록시 등 `choices[0].message.content` 형식 |
| Webhook | 사용자 지정 URL | URL (+Bearer 키 선택) | `{source, agent, message, history, sent_at}` POST → `reply`/`message`/`text`/`content` 중 하나 응답 |

- **연결 테스트** 버튼으로 저장 전에 실제 응답을 확인할 수 있습니다.
- CORS를 막는 게이트웨이는 브라우저 직접 호출이 실패합니다. 이때는 CORS를 허용하는 프록시나 웹훅을 쓰세요.
- 한 요청은 30초에서 끊기고, 응답 도중 **중지** 버튼으로 취소할 수 있습니다.

### 보안 주의

- API 키는 암호화되지 않은 localStorage에 저장됩니다. **공용 기기에서는 쓰지 마세요.**
- 공개 사이트에 배포해도 키는 각 방문자의 브라우저에만 저장되며 저장소에 커밋되지 않습니다.
- 사용량 제한이 있는 키(프로젝트 키·제한된 권한)를 권장합니다.

## 기능

- **대화방**: `@이름` 멘션 또는 상단 칩으로 지목, 지목이 없으면 아리 + 최대 2명이 순서대로 응답
- **체험 모드**: 문장에서 주제(최저가·숙박·전화·일정·문서·공공·개발·장소·날씨·쇼핑)를 감지해 에이전트별 형식으로 답변
- **지시 이행 보드**: 메시지를 보낼 때 자동 등록, 상태 순환(대기 → 진행 중 → 완료), 직접 추가·삭제, 완료 정리
- **지시문 복사**: 아리 말풍선의 `📋 이 지시문 복사`로 피클 앱에 붙여넣을 실행 지시문 생성 (기존 `prompt:` 링크 대체)
- **보드 지시문 복사**: 진행 중 항목 전체를 체크리스트로 복사
- **백업**: 전체 상태 JSON 내보내기/가져오기 (API 키는 백업에 포함되지 않습니다)
- **PWA**: 설치 버튼, 오프라인 캐시, 바로가기(대화방/지시 보드 `?tab=board`)
- **다크 모드**: 시스템 설정 자동 반영

## 상태 저장 구조

`localStorage` 키 두 개를 씁니다.

- `agentCrewRoom.state.v1` — `{ agents, messages, tasks }`
- `agentCrewRoom.prefs.v1` — 마지막 탭, 지시 보드 등록 여부, 지목한 에이전트

브라우저 데이터를 지우면 함께 사라지므로, 중요한 방은 **⋯ → 내보내기**로 백업하세요.

## 알려진 한계

- 실제 예약·전화·결제는 하지 않습니다. 그 실행은 피클 앱(아리)에서 이어집니다.
- Meta 뮤즈, SKT/KT/카카오 모두의AI, Claude Duet 등은 공개 API가 없어 기본이 체험 모드입니다.
  각 사 API를 쓰려면 **OpenAI 호환** 또는 **웹훅**으로 연결하세요.
- Service Worker는 https(또는 localhost)에서만 등록됩니다.
- iOS는 설치 프롬프트 API가 없어 **공유 → 홈 화면에 추가** 안내로 대체합니다.

## 버전

- `1.0.2` — 아리 응답의 "정리 확인 / 확인 비교"처럼 겹치던 문장 다듬기, 서비스 워커가 `app.js`·`styles.css`를 네트워크 우선으로 받아 새 버전이 한 번에 반영되도록 개선
- `1.0.1` — 주제 분류에서 숙소·일정 같은 도메인 명사가 "최저가"보다 우선하도록 수정, 서비스 워커 캐시 버전 갱신
- `1.0.0` — 최초 정적 PWA 패키지. Flask 백엔드(`api/load`, `api/send`) 제거, localStorage 전환,
  4종 API 직접 호출, 체험 응답 엔진, 지시문 복사, 백업/복원, 오프라인 캐시.
