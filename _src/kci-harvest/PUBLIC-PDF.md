# 법학 학술지 57종의 무료 원문 확인 기록

2026-12-20 한국시간 기준으로 32종을 조사하고 기존 22곳과 학교별 3종을 다시 대조했다. **27종 502편**을 연구실의 검색 결과 제목과 PDF 버튼에 연결했다. 학회·학교가 공개한 파일과 학회 공식 화면에서 제공한 교보 스콜라 자료를 포함한다. 파일은 저장소에 올리지 않았다. 미확인 목록에서 16종 194편, 기존 목록에서 11종 300편이다. 이 수치는 직접 연결한 논문 수이며 검색 색인 증가분과는 별개다. 기존 168편에 환경법과 정책 2026년 11편과 헌법학연구 45편을 추가한 뒤 환경법과 정책 2024년 16편을 더했다. 이후 서강법률논총 제15권 제1호 8편을 확인했다. 12월 20일 밤에 받은 세계헌법연구 제30권 제3호 중 KCI 상세 화면까지 대조한 3편을 더했고, 헌법학연구 2022년 47편을 추가했다.

22시 31분 운영 자료의 57종별 집계는 [누적 집계표](#22시-31분-운영-월별-자료-57종)에서 확인한다. 최초 조사 표본과 섞지 않는다.

## 표를 읽는 법

- 최초 표는 **2026-12-20**, 아래 4개 학회 일괄 대조 추가분은 **2026-12-21**에 확인했다. 로그인 없이 새 요청으로 PDF 본문을 받고 파일 시작 표시와 페이지 수를 검사했다. 표제·발행지·권호를 본문, 인쇄면, DOI 또는 발행기관의 해당 호와 대조했다. 권호가 불분명하거나 합본이면 직접 열지 않는다.
- **공개 / 비공개 / 모름**은 커밋 `5016e21`의 `1502/kci/law/YYYY-MM.json`에서 논문번호로 세었다. `open`이 true이면 공개, false이면 비공개다. 필드가 없거나 null이면 모름으로 남긴다. 0 / 0 / 0은 해당 학술지로 식별한 월별 자료가 없다는 뜻이다. 해당 호의 학술지 번호, ISSN과 발행기관을 대조하고 동명지는 제목만으로 배정하지 않았다. 연도별 목록과 학술지별 목록에서만 온 자료는 이 세 수치에서 제외했다.
- **내려받기 / 미리보기**는 같은 논문번호에 대해 `sources.json`이 별도로 기록한 표시다. 월별 원자료의 세 수치와 겹칠 수 있다. 처음에 이 두 출처를 섞어서 쓴 공개 비율은 철회한다. 표시를 발견했다는 사실만으로 파일을 받았거나 학술지 전체가 공개됐다고 판단하지 않는다.
- 재집계는 저장소 루트에서 `python3 -I -B _src/kci-harvest/audit_open.py`로 한다. 행정법학의 동명 토론문 ART003071201은 조순열(403쪽), ART003071202는 이상덕(413쪽)으로 구분한다.
- 연도는 실제 받은 PDF의 발행연도만 기록했다. 창간호부터 지금까지 전부 열리는지는 확인하지 못했다. 미확인은 로그인 필요 여부·형식·연도·개별 주소 규칙 중 확인되지 않은 항목을 뜻한다. HTML, HWP, 로그인 안내문을 PDF로 세지 않았다.
- 논문 제목을 누르면 확인한 PDF를 새 탭에 요청하고 기존 탭에 서지 정보를 남긴다. 본인 책장에 있는 파일이 우선한다. 제목·권호가 다르면 자동으로 열지 않는다. 확인된 검색 화면이 있을 때 해당 사이트에서 다시 찾을 수 있다. 다운로드 처리나 새 탭 허용 여부는 브라우저 설정을 따른다.
- 갤럭시 폭 384, iPad 폭 820·1180, PC 폭 1020·1536에서 로컬 Chromium으로 검색 결과와 논문 창을 2배 해상도로 촬영했다. 이 검사는 클릭한 주소와 화면을 점검한 것이다. 실제 갤럭시 Chrome, iPad Safari, Windows Chrome에서의 내장 PDF 뷰어와 다운로드는 세 환경 모두 미검증이다.
- 연세법학과 입법학연구의 목록은 이번 재확인에서도 HTTP 200, HTTPS 503(연결 실패)이었다. 이전 Chromium 384·820·1536에서 ERR_EMPTY_RESPONSE가 나왔다. 클라우드 Chrome에서 두 HTTP 주소 모두 ERR_HTTP2_PROTOCOL_ERROR로 끝났다. 연세법학의 오류 화면에는 HTTPS로 바뀐 주소가 나타났다. Windows PC Chrome에서의 결과와 서버·접속망 중 어느 쪽 문제인지는 미확인이다. 실패·보류한 주소는 재확인용 일반 텍스트로만 남겼다.

## 12월 20일 재점검한 공법 등 8종

최초 점검표의 2026년 표본 173편은 모두 월별 원자료의 `open` 값이 비어 있었다. 특히 「입법과 정책」 30편과 「인권과 정의」 70편을 공개로 일괄 분류한 판정을 철회한다. 외부 원문을 찾을 때 논문별로 다시 대조한다. 「법제연구」는 이후 누적된 다른 연도에서 공개 기록 506편이 추가로 확인됐다.

아래는 KCI 논문 상세 화면에서 확인한 버튼의 종류다. 각 논문번호로 원문 제공 방식을 확인할 수 있다. 이 표의 8편은 이번에 직접 받은 PDF 편수에 포함하지 않는다.

| 학술지 | 2026년 모름 | KCI 논문 상세 | 상세 화면 표시 |
|---|---:|---|---|
| 입법과 정책 | 30 | [ART003330472](https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART003330472) | 내려받기 |
| 인권과 정의 | 70 | [ART003310115](https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART003310115) | 내려받기 |
| 법제연구 | 12 | [ART003358349](https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART003358349) | 내려받기 |
| 세계헌법연구 | 12 | [ART003336296](https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART003336296) | 미리보기 |
| 외법논집 | 26 | [ART003313743](https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART003313743) | 내려받기 |
| 항공우주정책·법학회지 | 5 | [ART003336403](https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART003336403) | 미리보기 |
| 헌법재판연구 | 6 | [ART003348308](https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART003348308) | 내려받기 |
| 환경법과 정책 | 12 | [ART003315564](https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART003315564) | 미리보기 |

공공데이터포털의 논문정보 API도 각 학술지당 한 편씩 논문번호·학술지 번호·제목을 맞춰 조회했다. 「법제연구」는 API에서 ART003358338, 위 상세 화면에서 ART003358349를 확인했다. 나머지 7편은 같은 논문이다. API 표본 모두 `ORTE_YN=Y`였지만 이 중 3편의 상세 화면은 미리보기였다. 이 값만으로는 전문 공개를 판정할 수 없다. 기존에 검증한 학회 원문 연결은 유지한다.

### 173편의 표시와 발행기관 실물 대조

월별 원자료에 공개 여부가 없는 173편을 논문번호로 대조했다. 12월 14일 별도 목록의 내려받기 144편과 미리보기 13편에 더해, 표시가 없던 세계헌법연구 4편, 항공우주정책·법학회지 5편, 환경법과 정책 7편은 KCI 상세 화면에서 모두 미리보기로 확인했다. 이 16편만 `sources.json`의 미리보기 확인 기록에 추가했다. 총 144편·29편은 표시의 종류다. KCI 파일을 요청한 ART003330472는 웹 방화벽 안내문이 반환되어 전문 수신을 입증하지 못했다. 외법논집 ART003313743의 JAMS 응답도 안내문이었다.

- [국회입법조사처 「입법과 정책」](https://www.nars.go.kr/report/list.do?cmsCode=CM0007) 제18권 1호(398쪽)와 2호(614쪽) 합본을 로그인 없이 받아 13편과 17편의 표제·권호·시작 쪽을 대조했다. 기존 주소의 자료는 NARS info 제82호로 확인되어 교체했다. 합본은 개별 PDF로 연결하지 않았다.
- [대한변호사협회 「인권과 정의」 개별 원문 70편](KBA-2026.md)은 536~541호의 첨부 파일을 로그인 없이 받아 확인했다. 발행기관의 확인 결과와 KCI의 내려받기 표시를 구별했다. 기존 KCI 연결을 유지한다. 1502호는 기존 ‘PDF 책장에 넣기’ 경로로 70편의 발행기관 파일을 확인한다. 12월 20일 두 편에서 저장 버튼을 확인하고 한 편을 저장 후 다시 열었다. 이 묶음은 아래 직접 연결 수에 포함하지 않았다.

## 12월 21일 헌법학연구 2022년 47편 추가

한국헌법학회(001309) JAMS에서 제28권 제1호 4편, 제2호 12편, 제3호 10편, 제4호 21편을 로그인 없이 받아 추가했다. 47편 모두 첫 면의 제목·저자, 둘째 인쇄면의 학술지명·권호·쪽, 전체 쪽수를 월별 자료와 권호 목차에 대조했고 `open: false`였다. 제4호 ART002924688은 PDF 제목·권호·쪽수는 맞지만 월별 저자 정보와 일치하지 않아 직접 연결에서 제외했다. KCI 상세 화면을 확인한 것으로 세지 않으며, 파일은 저장소에 보관하지 않았다.

## 12월 21일 헌법학연구 2023년 52편 추가

한국헌법학회(001309) JAMS에서 별도 로그인 없이 PDF 52편을 받았다. 논문번호·제목·저자·제29권 권호·둘째 인쇄면과 쪽수를 목차 및 월별 자료와 교차 확인했다. 모두 월별 비공개이며 별도 내려받기 표시가 없다. KCI 상세 페이지 확인과 구분했다. 해당 연도 기존 1편을 포함해 1호 12편, 2호 14편, 3호 14편, 4호 13편으로 총 53편이다. 제4호 목차의 ART003045139는 월별 서지에서 찾을 수 없어 보류했다. 나머지 연도와 합한 직접 연결은 391편에서 443편이 됐다.

## 12월 21일 공법 분야 학회 PDF 일괄 대조

기존 251편을 보존했다. 세계헌법연구 17편, 미국헌법연구 27편, 헌법학연구 78편, 공법학연구 18편으로 140편을 추가했다. 아래 논문별 표의 세계헌법연구 ART003163743 직전 140개 행이 해당한다. 세계헌법연구 2024년 20편, 미국헌법연구 2024년 27편, 헌법학연구 2024년 45편과 2025년 43편은 해당 연도의 권호 목차 전체와 대조했다. 4편은 전날 수신한 파일의 대조 결과를 사용하고 나머지는 이날 확인했다.

- 세계헌법연구 ART003163750·ART003163753·ART003163757·ART003163760은 지난번에 중단된 KCI 상세 조회를 마쳤다. 네 편 모두 제목 일치, 미리보기만 표시됐다. 제30권 3호 7편을 모두 연결했다.
- 전부 월별 open=false이며 KCI 내려받기 표시가 없다. 나머지 136편은 KCI 상세 페이지나 KCI 파일 수신을 별도로 확인한 것으로 세지 않는다. 학회별 JAMS 개별 주소에서 비로그인 PDF를 메모리로 받아 표제·저자, 두 번째 인쇄면의 학술지명·권호·쪽, 총 쪽수를 권호 목차와 월별 서지에 대조했다. 내려받기 표시는 외부 원문 연결에서 우선 제외한다. 직접 연결은 책장 자동 저장과 별개다.
- 다음 29건은 표제·저자·권호·면수 대조에서 조건을 모두 충족하지 못해 보류했다. ART003116102 ART003116104 ART003116108 ART003116113 ART003142470 ART003142471 ART003142473 ART003142477 ART003142480 ART003142482 ART003142485 ART003142497 ART003183229 ART003183230 ART003314970 ART003314972 ART003314974 ART003314975 ART003314976 ART003314977 ART003314978 ART003314979 ART003314981 ART003314983 ART003314984 ART003314985 ART003415761 ART003416387 ART003416388
- 세계헌법연구 ART003041654, 미국헌법연구 ART003037780은 PDF가 아닌 62바이트 응답을 받아 해당 학회의 추가 확인을 중단했다. 공법학연구 ART003086953은 본문 없는 응답이어서 해당 학회의 확인을 멈췄다. 수집 도구는 check_jams.py다. --list로 대상만 볼 수 있다. 보류한 번호는 --skip에 지정한다.

## 세계헌법연구 제30권 제3호 재점검

2026년 12월 20일 23시 59분, 학회 JAMS에서 해당 호(VOL000179470) 개별 PDF 7편을 로그인 없이 받았다. 첫 면 표제·저자, 둘째 면 학술지명·권호·쪽, 마지막 인쇄면과 쪽수를 권호 목차 및 월별 자료와 대조했다. 김학진 논문은 문자 추출 시 깨진 『헌법론』의 겹낫표를 첫 면 이미지에서 확인했다. 파일은 저장하지 않았다. 7편 모두 월별 공개 필드가 false다.

- ART003163743·ART003163747·ART003163749는 같은 날 논문별 KCI 상세 표제가 일치하고 원문 미리보기만 표시됐다. 세 편만 학회 파일에 연결한다. 호·시작 면·끝 면·저자까지 일치해야 한다. 제목 검색과 논문별 주소 규칙은 제32권과 같다.
- ART003163750 상세 조회가 27초 내 응답하지 않아 중단했다. 이 논문과 ART003163753·ART003163757·ART003163760은 KCI 상세 대조 전까지 보류한다. 이미 받은 학회 원문과 권호 대조는 반복할 필요가 없다.

## 12월 20일 세계헌법연구·미국헌법연구 2026년 제1·2호 확인

세계헌법연구 제32권 1·2호 12편과 미국헌법연구 제37권 1·2호 10편의 학회 JAMS PDF를 새 요청으로 각각 받았다. 로그인 없이 22편 모두 첫 면에서 제목·저자를, 다음 면에서 학술지명·권호와 인쇄 쪽을 확인했다. 파일 쪽수도 서지의 시작 쪽부터 끝 쪽까지와 일치했다. 아래 논문별 표에 기존 2편을 포함했다. 다른 호·다른 논문에는 이 규칙을 확대 적용하지 않는다.

월별 공개 여부는 22편 모두 모름이다. 별도 목록의 미리보기 17편과 미국헌법연구 제37권 1호에서 상세 화면의 미리보기만 확인한 5편(ART003334472, ART003334474, ART003334476, ART003334478, ART003334479)을 구별했다. 후자 5편은 아래 별도 목록 수치에 더하지 않았다. KCI가 내려받기를 제공하면 학회 파일을 자동으로 열지 않는다.

## 12월 20일 환경법과 정책 제34권 1·2호

기존 148편과 세계헌법연구·미국헌법연구 추가 20편의 근거를 유지했다. 환경법과 정책의 기존 2호 139쪽 논문을 제외하고 1호 7편과 2호 4편을 추가로 대조했다. 로그인 없이 학회 JAMS에서 개별 PDF 11편을 받았다. 첫 면의 제목·부제·저자, 둘째 면의 학술지명·권호·인쇄면, 전체 쪽수가 서지와 일치했다. ART003315564와 ART003362643은 제목과 부제 사이의 각주 번호를 따로 대조했다. 앱의 제목 일치 기준은 그대로 유지한다. 병합 전 월별 자료에서는 12편 모두 모름이었다. 22시 31분 운영 자료에서는 비공개 7편, 모름 5편이다. KCI의 별도 표시는 12편 모두 미리보기다.

추가 11편은 [연구용 브랜치 f5bedee](https://github.com/dksdyghks/dksdyghks.github.io/commit/f5bedee4780b8411bc8152b477f9229b98eb26d8)에서 검증한 뒤 운영 목록에 반영했다. 다섯 가지 화면 폭에서 로컬 Chromium으로 논문을 선택했을 때 열린 주소와 인용 복사를 확인했다.

### 12월 20일 23시 환경법과 정책 제32권 1~3호

- 2024년 1호 5편, 2호 7편, 3호 4편은 월별 자료에서 모두 비공개(`open: false`)다. 아래 논문별 표의 16개 번호를 각각 KCI 상세에서 조회했다. 제목·저자·권호·시작과 끝 쪽이 일치했고 모두 ‘원문 미리보기’만 표시됐다. 이 관찰은 최초 2026년 표본 및 기존 KCI 표시 집계에 합산하지 않았다.
- 강원대 비교법학연구소의 JAMS에서 로그인 없이 개별 PDF 16편을 받아 제목·저자와 본문에 인쇄된 학술지명·권호·쪽을 해당 호 목차와 대조했다. 제목 검색과 개별 주소 규칙은 아래 JAMS 항목과 같다. 확인하지 않은 호의 공개 여부는 추정하지 않는다.
- ART003101706은 인쇄면 127~162쪽이 두 쪽씩 18장에 배치돼 첫 장의 제목과 박태현 저자 표기, 이어지는 인쇄면 전체를 확인했다. ART003101733은 제2호 203~232쪽 토론문 한 편으로, 논문번호 하나에 해당하는 30쪽 파일에서 토론자 5명을 각각 확인했다.

### 12월 20일 환경법과 정책 2025년 표본 보류

- 2025년 제33권 제1호 51~71면의 「국제플라스틱협약 논의상 플라스틱 대안재에 관한 연구」는 월별 자료의 ART003182108이 비공개였고, 해당 번호의 KCI 상세 조회는 논문이 존재하지 않는다고 안내했다. 이 번호의 학회 주소는 PDF를 반환하지 않았다. [강원대 비교법학연구소 논문검색](https://cls.kangwon.ac.kr/homepage/static/journal2)은 DBpia 화면을 제공한다.
- 권호 목차 VOL000181368의 같은 표제·면수에는 ART003183287이 있다. KCI 상세의 저자는 최영진·이석원, 2025년 제33권 제1호, DOI 10.18215/elvlp.33.1..202502.51이며 KCI 표시는 미리보기다. 학회 JAMS에서 현 번호로 받은 21쪽짜리 PDF의 제목과 두 저자는 일치했으나 인쇄면 52쪽에는 제32권 1호로 표기됐다. 권호가 달라 직접 연결하지 않는다. 직접 연결 수에 포함하지 않았다.

## 12월 20일 헌법학연구의 추가 개별 PDF 45편

학술지 번호 001309, 한국헌법학회 [논문검색](https://k-cla.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000)에서 제목으로 찾는 자료다. 로그인 없이 학회 JAMS에서 개별 PDF 45편을 별도로 받았다. 첫 면의 제목·저자, 둘째 면의 학술지명·발행연도·권호·인쇄 쪽과 PDF 전체 쪽수를 대조했다. 개별 주소는 아래 확인한 논문번호에 한해 JAMS 규칙을 적용한다. KCI 결과는 45편 모두 미리보기다. 병합 전 월별 자료에서 2023·2024년 11편은 비공개, 2026년 34편은 모름이었다. 22시 31분 운영 자료에서 이 45편은 비공개 27편, 모름 18편이다.

[검토용 원본 4033a3e](https://github.com/dksdyghks/dksdyghks.github.io/commit/4033a3e0c73942c8d0082144a9e33d26755e313b)에 담았다. 2026년 제32권 2호 7편은 앞서 운영에 연결했으므로 중복 집계하지 않았다. 45편과 환경법과 정책 11편을 운영 목록에 함께 반영했다. PDF는 저장소에 보관하지 않는다.

## 12월 20일 22시 31분 전수 병합 전후의 누적 자료

위 최초 8종 173편 표본과 아래 누적 편수는 구분한다. 아래 두 열은 각각 월별 원자료의 공개 / 비공개 / 모름이다. `audit_open.py`로 학술지 번호와 논문번호를 대조했다. 별도로 병합해 둔 집계와 [운영 병합 97d3261](https://github.com/dksdyghks/dksdyghks.github.io/commit/97d3261414d26c37e0d50a80801afbb384802d1d)을 다시 대조했다. 57종 모두 공개·비공개·모름과 별도 내려받기·미리보기 수치가 시험 집계와 일치했다. 이 표는 개별 파일 다운로드 성공 여부를 나타내지 않는다.

| 학술지 | 병합 전 22시 | 운영 22시 31분 |
|---|---:|---:|
| 세계헌법연구 | 0 / 0 / 12 | 0 / 64 / 8 |
| 입법과 정책 | 0 / 0 / 30 | 150 / 2 / 17 |
| 인권과 정의 | 0 / 0 / 70 | 337 / 2 / 34 |
| 법제연구 | 506 / 0 / 12 | 507 / 0 / 12 |
| 외법논집 | 0 / 0 / 26 | 129 / 0 / 0 |
| 항공우주정책·법학회지 | 0 / 0 / 5 | 6 / 372 / 0 |
| 헌법재판연구 | 0 / 0 / 6 | 186 / 0 / 6 |
| 환경법과 정책 | 0 / 0 / 12 | 0 / 48 / 5 |
| 원광법학 | 0 / 0 / 0 | 871 / 0 / 0 |
| 법학논총(한양대) | 0 / 0 / 21 | 2 / 0 / 21 |
| 법학논총(국민대) | 0 / 0 / 0 | 154 / 1 / 0 |

세 학교 모두 운영 병합에서 KCI 공개 기록이 있어 외부 원문 신규 연결을 보류한다. 항공우주정책·법학회지도 운영 병합에서 공개와 비공개가 섞여 있다. 법과정책연구와 행정판례연구는 22시 31분 월별 자료에 각각 1,001편, 89편의 공개 기록이 있어 원문 전무 목록에서 제외한다.

추가로 월별 원자료에서 공개가 0편이었다가 전수 병합에서 공개 기록이 나타난 학술지를 정리했다. 기존에 내려받은 개별 자료의 증거는 남기고 학술지 단위의 신규 원문 연결에서는 제외한다. 공개 표시는 실제 개별 파일을 받았다는 뜻이 아니다.

| 학술지 | 병합 전 22시 | 운영 22시 31분 |
|---|---:|---:|
| 국가법연구 | 0 / 14 / 24 | 1 / 219 / 0 |
| 저스티스 | 0 / 32 / 0 | 50 / 1663 / 0 |
| 법학연구(한국법학회) | 0 / 1 / 31 | 49 / 1565 / 19 |
| 민사법학 | 0 / 19 / 0 | 40 / 1102 / 0 |
| 인권법평론 | 0 / 3 / 0 | 1 / 80 / 0 |
| 한양법학 | 0 / 23 / 0 | 60 / 913 / 0 |
| 국제법학회논총 | 0 / 3 / 0 | 25 / 685 / 0 |
| 노동법학 | 0 / 20 / 0 | 28 / 584 / 0 |
| 행정법연구 | 0 / 8 / 18 | 2 / 162 / 12 |
| 입법학연구 | 0 / 23 / 0 | 6 / 176 / 0 |
| 법학연구(부산대) | 0 / 0 / 32 | 780 / 4 / 9 |
| 경희법학 | 0 / 2 / 0 | 1 / 156 / 0 |
| 공법연구 | 0 / 11 / 50 | 3 / 205 / 29 |

한국법학원의 [저스티스 안내](https://lawsociety.or.kr/main)에서 원고 모집과 규정만 확인했다. [서강대학교 법학연구소의 제14권 제3호 공지](https://scc.sogang.ac.kr/front/cmsboardview.do?bbsConfigFK=429&pkid=924754&siteId=lawinst) 첨부 파일은 원고 모집·학술지 규정·서식이다. 두 곳 모두 개별 원문으로 연결하지 않았다.

## 22시 31분 운영 월별 자료 57종

학술지별 목록의 기존 조사 기준은 그대로 뒀다. 다음은 위와 같은 시각의 운영 원자료를 누적한 값으로, 학회 PDF 성공 여부와 별개다. 각각의 합계가 0이어도 해당 학술지의 원문이 없다는 의미는 아니다.

| 학술지 | 공개 | 비공개 | 모름 | 별도 내려받기 | 별도 미리보기 |
|---|---:|---:|---:|---:|---:|
| 세계헌법연구 | 0편 | 64편 | 8편 | 0편 | 12편 |
| 미국헌법연구 | 0편 | 63편 | 5편 | 0편 | 5편 |
| 국가법연구 | 1편 | 219편 | 0편 | 0편 | 0편 |
| 행정법학 | 0편 | 114편 | 0편 | 0편 | 0편 |
| 입법과 정책 | 150편 | 2편 | 17편 | 30편 | 0편 |
| 인권과 정의 | 337편 | 2편 | 34편 | 70편 | 0편 |
| 저스티스 | 50편 | 1,663편 | 0편 | 0편 | 29편 |
| 법학연구(한국법학회) | 49편 | 1,565편 | 19편 | 0편 | 19편 |
| Journal of East Asia and International Law | 0편 | 121편 | 0편 | 0편 | 0편 |
| 국제법평론 | 17편 | 357편 | 0편 | 0편 | 0편 |
| 금융법연구 | 0편 | 91편 | 0편 | 0편 | 0편 |
| 기업법연구 | 0편 | 136편 | 0편 | 0편 | 0편 |
| 문화미디어엔터테인먼트법 | 0편 | 54편 | 0편 | 0편 | 0편 |
| 민사법학 | 40편 | 1,102편 | 0편 | 0편 | 8편 |
| 민사소송 | 0편 | 64편 | 0편 | 0편 | 0편 |
| 법과사회 | 0편 | 60편 | 3편 | 0편 | 2편 |
| 법과정책연구 | 1,001편 | 0편 | 22편 | 39편 | 0편 |
| 법제연구 | 507편 | 0편 | 12편 | 12편 | 0편 |
| 부동산경영 | 0편 | 111편 | 0편 | 0편 | 0편 |
| 사회보장법연구 | 0편 | 39편 | 0편 | 0편 | 0편 |
| 서강법률논총 | 0편 | 94편 | 0편 | 0편 | 0편 |
| 외법논집 | 129편 | 0편 | 0편 | 26편 | 0편 |
| 인권법평론 | 1편 | 80편 | 0편 | 0편 | 0편 |
| 집합건물법학 | 0편 | 120편 | 0편 | 0편 | 0편 |
| 한양법학 | 60편 | 913편 | 0편 | 0편 | 0편 |
| 항공우주정책·법학회지 | 6편 | 372편 | 0편 | 0편 | 5편 |
| 형사소송 이론과 실무 | 0편 | 80편 | 0편 | 0편 | 0편 |
| 환경법과 정책 | 0편 | 48편 | 5편 | 0편 | 12편 |
| 교육법학연구 | 0편 | 0편 | 21편 | 21편 | 0편 |
| 국제법학회논총 | 25편 | 685편 | 0편 | 0편 | 0편 |
| 노동법학 | 28편 | 584편 | 0편 | 0편 | 0편 |
| 비교형사법연구 | 1,124편 | 23편 | 9편 | 31편 | 0편 |
| 공법학연구 | 0편 | 150편 | 27편 | 0편 | 16편 |
| 행정법연구 | 2편 | 162편 | 12편 | 0편 | 12편 |
| 연세법학 | 1편 | 257편 | 0편 | 0편 | 0편 |
| 법학연구(연세대) | 0편 | 138편 | 29편 | 0편 | 29편 |
| 입법학연구 | 6편 | 176편 | 0편 | 0편 | 0편 |
| 강원법학 | 0편 | 142편 | 12편 | 0편 | 0편 |
| 동아법학 | 0편 | 194편 | 0편 | 0편 | 0편 |
| 명지법학 | 0편 | 81편 | 0편 | 0편 | 0편 |
| 조세법연구 | 5편 | 752편 | 0편 | 0편 | 0편 |
| 법학연구(부산대) | 780편 | 4편 | 9편 | 32편 | 0편 |
| 법학연구(경상국립대) | 0편 | 125편 | 0편 | 0편 | 0편 |
| 법학연구(인하대) | 0편 | 155편 | 0편 | 0편 | 0편 |
| 경희법학 | 1편 | 156편 | 0편 | 0편 | 0편 |
| 헌법학연구 | 0편 | 209편 | 25편 | 0편 | 52편 |
| 공법연구 | 3편 | 205편 | 29편 | 0편 | 61편 |
| 토지공법연구 | 0편 | 259편 | 28편 | 0편 | 20편 |
| 법이론실무연구 | 0편 | 254편 | 18편 | 0편 | 0편 |
| 행정판례연구 | 89편 | 0편 | 7편 | 7편 | 0편 |
| 헌법재판연구 | 186편 | 0편 | 6편 | 6편 | 0편 |
| 고려법학 | 189편 | 1편 | 8편 | 12편 | 0편 |
| 홍익법학 | 268편 | 2편 | 0편 | 44편 | 0편 |
| 법학논고 | 200편 | 0편 | 26편 | 56편 | 0편 |
| 원광법학 | 871편 | 0편 | 0편 | 0편 | 0편 |
| 법학논총(한양대) | 2편 | 0편 | 21편 | 21편 | 0편 |
| 법학논총(국민대) | 154편 | 1편 | 0편 | 0편 | 0편 |

### 12월 20일 23시 서강법률논총

서강대 법학연구소 게시판에서 제15권 제1호의 첨부 주소를 확인했다. 게시물 자체는 일부 접속 환경에서 403 응답이어서 검색 링크로 쓰지 않았다. 아래 8개 개별 첨부는 HTTPS로 로그인 없이 내려받아 첫 쪽의 논문 제목·저자·학술지·권호·DOI와 총 쪽수를 대조했다. 같은 번호의 KCI 상세 화면에서 제목·저자·권호·시작과 끝 쪽이 일치했고 미리보기만 표시됐다. 월별 자료에서 해당 호 9편은 모두 비공개이며, 운영 누적은 공개 0편·비공개 94편·모름 0편이다. 확인하지 못한 게시물의 주소는 추정하지 않는다.

## 12월 21일 사회보장법연구 4편 추가 및 공법 분야 대조

서울대 사회보장법연구회(SER000006094) 제14권 제2호(VOL000191738)의 목차와 월별 서지를 대조했다. JAMS에서 로그인 없이 개별 PDF를 받아 표제·저자·학술지·권호 및 총 면수(49·40·89·42쪽)를 확인했다. 아래 논문별 표의 4편만 연결한다. ART003290829는 빈 응답이므로 제외했다. 이 학술지의 현재 월별 자료는 39편 모두 open=false다. 별도 KCI 내려받기 표시는 0건이며, 이 결과로 미수집 논문까지 비공개라고 판단하지 않는다.

아래 14편도 학회 PDF와 논문별 제목·저자·권호·쪽수가 모두 맞았다. 다만 학술지별 월별 누적 자료에 open=true가 있어 외부 신규 연결에서 제외했다. 기존 연결과 과거 표본의 근거는 보존한다.

- 헌법학연구(001309) ART002829287, ART002829290, ART002829291, ART002829292
- 세계헌법연구(001436) ART003041656, ART003041660, ART003041662
- 미국헌법연구(001290) ART003037785, ART003037791, ART003037794, ART003037797
- 공법학연구(001418) ART003086954, ART003086955, ART003086957

공법학연구 ART003086956은 총 면수 불일치, 세계헌법연구 ART003041664는 빈 응답으로 제외했다. PDF 파일은 보관하지 않았다.

## 12월 21일 교육법학연구·연세법학·입법학연구 학회 원문 재확인

**정정** — `b094122`의 교육법학연구 ‘개별 파일 없음’ 판정을 철회한다. JAMS 상세 두 곳(ART003332263·ART003374073)에 첨부가 없었지만, 대한교육법학회 홈페이지의 학회지검색에서 두 편을 포함한 개별 PDF가 제공된다. 학회 경로에서 로그인 없이 받은 PDF는 아래 3종 37편이다. 연구실 신규 연결은 0편이며 기존 27종 498편은 그대로다.

- **교육법학연구 001288** — 대한교육법학회 학회지검색 → 내장 KISS → 교육법학연구(2124) → 연도·권호 선택 또는 제목 검색 → 논문별 PDF. 목록에는 1988~2026년이 나오며 PDF 확인 범위는 2022년 1편과 2026년 21편이다. 2026년 제38권 1호 9편(ART003332263~ART003332271), 2호 12편(ART003374073~ART003374084) 모두 학회와 KCI 양쪽에서 별도로 원문을 받았다. 각 파일의 제목·저자·권호 또는 권호가 포함된 DOI·총 면수가 월별 서지와 일치했다. 양쪽 각각 625쪽이다. 월별 `open`은 21편 모두 누락으로 유지한다. 별도 KCI 실제 수신 결과는 공개 21편이다. 1502호에서 각 호 첫 논문의 ‘KCI 공개 원문 · 원문 내려받기’ 표시도 확인했다.
- 2022년 제34권 1호 길성용·강태수 「헌법상 교육의 정치적 중립성 보장에 관한 해석론」(ART002835053, 1~28쪽)은 두 경로 모두 28쪽이다. 글자가 추출되지 않아 첫 면을 각각 이미지로 읽고 제목·저자·권호·DOI를 대조했다. ‘2022년부터 KCI 원문 전무’로 분류할 수 없다. 나머지 과거 권호의 공개율은 미확인이다.
- **연세법학 SER000009107** — 연세법학회 논문검색 → 내장 KISS → 연세법학(30285) → 2026년 제52호. 동명지와 연세법학연구를 구별했다. ART003414290~ART003414303 총 14편(535쪽)의 제목·저자·권호·면수를 대조했다. 첫 논문은 홍복기 「인공지능 시대, 로스쿨의 병폐와 법학의 대응」 1~46쪽이다. 이 호의 월별 `open`은 14편 모두 false다.
- **입법학연구 SER000004602** — 한국입법학회 논문검색 → 2026년 제23집 2호 → 논문별 다운로드 → eArticle. 안정빈 「특수교육 관련 안전사고에서의 주체별 형사책임에 관한 연구」(부제 포함 대조, ART003361930, DOI 10.31536/jols.2026.23.2.001) 첫 면과 5~30쪽 총 26쪽을 확인했다.
- KISS 두 곳은 학회 화면이 생성하는 `jurpdf.kstudy.com/File/JournalDown`, 입법학연구는 학회 `journals_page/download.php`를 거친다. 생성된 주소를 고정 링크로 쓰지 않는다. 교육법학연구는 KCI 실제 원문이 확인됐다. 나머지 두 학술지에도 기존 월별 KCI 공개 기록이 있다. 세 곳 모두 외부 신규 연결에서 제외한다. HTTP 목록과 파일은 프로그램으로 받았다. 교육법학연구의 클라우드 Chrome에서는 ERR_HTTP2_PROTOCOL_ERROR가 났다. 다른 두 곳의 이전 브라우저 오류도 해소됐다고 볼 수 없다. 갤럭시·iPad·Windows PC 실기기 미확인.
- **남은 학술지 조사 원칙** — JAMS 첨부 유무는 해당 상세 화면에서만 판단한다. 발행기관 홈페이지의 학회지·자료실·논문검색과 그 안의 외부 제공 화면까지 따라가서 로그인 없이 PDF 본문을 확인한다. 다른 경로를 확인하지 못하면 ‘미확인’으로 기록한다.

## 12월 21일 홍익법학 2026년 44편 재점검

- `1502/kci/law/2026-02.json`, `2026-06.json`, `2026-09.json`의 홍익법학 제27권 제1~3호는 44편이다. 월별 `open`은 `true` 19편, 누락 25편이며 `false`는 0편이다.
- 월별 값과 별도로 `1502/kci/sources.json`의 KCI 실제 원문 확인표에 44편 전부가 2026-12-14 확인으로 기록돼 있다. 색인의 0, 미리보기, 연도별 목록만으로 공개를 추정하지 않았다.
- 1502 실서비스에서 음선필, “선거관리위원회의 구조적 개혁방안”, 홍익법학 제27권 제3호(2026. 9.), 215~244쪽, ART003387605가 **“KCI 공개 원문 · 원문 내려받기”**로 표시되는 것을 확인했다.
- 홍익대학교 법학연구소의 논문 자료실은 KISS 권호별 목록으로 연결되며 2026년 제27권 제1~3호와 개별 다운로드 버튼을 로그인 화면 없이 표시했다. 다만 클라우드 브라우저 보안 정책이 다운로드 동작을 막아 실제 파일을 다시 열어 대조하지 못했다. KCI 원문이 이미 확인된 44편에는 외부 원문을 신규 연결하지 않았다.

## 논문별 URL을 구성하는 방식

- 서강법률논총은 `scc.sogang.ac.kr/Download`에 게시물 첨부의 `fileName`, `gubun=board`, `pathStr`을 그대로 사용한다. 논문번호로 주소를 생성하지 않는다.

- JAMS 116편은 학회별 호스트의 /co/download/popup/poDownload.kci?orteFileId=KCI_FI 뒤에 해당 논문번호의 숫자 9자리가 붙는다. 학회별 공개 설정이 달라 검증한 번호만 허용한다. 도메인은 학회별 jams.or.kr이다.
- 교보 96편은 학회가 제공하는 권호 목록에서 얻은 두 식별자 schlrCmdtcode와 artlNum을 /file/view에 지정한다. 논문번호에서 두 값을 계산하지 않는다. 행정법학 제26호 표본은 학회 화면의 원문저장 파일과 직접 받은 파일이 바이트 단위로 같았다.
- 인하대 15편은 /bbs/ils/3464/첨부번호/download.do, 전남대 12편은 /bbs/lawschool/1401/첨부번호/download.do다. 경상국립대 1편은 게시물의 /common/nttFileDownload.do?fileKey=첨부식별자다. 게시물 번호와 파일 번호를 혼용하지 않는다.
- 인권법평론 중 9편과 경상국립대 1편은 연도별 색인에 논문번호가 없어 저자·연도·권호·제목·시작 쪽을 함께 검사한다. 경상국립대는 끝 쪽도 확인한다. 인권법평론 일부는 다음 논문 시작 쪽과 색인의 끝 쪽이 겹쳐 마지막 면을 인용할 때 PDF를 대조해야 한다.
- 보류한 파일 중 항공우주정책·법학회지는 /article/논문번호.pdf, 법학논고는 /download/download_pdf?pid=논문식별자다. 헌법재판연구는 게시물·첨부 식별자, 고려법학은 articleNo와 attachNo로 호 전체를 받는다.

## 찾아본 학술지 32종

| 학술지 | KCI 학술지 번호 | 공개 / 비공개 / 모름 | 내려받기 / 미리보기 | 원문·조사 주소 | 로그인 · 형식 · 확인 연도 | 찾는 방법 · PDF 규칙 | 직접 연결 또는 보류 사유 |
|---|---|---|---|---|---|---|---|
| 세계헌법연구 | 001436 | 0 / 0 / 12 | 0 / 12 | [표본 PDF](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003380500) · [목록](https://kaiacl.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000) | 불필요 · PDF · 2024·2026 | 제목 검색 · JAMS | 32편 |
| 미국헌법연구 | 001290 | 0 / 0 / 10 | 0 / 5 | [표본 PDF](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003379533) · `https://acla.jams.or.kr/co/com/EgovMenu.kci?accnId=&s_MenuId=MENU-000000000051000&s_url=%2Fpo%2Fsearch%2FpoArtiSear.kci` | 불필요 · PDF · 2024·2026 | 제목 검색 · JAMS | 37편 |
| 국가법연구 | SER000004619 | 0 / 14 / 24 | 0 / 0 | [표본 PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072064989&artlNum=16617058&mmbrId=external&termlDvsnCode=P) · [목록](https://nplak.org/subList/32000002016) | 불필요 · PDF · 2024·2025·2026 | 제목·권호 · 교보 | 38편 (20집 1호·21집 1호·22집 1~2호) |
| 행정법학 | SER000005834 | 0 / 18 / 0 | 0 / 0 | [표본 PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074580&artlNum=16317726&mmbrId=external&termlDvsnCode=P) · [목록](https://scholar.kyobobook.co.kr/article/external/list/3lQR_kh0cx0Ngk_x981iw_T9LOB8Ze3riw) | 불필요 · PDF · 2024 | 권호·제목 · 교보 | 18편 (제26호) |
| 입법과 정책 | SER000003935 | 0 / 0 / 30 | 30 / 0 | [국회입법조사처](https://www.nars.go.kr/report/list.do?cmsCode=CM0007) | 불필요 · 합본 PDF · 2026 | 권호 목록 · 호별 다운로드 | 제18권 1·2호 합본에서 30편 일치. 개별 파일 미확인 |
| 인권과 정의 | 002125 | 0 / 0 / 70 | 70 / 0 | [대한변협](https://www.koreanbar.or.kr/pages/board/list.asp?types=11) · [개별 PDF 70편](KBA-2026.md) | 불필요 · PDF · 2026 | 호별 목록 · 게시물 첨부 번호 | 536~541호 70편 대조. 앱의 기존 KCI 경로 유지 |
| 저스티스 | 001304 | 0 / 32 / 0 | 0 / 29 | `https://lawsociety.or.kr/homepage/custom/publicationIntro` | 미확인 | 기관 연혁 · 미확인 | 한국법학원 50년사 페이지. 저스티스 논문은 확인하지 못함 |
| 법학연구(한국법학회) | 001305 | 0 / 1 / 31 | 0 / 19 | [표본 PDF](https://koreanlaw.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003389534) · [목록](https://koreanlaw.jams.or.kr/co/main/jmMain.kci) | 불필요 · PDF · 2026 | 논문검색 · JAMS | 1편 |
| Journal of East Asia and International Law | SER000001675 | 0 / 12 / 0 | 0 / 0 | `https://journal.yiil.org/home/` | 미확인 | 학술지 사이트 · 미확인 | 목록과 표본 파일 모두 503 응답 |
| 국제법평론 | 002130 | 17 / 357 / 0 | 0 / 0 | `https://krintlaw.com/bbs/board.php?bo_table=b21&wr_id=98` | 미확인 | 공지 · 미확인 | 국제법평론회 공지 첨부가 오류 안내로 이동 |
| 금융법연구 | SER000010575 | 0 / 5 / 0 | 0 / 0 | `http://www.kfla.or.kr/home/law/law.php` | 미확인 | 학회지 검색 · 미확인 | 학회지 검색이 KISS로 이동. 무로그인 PDF 미확인 |
| 기업법연구 | 001299 | 0 / 13 / 0 | 0 / 0 | [표본 PDF](https://kbla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003223118) · [목록](https://bla.re.kr/homepage/custom/paperSearch) | 불필요 · PDF · 2025 | 제목 · JAMS | 1편 |
| 문화미디어엔터테인먼트법 | SER000002296 | 0 / 3 / 0 | 0 / 0 | 찾지 못함 | 미확인 | 미확인 · 미확인 | 학술지 전용 공개 원문 페이지 미확인 |
| 민사법학 | 001300,SER000009152 | 0 / 19 / 0 | 0 / 8 | 찾지 못함 | 미확인 | 미확인 · 미확인 | 두 번호 모두 해당 논문을 받을 공식 페이지 미확인 |
| 민사소송 | 001301 | 0 / 6 / 0 | 0 / 0 | [표본 PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068923546&artlNum=16302642&mmbrId=external&termlDvsnCode=P) · [목록](https://www.kalcp.org/subList/32000001853) | 불필요 · PDF · 2024 | 제목·권호 · 교보 | 6편 |
| 법과사회 | 001292 | 0 / 1 / 7 | 0 / 2 | [표본 PDF](https://klsa.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003360771) | 불필요 · PDF · 2026 | 확인한 개별 파일 · JAMS | 1편 |
| 법과정책연구 | 001579 | 984 / 0 / 39 | 39 / 0 | `https://kalpjournal.jams.or.kr` | 미확인 | JAMS · 미확인 | KCI 공개 984편. 원문 전무 목록에서 제외 |
| 법제연구 | 001428 | 506 / 0 / 12 | 12 / 0 | `https://repository.klri.re.kr` | 미확인 | 저장소 · 미확인 | 누적 공개 506편. 2026년 12편은 모름. 연구원 저장소는 503 |
| 부동산경영 | SER000003900 | 0 / 8 / 0 | 0 / 0 | [표본 PDF](https://krebs.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003213534) | 불필요 · PDF · 2025 | 확인한 개별 파일 · JAMS | 1편 |
| 사회보장법연구 | SER000006094 | 0 / 32 / 0 | 0 / 0 | [표본 PDF](https://sssl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003040672) · `https://www.sssl.or.kr/%ED%95%99%EC%88%A0%EC%A7%80` | 불필요 · PDF · 2023·2025 | 학술지 · JAMS | 5편 |
| 서강법률논총 | SER000003478 | 0 / 9 / 0 | 0 / 0 | [표본 PDF](https://scc.sogang.ac.kr/Download?fileName=03.+%EA%B9%80%EC%9C%A0%EB%82%98_%EC%B5%9C%EC%A2%85.pdf&gubun=board&pathStr=NTQjIzUwIyM1MiMjMTI0IyMxMDQjIzExNiMjOTcjIzgwIyMxMDEjIzEwOCMjMTA1IyMxMDIjIzM1IyMzMyMjMzUjIzQ5IyMxMjQjIzEyMCMjMTAxIyMxMDAjIzExMCMjMTA1IyMzNSMjMzMjIzM1IyM1NyMjNTAjIzQ5IyM1MCMjNTEjIzU3IyMxMjQjIzEwMCMjMTA1IyMxMDcjIzExMg%3D%3D) · [법학연구소 게시물](https://scc.sogang.ac.kr/front/cmsboardview.do?bbsConfigFK=426&pkid=932129&searchLowItem=ALL&siteId=lawinst) | 불필요 · PDF · 2026 | 제목 검색 · 게시물 첨부 | 제15권 1호 8편 |
| 외법논집 | 001711 | 0 / 0 / 26 | 26 / 0 | `https://lawri.jams.or.kr/co/main/jmMain.kci` | 미확인 | JAMS · 미확인 | JAMS 표본은 방화벽 안내문을 반환해 보류 |
| 인권법평론 | SER000005605 | 0 / 3 / 0 | 0 / 0 | [표본 PDF](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/797166/download.do) · [목록](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/artclList.do) | 불필요 · PDF · 2025 | 호별 게시물 첨부 · 전남대 | 12편 (34·35호) |
| 집합건물법학 | SER000002777 | 0 / 16 / 0 | 0 / 0 | [표본 PDF](https://kabl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003051945) · [목록](https://kabl.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000) | 불필요 · PDF · 2024 | 제목 검색 · JAMS | 1편 |
| 한양법학 | 001896 | 0 / 23 / 0 | 0 / 0 | [보류 PDF](https://hylaw.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003414883) · `https://hylaw.jams.or.kr/mobile/co/main/jmMain.kci` | 불필요 · PDF · 2026 | JAMS · JAMS | 표제·저자 일치. PDF 19쪽과 서지 17쪽이 다르고 37권 4호 독립 확인 불가 |
| 항공우주정책·법학회지 | 001781 | 0 / 0 / 5 | 0 / 5 | [보류 PDF](https://koreascience.kr/article/JAKO201823954940684.pdf) | 불필요 · PDF · 2018 | 논문번호 · 논문번호 | 학술대회 링크 제외. 학술지 33권 1호는 열리지만 연구실 색인과 일치하는 기록 없음 |
| 형사소송 이론과 실무 | SER000004012 | 0 / 4 / 0 | 0 / 0 | [표본 PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010047545756&artlNum=14249531&mmbrId=external&termlDvsnCode=P) · [목록](https://www.kcpli.org/subList/32000000859) | 불필요 · PDF · 2023 | 제목·권호 · JAMS·교보 | 4편 |
| 환경법과 정책 | SER000001109 | 0 / 0 / 12 | 0 / 12 | [표본 PDF](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003362683) · [목록](https://cls.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000) | 불필요 · PDF · 2024·2026 | 제목 검색 · JAMS | 28편 |
| 교육법학연구 | 001288 | 0 / 0 / 21 | 21 / 0 | `http://www.ksel.or.kr/html/sub03_01.asp` | 불필요 · PDF · 2022·2026 | 학회지검색 · 제목·권호 · KISS | 2026-12-21 학회와 KCI 양쪽에서 22편 확인. KCI 제공으로 외부 신규 연결 제외 |
| 국제법학회논총 | 000369 | 0 / 3 / 0 | 0 / 0 | `https://ksil.or.kr/front/publish/ilr` | 미확인 | 학회 목록 · 미확인 | 학회 목록에서 DBpia로 이동. 공개 파일 미확인 |
| 노동법학 | 000659 | 0 / 20 / 0 | 0 / 0 | [표본 PDF](https://ksll.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003415100) · [목록](https://ksll.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000) | 불필요 · PDF · 2026 | 제목 검색 · JAMS | 1편 |
| 비교형사법연구 | 000892 | 0 / 0 / 31 | 31 / 0 | `https://kaccl.jams.or.kr/mobile/co/main/jmMain.kci` | 미확인 | JAMS · 미확인 | 외부 개별 파일 미검증 |

## 기존 주소 22개 재점검

| 학술지 | KCI 학술지 번호 | 공개 / 비공개 / 모름 | 내려받기 / 미리보기 | 원문·조사 주소 | 로그인 · 형식 · 확인 연도 | 찾는 방법 · PDF 규칙 | 직접 연결 또는 보류 사유 |
|---|---|---|---|---|---|---|---|
| 공법학연구 | 001418 | 0 / 20 / 39 | 0 / 16 | [표본 PDF](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003416389) · [목록](https://kcpla.or.kr/homepage/custom/search) | 불필요 · PDF · 2024·2025·2026 | 제목 검색 · JAMS | 19편 |
| 행정법연구 | 001312 | 0 / 8 / 18 | 0 / 12 | [표본 PDF](https://kalpa.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003414957) · [목록](https://kalpa.or.kr/homepage/custom/search) | 불필요 · PDF · 2026 | 제목 검색 · JAMS | 1편 |
| 연세법학 | SER000009107 | 1 / 257 / 0 | 0 / 0 | `http://www.yonseilaw.org/index.php?hCode=SUBMISSION_02_03` | 불필요 · PDF · 2026 | 논문검색 · 권호 · KISS | 2026-12-21 제52호 14편 확인. 이전 HTTPS 503, 실기기 미확인 |
| 법학연구(연세대) | 002101 | 0 / 0 / 38 | 0 / 29 | [표본 PDF](https://ils.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394274) · [목록](https://ils.yonsei.ac.kr/ils/journal/law_journal.do) | 불필요 · PDF · 2026 | 호별 목록 · JAMS | 1편 |
| 입법학연구 | SER000004602 | 0 / 23 / 0 | 0 / 0 | `http://www.kolex.or.kr/html/sub0301.html?journal=2` | 불필요 · PDF · 2026 | 호별 목록 · eArticle | 2026-12-21 제23집 2호 1편 확인. 이전 HTTPS 503, 실기기 미확인 |
| 강원법학 | SER000010754 | 0 / 13 / 21 | 0 / 0 | [표본 PDF](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003415456) · [목록](https://cls.kangwon.ac.kr/homepage/static/journal1) | 불필요 · PDF · 2026 | 간행물 검색 · JAMS | 1편 |
| 동아법학 | 002078 | 0 / 48 / 0 | 0 / 0 | [표본 PDF](https://dongalaw.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003413282) · [목록](https://dongalaw.jams.or.kr/co/com/EgovMenu.kci?s_url=/sj/search/sjSereClasList.kci&s_MenuId=MENU-000000000053000&accnId=null) | 불필요 · PDF · 2026 | 호별 목록 · JAMS | 1편 |
| 명지법학 | SER000003515 | 0 / 34 / 0 | 0 / 0 | [표본 PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433224&artlNum=16453562&mmbrId=external&termlDvsnCode=P) · [목록](https://www.mjulaw.ac.kr/subList/32000001963) | 불필요 · PDF · 2024·2025 | 논문검색 · 교보 | 30편 |
| 조세법연구 | 001306 | 5 / 752 / 0 | 0 / 0 | `https://tax-asso.or.kr/library/tax-research` | 미확인 | 자료실 · 미확인 | 학회 목록에서 DBpia 경유. 무료 파일 미확인 |
| 법학연구(부산대) | 001866 | 0 / 0 / 32 | 32 / 0 | `https://lawstudy.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/prePrinting.kci&s_MenuId=MENU-000000000052000&accnId=null` | 미확인 | 선출판 · 미확인 | 투고 전 원고를 최종본으로 연결하지 않음 |
| 법학연구(경상국립대) | SER000000706 | 0 / 0 / 0 | 0 / 0 | [표본 PDF](https://www.gnu.ac.kr/common/nttFileDownload.do?fileKey=84525f0dbe6d92300db101e59d7796b2) · [목록](https://www.gnu.ac.kr/ilaw/na/ntt/selectNttList.do?mi=13467&bbsId=4144) | 불필요 · PDF · 2025 | 제목·게시판 첨부 · 경상국립대 | 1편 (게시물 2278452). 기존 KCI 표본은 미리보기 |
| 법학연구(인하대) | SER000012159 | 0 / 0 / 0 | 0 / 0 | [표본 PDF](https://ils.inha.ac.kr/bbs/ils/3464/150963/download.do) · [목록](https://ils.inha.ac.kr/ils/14084/subview.do) | 불필요 · PDF · 2025 | 호별 게시물 첨부 · 인하대 | 15편 |
| 경희법학 | 001917 | 0 / 2 / 0 | 0 / 0 | [표본 PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067732943&artlNum=16248270&mmbrId=external&termlDvsnCode=P) · [목록](https://scholar.kyobobook.co.kr/article/external/list/dt04MoYirS2m0IlWacqydBUGypa6u4rBRQ) | 불필요 · PDF · 2023·2026 | 권호·제목 · 교보 | 9편 |
| 헌법학연구 | 001309 | 0 / 11 / 41 | 0 / 52 | [표본 PDF](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003360103) · [목록](https://k-cla.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000) | 불필요 · PDF · 2023·2024·2025·2026 | 제목 검색 · JAMS | 182편 |
| 공법연구 | 000436 | 0 / 11 / 50 | 0 / 61 | `https://www.kpla.or.kr/article-search` | 미확인 | 제목 검색 · 미확인 | 한국공법학회 접근 제한. 자동 수집·우회 없이 중단 |
| 토지공법연구 | 000326 | 0 / 1 / 55 | 0 / 20 | `https://toji.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000` | 미확인 | 제목 검색 · 미확인 | ART003409473에서 200 응답이지만 세션 안내 HTML. PDF 아님 |
| 법이론실무연구 | SER000004255 | 0 / 101 / 41 | 0 / 0 | [표본 PDF](https://kltp.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003415678) · [목록](https://kltp.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000) | 불필요 · PDF · 2026 | 제목 검색 · JAMS | 1편 |
| 행정판례연구 | 001580 | 22 / 0 / 7 | 7 / 0 | `https://kpacsa.jams.or.kr/co/com/EgovMenu.kci?s_url=/po/search/poArtiSear.kci&s_MenuId=MENU-000000000051000` | 미확인 | 제목 검색 · 미확인 | KCI 공개 22편. 원문 전무 목록에서 제외 |
| 헌법재판연구 | SER000004149 | 0 / 0 / 6 | 6 / 0 | [보류 PDF](https://ri.ccourt.go.kr/common/board/Download.do?bcIdx=4266764&cbIdx=1508&streFileNm=5e9517e1-1b40-4080-af3a-0c2b3b2c757c.pdf) · `https://ri.ccourt.go.kr/site/cri/ex/bbs/List.do?cbIdx=1508` | 불필요 · 합본 PDF · 2026 | 호별 목록 · 첨부 식별자 | 13권 1호 합본 239쪽 |
| 고려법학 | 001888 | 10 / 0 / 12 | 12 / 0 | [보류 PDF](https://kulri.korea.ac.kr/kulri/materials/KoreaPaper.do?mode=download&articleNo=1588621&attachNo=325522) · `https://kulri.korea.ac.kr/kulri/materials/KoreaPaper.do` | 불필요 · 합본 PDF · 2026 | 게시판 · 첨부 식별자 | 제121호 합본 401쪽 |
| 홍익법학 | SER000014896 | 70 / 0 / 0 | 44 / 0 | `https://hongiklawcenter.kr/journal/search` | 불필요 · PDF 버튼 · 2026 | 권호별 목록 · KISS 상세 | 2026년 44편은 KCI 실제 원문 확인. 외부 PDF는 신규 연결하지 않음 |
| 법학논고 | SER000010839 | 29 / 0 / 56 | 56 / 0 | [보류 PDF](https://www.knulaw.org/download/download_pdf?pid=lj-95-0-329) · `https://www.knulaw.org/` | 불필요 · PDF · 2026 | 호별 목록 · pid | 제95집 개별 PDF 34쪽 |

## 원광대·한양대·국민대 구분

| 학술지 | KCI 학술지 번호 | 공개 / 비공개 / 모름 | 내려받기 / 미리보기 | 원문·조사 주소 | 로그인 · 형식 · 확인 연도 | 찾는 방법 · PDF 규칙 | 직접 연결 또는 보류 사유 |
|---|---|---|---|---|---|---|---|
| 원광법학 | 001920 | 0 / 0 / 0 | 0 / 0 | `https://reslaw.wku.ac.kr/?page_id=1311` | 미확인 | 학회지 목록 · 미확인 | 2023년 ART002979003, 2026년 ART003359905에 KCI 원문 내려받기 표시. 외부 첨부 미검증 |
| 법학논총(한양대) | 001798 | 0 / 0 / 21 | 21 / 0 | `http://hylaw.hanyang.ac.kr/html/03-education/1_data/?tb_name=law_collection` | 미확인 | 학술지 자료실 · 미확인 | 학교별 수치로 정정. 외부 게시판만 확인 |
| 법학논총(국민대) | SER000013588 | 0 / 0 / 0 | 0 / 0 | `http://legalri.kookmin.ac.kr/homepage/custom/p1` | 미확인 | 논문검색 · 미확인 | 학교별 월별 자료 부족. 이전 표본으로 전체 공개 여부 판정 불가 |

## 실제로 연결한 502편

각 제목은 학회나 발행기관이 제공한 PDF로 연결된다. 기존 148편은 14,542편과 14,583편 색인에서 각각 대조했다. 이후 21,113편의 운영 색인과 37,201편의 통합 시험 색인에서 검색 결과로부터 얻은 168개 개별 주소가 모두 아래 표와 일치했다. 12월 20일 추가한 20편은 세계헌법연구 11편과 미국헌법연구 9편이다. 권호와 쪽은 연구실 서지의 값이며, 쪽은 시작 쪽이다. 논문번호가 없는 행은 해당 호의 저자와 표제까지 대조했다.

| 학술지 | 연도 | 권호 | 쪽 | 논문번호 | 원문 PDF |
|---|---|---|---:|---|---|
| 사회보장법연구 | 2025 | 제14권 제2호 | 39 | ART003290341 | [사회보장에 있어 노동의 증여와 순환- 노인일자리법의 개선방향을 중심으로 -](https://sssl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003290341) |
| 사회보장법연구 | 2025 | 제14권 제2호 | 89 | ART003290796 | [노인학대의 유형으로서의 자기방임에 대한 비판적 고찰](https://sssl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003290796) |
| 사회보장법연구 | 2025 | 제14권 제2호 | 129 | ART003290806 | [장애인·아동·노인 학대행위와 제3자에 의한 타인 간의 대화 녹음의 증거능력- 미국의 ‘프라이버시(Privacy)에 대한 합리적 기대’, ‘부모 대리 동의’ 법리를 중심으로-](https://sssl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003290806) |
| 사회보장법연구 | 2025 | 제14권 제2호 | 219 | ART003290820 | [대만의 산재보호 관련 법제의 현황과 최근 쟁점](https://sssl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003290820) |
| 공법학연구 | 2024 | 제25권 제2호 | 3 | ART003086949 | [독일에서의 규제 논의의 현황과 과제 - 독일 네트워크법(NetzDG)과 EU 디지털서비스법(DSA)을 중심으로 -](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003086949) |
| 공법학연구 | 2024 | 제25권 제2호 | 31 | ART003086950 | [일본의 자율규제 논의 현황과 과제 - 안전규제영역에서의 자율규제의 의의 -](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003086950) |
| 공법학연구 | 2024 | 제25권 제2호 | 61 | ART003086952 | [지역 격차 해소를 위한 공법적 과제 - 지방자치단체에 대한 국가보조금 교부의 공법적 의의를 중심으로 -](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003086952) |
| 공법학연구 | 2024 | 제25권 제3호 | 3 | ART003116099 | [민간 재난안전관리 주체성 확보를 위한 연구](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003116099) |
| 공법학연구 | 2024 | 제25권 제3호 | 99 | ART003116106 | [「영유아보육법」상 어린이집 평가등급 부여결정의 공표와 「행정절차법」상 문서주의 - 대법원 2023. 12. 7. 선고 2022두52522 판결을 소재로 하여 -](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003116106) |
| 공법학연구 | 2024 | 제25권 제3호 | 155 | ART003116110 | [민간투자법상 감독명령의 적법성에 관한 소고 - ‘자유로운 경영활동을 저해하지 않는 범위’에 대한 분석을 중심으로 -](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003116110) |
| 공법학연구 | 2024 | 제25권 제4호 | 91 | ART003142475 | [개인정보 분쟁조정에서 개인정보 침해 구제방안의 실현구조](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003142475) |
| 공법학연구 | 2024 | 제25권 제4호 | 237 | ART003142488 | [독일의 소송 외 권리구제제도에 관한 연구 : 「행정기본법」상 이의신청제도에 대한 함의를 중심으로](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003142488) |
| 공법학연구 | 2024 | 제25권 제4호 | 269 | ART003142491 | [세무조사의 위법성 판단기준에 관한 소고(小考)](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003142491) |
| 공법학연구 | 2024 | 제25권 제4호 | 301 | ART003142495 | [재난안전관리의 인공지능 활용과 공법적 대응](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003142495) |
| 공법학연구 | 2025 | 제26권 제1호 | 3 | ART003183225 | [경제규제 영역에서의 독립행정위원회의 기능과 역할](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003183225) |
| 공법학연구 | 2025 | 제26권 제1호 | 47 | ART003183227 | [중국 헌법상 인권 규정과 민법전상 인격권편 규정의 관계:중국 헌법상 인권 규정의 한계와 민법전상 인격권편 규정의 기능을 중심으로](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003183227) |
| 공법학연구 | 2025 | 제26권 제1호 | 73 | ART003183228 | [행정법상 통지에 대한 실무적 측면에서의 고찰](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003183228) |
| 공법학연구 | 2025 | 제26권 제1호 | 161 | ART003183231 | [조달행정에 대한 경쟁법적 시각과 공법적 함의- 독일의 논의를 중심으로 -](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003183231) |
| 공법학연구 | 2026 | 제27권 제4호 | 49 | ART003416383 | [전남광주통합특별시법상 특례체계의 법적 문제와 개선 방향](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003416383) |
| 공법학연구 | 2026 | 제27권 제4호 | 81 | ART003416384 | [북한이탈주민에 대한 사회보장 특례의 헌법적 정당성과 입법적 과제 - 국민기초생활보장 및 국민연금 특례를 중심으로 -](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003416384) |
| 공법학연구 | 2026 | 제27권 제4호 | 117 | ART003416385 | [독일의 이동성 보장 법제의 현황과 과제 - 베를린 모빌리티법(MobG BE)을 중심으로 -](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003416385) |
| 공법학연구 | 2026 | 제27권 제4호 | 149 | ART003416386 | [｢개인정보 보호법｣의 평가와 개선](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003416386) |
| 미국헌법연구 | 2024 | 제35권 제1호 | 1 | ART003078639 | [권력분립원칙의 기본권 침해 예방적 기능에 대한 소고 ― Covid-19 관련 미국 뉴욕주 전염병 격리 규칙을 둘러싼 Borrello v. Hochul 사건을 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078639) |
| 미국헌법연구 | 2024 | 제35권 제1호 | 45 | ART003078640 | [정치 양극화와 국회 의사결정 구조 ― 미국 의회와의 비교를 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078640) |
| 미국헌법연구 | 2024 | 제35권 제1호 | 93 | ART003078643 | [미국의 지방교육자치를 통해 보는 민주주의 복원의 모색](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078643) |
| 미국헌법연구 | 2024 | 제35권 제1호 | 139 | ART003078649 | [대미 함정 수출 관련 미국산우선법제 연구](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078649) |
| 미국헌법연구 | 2024 | 제35권 제1호 | 173 | ART003078650 | [디지털 변혁에 따른 저작권 규범의 현안과 과제 ― 미국 판례를 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078650) |
| 미국헌법연구 | 2024 | 제35권 제1호 | 219 | ART003078652 | [아동ㆍ청소년 온라인 안전을 위한 법적 연구 ― EUㆍ호주ㆍ영국 관련 법제를 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078652) |
| 미국헌법연구 | 2024 | 제35권 제1호 | 249 | ART003078657 | [GATT 제20조 a 공중도덕에 근거한 인권 보호 무역 제재의 역외 적용에 관한 법적 검토](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078657) |
| 미국헌법연구 | 2024 | 제35권 제1호 | 281 | ART003078659 | [국가유공자 지원 및 배제 제도에 대한 헌법적 고찰 ― 우리나라와 미국의 비교를 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078659) |
| 미국헌법연구 | 2024 | 제35권 제1호 | 313 | ART003078662 | [미국 코로나19 공중보건 위기와 집회의 자유](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078662) |
| 미국헌법연구 | 2024 | 제35권 제1호 | 355 | ART003078664 | [미국의 외국 우수인재 유치를 위한 이민법제 연구 ― 한국 이민법제 개선에 주는 시사점 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078664) |
| 미국헌법연구 | 2024 | 제35권 제2호 | 1 | ART003113363 | [온라인 플랫폼 규제법의 구조적 모순](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003113363) |
| 미국헌법연구 | 2024 | 제35권 제2호 | 33 | ART003113368 | [헌법상 아동 보호 강화를 위한 아동 법제 정비방안에 관한 연구](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003113368) |
| 미국헌법연구 | 2024 | 제35권 제2호 | 61 | ART003113374 | [미국 AI 행정명령의 라벨링에 관한 연구](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003113374) |
| 미국헌법연구 | 2024 | 제35권 제2호 | 97 | ART003113377 | [헌법개정 절차의 역사적 변화와 개선 방안에 대한 고찰](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003113377) |
| 미국헌법연구 | 2024 | 제35권 제2호 | 139 | ART003113380 | [지역무역협정상 ‘데이터 무역’ 규범과 관련한 주요 쟁점 연구](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003113380) |
| 미국헌법연구 | 2024 | 제35권 제2호 | 175 | ART003113384 | [경찰착용기록장치에 관한 비교법적 고찰 ― 미국과의 비교를 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003113384) |
| 미국헌법연구 | 2024 | 제35권 제2호 | 221 | ART003113397 | [행정부 외 헌법기관 사이버안보를 위한 행정부 역량 활용 제도의 발전 과제 ― 미국 사례와 헌법이론의 검토를 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003113397) |
| 미국헌법연구 | 2024 | 제35권 제2호 | 251 | ART003113400 | [죽을 권리에 대한 법적ㆍ사회적 인식 변화의 필요성과 헌법적 논의 ― 적극적 안락사 도입 범위에 대한 논의를 겸하여 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003113400) |
| 미국헌법연구 | 2024 | 제35권 제2호 | 281 | ART003113404 | [미국 헌법상 대통령의 법률안거부권의 역사적 기원](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003113404) |
| 미국헌법연구 | 2024 | 제35권 제3호 | 1 | ART003158230 | [‘온라인상 악성민원’ 규제에 대한 시론적 헌법 연구 ― 미국 선거사무관리관계자 등 보호입법을 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003158230) |
| 미국헌법연구 | 2024 | 제35권 제3호 | 45 | ART003158235 | [온라인 행태정보의 보호에 관한 연구](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003158235) |
| 미국헌법연구 | 2024 | 제35권 제3호 | 91 | ART003158244 | [중국 비혼여성 보조생식술 이용에 대한 법제 연구 ― 임신･출산에 대한 자기결정권을 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003158244) |
| 미국헌법연구 | 2024 | 제35권 제3호 | 133 | ART003158248 | [집합건물자전매매범죄의 입법적 대응에 관한 서론적 고찰](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003158248) |
| 미국헌법연구 | 2024 | 제35권 제3호 | 175 | ART003158249 | [한국과 미국의 토양환경보전법제 개정 경과 비교분석](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003158249) |
| 미국헌법연구 | 2024 | 제35권 제3호 | 223 | ART003158254 | [미국 헌법상 대면권 조항의 의미와 그 변화 ― 우리 헌재 및 대법원 판례와 관련하여 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003158254) |
| 미국헌법연구 | 2024 | 제35권 제3호 | 253 | ART003158256 | [미국 대통령 면책특권 법리의 형성과 변화 ― Trump v. US (2024) 사건을 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003158256) |
| 미국헌법연구 | 2024 | 제35권 제3호 | 291 | ART003158258 | [개인정보자기결정권의 함정 ― 미국 privacy와의 비교를 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003158258) |
| 세계헌법연구 | 2024 | 제30권 제1호 | 1 | ART003078878 | [독일 연방헌법재판소 ‘Triage’ 결정(2021) 분석을 통해 본 장애인에 대한 차별 금지](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078878) |
| 세계헌법연구 | 2024 | 제30권 제1호 | 25 | ART003078879 | [익명표현의 자유에 대한 비판적 고찰](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078879) |
| 세계헌법연구 | 2024 | 제30권 제1호 | 57 | ART003078880 | [양심의 자유의 체계적 지위와 그 보장에 관한 소고](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078880) |
| 세계헌법연구 | 2024 | 제30권 제1호 | 89 | ART003078881 | [헌법소원의 직접성 요건에서 문제되는 ‘집행행위’의 성격 및 범위 — 위원회 구성에 관한 조직규범을 중심으로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003078881) |
| 세계헌법연구 | 2024 | 제30권 제2호 | 1 | ART003116130 | [법적 정의와 법적 안정성 충돌의 해결방안 — 국가불법 청산의 경우를 중심으로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003116130) |
| 세계헌법연구 | 2024 | 제30권 제2호 | 31 | ART003116131 | [디지털 기반의 무작위적 대단위 감시에 대한 헌법적 쟁점과 기본권보호 — 유럽인권법원과 독일 연방헌법재판소의 판례를 중심으로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003116131) |
| 세계헌법연구 | 2024 | 제30권 제2호 | 57 | ART003116134 | [디지털, AI 시대의 헌법](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003116134) |
| 세계헌법연구 | 2024 | 제30권 제2호 | 97 | ART003116228 | [인공지능시대 알고리즘 의사결정에 의한 차별과 인권보호방안에 관한 연구 — 유럽의 법적 규제에 관한 논의를 중심으로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003116228) |
| 세계헌법연구 | 2024 | 제30권 제2호 | 127 | ART003116274 | [SNS상 추천ㆍ보증인과 광고주 간의 경제적 이해관계를 공개하지 않은 광고의 금지에 대한 개선안 연구 — 법률유보원칙 위반 여부를 포함하여 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003116274) |
| 세계헌법연구 | 2024 | 제30권 제2호 | 155 | ART003116275 | [‘사상의 자유시장’이 작동하지 않을 때 — 표현의 자유의 전제 이론 및 그 대안에 대한 검토 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003116275) |
| 세계헌법연구 | 2024 | 제30권 제2호 | 189 | ART003116276 | [개인정보자기결정권이 문제되는 사건의 위헌심사에 대한 제언 — 헌재 2022. 11. 24. 선고 2021헌마130 결정을 중심으로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003116276) |
| 세계헌법연구 | 2024 | 제30권 제2호 | 225 | ART003116277 | [헌법적 과도기와 과도기 헌법 — 2019–2023년 칠레의 신헌법 제정 시도와 그 시사점을 중심으로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003116277) |
| 세계헌법연구 | 2024 | 제30권 제2호 | 273 | ART003116280 | [치료거부권의 법적 현실 — 연명의료결정법을 중심으로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003116280) |
| 세계헌법연구 | 2024 | 제30권 제3호 | 87 | ART003163750 | [공화국원리의 공직제도에서의 구체화로서 “국민전체의 봉사자”](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003163750) |
| 세계헌법연구 | 2024 | 제30권 제3호 | 113 | ART003163753 | [국민투표와 선거의 동시 실시로 인한 정족수 문제에 대한 연구](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003163753) |
| 세계헌법연구 | 2024 | 제30권 제3호 | 143 | ART003163757 | [대북전단 살포 금지와 표현의 자유 — 헌재 2023. 9. 26. 2020헌마1724등 결정에 대한 평석을 겸하여 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003163757) |
| 세계헌법연구 | 2024 | 제30권 제3호 | 169 | ART003163760 | [1849년 독일제국 헌법(파울교회 헌법) — 독일 중기 입헌주의 운동을 중심으로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003163760) |
| 헌법학연구 | 2024 | 제30권 제2호 | 1 | ART003100966 | [‘출생 등록될 권리’의 실현을 위한 헌법적 쟁점](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003100966) |
| 헌법학연구 | 2024 | 제30권 제2호 | 37 | ART003100968 | [미래세대와 민주주의 – 미래세대와 민주주의의 실현 및 발전을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003100968) |
| 헌법학연구 | 2024 | 제30권 제2호 | 89 | ART003100971 | [지역소멸의 위기에 따른 민주주의의 약화와 대응 방안](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003100971) |
| 헌법학연구 | 2024 | 제30권 제2호 | 123 | ART003100973 | [먹을 것을 선택할 권리의 제한 사유 – ‘개식용종식법’ 평가를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003100973) |
| 헌법학연구 | 2024 | 제30권 제2호 | 153 | ART003100975 | [대체복무제의 개선방향에 관한 소고](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003100975) |
| 헌법학연구 | 2024 | 제30권 제2호 | 187 | ART003100976 | [혼인과 가족제도의 변화와 헌법 제36조 제1항의 규범적 의미](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003100976) |
| 헌법학연구 | 2024 | 제30권 제2호 | 219 | ART003100977 | [재판업무 지원 AI 도입에 관한 헌법적 고찰](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003100977) |
| 헌법학연구 | 2024 | 제30권 제2호 | 259 | ART003100981 | [한정위헌결정의 기속력에 관한 헌법재판소와 대법원의 견해 대립에 대한 비판적 고찰](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003100981) |
| 헌법학연구 | 2024 | 제30권 제3호 | 1 | ART003128269 | [선거공영제 관련 규정의 형성과 전개 – 선거운동 방법에 관한 일본과 한국에서의 논의를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003128269) |
| 헌법학연구 | 2024 | 제30권 제3호 | 37 | ART003128272 | [사자(死者)의 기본권 주체성](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003128272) |
| 헌법학연구 | 2024 | 제30권 제3호 | 81 | ART003128274 | [오물풍선 이후 대북전단에 관한 헌법적 검토 – 헌재 2023. 9. 26. 2020헌마1724등 결정을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003128274) |
| 헌법학연구 | 2024 | 제30권 제3호 | 119 | ART003128276 | [사상의 자유시장 이론과 플랫폼 거버넌스](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003128276) |
| 헌법학연구 | 2024 | 제30권 제3호 | 157 | ART003128277 | [가칭 ‘온라인 플랫폼 경쟁촉진법안’에 대한 헌법적 검토 – 시장지배적 플랫폼 사업자 사전지정ㆍ입증책임 전환제와 경쟁제한성 추정ㆍ입증책임 전환제를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003128277) |
| 헌법학연구 | 2024 | 제30권 제3호 | 209 | ART003128279 | [통신판매 관련 헌법재판소 결정의 비판적 검토 – 의약품의 약국외 판매 제한과 도수 있는 안경 및 콘택트렌즈의 통신판매 제한을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003128279) |
| 헌법학연구 | 2024 | 제30권 제3호 | 255 | ART003128281 | [청원권의 의미와 한계, 그리고 개선방향에 대한 소고 – 최근 국회에 제기된 대통령 탄핵소추 청원을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003128281) |
| 헌법학연구 | 2024 | 제30권 제3호 | 299 | ART003128282 | [플랫폼 노동자의 근로권에 관한 헌법적 검토](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003128282) |
| 헌법학연구 | 2024 | 제30권 제3호 | 345 | ART003128284 | [국회의 입법권과 권력통제](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003128284) |
| 헌법학연구 | 2024 | 제30권 제4호 | 1 | ART003166701 | [헌법의 기능과 개헌의 과제](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166701) |
| 헌법학연구 | 2024 | 제30권 제4호 | 43 | ART003166702 | [자유민주적 기본질서에 관한 몇 가지 의문](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166702) |
| 헌법학연구 | 2024 | 제30권 제4호 | 87 | ART003166703 | [과학기술의 발전 및 변화에 대응하기 위한 국가ㆍ사회의 연대](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166703) |
| 헌법학연구 | 2024 | 제30권 제4호 | 119 | ART003166704 | [헌법 제7조의 기존해석에 대한 반론 – 공무원의 정치적 표현의 자유의 제한논거로서 “국민전체의 봉사자”에 관한 비판적 고찰 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166704) |
| 헌법학연구 | 2024 | 제30권 제4호 | 167 | ART003166705 | [국가와 국민의 인권 – 제3세대 인권을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166705) |
| 헌법학연구 | 2024 | 제30권 제4호 | 217 | ART003166706 | [독일의 기본권 제3자효(대사인효) 이론과 판례의 전개양상 – 사인과 국가의 삼각관계, 기본권 보호의무 및 보호청구권 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166706) |
| 헌법학연구 | 2024 | 제30권 제4호 | 259 | ART003166707 | [온라인플랫폼 규제 철학 및 방법 비교 연구 – EU 디지털서비스법ㆍEU 시청각미디어서비스지침을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166707) |
| 헌법학연구 | 2024 | 제30권 제4호 | 301 | ART003166708 | [생성형 인공지능 시대에 대응한 정보주체 권리의 실효적 보장 방안 – 「개인정보 보호법」에 대한 검토를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166708) |
| 헌법학연구 | 2024 | 제30권 제4호 | 343 | ART003166709 | [의료 마이데이터에서 기본권 침해의 헌법적 검토](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166709) |
| 헌법학연구 | 2024 | 제30권 제4호 | 381 | ART003166710 | [간접고용 근로자의 단체교섭권에 대한 헌법적 검토](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166710) |
| 헌법학연구 | 2024 | 제30권 제4호 | 441 | ART003166711 | [정치적 양극화와 대의민주주의 기능 회복](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166711) |
| 헌법학연구 | 2024 | 제30권 제4호 | 481 | ART003166712 | [비례성ㆍ대표성의 관점에서 분석한 선거제도 개선의 한계 및 평가](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166712) |
| 헌법학연구 | 2024 | 제30권 제4호 | 515 | ART003166713 | [국회 입법영향분석 제도화의 맥락과 방향](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166713) |
| 헌법학연구 | 2024 | 제30권 제4호 | 559 | ART003166715 | [예산법률주의와 재정준칙의 헌법적 수용에 대한 재정헌법적 고찰](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166715) |
| 헌법학연구 | 2024 | 제30권 제4호 | 597 | ART003166716 | [법률안거부권과 탄핵소추권을 중심으로 본 권력충돌과 헌법상 강경책](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166716) |
| 헌법학연구 | 2024 | 제30권 제4호 | 665 | ART003166718 | [군 사법제도 개혁의 평가와 개선방안](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166718) |
| 헌법학연구 | 2024 | 제30권 제4호 | 721 | ART003166720 | [선관위의 헌법상 지위에 비추어 본 감사원의 직무감찰 대상 여부에 대한 헌법적 검토](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166720) |
| 헌법학연구 | 2024 | 제30권 제4호 | 767 | ART003166202 | [지방자치단체와 주민의 인권 – 부산광역시인권위원회의 활동을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003166202) |
| 헌법학연구 | 2025 | 제31권 제1호 | 1 | ART003192861 | [한국헌법학회 30년](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003192861) |
| 헌법학연구 | 2025 | 제31권 제1호 | 39 | ART003192863 | [12ㆍ3. 계엄, 45년간의 노력과 한계 – 다시 계엄, 위헌ㆍ위법적 계엄 방지를 위해 무엇을 바꾸어야 하는가? –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003192863) |
| 헌법학연구 | 2025 | 제31권 제1호 | 89 | ART003192864 | [5.18광주민주화운동의 성격과 헌정사적 의미 – 헌법전문 수록여부를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003192864) |
| 헌법학연구 | 2025 | 제31권 제1호 | 109 | ART003192865 | [귀화허가 취소의 헌법상 한계와 개선방안](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003192865) |
| 헌법학연구 | 2025 | 제31권 제1호 | 145 | ART003192867 | [｢재외동포기본법｣의 제정 의의와 과제 – 외국국적동포 지원을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003192867) |
| 헌법학연구 | 2025 | 제31권 제1호 | 185 | ART003192868 | [헌법적 심사기준으로서 법률유보원칙](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003192868) |
| 헌법학연구 | 2025 | 제31권 제1호 | 223 | ART003192869 | [헌법적 관점에서 본 고령화와 세대 간 정의 – 우리나라와 독일의 공적 연금 비교를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003192869) |
| 헌법학연구 | 2025 | 제31권 제1호 | 285 | ART003192870 | [인공지능에 의한 자동의사 결정과 알고리즘에 대한 설명요구권 구현에 관한 헌법 연구](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003192870) |
| 헌법학연구 | 2025 | 제31권 제1호 | 325 | ART003192871 | [근로조건의 불평등 해소를 위한 입법적 전환 – 소규모 사업장에 대한 근로기준법 적용배제와 불평등 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003192871) |
| 헌법학연구 | 2025 | 제31권 제1호 | 359 | ART003192872 | [행정입법의 합헌성 기준과 행정입법에 대한 통제](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003192872) |
| 헌법학연구 | 2025 | 제31권 제1호 | 399 | ART003192873 | [헌법 제111조 제3항과 헌법상 “임명”ㆍ“선출”ㆍ“지명”의 규범적 의미 – 대통령의 헌법재판관 임명부작위의 위헌성과 해결 방안에 관한 연구 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003192873) |
| 헌법학연구 | 2025 | 제31권 제2호 | 1 | ART003225476 | [권력구조 개헌론 – 87년 헌법의 한계 극복을 위한 헌법개정의 방향 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003225476) |
| 헌법학연구 | 2025 | 제31권 제2호 | 35 | ART003225480 | [국정감사ㆍ조사에서 증인 소환 및 조사의 문제점](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003225480) |
| 헌법학연구 | 2025 | 제31권 제2호 | 63 | ART003225481 | [대통령제에서 여소야대의 구조적 갈등과 헌정체제 개혁 방안](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003225481) |
| 헌법학연구 | 2025 | 제31권 제2호 | 119 | ART003225485 | [대통령의 형사상 특권의 적용범위에 관한 검토 – 헌법개정의 관점에서 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003225485) |
| 헌법학연구 | 2025 | 제31권 제2호 | 145 | ART003225489 | [헌법상 “정치적 중립성”의 의미ㆍ심사기준ㆍ구체적 적용에 관한 연구 – 12ㆍ3 계엄을 비판한 공무원의 표현행위를 글감으로 삼아서 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003225489) |
| 헌법학연구 | 2025 | 제31권 제2호 | 187 | ART003225490 | [언론ㆍ출판의 허가 및 검열금지의 개시통제로서의 진정한 의미와 현행 ｢방송법｣의 위헌성 – 헌재 2001. 5. 31. 2000헌바43, 52(병합) 결정의 평석 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003225490) |
| 헌법학연구 | 2025 | 제31권 제2호 | 229 | ART003225493 | [무면허 의료행위에 관한 헌법적 쟁점 – 이른바 대체의학 사건의 헌법재판소 결정을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003225493) |
| 헌법학연구 | 2025 | 제31권 제2호 | 263 | ART003225494 | [우리나라의 인공지능 기본법 제정에 따른 법적 과제](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003225494) |
| 헌법학연구 | 2025 | 제31권 제2호 | 307 | ART003225496 | [휴머노이드 로봇에 관한 헌법적 고찰 – 헌법적 쟁점 및 규율ㆍ지원 체계에 관한 시론(試論) –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003225496) |
| 헌법학연구 | 2025 | 제31권 제2호 | 345 | ART003225499 | [AI 디지털교과서 도입의 법정책은 헌법상 교육을 받을 권리에 부합하는가? – 신민영화 교육정책과 기술결정론이 헌법적 가치에 미치는 부정적 영향에 관하여 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003225499) |
| 헌법학연구 | 2025 | 제31권 제2호 | 391 | ART003225500 | [[번역] 제국헌법에 있어서 비스마르크의 유산](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003225500) |
| 헌법학연구 | 2025 | 제31권 제3호 | 1 | ART003254449 | [민주공화적 권력구조로의 개헌방안 – 다단계 협치론을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254449) |
| 헌법학연구 | 2025 | 제31권 제3호 | 45 | ART003254450 | [법제처 법령해석제도의 헌법상 의의와 한계](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254450) |
| 헌법학연구 | 2025 | 제31권 제3호 | 73 | ART003254451 | [국민주권 의미에서 소버린 AI의 실현 방향](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254451) |
| 헌법학연구 | 2025 | 제31권 제3호 | 105 | ART003253869 | [국회의원 선거구획정위원회에 관한 헌법적 연구](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003253869) |
| 헌법학연구 | 2025 | 제31권 제3호 | 137 | ART003254453 | [공직선거법상 비례대표 국회의원 후보자의 공개장소에서의 연설ㆍ대담 금지규정에 관한 헌법적 검토](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254453) |
| 헌법학연구 | 2025 | 제31권 제3호 | 181 | ART003254454 | [국회의원의 세대 간 불균형에 관한 헌법적 고찰](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254454) |
| 헌법학연구 | 2025 | 제31권 제3호 | 209 | ART003254462 | [디지털사회전환(DX)과 미래농업을 위한 헌법적 과제](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254462) |
| 헌법학연구 | 2025 | 제31권 제3호 | 249 | ART003254465 | [국가인권위원회의 독립성 보장에 관한 헌법적 고찰](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254465) |
| 헌법학연구 | 2025 | 제31권 제3호 | 277 | ART003254466 | [남성 병역의무 부담에 관한 헌법재판소의 평등심사 연구 – 갈등극복과 사회통합을 위한 합리적 이유논증의 필요성 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254466) |
| 헌법학연구 | 2025 | 제31권 제3호 | 331 | ART003254471 | [연령차별의 합리성에 대한 재고 – 정년제도를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254471) |
| 헌법학연구 | 2025 | 제31권 제3호 | 355 | ART003254475 | [알고리즘 시대 공론장의 위기와 표현의 자유](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254475) |
| 헌법학연구 | 2025 | 제31권 제3호 | 393 | ART003254477 | [SNS상의 표현의 자유의 한계 – 미국 수정헌법 제1조의 해석과 미국 연방대법원의 진정한 위협(true threats)의 적용 범위를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254477) |
| 헌법학연구 | 2025 | 제31권 제3호 | 431 | ART003254485 | [｢교원의 학생생활지도에 관한 고시｣에 관한 헌법적 검토](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254485) |
| 헌법학연구 | 2025 | 제31권 제3호 | 479 | ART003254486 | [아동학대 예방 및 처벌 규정의 헌법적 소고 – 아동복지법과 아동학대특례법의 주요 헌법적 분쟁사례를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254486) |
| 헌법학연구 | 2025 | 제31권 제3호 | 507 | ART003254488 | [신 일리학파(Neo-Elyian)의 비교정치과정 이론과 약한 사법심사](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003254488) |
| 헌법학연구 | 2025 | 제31권 제4호 | 1 | ART003296790 | [국가유산 보호와 헌법개정](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003296790) |
| 헌법학연구 | 2025 | 제31권 제4호 | 27 | ART003296791 | [국가유산 보호에 관한 비교헌법적 고찰 – 국가유산 및 국가유산 보호 책무 관련 규정을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003296791) |
| 헌법학연구 | 2025 | 제31권 제4호 | 67 | ART003296794 | [정당에 지급되는 보조금에 관한 비판적 일고찰](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003296794) |
| 헌법학연구 | 2025 | 제31권 제4호 | 97 | ART003296795 | [지역의사제 법률안에 대한 헌법적 고찰](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003296795) |
| 헌법학연구 | 2025 | 제31권 제4호 | 137 | ART003296796 | [헌법적 대화로서 상호 수정적 절충 – 헌법재판소와 의회 간의 더 대화적인 관계를 위한 모색 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003296796) |
| 헌법학연구 | 2025 | 제31권 제4호 | 185 | ART003296798 | [올바른 이성으로서의 법과 헌법재판의 개선방향 – 쿠크의 법 관념에 대한 키케로의 영향을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003296798) |
| 헌법학연구 | 2022 | 제28권 제2호 | 299 | ART002860628 | [권한쟁의심판과 당사자에 관한 小考 – 지방자치단체의 기관에 대한 당사자능력의 인정 여부를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002860628) |
| 헌법학연구 | 2022 | 제28권 제2호 | 347 | ART002860630 | [인공지능과 헌법 – 인공지능의 위험에 대한 헌법적 권리 차원의 대응 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002860630) |
| 헌법학연구 | 2022 | 제28권 제2호 | 385 | ART002860631 | [온실가스감축 인지 예산제도에 대한 공법적 소고](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002860631) |
| 헌법학연구 | 2022 | 제28권 제2호 | 441 | ART002860633 | [미국 수정헌법 제2조의 무기소지권과 총기규제](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002860633) |
| 헌법학연구 | 2022 | 제28권 제2호 | 469 | ART002860634 | [프랑스의 정치자금기부법제 – 법인･단체의 정치자금 기부금지를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002860634) |
| 헌법학연구 | 2022 | 제28권 제1호 | 1 | ART002829286 | [뉴 노멀 시대와 새로운 인권 – ‘새로운 취약계층의 생존과 안전을 위한 권리’를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002829286) |
| 헌법학연구 | 2022 | 제28권 제1호 | 279 | ART002829295 | [정보주체의 동의 없는 개인정보 활용의 위법성 판단 방법 – 기본권 충돌의 관점에서 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002829295) |
| 헌법학연구 | 2022 | 제28권 제1호 | 391 | ART002829299 | [헌법상 재판청구권의 한계에 관한 연구 – 헌법개정과 법적구제를 받을 권리를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002829299) |
| 헌법학연구 | 2022 | 제28권 제1호 | 489 | ART002829306 | [헌법상 근로의 의무에 관한 연구 – 업무개시명령 제도를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002829306) |
| 헌법학연구 | 2022 | 제28권 제2호 | 1 | ART002860618 | [정치적･사회적 갈등의 통합을 위한 권력구조 및 선거제도 개선방안 – 제20대 대통령선거를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002860618) |
| 헌법학연구 | 2022 | 제28권 제2호 | 57 | ART002860619 | [선거의 공정성과 언론의 역할 – 선거보도 심의제를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002860619) |
| 헌법학연구 | 2022 | 제28권 제2호 | 89 | ART002860621 | [자유권에 대한 제한과 정당화 방식의 재구성](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002860621) |
| 헌법학연구 | 2022 | 제28권 제2호 | 139 | ART002860622 | [헌법 제10조 인간의 존엄과 가치의 성격에 대한 고찰 – 헌법재판소의 관련 결정에 대한 검토를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002860622) |
| 헌법학연구 | 2022 | 제28권 제2호 | 183 | ART002860625 | [인간의 존엄한 삶과 죽음에 관한 헌법적 검토 – 고독사 예방 및 관리에 관한 법률을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002860625) |
| 헌법학연구 | 2022 | 제28권 제2호 | 219 | ART002860626 | [지방선거에서의 정당공천제도 – 비판적 검토와 대안을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002860626) |
| 헌법학연구 | 2022 | 제28권 제2호 | 265 | ART002860627 | [사전선거운동 제한은 위헌인가? – 헌재 2022. 02. 24. 2018헌바146 결정에 대한 평석 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002860627) |
| 헌법학연구 | 2022 | 제28권 제3호 | 1 | ART002886686 | [5･18의 헌정사적･헌법적 가치와 헌법전문](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002886686) |
| 헌법학연구 | 2022 | 제28권 제3호 | 29 | ART002886687 | [헌법 전제로서의 자유의 문화 – 인간상을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002886687) |
| 헌법학연구 | 2022 | 제28권 제3호 | 61 | ART002886689 | [대통령 선거 직후 국민통합의 기준과 방법 – 법치주의에 기반한 TFT(Tit-for-Tat) 전략을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002886689) |
| 헌법학연구 | 2022 | 제28권 제3호 | 97 | ART002886691 | [헌법재판소의 국제인권규범 활용에 대한 검토](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002886691) |
| 헌법학연구 | 2022 | 제28권 제3호 | 145 | ART002886692 | [헌법 제12조 제1항 후문 후단과 같은 조 제3항 본문의 ‘적법한 절차’의 의미](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002886692) |
| 헌법학연구 | 2022 | 제28권 제3호 | 191 | ART002886693 | [헌법합치적 소년사법제도에 대한 구상](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002886693) |
| 헌법학연구 | 2022 | 제28권 제3호 | 237 | ART002886695 | [‘양심에 따른 거부’의 쟁점 – 양심의 주관성과 진정성 문제를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002886695) |
| 헌법학연구 | 2022 | 제28권 제3호 | 271 | ART002886697 | [감염병과 집회의 자유 – 집회에 관한 감염병예방법의 개정 논의를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002886697) |
| 헌법학연구 | 2022 | 제28권 제3호 | 313 | ART002886698 | [헌법 제31조 제1항의 교육 영역에서 평등의 의미](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002886698) |
| 헌법학연구 | 2022 | 제28권 제3호 | 345 | ART002887091 | [사회보험과 사회적 취약계층에 관한 헌법적 고찰 – 추상적 기회의 보장 및 구체적 보장의 가능성과 한계를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002887091) |
| 헌법학연구 | 2022 | 제28권 제4호 | 1 | ART002924674 | [현대사회의 변화와 헌법학의 전개와 과제](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924674) |
| 헌법학연구 | 2022 | 제28권 제4호 | 39 | ART002924675 | [선거소송에 관한 헌법적 고찰 – 담당 기관의 조정을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924675) |
| 헌법학연구 | 2022 | 제28권 제4호 | 73 | ART002924676 | [공직선거법상 허위사실공표죄와 표현의 자유](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924676) |
| 헌법학연구 | 2022 | 제28권 제4호 | 117 | ART002924677 | [제4차 산업혁명시대 사회･경제구조의 변화와 소득 불평등 완화 방안](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924677) |
| 헌법학연구 | 2022 | 제28권 제4호 | 145 | ART002924678 | [소외집단의 문화접근권 및 문화향유권의 보호](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924678) |
| 헌법학연구 | 2022 | 제28권 제4호 | 179 | ART002924679 | [사회통합의 관점에서 다문화가족지원법에 대한 입법평가](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924679) |
| 헌법학연구 | 2022 | 제28권 제4호 | 211 | ART002924680 | [개별기본권으로서 자기결정권의 개념과 보호영역에 대한 고찰 – 헌법재판소의 관련 결정에 대한 검토를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924680) |
| 헌법학연구 | 2022 | 제28권 제4호 | 263 | ART002924681 | [현행법상 혐오표현에 대한 사법적 대응](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924681) |
| 헌법학연구 | 2022 | 제28권 제4호 | 307 | ART002924682 | [디지털과 바이오 융합기술에서 새로운 인권의 형성](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924682) |
| 헌법학연구 | 2022 | 제28권 제4호 | 367 | ART002924684 | [인터넷상의 악성댓글과 관련한 대응방안에 대한 고찰 – 일본의 ｢서비스 제공자 책임제한법｣을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924684) |
| 헌법학연구 | 2022 | 제28권 제4호 | 401 | ART002924685 | [메타버스 시대와 온라인 플랫폼 자율규제](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924685) |
| 헌법학연구 | 2022 | 제28권 제4호 | 431 | ART002924686 | [현행 ｢집회 및 시위에 관한 법률｣상의 옥외집회 금지장소에 대한 헌법적 고찰 – 대통령 관저와 대통령 집무실의 해석을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924686) |
| 헌법학연구 | 2022 | 제28권 제4호 | 465 | ART002924687 | [적법한 집회･시위에 대한 경찰권 행사에 관한 연구 – 미국의 사례와 이론을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924687) |
| 헌법학연구 | 2022 | 제28권 제4호 | 535 | ART002924690 | [안면인식기술의 발전에 따른 개인정보자기결정권 보호에 관한 고찰](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924690) |
| 헌법학연구 | 2022 | 제28권 제4호 | 583 | ART002924691 | [대학의 자치와 대학교 총장 선출방식에 대한 헌법적 고찰 – 미국 주립대학교 거버넌스와 총장 선출 방식 및 절차를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924691) |
| 헌법학연구 | 2022 | 제28권 제4호 | 615 | ART002924692 | [대통령의 정치적 중립의무](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924692) |
| 헌법학연구 | 2022 | 제28권 제4호 | 657 | ART002924693 | [사법개혁과 개헌 방향에 대한 헌법적 관견](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924693) |
| 헌법학연구 | 2022 | 제28권 제4호 | 689 | ART002924695 | [법원의 인권합치적 법해석에 관하여 – 대법원 2022. 4. 21. 선고 2019도3047 전원합의체 판결을 소재로 삼아 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924695) |
| 헌법학연구 | 2022 | 제28권 제4호 | 737 | ART002924696 | [독일 연방헌법재판소의 사건부담 경감을 위한 1997년 Benda 위원회 개혁안에 관한 소논문](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924696) |
| 헌법학연구 | 2022 | 제28권 제4호 | 775 | ART002924698 | [기초지방자치단체가 광역지방자치단체의 위법한 처분의 취소를 구하는 권한쟁의심판청구의 적법성 – 권한쟁의심판과 행정소송법상 항고소송과의 관할 경합의 문제를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924698) |
| 헌법학연구 | 2022 | 제28권 제4호 | 815 | ART002924699 | [법관에 대한 탄핵심판 – 헌재 2021. 10. 28. 2021헌나1 결정에 관한 비판적 검토를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002924699) |
| 세계헌법연구 | 2024 | 제30권 제3호 | 1 | ART003163743 | [제21대 국회의 입법과 제22대 국회의 비전](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003163743) |
| 세계헌법연구 | 2024 | 제30권 제3호 | 25 | ART003163747 | [칼 슈미트의 『헌법론』에 나타나는 국가개념에 대한 비판적 검토](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003163747) |
| 세계헌법연구 | 2024 | 제30권 제3호 | 55 | ART003163749 | [‘1946년 프랑스 제4공화국 헌법 전문’의 현대적 의미 — ‘현대에 특히 필요한 정치적, 경제적 및 사회적 원칙’을 중심으로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003163749) |
| 세계헌법연구 | 2026 | 제32권 제1호 | 1 | ART003336296 | [헌법상 장애인 접근권의 발전과 과제 — 무인정보단말기 관련 규제를 중심으로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003336296) |
| 세계헌법연구 | 2026 | 제32권 제1호 | 33 | ART003336360 | [재판소원 남용 통제 방안 — 사전 선별과 사후 책임귀속의 이원구조 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003336360) |
| 세계헌법연구 | 2026 | 제32권 제1호 | 59 | ART003336361 | [제헌헌법에 반영된 주권과 기본권 그리고 민주주의](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003336361) |
| 세계헌법연구 | 2026 | 제32권 제1호 | 83 | ART003336363 | [한국과 일본의 비교헌법학 연구의 전개와 의의](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003336363) |
| 세계헌법연구 | 2026 | 제32권 제2호 | 1 | ART003380486 | [법익균형성 심사의 구조와 필수 고려사항 — 국회의원의 연임제한을 구체적 사례로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003380486) |
| 세계헌법연구 | 2026 | 제32권 제2호 | 33 | ART003380488 | [기후와 헌법상 권리](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003380488) |
| 세계헌법연구 | 2026 | 제32권 제2호 | 69 | ART003380490 | [공익신고자 보호법상 공익침해행위 범위 확대의 헌법적 쟁점과 입법 방향](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003380490) |
| 세계헌법연구 | 2026 | 제32권 제2호 | 99 | ART003380491 | [선거일 선거운동 금지규정의 위헌성에 관한 검토 — 헌재 2021. 12. 23. 2018헌바152 결정에 대한 평석을 중심으로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003380491) |
| 세계헌법연구 | 2026 | 제32권 제2호 | 133 | ART003380495 | [대통령 권한대행에 대한 탄핵심판에 관한 연구 — 헌재 2025. 3. 24. 2024헌나9 결정에 대한 평석 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003380495) |
| 세계헌법연구 | 2026 | 제32권 제2호 | 171 | ART003380497 | [탈진실 시대의 헌법재판 — 진실 발견의 촉진자로서 헌법재판소 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003380497) |
| 세계헌법연구 | 2026 | 제32권 제2호 | 203 | ART003380499 | [기본권 보장의무에 기초한 헌법합치적 조약 해석 — 한일청구권협정 관련 헌법재판소와 대법원 유권해석을 중심으로 —](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003380499) |
| 세계헌법연구 | 2026 | 제32권 제2호 | 245 | ART003380500 | [미국 헌법상 평등권 수정안의 의미와 필요성](https://kaiacl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003380500) |
| 미국헌법연구 | 2026 | 제37권 제1호 | 1 | ART003334472 | [가족법의 글로벌 스탠다드를 위한 헌법적 검토](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003334472) |
| 미국헌법연구 | 2026 | 제37권 제1호 | 53 | ART003334474 | [개인정보보호법상 집단분쟁조정제도에 관한 비교법적 검토](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003334474) |
| 미국헌법연구 | 2026 | 제37권 제1호 | 83 | ART003334476 | [자연법에 관한 인식 변화 과정 ― 비토리아, 수아레스, 그로티우스 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003334476) |
| 미국헌법연구 | 2026 | 제37권 제1호 | 119 | ART003334478 | [｢사이버안보 업무규정｣의 법치주의적 한계와 행정법적 쟁점](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003334478) |
| 미국헌법연구 | 2026 | 제37권 제1호 | 153 | ART003334479 | [미국 연방대법원의 절차적 적법절차원칙 판단기준에 대한 검토 ― Mathews v. Eldridge 판결을 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003334479) |
| 미국헌법연구 | 2026 | 제37권 제2호 | 1 | ART003379527 | [미국 인공지능(AI) 데이터센터 대통령 행정명령의 검토](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003379527) |
| 미국헌법연구 | 2026 | 제37권 제2호 | 35 | ART003379529 | [트럼프 행정부의 전쟁권 행사의 헌법적 정당성 연구](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003379529) |
| 미국헌법연구 | 2026 | 제37권 제2호 | 79 | ART003379530 | [좋은 죽음이란 무엇인가 ― 재택사에 관한 권리 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003379530) |
| 미국헌법연구 | 2026 | 제37권 제2호 | 113 | ART003379532 | [교수의 자유의 헌법적 의미와 보장방향에 관한 고찰](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003379532) |
| 미국헌법연구 | 2026 | 제37권 제2호 | 143 | ART003379533 | [기술 발전에 따른 민주주의의 위기와 대응 방안 ― 헌법 정책적ㆍ비교법적 접근을 중심으로 ―](https://acla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003379533) |
| 국가법연구 | 2024 | 제20집 제1호 | 1 | ART003054550 | [인구소멸 위기에 대응하기 위한 헌법적 소고 - 가족공동체의 다양성과 아동의 기본권을 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068716041&artlNum=16285895&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2024 | 제20집 제1호 | 35 | ART003054554 | [인공지능의 쟁점과 규범적 대응](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068716058&artlNum=16285896&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2024 | 제20집 제1호 | 73 | ART003054555 | [인공지능에 의한 자동화된 행정결정과 적법절차](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068716065&artlNum=16285897&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2024 | 제20집 제1호 | 105 | ART003054558 | [공무원의 정치적 기본권 보장을 위한 실효적 제도화 방안 고찰 - 일본, 영국, 대만의 사례를 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068716072&artlNum=16285898&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2024 | 제20집 제1호 | 135 | ART003054560 | [합의제 행정기관의 의사결정에 대한 기관구성원 개인의 법적 책임](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068716089&artlNum=16285899&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2024 | 제20집 제1호 | 163 | ART003054576 | [풍력발전 터빈의 폐블레이드 재활용에 관한 자원순환법상 입법정책적 연구 - 폐블레이드 도입의 편익과 리스크 등 필요성에 관한 외국상황의 검토를 포함하여 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068716096&artlNum=16285900&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2025 | 제21집 제1호 | 1 | ART003178450 | [디지털 심화기의 기본권 보호를 위한 입법론 - 보건의료영역을 중심으로-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070532428&artlNum=16463514&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2025 | 제21집 제1호 | 27 | ART003178460 | [국가긴급권으로서 12·3 비상계엄의 위헌성과 위법성 검토](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070532435&artlNum=16463515&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2025 | 제21집 제1호 | 51 | ART003178473 | [건전한 지방재정 육성을 위한 법적 해결방안](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070532442&artlNum=16463516&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2025 | 제21집 제1호 | 87 | ART003178506 | [AI기반 의료산업의 규제 동향과 법적 과제](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070532459&artlNum=16463517&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2025 | 제21집 제1호 | 121 | ART003178517 | [해양레저스포츠 규제에 관한 소고 - 허가·등록 및 해양관리계획 등 행정법적 문제를 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070532466&artlNum=16463518&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2025 | 제21집 제1호 | 155 | ART003178530 | [집행정지 요건의 해석에 대한 고찰 - 법경제학적 분석을 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070532473&artlNum=16463519&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2025 | 제21집 제1호 | 177 | ART003178559 | [미국 헌법상 형사배심재판의 의미와 그 변화 - 한국의 국민참여재판과 관련하여 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070532480&artlNum=16463520&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2025 | 제21집 제1호 | 205 | ART003178568 | [여성의 정치적 대표성 제고를 위한 유럽연합과 그 회원국의 법제 연구](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070532497&artlNum=16463521&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 1 | ART003312341 | [정보왜곡과 편향적 보도의 개선을 위한 미디어의 역할* -정치적 다원주의와 헌법적 한계-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071922886&artlNum=16601122&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 33 | ART003312347 | [이태원 참사에 대한 공법적 책임-손해전보를 중심으로*](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071922893&artlNum=16601123&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 59 | ART003312349 | [항공사고 조사에 관한 공법적 고찰* -사실관계 규명을 통한 참사의 예방과 안전 확보를 중심으로-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071922907&artlNum=16601124&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 103 | ART003312352 | [기본권으로서 자기결정권의 헌법적 근거와 현대적 전개](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071922914&artlNum=16601125&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 131 | ART003312370 | [민주주의 실현, 참정권 보장의 토대로서 민주시민교육의 필요성과 제도화 방안에 대한 검토*](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071922938&artlNum=16601127&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 167 | ART003312373 | [시민불복종의 정당화에 관한 비교법적 고찰* -긴급피난과 저항권을 중심으로-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071922945&artlNum=16601128&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 199 | ART003312374 | [차별금지법과 표현·종교의 자유의 접점 - 미국 마스터피스 케이크 사건의 법리적 분석과 적용 가능성 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071922952&artlNum=16601129&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 225 | ART003312395 | [팬데믹 이후 종교적 집회의 자유 재구성 - 미국 연방대법원 판례를 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071922969&artlNum=16601130&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 255 | ART003312396 | [프리츠 베르너(Fritz Werner)의 “구체화된 헌법으로서 행정법”* - 그 내용과 현대적 함의 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071922976&artlNum=16601131&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 283 | ART003312397 | [AI 기반 환경영향평가의 도입에 따른 알고리즘적 투명성 확보와 행정절차법적 통제 방안](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071922990&artlNum=16601133&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 313 | ART003312398 | [포괄적 차별금지법(안)에 대한 입법평가와 전망*](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071923001&artlNum=16601134&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 361 | ART003312399 | [지방의회법 제정을 위한 입법동향 및 쟁점 고찰](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071923018&artlNum=16601135&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 389 | ART003312400 | [판결의 기속력의 한계 -지방의회 일사부재의의 원칙을 중심으로-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071923025&artlNum=16601136&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 415 | ART003312401 | [청렴교육지원법안의 실행 가능성에 관한 실증적 연구 -전문가 델파이 조사와 FGI 분석을 중심으로-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071923032&artlNum=16601137&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 447 | ART003312402 | [국가 탄소중립 의무의 이행구조와 지방자치단체의 지위에 대한 법적 연구 -탄소중립기본법상 계획·조례·재정책임의 연계를 중심으로-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071923049&artlNum=16601138&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제1호 | 479 | ART003312403 | [국민의 소송참여 확대와 남소(濫訴, frivolous lawsuit) 방지를 위한 공법적 통제방안 연구* - 미국의 이른바 ‘국민소송’에 관한 남소방지제도 논의를 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071923063&artlNum=16601140&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제2호 | 1 | ART003343207 | [지방소멸위험에 대응한 광역통합과 국가법학* -발전행정모델의 재등장과 민주적 발전행정모델로의 진화-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072064989&artlNum=16617058&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제2호 | 35 | ART003343208 | [전남광주통합특별법에 관한 법적 쟁점과 과제 – 인구감소와 지방소멸 방지를 중심으로](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072064996&artlNum=16617059&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제2호 | 67 | ART003343209 | [지방소멸시대에 있어서 사회보장제도의 한계와 개선 방향 - 사회기반시설 공급을 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072065007&artlNum=16617060&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제2호 | 93 | ART003343210 | [기후변화 적응법 제정 필요성과 입법 방향 - 독일 연방기후적응법과의 비교를 중심으로](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072065014&artlNum=16617061&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제2호 | 131 | ART003343211 | [이산화탄소저장활용법 총칙규정의 규범적 성격과 입법론적 과제](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072065021&artlNum=16617062&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제2호 | 163 | ART003343212 | [초·중등교육법상 영상정보처리기기 설치 의무화 입법에 대한 헌법적 고찰](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072065038&artlNum=16617063&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제2호 | 203 | ART003343214 | [부동산경매와 대출규제에 대한 공법적 평가 – 재산권 보장의 관점에서](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072065045&artlNum=16617064&mmbrId=external&termlDvsnCode=P) |
| 국가법연구 | 2026 | 제22집 제2호 | 235 | ART003343215 | [공법상 계약의 이행에 관한 제3자의 소송 유형과 법원의 심리 - 프랑스 행정판례의 변천을 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072065052&artlNum=16617065&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 1 | ART003071182 | [‘행정소송규칙’에 관한 현황 및 법적 과제](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074580&artlNum=16317726&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 33 | ART003071183 | [독일의 재량행위에서 완전자동화, 인공지능(AI) 논의](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074597&artlNum=16317727&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 59 | ART003071185 | [행정절차법상 ‘위반사실 등의 공표’에 관한 소고 ― 당사자 보호를 중심으로 ―](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074601&artlNum=16317728&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 87 | ART003071186 | [대행 관련 법제도 분석 및 개선방안](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074618&artlNum=16317729&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 113 | ART003071187 | [러시아연방의 공무원 제도](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074625&artlNum=16317730&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 169 | ART003071188 | [세대간 단절에 대응한 장기재정계획 법제화 연구](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074632&artlNum=16317731&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 227 | ART003071190 | [행정계획 법제의 현황에 따른 입법모델의 모색](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074649&artlNum=16317732&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 263 | ART003071192 | [대한민국 행정의 기능부전과 국가의 책임](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074656&artlNum=16317733&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 297 | ART003071195 | [토론문 『대한민국 행정의 기능부전과 국가의 책임』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074663&artlNum=16317734&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 301 | ART003071197 | [절차적 하자의 독자적 위법성에 관한 재검토](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074670&artlNum=16317735&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 343 | ART003071198 | [토론문 『절차적 하자의 독자적 위법성에 관한 재검토』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074687&artlNum=16317736&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 349 | ART003071199 | [공정거래사건 집행 관련 쟁점과 개선방안](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074694&artlNum=16317737&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 403 | ART003071201 | [토론문 『공정거래사건 집행 관련 쟁점과 개선방안』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074708&artlNum=16317738&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 413 | ART003071202 | [토론문 『공정거래사건 집행 관련 쟁점과 개선방안』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074715&artlNum=16317739&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 425 | ART003071204 | [적극행정의 일환으로서 이해관계자의 사전컨설팅 신청에 대한 법적 고찰](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074722&artlNum=16317740&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 483 | ART003071207 | [재정건전성의 법적 함의와 규율](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074746&artlNum=16317742&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 515 | ART003071209 | [중앙노동위원회의 재심판정에 대한 취소소송의 가구제](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074753&artlNum=16317743&mmbrId=external&termlDvsnCode=P) |
| 행정법학 | 2024 | 제26호 | 549 | ART003071210 | [［서평］ Craig/Hofmann/Schneider/Ziller(ed.), ReNEUAL Model Rules on EU Administrative Procedure (Oxford University Press, 2017)](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069074760&artlNum=16317744&mmbrId=external&termlDvsnCode=P) |
| 법학연구(한국법학회) | 2026 | 제26권 제3호 | 265 | ART003389534 | [수사목적의 데이터 자동 분석시스템 개발의 허용성과 위험성 -독일 연방헌법재판소의 소위 팔란티어 사건 판결의 시사점을 중심으로-](https://koreanlaw.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003389534) |
| 기업법연구 | 2025 | 제39권 제2호 | 147 | ART003223118 | [벤처기업의 주주 간 계약에 관한 연구](https://kbla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003223118) |
| 민사소송 | 2024 | 제28권 제1호 | 1 | ART003059482 | [확인소송원형관의 현대적 변용](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068923546&artlNum=16302642&mmbrId=external&termlDvsnCode=P) |
| 민사소송 | 2024 | 제28권 제1호 | 63 | ART003059483 | [쟁점정리를 위한 변론준비기일의 운영과 현행 민사소송법 규정의 문제점](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068923553&artlNum=16302643&mmbrId=external&termlDvsnCode=P) |
| 민사소송 | 2024 | 제28권 제1호 | 125 | ART003059485 | [전자소송의 일반화와 증거법의 미래](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068923560&artlNum=16302644&mmbrId=external&termlDvsnCode=P) |
| 민사소송 | 2024 | 제28권 제1호 | 165 | ART003059484 | [미국 연방 법제상 디스커버리 의무 위반에 대한 변호사 제재에 관한 연구](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068923577&artlNum=16302645&mmbrId=external&termlDvsnCode=P) |
| 민사소송 | 2024 | 제28권 제1호 | 223 | ART003059486 | [소의 교환적 변경과 자백의 효력 - 대법원 1997. 4. 22. 선고 95다10204 판결을 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068923584&artlNum=16302646&mmbrId=external&termlDvsnCode=P) |
| 민사소송 | 2024 | 제28권 제1호 | 261 | ART003059487 | [중재판정의 기판력의 범위 - 국제중재규칙 개정논의를 계기로 한 비교법적 검토 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068923591&artlNum=16302647&mmbrId=external&termlDvsnCode=P) |
| 법과사회 | 2026 | 제82호 | 83 | ART003360771 | [교사교육으로서 헌법교육의 필요성과 방향 : 초등교원 양성 과정을 중심으로](https://klsa.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003360771) |
| 부동산경영 | 2025 | 제31호 | 323 | ART003213534 | [중소형 빌딩의 특성이 토지가치에 미치는 영향 분석 - 서울시 강남구 사례를 중심으로 -](https://krebs.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003213534) |
| 사회보장법연구 | 2023 | 제12권 제2호 | 199 | ART003040672 | [예방접종 피해보상 인과관계 범위에 대한 법리적 검토 - 판례의 인과관계 추단 법리를 중심으로 -](https://sssl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003040672) |
| 서강법률논총 | 2026 | 제15권 제1호 | 49 | ART003302334 | [온라인 플랫폼의 알고리즘 조작에 대한위계에 의한 고객유인 적용 검토 – 쿠팡의 알고리즘 조작 사건을 중심으로 –](https://scc.sogang.ac.kr/Download?fileName=02.+%EA%B9%80%EC%86%8C%EC%A0%95_%EC%B5%9C%EC%A2%85.pdf&gubun=board&pathStr=NTQjIzUwIyM1MiMjMTI0IyMxMDQjIzExNiMjOTcjIzgwIyMxMDEjIzEwOCMjMTA1IyMxMDIjIzM1IyMzMyMjMzUjIzQ5IyMxMjQjIzEyMCMjMTAxIyMxMDAjIzExMCMjMTA1IyMzNSMjMzMjIzM1IyM1NiMjNTAjIzQ5IyM1MCMjNTEjIzU3IyMxMjQjIzEwMCMjMTA1IyMxMDcjIzExMg%3D%3D) |
| 서강법률논총 | 2026 | 제15권 제1호 | 85 | ART003302336 | [조례 위임의 다층적 제약 구조 : 특별자치도 입법 분석을 위한 이론적 틀](https://scc.sogang.ac.kr/Download?fileName=03.+%EA%B9%80%EC%9C%A0%EB%82%98_%EC%B5%9C%EC%A2%85.pdf&gubun=board&pathStr=NTQjIzUwIyM1MiMjMTI0IyMxMDQjIzExNiMjOTcjIzgwIyMxMDEjIzEwOCMjMTA1IyMxMDIjIzM1IyMzMyMjMzUjIzQ5IyMxMjQjIzEyMCMjMTAxIyMxMDAjIzExMCMjMTA1IyMzNSMjMzMjIzM1IyM1NyMjNTAjIzQ5IyM1MCMjNTEjIzU3IyMxMjQjIzEwMCMjMTA1IyMxMDcjIzExMg%3D%3D) |
| 서강법률논총 | 2026 | 제15권 제1호 | 135 | ART003302337 | [일본 공정M&A지침(2019) 운용 현황과이사 행위규범·충실의무 가이드라인에 대한 시사점](https://scc.sogang.ac.kr/Download?fileName=04.+%EA%B9%80%EC%A7%80%EC%95%88_%EC%B5%9C%EC%A2%85.pdf&gubun=board&pathStr=NTQjIzUwIyM1MiMjMTI0IyMxMDQjIzExNiMjOTcjIzgwIyMxMDEjIzEwOCMjMTA1IyMxMDIjIzM1IyMzMyMjMzUjIzQ5IyMxMjQjIzEyMCMjMTAxIyMxMDAjIzExMCMjMTA1IyMzNSMjMzMjIzM1IyM0OCMjNTEjIzQ5IyM1MCMjNTEjIzU3IyMxMjQjIzEwMCMjMTA1IyMxMDcjIzExMg%3D%3D) |
| 서강법률논총 | 2026 | 제15권 제1호 | 191 | ART003302339 | [인공지능(AI) 양형과 법관의 양심](https://scc.sogang.ac.kr/Download?fileName=05.+%EC%9D%B4%EB%B2%94%EC%A4%80_%EC%B5%9C%EC%A2%85.pdf&gubun=board&pathStr=NTQjIzUwIyM1MiMjMTI0IyMxMDQjIzExNiMjOTcjIzgwIyMxMDEjIzEwOCMjMTA1IyMxMDIjIzM1IyMzMyMjMzUjIzQ5IyMxMjQjIzEyMCMjMTAxIyMxMDAjIzExMCMjMTA1IyMzNSMjMzMjIzM1IyM0OSMjNTEjIzQ5IyM1MCMjNTEjIzU3IyMxMjQjIzEwMCMjMTA1IyMxMDcjIzExMg%3D%3D) |
| 서강법률논총 | 2026 | 제15권 제1호 | 223 | ART003302340 | [상호금융기관 지배구조 개선방안](https://scc.sogang.ac.kr/Download?fileName=06+%EC%9D%B4%EC%83%81%EB%B3%B5_%EC%B5%9C%EC%A2%85.pdf&gubun=board&pathStr=NTQjIzUwIyM1MiMjMTI0IyMxMDQjIzExNiMjOTcjIzgwIyMxMDEjIzEwOCMjMTA1IyMxMDIjIzM1IyMzMyMjMzUjIzQ5IyMxMjQjIzEyMCMjMTAxIyMxMDAjIzExMCMjMTA1IyMzNSMjMzMjIzM1IyM1MCMjNTEjIzQ5IyM1MCMjNTEjIzU3IyMxMjQjIzEwMCMjMTA1IyMxMDcjIzExMg%3D%3D) |
| 서강법률논총 | 2026 | 제15권 제1호 | 251 | ART003302341 | [대통령직 인수위원회 법제의 현황과 개선과제 – 권력이양기 헌정질서의 연속성 확보를 중심으로 –](https://scc.sogang.ac.kr/Download?fileName=07+%E1%84%8C%E1%85%A5%E1%86%BC%E1%84%85%E1%85%A1%E1%86%AB_%E1%84%8E%E1%85%AC%E1%84%8C%E1%85%A9%E1%86%BC.pdf&gubun=board&pathStr=NTQjIzUwIyM1MiMjMTI0IyMxMDQjIzExNiMjOTcjIzgwIyMxMDEjIzEwOCMjMTA1IyMxMDIjIzM1IyMzMyMjMzUjIzQ5IyMxMjQjIzEyMCMjMTAxIyMxMDAjIzExMCMjMTA1IyMzNSMjMzMjIzM1IyM1MSMjNTEjIzQ5IyM1MCMjNTEjIzU3IyMxMjQjIzEwMCMjMTA1IyMxMDcjIzExMg%3D%3D) |
| 서강법률논총 | 2026 | 제15권 제1호 | 291 | ART003302342 | [기후변화 시대 유전공학법의 규제완화 – 독일 최근 논의 동향 및 시사점을 중심으로 –](https://scc.sogang.ac.kr/Download?fileName=08+%EC%A1%B0%EC%9D%B8%EC%84%B1_%EC%B5%9C%EC%A2%85.pdf&gubun=board&pathStr=NTQjIzUwIyM1MiMjMTI0IyMxMDQjIzExNiMjOTcjIzgwIyMxMDEjIzEwOCMjMTA1IyMxMDIjIzM1IyMzMyMjMzUjIzQ5IyMxMjQjIzEyMCMjMTAxIyMxMDAjIzExMCMjMTA1IyMzNSMjMzMjIzM1IyM1MiMjNTEjIzQ5IyM1MCMjNTEjIzU3IyMxMjQjIzEwMCMjMTA1IyMxMDcjIzExMg%3D%3D) |
| 서강법률논총 | 2026 | 제15권 제1호 | 317 | ART003302343 | [탈중앙화 자율조직(DAO)의 단체법적 지위와 책임 구조 – 미국 연방지방법원의 주요 판례를 중심으로 –](https://scc.sogang.ac.kr/Download?fileName=09.+%EC%B5%9C%EC%9E%90%EC%9C%A0_%EC%B5%9C%EC%A2%85.pdf&gubun=board&pathStr=NTQjIzUwIyM1MiMjMTI0IyMxMDQjIzExNiMjOTcjIzgwIyMxMDEjIzEwOCMjMTA1IyMxMDIjIzM1IyMzMyMjMzUjIzQ5IyMxMjQjIzEyMCMjMTAxIyMxMDAjIzExMCMjMTA1IyMzNSMjMzMjIzM1IyM1MyMjNTEjIzQ5IyM1MCMjNTEjIzU3IyMxMjQjIzEwMCMjMTA1IyMxMDcjIzExMg%3D%3D) |
| 인권법평론 | 2025 | 제34호 | 3 | 연도별 목록 | [‘모든 형태의 인종차별 철폐에 관한 국제협약’상 국가간 통보의 실행에 관한 비판적 고찰 ― 팔레스타인과 이스라엘 사이의 국가간 통보에서 인종차별철폐위원회의 결정을 중심으로 ―](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/797160/download.do) |
| 인권법평론 | 2025 | 제34호 | 43 | 연도별 목록 | [라파엘 렘킨의 그 단어 ‘제노사이드’](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/797161/download.do) |
| 인권법평론 | 2025 | 제34호 | 69 | 연도별 목록 | [5･18민주화운동 정신적 손해배상소송 -평가와 과제-](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/797162/download.do) |
| 인권법평론 | 2025 | 제34호 | 111 | 연도별 목록 | [기능적 관점에서 본 인간 존엄성의 개념사](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/797163/download.do) |
| 인권법평론 | 2025 | 제34호 | 157 | 연도별 목록 | [제어국가에서의 공공기관 인권경영 규제전략 수립](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/797164/download.do) |
| 인권법평론 | 2025 | 제34호 | 209 | 연도별 목록 | [범죄를 저지른 외국인의 강제추방에대한 연구― 유럽인권재판소 판례를 중심으로 ―](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/797165/download.do) |
| 인권법평론 | 2025 | 제34호 | 247 | ART003177369 | [AI시대에 디지털 의료기기의 법적 문제 ― 디지털의료제품법을 중심으로 ―](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/797166/download.do) |
| 인권법평론 | 2025 | 제34호 | 281 | ART003177370 | [인공지능 활용에 따른 기본권 침해 위험과 규범적 대응― 사법작용에서의 인공지능 활용과 재판청구권 보장을 중심으로 ―](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/797167/download.do) |
| 인권법평론 | 2025 | 제34호 | 329 | ART003177371 | [집단추방 예외의 확장과 난민 보호― 유럽인권재판소 판결의 쟁점과 한계 ―](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/797168/download.do) |
| 인권법평론 | 2025 | 제35호 | 3 | 연도별 목록 | [기후 비상 사태의 국제인권: 국제사법재판소와 미주인권재판소의 기후변화 권고적 의견 고찰](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/820437/download.do) |
| 인권법평론 | 2025 | 제35호 | 49 | 연도별 목록 | [돌봄권에 관한 헌법적 고찰: 새로운 이해를 위한 시론](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/820438/download.do) |
| 인권법평론 | 2025 | 제35호 | 93 | 연도별 목록 | [위계공무집행방해 및 출입국관리법위반과 난민협약 제31조 제1항의 형의 면제: 대법원 2023.3.13.선고 2021도3652 판결](https://lawschool.jnu.ac.kr/bbs/lawschool/1401/820439/download.do) |
| 집합건물법학 | 2024 | 제49집 | 263 | ART003051945 | [생성형 인공지능 챗GPT의 활용과 규제에 대한 법제검토 -저작권법과 개인정보보호 법제를 중심으로-](https://kabl.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003051945) |
| 형사소송 이론과 실무 | 2023 | 제15권 제2호 | 117 | ART002981677 | [영업비밀 침해 사건 피해자의 형사공판절차 참여권 확대 방안 검토](https://kcpli.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002981677) |
| 형사소송 이론과 실무 | 2023 | 제15권 제2호 | 165 | ART002981682 | [피의자신문조서의 탄핵증거로의 사용 가능성 - 종전 모순 진술에 관한 미국 연방증거법 제613조 규정과의 비교를 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010047545756&artlNum=14249531&mmbrId=external&termlDvsnCode=P) |
| 형사소송 이론과 실무 | 2023 | 제15권 제2호 | 217 | ART002981680 | [영상녹화조사물의 지위 회복을 위한 소고](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010047545763&artlNum=14249532&mmbrId=external&termlDvsnCode=P) |
| 형사소송 이론과 실무 | 2023 | 제15권 제2호 | 281 | ART002981679 | [리걸테크의 도입과 형사전자소송의 가능성 및 한계](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010047545770&artlNum=14249533&mmbrId=external&termlDvsnCode=P) |
| 환경법과 정책 | 2024 | 제32권 제1호 | 1 | ART003059544 | [제6조 시장메카니즘에 관한 파리이행규칙의 평가와 시사점](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003059544) |
| 환경법과 정책 | 2024 | 제32권 제1호 | 41 | ART003059545 | [에너지 전환을 위한 전력부문의 성과기반규제에 관한 연구: 미국 하와이 사례를 중심으로](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003059545) |
| 환경법과 정책 | 2024 | 제32권 제1호 | 77 | ART003059547 | [연안해운 부문 연료유 사용량 보고제도 도입에 관한 연구](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003059547) |
| 환경법과 정책 | 2024 | 제32권 제1호 | 121 | ART003059549 | [기후 변화 위기와 법정책의 현재, 그리고 우리의 선택](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003059549) |
| 환경법과 정책 | 2024 | 제32권 제1호 | 195 | ART003059551 | [해양미세플라스틱 오염 대응에 대한 법적 쟁점과 환경적응 방안](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003059551) |
| 환경법과 정책 | 2024 | 제32권 제2호 | 1 | ART003101703 | [환경권 보호의무 위반 여부의 심사척도와 심사강도- 기후위기 헌법소송에의 적용 -](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003101703) |
| 환경법과 정책 | 2024 | 제32권 제2호 | 69 | ART003101704 | [세대간 정의와 평등심사 - 기후소송의 평등이론적 함의 고찰을 겸하여 -](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003101704) |
| 환경법과 정책 | 2024 | 제32권 제2호 | 99 | ART003101705 | [원인자책임의 원칙에 기초한 국가기후위기 대응정책의 평가와 과제](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003101705) |
| 환경법과 정책 | 2024 | 제32권 제2호 | 127 | ART003101706 | [기후환경권과 국가 온실가스 감축목표의 헌법 합치성 검토: 탄소예산 접근법의 적용](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003101706) |
| 환경법과 정책 | 2024 | 제32권 제2호 | 163 | ART003101709 | [공동의 그러나 차별화된 책임 원칙에 기초한 우리나라 감축 목표의 적절성 판단](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003101709) |
| 환경법과 정책 | 2024 | 제32권 제2호 | 203 | ART003101733 | [「한국의 기후 헌법 소송」 공동학술대회(2024.05.29.) 토론문](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003101733) |
| 환경법과 정책 | 2024 | 제32권 제2호 | 233 | ART003101710 | [그린뉴딜로서 CCUS 규제의 과거와 현재 및 미래](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003101710) |
| 환경법과 정책 | 2024 | 제32권 제3호 | 1 | ART003136220 | [쿤밍-몬트리올 글로벌 생물다양성 프레임워크에 담긴 해양보호지역과 그 국내이행상의 고려사항](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003136220) |
| 환경법과 정책 | 2024 | 제32권 제3호 | 35 | ART003136221 | [협치 기반 해양보호구역 관리와 OECM 확대방안](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003136221) |
| 환경법과 정책 | 2024 | 제32권 제3호 | 59 | ART003136222 | [우리나라 해양보호구역 관련 연구개발 과제의 동향: 미국과의 비교를 통한 함의](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003136222) |
| 환경법과 정책 | 2024 | 제32권 제3호 | 91 | ART003136223 | [태양반사광으로 인한 손해배상청구에 대한 최근 대법원판결의 분석](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003136223) |
| 환경법과 정책 | 2026 | 제34권 제1호 | 1 | ART003315564 | [생태대를 향한 지구 입헌주의 서론 - 지구법학 관점에서 서구의 근대입헌주의 비판 -](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003315564) |
| 환경법과 정책 | 2026 | 제34권 제1호 | 25 | ART003315565 | [기후·생태 헌법으로의 개정을 위한 현행헌법의 생태적 재해석 - 존엄성, 환경국가원리, 문화국가원리를 중심으로 -](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003315565) |
| 환경법과 정책 | 2026 | 제34권 제1호 | 57 | ART003315567 | [자연의 권리와 In Dubio Pro Natura 원칙: 시론적 연구](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003315567) |
| 환경법과 정책 | 2026 | 제34권 제1호 | 101 | ART003315570 | [기후·생태헌법을 위한 ‘공공성’과 ‘장기주의’ 실현 방안](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003315570) |
| 환경법과 정책 | 2026 | 제34권 제1호 | 129 | ART003315573 | [해양보호구역법 제정 추진의 배경: 국제환경규범과 국내 정책의 상호작용](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003315573) |
| 환경법과 정책 | 2026 | 제34권 제1호 | 163 | ART003315574 | [2035 국가온실가스감축목표(NDC)의 국내법적 구속력에 대한 법적 연구](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003315574) |
| 환경법과 정책 | 2026 | 제34권 제1호 | 205 | ART003315575 | [성공적인 에너지전환을 위한 온실가스 배출권거래제의 개선방안](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003315575) |
| 환경법과 정책 | 2026 | 제34권 제2호 | 1 | ART003362642 | [기후-생태 위기 시대의 지역 전환을 위한생태도시 사업의 헌법적 의미와 향후 과제](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003362642) |
| 환경법과 정책 | 2026 | 제34권 제2호 | 47 | ART003362643 | [‘생태문명도시 순천’은 어떻게 만들어지는가? -행위자-네트워크 이론(ANT)과 조례의 행위성을 중심으로](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003362643) |
| 환경법과 정책 | 2026 | 제34권 제2호 | 75 | ART003362653 | [기풍기광 사건의 기후소송상 의의와 한국 재생에너지 계통수용법제의 재구성](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003362653) |
| 환경법과 정책 | 2026 | 제34권 제2호 | 123 | ART003362677 | [순천에코칼리지: 생태문명 전환 실험의 기록](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003362677) |
| 환경법과 정책 | 2026 | 제34권 제2호 | 139 | ART003362683 | [탄소중립 달성을 위한 기후변화영향평가 개선방안 - 대형 에너지 사업을 중심으로](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003362683) |
| 노동법학 | 2026 | 제100호 | 351 | ART003415100 | [노동조합 설립신고제도의 법제사적 검토](https://ksll.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003415100) |
| 공법학연구 | 2026 | 제27권 제4호 | 254 | ART003416389 | [재외동포의 사회통합에 관한 공법적 고찰 - 지방자치단체 조례의 특징과 규범적 함의를 중심으로 -](https://kcpla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003416389) |
| 행정법연구 | 2026 | 제81호 | 185 | ART003414957 | [토지보상법상 환매권 발생 요건의 재구성 — 후행 개발사업이 시행되는 경우의 판단기준을 중심으로 —](https://kalpa.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003414957) |
| 법학연구(연세대) | 2026 | 제36권 제3호 | 685 | ART003394274 | [중재법 제35조 단서의 해석에 관한 연구](https://ils.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394274) |
| 강원법학 | 2026 | 제85권 | 461 | ART003415456 | [장기요양기관에서의 간호인력 배치에 관한 소고](https://cls.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003415456) |
| 동아법학 | 2026 | 제113호 | 337 | ART003413282 | [국제법상 역사적 권원(Historic Title)의 의의와 한계 - 주요 판례에 나타난 법리 전개 양상을 중심으로 -](https://dongalaw.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003413282) |
| 명지법학 | 2024 | 제22권 제2호 | 1 | ART003051071 | [독일에서 직무발명 보상의 산정 및 그 기준](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638004&artlNum=16284762&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 23 | ART003051073 | [A Short Examination of the Measures to Protect a Commercial Building Lessee’s De Facto-Marriage Spouse After His or Her Death](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638011&artlNum=16284766&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 45 | ART003051074 | [디지털 시대 프라이버시권의 주요 쟁점에 대한 고찰](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638028&artlNum=16284767&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 157 | ART003051078 | [백지문서와 민사소송법 제358조 추정](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638066&artlNum=16284771&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 175 | ART003051079 | [민법상 조건과 불확정기한의 구별기준 -대법원 2023. 9. 21. 선고 2019다246016 판결(미간행)의 검토-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638073&artlNum=16284772&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 211 | ART003051080 | [이스포츠 선수의 권리 강화를 위한 법제도적 방안 연구](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638080&artlNum=16284773&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 229 | ART003051081 | [변호사법 제31조 제1항 제1호 위반 소송행위의 효력 및 배제방법](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638097&artlNum=16284774&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 269 | ART003051083 | [Borderlines of Home Privacy Against Warrantless Home Entries under the United States Criminal Procedure](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638118&artlNum=16284776&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 297 | ART003051084 | [투표보조인제도의 법적 쟁점과 개선 방안](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638125&artlNum=16284777&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 323 | ART003051085 | [점유취득시효가 완성된 부동산을 제3자에게 처분한 경우 점유취득시효 완성자와 원소유자의 법률관계](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638132&artlNum=16284778&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 379 | ART003051087 | [CPTPP投资准入自由化条款研究](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638156&artlNum=16284780&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 393 | ART003051088 | [조달계약과 불공정 조달행위로 인한 부당이득 환수](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638163&artlNum=16284781&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 421 | ART003051089 | [행정구역 획정원리로서의 공유수면 매립지 경계획정 원리에 관한 일고찰 -헌재 2019.4.11. 2015헌라2에 대한 평석을 겸하여-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638170&artlNum=16284782&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 449 | ART003051090 | [라이프니츠(GottfriedWilhelmLeibniz)의 법사상](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638187&artlNum=16284783&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2024 | 제22권 제2호 | 469 | ART003051091 | [저작물의 새로운 이용 방법과 저작권의 귀속 -NFT 사례를 중심으로-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010068638194&artlNum=16284784&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 17 | ART003173727 | [日本におけるデジタル証拠の捜索と押収](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433075&artlNum=16453547&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 33 | ART003173729 | [선거운동 연령 제한에 대한 연구 - 헌재 2024. 5. 30. 2020헌마1743 결정에 대한 평석을 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433082&artlNum=16453548&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 55 | ART003173731 | [국가연구개발혁신법상 연구개발성과의 실시‧소유‧활용에 관한 검토](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433099&artlNum=16453549&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 83 | ART003173733 | [독일 규제법상 공법상 계약의 허용성과 한계 - 통신·에너지·철도 분야의 최근 판례를 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433103&artlNum=16453550&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 107 | ART003173736 | [성폭력처벌법상 제3조 제1항(주거침입 등 강간 등 죄) 구성요건의 올바른 해석과 입법적 제언](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433110&artlNum=16453551&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 131 | ART003173738 | [의료형사책임에서의 양형기준에 관한 고찰](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433127&artlNum=16453552&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 157 | ART003173740 | [인터넷 방송인 노동 권리 보호 연구](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433134&artlNum=16453553&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 195 | ART003173742 | [블록체인 기반 가상자산의 私法적 성질에 관한 소고 -Unidroit 「디지털 자산과 사법 원칙」에 관한 비판적 소개를 중심으로-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433158&artlNum=16453555&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 221 | ART003173743 | [경제력집중의 한 유형으로서 소유집중에 관한 고찰](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433165&artlNum=16453556&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 241 | ART003173744 | [계쟁물 승계인과 기판력의 주관적 범위](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433172&artlNum=16453557&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 259 | ART003173746 | [근저당권에 의한 경매와 확인의 소의 보충성](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433189&artlNum=16453558&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 281 | ART003173747 | [러시아연방의 소송시효제도에 관한 검토](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433196&artlNum=16453559&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 321 | ART003173749 | [CISG 제39조 관련 최근 CLOUT 판례의 검토](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433200&artlNum=16453560&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 349 | ART003173752 | [미국 변호사시험 출제‧평가 방식의 변화 및 시사점 - 차세대 변호사시험 도입 논의를 중심으로 -](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433217&artlNum=16453561&mmbrId=external&termlDvsnCode=P) |
| 명지법학 | 2025 | 제23권 제2호 | 377 | ART003173756 | [무력 사용 금지 원칙과 무기 수출의 법적 책임 -국제사법재판소 판례 분석을 중심으로-](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433224&artlNum=16453562&mmbrId=external&termlDvsnCode=P) |
| 법학연구(경상국립대) | 2025 | 제33권 제2호 | 167 | ART003203036 | [인공지능기본법의 제정에 따른 개인정보보호법과의 관계에 대한 공법적 고찰](https://www.gnu.ac.kr/common/nttFileDownload.do?fileKey=84525f0dbe6d92300db101e59d7796b2) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 1 | ART003185516 | [딥페이크 성폭력 처벌법의 형법적 과제](https://ils.inha.ac.kr/bbs/ils/3464/150901/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 33 | ART003185520 | [고령운전자의 교통사고 예방을 위한 법적 소고- 이동권리의 보장과 인공지능(AI)기술의 활용을 중심으로 -](https://ils.inha.ac.kr/bbs/ils/3464/150906/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 71 | ART003185529 | [인공지능기본법 주요 내용의 검토와 향후 과제](https://ils.inha.ac.kr/bbs/ils/3464/150908/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 105 | ART003185530 | [플라톤 자연법 이론의 근거 문제](https://ils.inha.ac.kr/bbs/ils/3464/150912/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 139 | ART003185536 | [복수의 피압류채권과 압류범위의 특정성에 관한 소고-대법원 2014. 5. 16. 선고 2013다52547 판결을 중심으로-](https://ils.inha.ac.kr/bbs/ils/3464/150953/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 171 | ART003185538 | [하도급법상 부당특약과 사법상 효력](https://ils.inha.ac.kr/bbs/ils/3464/150954/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 197 | ART003185541 | [프랑스의 도시계획에서 행정기관의 책임에 관한 연구](https://ils.inha.ac.kr/bbs/ils/3464/150955/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 225 | ART003185546 | [개정 일본 민법상 조합의 이해- 시사점을 포함하여 -](https://ils.inha.ac.kr/bbs/ils/3464/150956/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 261 | ART003185552 | [상속세 및 증여세법상 유사매매사례가액의 문제점과 개선방안](https://ils.inha.ac.kr/bbs/ils/3464/150957/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 297 | ART003185572 | [국경간 지급결제 및 송금 관련 주요국 자금세탁 규제의 비교 연구](https://ils.inha.ac.kr/bbs/ils/3464/150958/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 339 | ART003185581 | [계좌명의인에 대한 보이스피싱 피해자의 부당이득반환 청구](https://ils.inha.ac.kr/bbs/ils/3464/150959/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 377 | ART003185605 | [How to Prove Relationships’ Influence on Import Prices in Customs Valuation: Implications from Transfer Pricing and Korean Court Cases](https://ils.inha.ac.kr/bbs/ils/3464/150960/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 427 | ART003185696 | [플라스틱오염에 관한 국제 다자조약의 내용과 시사점](https://ils.inha.ac.kr/bbs/ils/3464/150961/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 479 | ART003185702 | [갱생보호의 시간적 적용범위 확장의 필요성과 효용](https://ils.inha.ac.kr/bbs/ils/3464/150962/download.do) |
| 법학연구(인하대) | 2025 | 제28집 제1호 | 509 | ART003185707 | [교제폭력처벌법의 도입에서 개념 정의의 문제와 극복 방안 모색- 비교법적 시사점에 대한 고찰을 중심으로 -](https://ils.inha.ac.kr/bbs/ils/3464/150963/download.do) |
| 경희법학 | 2023 | 제58권 제3호 | 35 | ART003005618 | [『특정경제범죄가중처벌 등에 관한 법률』제3조 제1항의 ‘이득액’ 개념의 합리적 해석](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067732943&artlNum=16248270&mmbrId=external&termlDvsnCode=P) |
| 경희법학 | 2026 | 제61권 제1호 | 3 | ART003327056 | [디지털 증거의 복합적 법적 성격에 관한 고찰](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072007632&artlNum=16611416&mmbrId=external&termlDvsnCode=P) |
| 경희법학 | 2026 | 제61권 제1호 | 41 | ART003327058 | [공유수면 매립지의 관할 결정과 지방자치권 보장을 위한 헌법적 과제](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072007649&artlNum=16611417&mmbrId=external&termlDvsnCode=P) |
| 경희법학 | 2026 | 제61권 제1호 | 77 | ART003327059 | [「스마트도시법」과 개인정보처리기준에 대한 고찰](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072007656&artlNum=16611418&mmbrId=external&termlDvsnCode=P) |
| 경희법학 | 2026 | 제61권 제1호 | 111 | ART003327062 | [입법작용에 대한 국가배상책임](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072007663&artlNum=16611419&mmbrId=external&termlDvsnCode=P) |
| 경희법학 | 2026 | 제61권 제1호 | 159 | ART003327090 | [세법상 추계과세와 입증책임에 관한 소고](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072007670&artlNum=16611420&mmbrId=external&termlDvsnCode=P) |
| 경희법학 | 2026 | 제61권 제1호 | 199 | ART003327091 | [최소보장임대료 약정이 있는 임대차계약에서 차임증감청구권의 인정 여부](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072007687&artlNum=16611421&mmbrId=external&termlDvsnCode=P) |
| 경희법학 | 2026 | 제61권 제1호 | 239 | ART003327093 | [중국의 고령 근로자에 대한 산재보험 보장과 시사점](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072007694&artlNum=16611422&mmbrId=external&termlDvsnCode=P) |
| 경희법학 | 2026 | 제61권 제1호 | 271 | ART003327096 | [상표권 침해와 권리소진의 재구성](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010072007708&artlNum=16611423&mmbrId=external&termlDvsnCode=P) |
| 헌법학연구 | 2023 | 제29권 제1호 | 1 | ART002949166 | [헌법재판과 사법적극주의](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002949166) |
| 헌법학연구 | 2023 | 제29권 제1호 | 43 | ART002949167 | [5년단임 대통령제의 명암과 정부형태 개헌의 방향](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002949167) |
| 헌법학연구 | 2023 | 제29권 제1호 | 91 | ART002949168 | [보호감호집행의 합헌성 기준](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002949168) |
| 헌법학연구 | 2023 | 제29권 제1호 | 117 | ART002949169 | [외국인의 인권 – 2001년 이후 헌법재판소 결정의 비판적 분석 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002949169) |
| 헌법학연구 | 2023 | 제29권 제1호 | 149 | ART002949171 | [정보통신망법상 권리침해･불법정보의 범위 확대와 자율규제 가능성 – 제21대 국회 정보통신망법 개정법률안을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002949171) |
| 헌법학연구 | 2023 | 제29권 제1호 | 187 | ART002949172 | [정보통신서비스 제공자가 보관하는 전자정보에 대한 수사기관의 압수･수색의 적법 요건 검토 – 통신의 비밀과 자유의 관점에서 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002949172) |
| 헌법학연구 | 2023 | 제29권 제1호 | 215 | ART002949173 | [언론의 공익목적 개인정보 사용에 대한 개인정보 보호법 적용제외 연구](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002949173) |
| 헌법학연구 | 2023 | 제29권 제1호 | 255 | ART002949174 | [이른바 ‘노란 봉투 법’과 기본권충돌 – 노동3권의 확대와 손해배상청구권의 축소를 담은 법률안에 대한 헌법적 평가 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002949174) |
| 헌법학연구 | 2023 | 제29권 제1호 | 297 | ART002949175 | [한국 대통령제에서 포퓰리스트 리더십과 정당법제의 상호형성](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002949175) |
| 헌법학연구 | 2023 | 제29권 제1호 | 329 | ART002949177 | [중앙선거관리위원회 독립성 강화를 위한 새로운 헌법학적 제안 – 중앙선거관리위원에 대한 국회의 (초)가중다수결 동의 도입을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002949177) |
| 헌법학연구 | 2023 | 제29권 제1호 | 367 | ART002949178 | [1962년 헌법 제111조의 형성과 의미](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002949178) |
| 헌법학연구 | 2023 | 제29권 제1호 | 397 | ART002949179 | [헌법학에서 이론의 의미와 역할 – 독일의 논의를 소재로 하여 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002949179) |
| 헌법학연구 | 2023 | 제29권 제2호 | 1 | ART002979018 | [헌법상 국민 개념의 형성 과정과 영향](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979018) |
| 헌법학연구 | 2023 | 제29권 제2호 | 35 | ART002979020 | [헌법제정권력: 갱신(更新) 중의 개념](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979020) |
| 헌법학연구 | 2023 | 제29권 제2호 | 91 | ART002979023 | [사회국가원리의 이론적 형성과 법적 구현과정 과정에 대한 검토 – 독일에서의 논의를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979023) |
| 헌법학연구 | 2023 | 제29권 제2호 | 149 | ART002979025 | [과학기술의 발전에 따른 형사절차상 변화와 헌법적 쟁점](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979025) |
| 헌법학연구 | 2023 | 제29권 제2호 | 179 | ART002979026 | [지방자치법 제28조 제1항 단서 위헌 논증](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979026) |
| 헌법학연구 | 2023 | 제29권 제2호 | 221 | ART002979027 | [헌법적 관점에서 살펴본 독일의 코로나 19 팬데믹 대응 법제의 내용과 한계](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979027) |
| 헌법학연구 | 2023 | 제29권 제2호 | 265 | ART002979029 | [재정준칙의 규범적 수용에 대한 공법적 고찰](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979029) |
| 헌법학연구 | 2023 | 제29권 제2호 | 291 | ART002979032 | [구체적･개별적 자기결정권의 헌법적 근거에 대한 고찰 – 헌법재판소 결정에 대한 검토를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979032) |
| 헌법학연구 | 2023 | 제29권 제2호 | 335 | ART002979037 | [재판소원의 금지와 원처분주의](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979037) |
| 헌법학연구 | 2023 | 제29권 제2호 | 373 | ART002979042 | [입법자의 이유제시의무](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979042) |
| 헌법학연구 | 2023 | 제29권 제2호 | 397 | ART002979044 | [알고리즘 기반 추천과 플랫폼의 기본권 제한에 관한 비교법적 연구](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979044) |
| 헌법학연구 | 2023 | 제29권 제2호 | 445 | ART002979045 | [선거운동에 관한 내용 중립적 규제의 위헌심사강도 세분화 가능성 – 헌재 2022. 7. 21. 2017헌바100등 결정 등을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979045) |
| 헌법학연구 | 2023 | 제29권 제2호 | 483 | ART002979049 | [국경간(國境間) 표현의 자유에 관한 비교법적 연구](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979049) |
| 헌법학연구 | 2023 | 제29권 제2호 | 525 | ART002979050 | [[번역] 독일 국법에 있어서의 시민과 부르주아](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI002979050) |
| 헌법학연구 | 2023 | 제29권 제3호 | 1 | ART003006041 | [[서평] 헌법을 말한다 금랑 김철수 선생 90세 기념 및 추모논문집](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006041) |
| 헌법학연구 | 2023 | 제29권 제3호 | 7 | ART003006043 | [문화다양성법에 대한 입법평가 – 헌법상 문화국가원리 실현과 문화다양성 보호 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006043) |
| 헌법학연구 | 2023 | 제29권 제3호 | 41 | ART003006044 | [온라인 수색과 헌법상 기본권](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006044) |
| 헌법학연구 | 2023 | 제29권 제3호 | 125 | ART003006047 | [지능정보사회에서 사회보장 영역의 정보화와 기본권 보호 – 네덜란드 SyRI 판결에 대한 분석과 평가 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006047) |
| 헌법학연구 | 2023 | 제29권 제3호 | 165 | ART003006049 | [실종 대응 통합플랫폼 구축 및 운영에 관한 헌법적 쟁점과 과제](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006049) |
| 헌법학연구 | 2023 | 제29권 제3호 | 205 | ART003006050 | [피성년후견을 공무원의 당연퇴직사유로 정한 것은 위헌인가? – 헌재 2022. 12. 22. 2020헌가8 결정에 대한 평석 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006050) |
| 헌법학연구 | 2023 | 제29권 제3호 | 237 | ART003006052 | [위헌심사를 통한 사회적 기본권의 실현 방안](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006052) |
| 헌법학연구 | 2023 | 제29권 제3호 | 273 | ART003006054 | [최근 혼인과 가족생활의 변화에 대한 헌법적 대응과 보장](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006054) |
| 헌법학연구 | 2023 | 제29권 제3호 | 313 | ART003006056 | [기후변화와 인권 – 기후인권의 헌법적 보장에 대한 시론적 고찰 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006056) |
| 헌법학연구 | 2023 | 제29권 제3호 | 347 | ART003006057 | [감사원의 독립성과 정치적 중립성](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006057) |
| 헌법학연구 | 2023 | 제29권 제3호 | 377 | ART003006058 | [재판소원에 있어 한국과 독일의 비교연구 – 특히 재판소원의 부인으로 인한 부작용과 그 해소를 위한 노력을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006058) |
| 헌법학연구 | 2023 | 제29권 제3호 | 411 | ART003006060 | [87년 헌법 개정론의 의의와 한계 – 순차적ㆍ부분개헌의 모색 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006060) |
| 헌법학연구 | 2023 | 제29권 제3호 | 451 | ART003006061 | [[번역] 나치 독일 하의 유대인 법률가 – 박해와 말살을 위한 권리박탈에 대해서 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006061) |
| 헌법학연구 | 2023 | 제29권 제4호 | 1 | ART003043741 | [사회변동과 입헌주의](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043741) |
| 헌법학연구 | 2023 | 제29권 제4호 | 59 | ART003043743 | [정당의 자유를 제한하는 전국정당요건의 위헌성 – 헌재 2023.9.26. 2021헌가23등 결정 평석 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043743) |
| 헌법학연구 | 2023 | 제29권 제4호 | 93 | ART003043747 | [평등심사의 구조와 단계 – 성차별 관련 헌법재판소 결정에 대한 분석을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043747) |
| 헌법학연구 | 2023 | 제29권 제4호 | 131 | ART003043749 | [신체의 자유에 대한 기본권 체계와 신체를 훼손당하지 않을 권리](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043749) |
| 헌법학연구 | 2023 | 제29권 제4호 | 173 | ART003043751 | [감염자 접촉추적 시스템 구축에 따른 프라이버시 침해 문제 및 법적 대응방안 – 코로나19 사태로 불거진 감염자 접촉추적 기술을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043751) |
| 헌법학연구 | 2023 | 제29권 제4호 | 217 | ART003043752 | [‘정보적 침해’에 대한 독일 연방헌법재판소의 위헌심사기준 – 비례성원칙과 절차보장을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043752) |
| 헌법학연구 | 2023 | 제29권 제4호 | 255 | ART003043756 | [사회변화와 사회적 기본권 – 사회적 기본권의 적극적 보장방안을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043756) |
| 헌법학연구 | 2023 | 제29권 제4호 | 295 | ART003043757 | [다문화사회에서 외국인 사회보장의 헌법적 쟁점, 현황 및 과제](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043757) |
| 헌법학연구 | 2023 | 제29권 제4호 | 327 | ART003043760 | [홈스쿨링의 헌법적 허용성 검토](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043760) |
| 헌법학연구 | 2023 | 제29권 제4호 | 353 | ART003043763 | [법률의 위헌결정의 기속력에 관한 헌법재판소와 대법원의 이해에 관한 비판적 고찰](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043763) |
| 헌법학연구 | 2023 | 제29권 제4호 | 397 | ART003043766 | [지방교육자치발전을 위한 교육감선출제도의 발전적 모색](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043766) |
| 헌법학연구 | 2023 | 제29권 제4호 | 441 | ART003043767 | [스위스의 헌법개정절차와 사례에 대한 연구 – 국민발안 및 국민투표를 포함하여 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043767) |
| 헌법학연구 | 2023 | 제29권 제4호 | 475 | ART003043769 | [헌법상 ‘동물 보호’ 규정의 필요성](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003043769) |
| 헌법학연구 | 2023 | 제29권 제3호 | 81 | ART003006046 | [독일의 온라인 수색과 IT 기본권](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003006046) |
| 헌법학연구 | 2024 | 제30권 제1호 | 1 | ART003069087 | [국가과제와 입법, 그리고 법치국가](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003069087) |
| 헌법학연구 | 2024 | 제30권 제1호 | 41 | ART003069088 | [안정과 변동 – 개헌절차와 그 방식에 관한 개헌론 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003069088) |
| 헌법학연구 | 2024 | 제30권 제1호 | 79 | ART003069092 | [현대 사회에서 헌법상 근로자 개념의 재구성](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003069092) |
| 헌법학연구 | 2024 | 제30권 제1호 | 139 | ART003069093 | [헌법재판소 결정에 대한 정량적 분석에 관한 시론적 연구 – 집회 장소 제한 관련 과잉금지원칙의 논증량을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003069093) |
| 헌법학연구 | 2024 | 제30권 제1호 | 197 | ART003069094 | [방송법 시행령 제43조 제2항의 합헌성 여부에 대한 헌법적 검토](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003069094) |
| 헌법학연구 | 2024 | 제30권 제1호 | 239 | ART003069097 | [농촌 과대대표의 헌법적 문제점 – 매표(買票) 정책의 실제사례와 도시 서민의 역차별 가능성을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003069097) |
| 헌법학연구 | 2024 | 제30권 제1호 | 285 | ART003069099 | [인구구조의 변화와 노후소득보장 – 국민연금과 기초연금의 관계를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003069099) |
| 헌법학연구 | 2024 | 제30권 제1호 | 325 | ART003069100 | [프랑스의 공화국 재판소(Cour de justice de la République)에 관한 연구](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003069100) |
| 헌법학연구 | 2024 | 제30권 제1호 | 367 | ART003069102 | [프랑스 제5공화국 헌법의 관심 주제에 관한 연구 – 2008년 헌법 및 2018년, 2019년 헌법 개정안을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003069102) |
| 헌법학연구 | 2024 | 제30권 제1호 | 399 | ART003069104 | [\[번역\] 루돌프 스멘트 (1882-1975) 분열된 시대의 통합](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003069104) |
| 헌법학연구 | 2026 | 제32권 제1호 | 1 | ART003324243 | [1960년6월헌법 개정안 성립 과정에 관한 연구](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003324243) |
| 헌법학연구 | 2026 | 제32권 제1호 | 39 | ART003326822 | [자유와 권리, 그리고 제도 – 제도보장과 연관된 기본권의 제한을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326822) |
| 헌법학연구 | 2026 | 제32권 제1호 | 81 | ART003326823 | [청소년의 정당의 자유 보장과 정당가입요건에 대한 헌법적 검토](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326823) |
| 헌법학연구 | 2026 | 제32권 제1호 | 119 | ART003326824 | [선거공영제와 선거운동의 자유에 관한 비교헌법적 연구](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326824) |
| 헌법학연구 | 2026 | 제32권 제1호 | 157 | ART003326827 | [콘텐츠 모더레이션 시대, 모욕죄 합헌 결정 톺아보기](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326827) |
| 헌법학연구 | 2026 | 제32권 제1호 | 197 | ART003326829 | [인공지능 시대, 근로3권의 재구성](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326829) |
| 헌법학연구 | 2026 | 제32권 제1호 | 223 | ART003326830 | [장애인 접근권의 헌법적 의미와 사법적 구제수단에 대한 소고 – 대법원 2024. 12. 19. 선고 2022다289051 판결을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326830) |
| 헌법학연구 | 2026 | 제32권 제1호 | 265 | ART003326831 | [인구소멸과 헌법 – 비혼출산과 그 자녀 보호를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326831) |
| 헌법학연구 | 2026 | 제32권 제1호 | 303 | ART003326832 | [사법접근권 보장과 리걸테크 규율체계의 정립](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326832) |
| 헌법학연구 | 2026 | 제32권 제1호 | 347 | ART003326834 | [행정조직 법정주의의 기능적 재해석 – 정치ㆍ법ㆍ행정의 구조적 연결을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326834) |
| 헌법학연구 | 2026 | 제32권 제1호 | 401 | ART003326835 | [한국에서 배심제의 합헌적 구현을 위한 연구 – 일본 재판원제도 운영을 검토하여 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326835) |
| 헌법학연구 | 2026 | 제32권 제1호 | 439 | ART003326836 | [헌법재판소의 코트패킹(Court-Packing)에 관한 연구](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326836) |
| 헌법학연구 | 2026 | 제32권 제1호 | 481 | ART003326839 | [재판소원 도입을 내용으로 하는 개정 헌법재판소법의 법적 쟁점과 해석론 검토](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326839) |
| 헌법학연구 | 2026 | 제32권 제1호 | 523 | ART003326841 | [헌법불합치 결정의 입법형성적 효력에 관한 소고 – 헌재 2019. 4.11. 선고 2017헌바127 전원재판부 결정을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326841) |
| 헌법학연구 | 2026 | 제32권 제1호 | 561 | ART003326842 | [선거관리위원회의 독립성 보장에 관한 연구 – 중앙선거관리위원회와 감사원 간의 권한쟁의(2023헌라5)를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326842) |
| 헌법학연구 | 2026 | 제32권 제1호 | 599 | ART003326844 | [지방자치단체의 입법참여 제도화 방안 – 독일 Bundesrat의 비교법적 검토를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003326844) |
| 헌법학연구 | 2026 | 제32권 제2호 | 1 | ART003360076 | [AI 전환에 대한 헌법적 대응체계 – 기술봉건주의로부터의 시사점을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003360076) |
| 헌법학연구 | 2026 | 제32권 제2호 | 49 | ART003360078 | [허위조작정보 규제에 관한 헌법적 연구 – 개정 정보통신망법(2026.1.6.개정, 법률 제21305호)을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003360078) |
| 헌법학연구 | 2026 | 제32권 제2호 | 83 | ART003360090 | [통신비밀의 헌법적 재구성 – 대화적 인격권ㆍ흐름의 자유ㆍ감청의 삼중구조를 통한 정보기본권의 구조적 해석론 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003360090) |
| 헌법학연구 | 2026 | 제32권 제2호 | 119 | ART003360092 | [학교폭력 조치사항 대입 반영 의무화에 대한 헌법적 고찰](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003360092) |
| 헌법학연구 | 2026 | 제32권 제2호 | 155 | ART003360095 | [헌법소원에서 공권력의 행사인 행정처분으로서 고시 – 헌법재판소 주요 결정을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003360095) |
| 헌법학연구 | 2026 | 제32권 제2호 | 193 | ART003360101 | [제10차 개헌의 방향과 주요 내용에 관한 연구](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003360101) |
| 헌법학연구 | 2026 | 제32권 제2호 | 249 | ART003360103 | [2026년 국민투표법 전부개정의 함의 연구](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003360103) |
| 헌법학연구 | 2026 | 제32권 제3호 | 1 | ART003394729 | [민주주의와 헌법재판](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394729) |
| 헌법학연구 | 2026 | 제32권 제3호 | 37 | ART003394730 | [인공지능 전환(AX) 시대에서 데이터안심구역의 활성화에 관한 헌법적 쟁점과 입법 개선방안](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394730) |
| 헌법학연구 | 2026 | 제32권 제3호 | 75 | ART003394731 | [국민투표운동에 관한 헌법적 검토 – 2026년 3월 전부개정 국민투표법의 투표운동 방법규제에 관한 내용을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394731) |
| 헌법학연구 | 2026 | 제32권 제3호 | 121 | ART003394732 | [숙의민주주의 관점에서 본 국회법상 의사절차의 정당성 및 개선과제 – 헌법이론적 검토를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394732) |
| 헌법학연구 | 2026 | 제32권 제3호 | 177 | ART003394733 | [우리 권한쟁의심판의 법리적 문제점 – 권리와 권한의 불충분한 준별 문제를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394733) |
| 헌법학연구 | 2026 | 제32권 제3호 | 211 | ART003394734 | [탄핵심판절차에서 형사소송법 준용의 기준과 한계 – 전문법칙에 관한 2024헌나8 결정을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394734) |
| 헌법학연구 | 2026 | 제32권 제3호 | 253 | ART003394735 | [재판소원과 기본권의 효력에 대한 소고 – 독일 엘프스(Elfes) 및 뤼트(Lüth) 판결을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394735) |
| 헌법학연구 | 2026 | 제32권 제3호 | 289 | ART003394736 | [인공지능기본법상 기본권영향평가 제도에 대한 검토와 개선 방향](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394736) |
| 헌법학연구 | 2026 | 제32권 제3호 | 335 | ART003394737 | [유전자 편집기술(CRISPR)과 인간존엄성의 헌법적 한계](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394737) |
| 헌법학연구 | 2026 | 제32권 제3호 | 373 | ART003394738 | [네덜란드 안락사법 제정사 연구 – 사실상의 합법화에서 법제화까지 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394738) |
| 헌법학연구 | 2026 | 제32권 제3호 | 415 | ART003394739 | [AI 시대의 평등권 – 보이지 않는 차별에의 헌법적 대응 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394739) |
| 헌법학연구 | 2026 | 제32권 제3호 | 465 | ART003394740 | [고령화 사회의 세대 간 갈등과 임금피크제 – 연령차별과 고용유지의 문제를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394740) |
| 헌법학연구 | 2026 | 제32권 제3호 | 511 | ART003394741 | [인공지능(AI) 추론정보와 개인정보자기결정권에 관한 연구](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394741) |
| 헌법학연구 | 2026 | 제32권 제3호 | 551 | ART003394742 | [플랫폼 알고리즘 시대 표현의 자유 재구성 – 말할 자유를 넘어 “보여질 자유(Freedom to Be Seen)”로의 접근 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394742) |
| 헌법학연구 | 2026 | 제32권 제3호 | 585 | ART003394743 | [감염병 상황에서 집회의 자유 제한에 대한 사법적 통제 – 코로나19 시기 집행정지 결정례(2020~2022년)를 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394743) |
| 헌법학연구 | 2026 | 제32권 제3호 | 635 | ART003394744 | [정보공개 거부결정에 대한 행정심판의 제문제 – 청구인과 피청구인 관련 쟁점을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394744) |
| 헌법학연구 | 2026 | 제32권 제3호 | 679 | ART003394746 | [혼인의 권리에 대한 비교헌법 연구 – 일본 동성혼 소송을 중심으로 –](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394746) |
| 헌법학연구 | 2026 | 제32권 제3호 | 719 | ART003394747 | [해외입양 법제의 변화와 그 함의](https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003394747) |
| 법이론실무연구 | 2026 | 제14권 제4호 | 935 | ART003415678 | [직장 내 성희롱 사건처리에서 사용자의 2차 피해 방지의무 - 보호의무의 단계별 구체화와 구제절차의 정비 -](https://kltp.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI003415678) |
