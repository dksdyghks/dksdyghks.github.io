# 0128.kr 원본과 도구

이 폴더는 사이트에 게시되지 않습니다. GitHub Pages(Jekyll)는 이름이 `_`로 시작하는 폴더를 건너뜁니다.
저장소가 공개라 GitHub에서는 누구나 볼 수 있으므로 비밀번호(PIN)는 어디에도 넣지 않았습니다.
송공·요AI의 문은 솔트를 친 반복 해시만 가지고 있고, 테스트는 PIN을 환경변수로 받습니다.

## 구성

`site/`: 홈페이지와 두 앱의 원본

| 파일 | 하는 일 |
|---|---|
| `build.py` | 홈페이지 내용(학력·소속·논문·과제·발표·강의·수상)과 페이지 생성. 실행하면 저장소 루트의 `index.html`, `404.html`, `psat/`, `yoai/`, `fonts/`를 만들고, claude.ai 미리보기용 `index.html`을 원본 폴더에 만듭니다. |
| `style.css`, `script.js` | 홈페이지 모양과 동작 |
| `doors.css`, `doors.js` | 숨은 문: 태극기를 세 번 누르면 송공, 이름을 세 번 누르면 연구실 책장 (요AI는 2026년 11월에 닫음) |
| `taegukgi.py` | 태극기 SVG |
| `topicmap.py` | 연구 주제 지도(주제 사이의 연결망). 지금 페이지에서는 쓰지 않음 |
| `photo-src.jpg`, `make_photo.py` | 프로필 사진과 화면 크기별 WebP 및 공유 카드 생성 도구(ImageMagick) |
| `serif_subset.py` | 송공 지문 글꼴(Noto Serif KR)을 송공에 나오는 글자와 KS X 1001 한글로 잘라 `fonts/noto-serif-kr/`에 만듦 |
| `home_fonts.py` | 홈페이지 서명·명조 글꼴을 페이지에 쓰인 글자만 남겨 `fonts/home/`에 만듦 |
| `psat/` | 송공. `index.html`의 `__V__`는 빌드 때 버전으로 바뀜 |
| `shelf/` | 연구실 책장 앱(아래 따로 설명) |
| `shelf-server/` | 연구실 책장 서버(Cloudflare Worker)와 배포·시험 |
| `shelf-icon/` | (옛 연구실 책장 아이콘. 지금은 `tools/logo/`가 그림) |

`tools/`: 검증과 테스트

| 폴더 | 내용 |
|---|---|
| `psat/` | 문항 검증. `bankcheck.js`(정답·해설 일관성), `verify-new.py`·`verify-bank.py`(계산·논리 문항 전수 재풀이), `textverify.js`·`dataverify.js`(화면에 보이는 문장만 읽고 독립 재풀이), `particles.js`(조사), `lint.js`(띄어쓰기·중복), `levels.js`·`test-gen.js`(생성기가 난이도마다 정상 출제하는지) |
| `sg/` | 화면 테스트(Playwright). `flow.js`(풀이 흐름), `set-test.js`·`set40.js`(실전 세트), `doors-test.js`(숨은 문), `bankall.js`·`chartclip.js`·`tablewide.js`(모든 문항 렌더링, 그래프 잘림, 표 넘침), `pwa-test.js`(오프라인과 새 버전 교체), `hero.js`·`edu.js`·`home.js`·`stmt-widths.js`·`nf.js`(홈페이지), `yoai-test*.js`(요AI, 가짜 API) |
| `cat/` | 고양이 그림(`cat.js`)과 송공 링크 미리보기 카드(`og-cat.js`). 홈페이지 탭 아이콘은 이제 `logo/`가 그림 |
| `logo/` | 창 마크: 홈페이지(17:00 해 지는 바다와 고양이, 탭의 낮·자리 비움·밤·밤 자리 비움 네 가지)·연구실(21:00 불 켜진 한 칸)·로그(01:28 달 아래 고양이)의 모든 아이콘. `python3 tools/logo/make.py --out DIR`로 사이트와 같은 경로에 그려 비교한 뒤 옮김(연구실 아이콘은 1502/·0608/에도 같은 파일) |
| `lh/` | GitHub Pages처럼 gzip으로 보내는 정적 서버(`gzserve.js`)와 Lighthouse |

## 다시 작업할 때

Claude Code 클라우드 세션의 경로를 기준으로 합니다.

```bash
git clone https://github.com/dksdyghks/dksdyghks.github.io /home/user/dksdyghks.github.io
cp -r /home/user/dksdyghks.github.io/_src/site /home/user/yohan-ahn
cp -r /home/user/dksdyghks.github.io/fonts /home/user/yohan-ahn/fonts
pip install fonttools brotli
python3 /home/user/yohan-ahn/build.py
```

글꼴 원본(TTF)은 다시 자를 일이 생길 때 Google Fonts에서 받아 `/home/user/yohan-ahn/fonts-src/`에 둡니다(저장소에는 넣지 않음).
글자가 그대로면 빌드는 자른 글꼴을 다시 만들지 않습니다.

## 테스트

```bash
mkdir -p /tmp/yohan-work && cp -r /home/user/dksdyghks.github.io/_src/tools/* /tmp/yohan-work/
export SONGGONG_PIN=송공비밀번호 YOAI_PIN=요AI비밀번호
python3 /tmp/yohan-work/sg/mkpdf.py /tmp/yohan-work/sg/small.pdf 6 Short
python3 /tmp/yohan-work/sg/mkpdf.py /tmp/yohan-work/sg/big.pdf 120 Long
sh /tmp/yohan-work/sg/serve.sh
(cd /home/user/dksdyghks.github.io && python3 -m http.server 8766 --bind 127.0.0.1 &)
(cd /tmp/yohan-work/lh && npm install && node gzserve.js /home/user/dksdyghks.github.io 8770 &)
```

문항을 고치거나 더하면 `tools/psat/`의 검증을 모두 통과시킨 뒤 배포합니다. 예를 들어 `node /tmp/yohan-work/psat/bankcheck.js`, `python3 /tmp/yohan-work/psat/verify-new.py`가 있습니다.
화면 테스트는 `node /tmp/yohan-work/sg/flow.js mobile`처럼 실행합니다.

## 연구실 두 곳의 공통 코드 수정

공통 메모 화면은 `site/shelf/app-memos.js`에서 수정합니다. 저장소, 근거함, 앱 스타일, 오프라인 캐시도 `site/shelf/`가 기준입니다. 아래 명령은 저장소 최상위 폴더에서 실행합니다.

책장 앱의 입구 `app.js`에는 잠금 화면·로그인·동기화·공통 도구만 있고, 나머지는 구역별 모듈 `app-*.js`(책장 목록, 찾기, 판례·법령 화면, 읽기, 설정 등)에 있습니다. 이 모듈들은 비밀번호 첫 자리를 누를 때 `loadRest()`가 함께 받으므로 잠금 화면이 받는 파일은 늘지 않습니다. 모듈을 새로 나누면 `loadRest()`의 목록에 넣고, 입구가 부르는 함수는 그 목록 아래에서 받아 둡니다. 여러 모듈이 함께 바꾸는 값은 `app.js`의 `shared` 하나에 둡니다. 생성기는 `app.js`와 `app-*.js`에 같은 방별 규칙(608호의 1502 전용 구간 제거)을 적용하고, import map 에 `./app.js` 도 입구와 같은 주소로 넣어 모듈이 하나로만 실행되게 합니다.

1. `python3 _src/sync-research.py`로 원본과 배포본 간 차이를 먼저 확인합니다. 이미 차이가 있으면 두 연구실에 따로 반영된 변경을 먼저 검토합니다.
2. 원본을 수정한 뒤 `python3 _src/sync-research.py --write`로 두 연구실에 반영합니다. 이 명령은 모듈과 스타일 전부, config.js, sw.js, 그리고 출시 목록 `release.json`(파일마다 내용의 SHA-256 앞 10자리)과 index.html 의 주소(내용 해시, 입구 app.js 와 `data-v` 는 출시 번호)·import map 을 다시 씁니다. 오프라인 캐시(sw.js)는 이 목록대로만 설치하므로 손으로 적는 모듈 목록은 없습니다. 전체 사이트를 다시 생성할 때 쓰는 명령과 범위가 다릅니다.
3. `git diff --check`와 `python3 _src/qa-research.py`로 검사합니다. 배포 직전 기준 커밋이 바뀌었다면 새 변경과 통합하고 검사를 다시 실행합니다. 두 연구실과 로그의 저장 데이터는 테스트에 사용하지 않습니다.

## 연구실 책장 (`shelf/`, 0128.kr/1502/ 및 0128.kr/0608/)

논문·책 PDF를 올려 두고 어느 기기에서나 읽고 밑줄·형광펜을 긋는 개인 책장입니다.

- **들어가기**: 홈페이지 이름을 세 번 누르면 바로 앱으로 갑니다. 이 PIN은 실제 파일을 지키므로 공개 페이지에는 해시조차 두지 않고, 앱의 비밀번호 화면에서 받은 PIN을 서버만 확인합니다(8번 틀리면 한 시간 잠김). 기기마다 처음 한 번만 묻습니다.
- **서버**: `site/shelf-server/worker.js`. Cloudflare Worker `bookshelf`와 R2 버킷 `bookshelf`(아시아·태평양)로 돌아가고, 주소는 https://bookshelf.yhahn0128.workers.dev 입니다. PIN은 서버 비밀값으로 페퍼를 친 해시(`PIN_HASH`)만 두며, 8번 틀리면 한 시간 잠깁니다. 원본 PDF는 올린 그대로 두고, 밑줄은 따로 저장했다가 내려받기·인쇄할 때 PDF 표준 주석으로 넣습니다(잠긴 PDF는 쪽을 그림으로 바꿔 밑줄과 함께 만듦).
- **동기화**: 기기는 화면에 앱이 떠 있는 동안 몇 초마다 `GET /api/sync`로 가진 판(etag)을 보내고, 바뀐 것(책장·읽던 곳·열린 문서의 밑줄)만 받습니다. 밑줄은 한 줄 한 줄 시각으로 합치므로 기기를 오가도 사라지지 않고, 인터넷 없이 한 표시(★△✕ 포함)는 기기에 두었다가 연결되면 보냅니다.
- **공유로 넣기**: 설정에서 만드는 '공유 키'는 `POST /api/inbox`(본문이 PDF 그대로, `?name=`은 선택)만 쓸 수 있는 키입니다(설정의 이 항목은 아이패드·아이폰에서만 보입니다). 아이패드·아이폰 단축어가 이 키로 PDF를 넣으면 책장 맨 위에 '정리하는 중'으로 들어가고, 앱을 연 기기가 표지 그림·본문 색인·'저자_제목' 이름 정리(`shelf/naming.js`)를 마칩니다. 60MB까지.
- **휴지통**: 7일 보관 뒤 다음 변경 때 지워집니다.
- **처음 배포** (Cloudflare 대시보드에서 R2를 켠 뒤): `SHELF_PIN=비밀번호 python3 site/shelf-server/deploy.py --first`. Cloudflare API 토큰은 세션 환경의 비밀 설정(api.cloudflare.com)이 요청에 붙여 주므로 파일에 없습니다.
- **코드만 다시 배포**: `python3 site/shelf-server/deploy.py` (저장된 비밀값은 그대로 둠)
- **서버 시험**: `cd site/shelf-server && node test.mjs` (가짜 R2와 임시 PIN 123456. 진짜 PIN은 쓰지 않음)
- **외부 코드**: `shelf/vendor/`의 pdf.js 4.10.38과 pdf-lib 1.17.1은 npm 패키지의 배포본 그대로입니다. 사이트에만 두고 `_src`에는 넣지 않습니다(`npm pack pdfjs-dist@4.10.38 pdf-lib@1.17.1`로 다시 받을 수 있음).
- **아이콘**: `python3 tools/logo/make.py --out DIR` (Playwright). `DIR/_src/site/shelf/`의 아이콘을 `site/shelf/`와 1502/·0608/에 같은 파일로 둠
