# 0128.kr: 지금의 지도

2026-12-26에 저장소를 보고 새로 썼습니다. 무엇이 어디에 있고, 무엇을 고치고, 어떻게 내보내는지는 **이 문서 하나가 기준**입니다.
바뀐 것은 여기를 고칩니다. 날짜를 적은 옛 작업 기록(`HANDOVER.md`, `kci-harvest/*.md`)은 2026-12-30에 지웠고 git 기록(`7e306177`)에만 있습니다.

- `main`이 곧 실서비스입니다. 푸시하면 GitHub Pages가 1~2분 뒤 0128.kr에 올립니다. `_src/`처럼 `_`로 시작하는 폴더는 사이트에 올라가지 않습니다.
- 저장소는 공개입니다. 비밀번호, 열쇠, 책장에 든 자료는 파일, 시험, 기록, 커밋 글 어디에도 적지 않습니다.

## 무엇이 어디에 있나

| 주소 | 하는 일 | 고치는 곳 | 만들어지는 곳과 만드는 명령 |
|---|---|---|---|
| `/`, `/ko/` | 홈페이지 | 글은 `index.html`과 `ko/index.html`을 직접(두 언어의 글이 두 파일에 다 들어 있음). 모양과 동작은 `_src/site/style.css`, `script.js`, `doors.js` | 두 페이지 안의 사본: `python3 -B _src/site/make_home.py` |
| `/log/` | 로그 | `_src/site/log/` | `log/`: `python3 -B _src/site/make_log.py` |
| `/lab/` | `https://shelf-1502.pages.dev/lab/` 의 연구실 관리로 보내는 페이지만(관리 화면은 비공개 저장소 `shelf-1502`) | `_src/site/make_lab.py` 안의 글 | `lab/`: `python3 -B _src/site/make_lab.py` |
| `/1502/`, `/r/` | 화면은 `https://shelf-1502.pages.dev` 의 연구실 앱으로 보내는 페이지만(앱은 비공개 저장소 `shelf-1502`). **`1502/`의 색인은 지금의 앱과 검색이 읽는 정본**(아래 '자료 색인'), 두 폴더의 `.js`·`.css`와 `1502/vendor/`는 화면으로는 열리지 않는 옛 앱의 사본 | `_src/site/shelf/`, 방마다 다른 것은 `_src/rooms.json`(호수, 서버 주소), `_src/site/make_rooms.py`(방별 `config.js`, `sw.js`, 저장소 이름), `_src/site/rooms/` | 두 폴더: `python3 -B _src/sync-research.py --write` |
| `/search/` | `https://shelf-1502.pages.dev/search/` 의 검색으로 보내는 페이지만(검색 앱은 비공개 저장소 `shelf-1502`) | `search/index.html` 직접(`lab/index.html`과 같은 보내기 페이지) | 만드는 명령 없음 |
| 서버 | 로그인, 동기화, PDF 보관, 로그, 바깥 자료 중계(Cloudflare Worker와 R2 `bookshelf`) | 비공개 저장소 `dksdyghks/shelf-1502`의 `_src/site/shelf-server/worker.js` (이 공개 저장소의 옛 사본은 2026-12-28 정리로 삭제) | `shelf-1502`에서 `deploy.py`가 바로 올림 |
| PC 크롬 확장 | 받은 원문 PDF를 연구실로 넘김 | `_src/chrome/` | 사이트에 올라가지 않음. 고치면 `manifest.json`의 `version`을 올리고 폴더째 압축해 소유자에게 줌 |

- 손으로 고치는 것: `404.html`(`0128.kr/305`를 `/r/?305`로 보냄), `robots.txt`, `sitemap.xml`, `contact.vcf`, `cv-ko.pdf`, `cv-en.pdf`, 그리고 `publications.bib`·`.ris`·`.csl.json`(논문을 더하면 셋 다. `test-publications.py`가 홈페이지와 맞추어 봄).
- 옛 주소를 위해 남긴 것: `shelf/`(→ `/1502/` 로 보내고, 옛 자리에 설치된 서비스 워커를 풀어 그 창을 새 주소로 옮김 — 지우면 옛 설치본의 워커가 풀리지 않아 유지), 그리고 `/1502/`와 `/r/`의 서비스 워커: 옛 주소로 설치한 앱에 공유한 파일을 새 주소로 넘깁니다(만드는 곳은 `sync-research.py`의 `WORKER`). 그래서 이 워커는 등록을 풀지 않습니다.
- **기기 자료 보존 (감사 N01)**: 새 주소 `shelf-1502.pages.dev` 는 다른 출처라서, 옛 기기의 `0128.kr` 브라우저 저장소(IndexedDB·캐시)에만 남은 미전송 자료(메모·한글 초안·공유 대기 파일)가 새 화면에 자동으로 보이지 않습니다. 옛 `/1502/` 앱이 공유로 받아 둔 PDF만, 설치한 옛 앱을 열 때 새 주소로 한 번씩 보냅니다(처음 열 때는 새 주소로 옮겨 가기만 하고 그다음 열 때 보냄. 보낸 것은 localStorage `shelf:carried`에 적음). 보내기 페이지와 워커는 옛 저장소를 지우지 않습니다. **이전 기기의 `0128.kr` 사이트 데이터를 지우거나 초기화하라고 안내하지 않습니다** — 옛 출처에만 남은 자료를 잃을 수 있으므로, 복구는 읽기 전용 확인 → 내보내기 → 새 화면에서 대조 순서로만 안내합니다.
- 홈페이지의 숨은 문(세 번 누름): 맨 아래 큰 `0128.`의 `01`은 로그 관리, `28`은 연구실 관리. 비밀번호는 각 앱과 서버가 묻고 홈페이지에는 아무것도 두지 않습니다.
- 글꼴은 쓰인 글자만 남긴 것입니다(`fonts/home/`, `_src/site/log/`). 새 글자를 쓰면 `home_fonts.py`의 `_cut`으로 다시 자릅니다. 홈페이지의 빠진 한글은 `test-home-fonts.mjs`가 잡습니다. 자르기 전 글꼴은 저장소에 없습니다.

## 연구실 앱

- 빌드 도구가 없는 ES 모듈입니다. `app.js`에는 잠금 화면과 로그인만 있고 화면들은 `app-*.js`에 있습니다. 읽기는 `reader*.js`, 기기 저장은 `store.js`, 서버 호출은 `api.js`, 논문 검색은 `pfind.js`와 `kciq.js`, 판례는 `cases.js`·`precq.js`·`hjq.js`, 법령은 `laws.js`입니다. (지금의 앱 원본과 검색 앱은 비공개 저장소 `shelf-1502`에 있습니다.)
- `sync-research.py`는 모듈, 스타일, `config.js`, `sw.js`, 출시 목록 `release.json`, 그리고 `index.html`의 주소와 스크립트를 씁니다. `index.html`의 제목과 첫 화면, `manifest.webmanifest`, 아이콘은 방 폴더의 것이 원본입니다(`/r/`은 전부 만들어짐).
- 파일 주소는 내용의 해시(`?v=`)라서 바뀐 파일만 다시 받습니다. `room-drift.py`는 방의 파일이 원본에서 벗어났는지, `check-release.mjs`는 해시가 맞는지 봅니다.
- `vendor/`(pdf.js, pdf-lib)는 받은 그대로 둡니다. `1502/`에 있고, `/r/`은 `1502/`의 것을 씁니다. (`vendor/tesseract-7.0.0`은 2026-12-28 옛 앱 사본 정리로 삭제 — OCR은 shelf-1502 에만 있습니다.)

### 연구실 앱 문구 규칙

사용자가 보는 문구를 고칠 때는 이 넷을 지킨다(`_src/site/shelf/app-ui.js`의 `toast` 바로 위에 이 곳을 가리키는 주석이 있다).

- **다시 하기**: 데이터를 다시 불러오는 버튼·링크는 `다시 시도` 하나. 앱을 통째로 다시 여는 게이트(`app.js` `gateCard`, `index.html`)와 새 버전을 다시 여는 토스트만 `다시 불러오기`. 문장에서는 `다시 해 주세요` 하나(`다시 시도해 주세요`·`다시 시도하세요` 없음).
- **셈**: 목록 항목(책장·폴더·업로드·모두 내려받기)·법령은 `개`, 논문 검색 결과와 논문 목록은 `편`, 판례(헌재 결정·법원 판결)는 `건`, 표시는 `곳`, 쪽·면은 `쪽`·`면`. 한도까지 세어 더 있을 수 있으면 `N+`(70편+, 30개+).
- **남은 기간**: 휴지통·보관고 모두 `N일 뒤 삭제` / `곧 삭제`. 지운 직후에만 `되돌리기`, 기간 안에 되찾는 것은 `되살리기`. 지우는 말은 `지우기`·`지웠습니다`로 통일(메모·판결문도 `삭제` 대신).
- **마침표**: 토스트와 한 줄 상태·안내(`toast`, 빈 화면·오류·게이트 문구)는 마침표 없이. 대화상자 본문과 설명문은 문장으로 마침표까지.

## 자료 색인과 만드는 작업

`1502/`에 있는 다음 자료는 **연구실 앱과 공개 검색(`shelf-1502.pages.dev`)이 `https://0128.kr/1502/`에서 지금 읽는 정본**입니다. 옛 앱을 정리하더라도 지우거나 옮기지 않습니다. GitHub Actions가 만들어 `main`에 커밋합니다. 도구는 `_src/site/shelf/_tools/`에 있습니다.

| 폴더, 파일 | 내용 | 만드는 작업(`.github/workflows/`) |
|---|---|---|
| `kci/`, `kciq/` | 법학 논문 목록과 그 검색 색인 | `kci-back`(매일 20:41), `kci-sweep`(화~일 07:10, 모을 날짜가 남아 있는 동안), `shelf-indexes`(월 03:23) |
| `prec/`, `precq/` | 법원 판결(번호, 본문의 낱말) | `kci-back`이 새 판결을 더하고, `precq/`는 27일마다 통째로 다시 만듦 |
| `hjq/` | 헌법재판소 결정 | `kci-back`이 새 결정을 더함. 전체는 `hj_fetch.py`, `hj_index.py`를 손으로 |
| `lead/` | 추천 판례·법령 | `kci-back`의 끝에 `kci-harvest/lead-index.sh` |
| `lawidx.json`, `rulesidx.json` | 법령, 행정규칙·자치법규의 위치 | `kci-back`이 7일마다 |
| `lawhist/` | 조문 연혁 | `kci-back`이 7일마다 |
| `night.json` | 위 자료마다 탈 없이 만든 마지막 날(`ran`)과 담은 마지막 날(`to`). 한국 날짜 | `kci-back`이 날마다 |

- `kci-journals`는 학술지 목록만 다시 받는 작업이고 손으로만 돌립니다. 시각은 모두 한국 시각입니다.
- 밤 작업(`kci-back`)은 자료마다 따로 섭니다(`kci-harvest/source.sh`). 바깥이 답하지 않거나 시간을 넘긴 자료는 어제 것 그대로 두고 나머지를 올립니다. 7일·27일마다 만드는 것(`weekly-index.sh`)은 `night.json`의 날짜를 보고 기한이 지난 것만 하고, 실패하면 다음 밤에 저절로 다시 합니다. 하나를 바로 다시 만들게 하려면 `night.json`에서 그 이름을 지웁니다.
- `kci-harvest/check-index.sh`를 통과한 것만 `publish-index.sh`로 올립니다. KCI 색인 전체가 서로 맞는지, 그날 바뀐 JSON이 모두 읽히는지, 색인을 만들고 읽는 코드의 시험만 봅니다. 걸리면 논문, 판결의 차례로 그 묶음만 어제 것으로 되돌려 다시 봅니다. 열쇠 모양의 글이나 읽히지 않는 JSON이 있으면 아무것도 올리지 않습니다. 옛 앱의 화면·출시 시험은 푸시마다 `ci.yml`이 돌리고, 깨져 있어도 그날 밤 자료를 막지 않습니다.
- 그사이 `main`이 움직였으면 그 위에 얹어 올립니다(색인이나 그 도구가 바뀌었으면 다시 시험한 뒤). 같은 파일이 부딪치면 올리지 않고 다음 밤에 다시 만듭니다.
- 실행이 빨강이면 볼 것이 있다는 뜻입니다: 올리지 못함, 되돌린 묶음이 있음, 어떤 자료가 사흘째 실패, 또는 바깥에서 본 사이트·앱·서버가 이상함(`watch.py`, 일 분 사이로 두 번). 하루 이틀 바깥이 답하지 않은 것은 초록이고 실행 요약에 한 줄로 남습니다.
- 커밋 제목에는 그날 실제로 바뀐 색인만 적힙니다. 헌재 새 결정은 저장소 비밀 `DATA_GO_KR_KEY`가 있어야 받습니다.
- 색인 도구는 옛 앱의 모듈도 읽습니다(`_src/site/shelf/`의 `recommend`, `laws`, `kciq`, `papers`, `naming`, `terms`, `paperonly`, `hanja`, `early-papers`, `research`, 그리고 이들이 부르는 것). 옛 앱을 정리할 때 함께 지우지 않습니다.
- `kci-harvest/`에는 이 셸 파일들과 손으로 돌리는 수집 도구, 그리고 논문 색인을 만들 때마다 읽는 목록(`catalog-20261221/`, `early-papers.jsonl`)이 있습니다.

## 점검과 시험

```
sh _src/predeploy.sh                         # 전부. 끝에 '모두 통과'가 나와야 함
node --test _src/test-lab.mjs                # 하나만
python3 -B _src/test-publications.py         # 도구와 인용 파일의 시험은 파이썬
```

- 배포 점검이 보는 것: 원본과 사본이 같은지, 방별 차이, 출시 목록, 공백과 병합 흔적, `_src/`의 `test-*.mjs`와 `test-*.py`. (서버 시험은 비공개 저장소 `shelf-1502`에만 있습니다.)
- 비교할 커밋(기본 `origin/main`)이 없으면 비교하지 못했다고 말하고 실패로 끝납니다.
- 브라우저 시험은 Playwright의 Chromium이 있으면 함께 돌고 없으면 건너뜁니다. `test-publications.py`는 lxml이 없으면 건너뜁니다. `ci.yml`은 둘 다 갖추고 돕니다. 화면을 고쳤다면 건너뛰지 않은 결과를 봅니다.
- `_src/lib-*.mjs`, `plain-css.mjs`, `qa-long-reader.js`, `fixtures/`는 시험이 함께 쓰는 것입니다.
- 시험에는 지어낸 이름과 가짜 비밀번호만 씁니다. 실서비스의 자료로 시험하지 않습니다.

## 내보내기

1. 원본을 고치고 위 표의 명령으로 사본을 만듭니다.
2. `git fetch origin` 뒤 `sh _src/predeploy.sh`. 하나라도 실패하면 내보내지 않습니다.
3. 서버도 고쳤다면 비공개 저장소 `shelf-1502`에서 **서버를 먼저** 올립니다: `python3 -B _src/site/shelf-server/deploy.py` (`--check`는 연결만 확인. 끝에 `worker: True []`). 새 서버는 아직 열려 있는 옛 화면의 요청도 그대로 받아야 합니다.
4. 커밋한 뒤 `git fetch origin && git rebase origin/main && git push origin HEAD:main`. 색인 작업이 수시로 `main`에 커밋하므로 rebase가 필요하고, 강제 푸시는 하지 않습니다. 그사이 앱이나 색인이 바뀌었으면 2번을 다시 합니다.
5. 실서비스에서 봅니다. 연구실에 들어갔다면 로그아웃합니다.

기기에는 옛 앱이 한동안 남습니다. 저장하는 자료의 모양을 바꿀 때는 옛 앱이 읽을 수 있어야 합니다.

## 하지 말 것

- `1502/`, `r/`, `lab/`, `log/`의 만들어진 파일과 색인을 손으로 고치지 않습니다. 다음에 만들 때 사라지거나 점검에서 걸립니다.
- `_src/site/build.py`로 홈페이지를 다시 만들어 덮지 않습니다. 홈페이지를 처음부터 만들던 도구인데, 그 뒤의 수정이 절반 넘게 두 페이지에만 들어가 있어 다시 만들면 옛 모습으로 돌아갑니다. `make_home.py`가 이 파일의 `mini_js`를 빌려 쓰므로 지우지는 않습니다.
- `deploy.py --first`와 `--log-pass`는 처음 세울 때와 로그 비밀번호를 바꿀 때만 씁니다. 비밀번호는 그 명령의 환경 변수로만 넘깁니다.
- 바깥 사이트의 접근 제한을 피하지 않고, 소유자의 이름과 메일을 바깥 요청에 넣지 않습니다.

## 낡았지만 남겨 둔 것

- `build.py`만 부르던 것(`site/topicmap.py`, `taegukgi.py`, `serif_subset.py`, `doors.css`, `catpeek.svg`, `catwalk.svg`, `make_hero.py`와 `hero*`, `make_photo.py`와 `photo*`, `site/shelf-icon/`)은 2026-12-30 1+2단계 정리로 지웠습니다.
- `_src/tools/`(아이콘을 그리던 도구와 옛 시험)도 같은 날 지웠습니다. 다시 필요하면 git 기록(`7e306177`)에서 꺼냅니다.
