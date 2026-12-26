# 대리 기간 기록 별첨 · 2026년 12월 21일 14시 KST

> **2026년 12월 21일의 기록입니다.** 지금의 구조, 명령, 배포 방법은 [README](../README.md)가 기준입니다.

[13시 별첨](HANDOVER-20261221-batch.md) 이후의 변경이다. 직전 배포 [92db6d55](https://github.com/dksdyghks/dksdyghks.github.io/commit/92db6d55)에서 [Pages 50725902409](https://github.com/dksdyghks/dksdyghks.github.io/actions/runs/50725902409) 한 건이 성공했다. [이 별첨을 추가한 커밋](https://github.com/dksdyghks/dksdyghks.github.io/commits/main/_src/kci-harvest/HANDOVER-20261221-history.md)과 그 Pages 결과를 12월 23일 저녁 인계에 함께 적는다. 추가 기록용 커밋을 만들지 않는다.

## 마지막 미수집 날짜

- 50596598542 이후의 병합 기록과 대조했다. 50719101063은 202일·법학 5,833건을 처리했다. 50725119580은 성공 표시에도 0일·0편이다. 기존 작업을 재실행하지 않았다.
- 2019-05-12의 oai_kci 두 번째 페이지에서 HTTP 500이 재현됐다. 개별 조회에서도 OAI 번호 501105는 같은 오류가 났다. 공개 oai_dc 개별 조회에서 ART001084814, 백제연구 제46호(2007), 155~172쪽, 역사학으로 확인했다. 서버 내부 원인은 미확인이다.
- [KCI 공개 OAI](https://open.kci.go.kr/oai/request?verb=ListRecords&metadataPrefix=oai_dc&set=ARTI&from=2019-05-12&until=2019-05-12)의 세 페이지(100·100·4)를 독립 대조했다. 연속 조회에는 verb와 resumptionToken 두 매개변수만 썼다. OAI 번호 500956~501159가 순서대로 이어지고 날짜가 같다. 삭제 0, 고유 ART 번호 204개, 모두 백제연구소 「백제연구」 역사학이다. 추가 대상 학술지에도 해당하지 않는다. 첫 100개만 돌려준 ListIdentifiers는 완료 근거에서 제외했다.
- 재검증은 저장소 루트에서 `python3 -B _src/kci-harvest/audit_history_day.py`로 한다. 각 줄이 OAI 식별자, 공백, ART 번호, LF인 목록의 SHA-256은 `c7a49d231fa97e5b1c656d7a11be12ab824b214ff1d3d17bed42289a45a3f086`이다. 날짜·번호·쪽별 개수·분류·학술지·발행기관·제목 유무·마지막 응답 확인에 하나라도 실패하면 결과를 생성하지 않는다. 다른 날짜의 수집 규칙은 그대로다.
- 새 임시 디렉터리에 출력한 법학 0건을 기존 kci_sweep.py merge로 반영했다. 2,243일의 완료 목록이 연속 구간으로 흡수되어 sweep.json의 done과 parts가 비었다. state.json과 law/index.json의 back은 2013-03-21, through는 2026-12-20이다. todo는 1일에서 0일로 줄었다. 월별 건수와 파일 검사값은 바뀌지 않았다. 날짜 단위 수집의 공백은 닫혔지만 원자료 누락·중복 및 학술지별 총수 대조는 계속한다.
- 운영 색인 law-78dddf46121c541f 98,388행(증감 0), 고유 ID 93,863개, 번호 없는 행 4,525개다. 월별 OAI 자료 92,506건과 구별한다. 학술지 목록 완료 2,097개 중 법학 65개 번호가 대기열 165개에 모두 있어 추가 0개다. 색인 파일은 다시 쓰지 않았다. 20시 41분 정기 묶음 이후 주제어 1,165편 복원 및 단일 배포를 확인한다. 자동 연쇄 및 시간별 실행은 계속 꺼 둔다.
- 21일 전체 main 이력의 새 단일 브랜치 복제 기준 size-pack은 [앞선 측정](HANDOVER-20261221-batch.md)의 548.02 → 635.62 MiB다. 오늘 재측정용 커밋은 없다. 22·23일 같은 조건으로 git count-objects -vH를 기록한다. 이후 추이는 아직 알 수 없다.

## 공개 원문과 화면 · 미배포 시험본

- 기존 점검표의 작성 당시 표본을 유지했다. 3c09ed0b 이후 월별 자료로 audit_open.py를 실행했다. 57종 중 53종에 공개값이 있다. 나머지 중 교육법학연구는 모름 21편으로 별도 내려받기와 이전 실제 공개 확인이 있어 제외했다. 행정법학 116편, 명지법학 114편, 사회보장법연구 39편은 모두 비공개 값이다. 사회보장법연구 ART003222649의 학회 요청은 HTTP 400이었다. 항공우주정책·법학회지는 공개 6편이 있고 KoreaScience 표본 요청도 24초 내 응답이 없어 새로 연결하지 않았다.
- 한국행정법학회 [행정법학 SER000005834 발행기관 목록](https://scholar.kyobobook.co.kr/article/external/list/3lQR_kh0cx0Ngk_x981iw_T9LOB8Ze3riw)에서 논문명과 호별 목록으로 찾았다. 2024년 제27호 22편과 2026년 제30호 12편을 비로그인으로 내려받아 PDF 첫 장의 제목·저자·발행 연도·호, 다음 장의 인쇄 면수, 전체 쪽수와 서지를 대조했다. 각 주소는 교보 스콜라 file/view에 발행기관 검색 결과의 schlrCmdtcode와 artlNum을 함께 지정한다. 제목이 ‘토론문’뿐인 항목과 한자 저자 대조를 통과하지 않은 서평 ART003128677은 보류했다. 기존 27종 502편에 기존 학술지 한 종의 34편을 더해 총 27종 536편이다. 서버 자동 저장을 검증한 수치는 아니다.
- 기존 표시 ‘행정법학 PDF · 교보 스콜라’를 사용한다. 논문 창 초록과 원문 검색 링크가 대체 글꼴의 68ch 계산값 0px 때문에 사라지거나 세로로 늘어져 문단 최대 너비에 하한을 두었다. 로컬 Chromium 131의 384·820·1180·1020·1536 폭에서 수정 전후 화면을 캡처하고 초록과 검색 링크 폭, 가로 넘침을 확인했다. 세 방의 index.html은 동기화에 따른 해시만 갱신했다.
- 384폭 모의 환경에서 검색어를 입력 이벤트로 전달한 뒤 검색 버튼부터 첫 결과까지 선거관리위원회 660ms, 선거범죄 104ms, 헌법재판소 94ms, 행정소송 54ms, 법학연구 92ms, 선거관리위원회 독립성 84ms였다. 외부 조회는 모의 응답이다. 앱 시작을 포함해 제목으로 바로 연 경우 약 1.1초였다. 실제 키보드·네트워크 성능은 미확인이다.
- 메모 관리 메뉴를 열지 않고 숨은 새로고침을 누르던 시험을 고쳤다. 로컬 1502 모의 환경 390폭에서 동기화 응답 유실·재시작·펜 입력 중단과 360쪽 PDF 두 차례(첫 표시 76·56ms, 닫은 뒤 남은 캐시 0) 검증을 통과했다.
- 지정 클라우드 Chrome은 14시 02분에 이미 1502 로그인 화면이었다. 재로그인과 로그아웃을 실행하지 않았다. 인증이 필요한 실서비스 검색·읽기, 개별 학술지 수집, 연도별 API, 서버 저장, 실기기는 미검증이다. 다른 방 실서비스에는 접근하지 않았다. 별도 소유자 질문은 없다.
- 배포 조건은 동기화 종료 코드 0, 비밀값 검사 0건, Python 및 서버 시험 통과, 앱 실패 이름 21건이 기존 목록과 정확히 일치하는 것이다. 출입문 3건, 홈페이지 논문 1건, 한영 홈페이지 17건의 원인은 [앞선 별첨](HANDOVER-20261221-batch.md)에 기록했다. 목록과 해당 화면은 변경하지 않았다.

## 추가 원문 검증표 · 12월 21일

| 호 | 논문번호 | 저자 | 면 | 개별 PDF | 파일 SHA-256 앞 16자리 |
|---|---|---|---|---|---|
| 27 | ART003128598 | 성봉근 | 1~58 | [좋은 행정에 대한 시간적ㆍ공간적ㆍ상황별 검토와 좋은 행정규제](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114361&artlNum=16421427&mmbrId=external&termlDvsnCode=P) | cab873a81414e58f |
| 27 | ART003128599 | 최우용 | 59~88 | [국가적 이익의 관점에서 본 새만금지역 관할구역 결정](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114378&artlNum=16421428&mmbrId=external&termlDvsnCode=P) | 17270b2e8666d850 |
| 27 | ART003128600 | 김대인 | 89~124 | [Brexit 이후의 영국 공공조달법제 연구](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114385&artlNum=16421429&mmbrId=external&termlDvsnCode=P) | 89d0e2e733c0cc7f |
| 27 | ART003128601 | 정남철 | 125~154 | [법관의 재판에 대한 국가배상책임](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114392&artlNum=16421430&mmbrId=external&termlDvsnCode=P) | 2fe2011503abcf20 |
| 27 | ART003128602 | 최계영 | 155~181 | [의무이행소송의 도입 필요성과 법제화 방향](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114406&artlNum=16421431&mmbrId=external&termlDvsnCode=P) | db9663683d11ad54 |
| 27 | ART003128656 | 전상화 | 183~196 | [토론문 『법관의 불법행위 책임에 관한 판례의 문제점』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114413&artlNum=16421432&mmbrId=external&termlDvsnCode=P) | 2b85c01f39e0e238 |
| 27 | ART003128660 | 김유환 | 219~247 | [행정기본법과 행정절차법의 관계정립의 기본방향](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114468&artlNum=16421437&mmbrId=external&termlDvsnCode=P) | 422dc2620430fd06 |
| 27 | ART003128661 | 유철호 | 249~254 | [토론문 『행정기본법과 행정절차법의 관계정립의 기본방향』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114475&artlNum=16421438&mmbrId=external&termlDvsnCode=P) | a824c5da86775c11 |
| 27 | ART003128662 | 정태종 | 255~257 | [토론문 『행정기본법과 행정절차법의 관계정립의 기본방향』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114482&artlNum=16421439&mmbrId=external&termlDvsnCode=P) | b9e46921b129305d |
| 27 | ART003128663 | 강현호 | 259~320 | [행정기본법의 개정방향](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114499&artlNum=16421440&mmbrId=external&termlDvsnCode=P) | 54d99fcd7eca6b12 |
| 27 | ART003128664 | 배병호 | 321~323 | [토론문 『행정기본법의 개정방향』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114503&artlNum=16421441&mmbrId=external&termlDvsnCode=P) | dbbd3ee512aacef8 |
| 27 | ART003128665 | 왕승혜 | 325~327 | [토론문 『행정기본법의 개정방향』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114510&artlNum=16421442&mmbrId=external&termlDvsnCode=P) | a2a3b556516c77db |
| 27 | ART003128666 | 박훈민 | 329~365 | [행정기본법 및 기타 법령상 이의신청제도와 그 개선방향](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114527&artlNum=16421443&mmbrId=external&termlDvsnCode=P) | d80bfaf09de92cdc |
| 27 | ART003128667 | 박원규 | 367~371 | [토론문 『행정기본법 및 기타 법령상 이의신청제도와 그 개선방향』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114534&artlNum=16421444&mmbrId=external&termlDvsnCode=P) | 0903ad6ac169d74c |
| 27 | ART003128668 | 조성규 | 373~404 | [신고법제에 있어 「행정기본법」과 「행정절차법」의 관계](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114541&artlNum=16421445&mmbrId=external&termlDvsnCode=P) | ce7c5e1ff3d7bd17 |
| 27 | ART003128669 | 정호경 | 405~409 | [토론문 『｢행정기본법｣ 및 ｢행정절차법｣상 신고절차의 통합방안』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114558&artlNum=16421446&mmbrId=external&termlDvsnCode=P) | 6261ab4d757fd248 |
| 27 | ART003128670 | 김봉철 | 411~412 | [토론문 『｢행정기본법｣ 및 ｢행정절차법｣상 신고절차의 통합방안』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114565&artlNum=16421447&mmbrId=external&termlDvsnCode=P) | d0d83f22e610e0bb |
| 27 | ART003128671 | 김용섭 | 413~453 | [새만금 지역의 관할구역 결정을 위한 법제도 개선방향](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114572&artlNum=16421448&mmbrId=external&termlDvsnCode=P) | 154a6a17c321039e |
| 27 | ART003128672 | 이승훈 | 455~486 | [정당현수막 설치ㆍ관리 사무와 관련된 조례의 적법 여부](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114589&artlNum=16421449&mmbrId=external&termlDvsnCode=P) | 78d9e9e987be202f |
| 27 | ART003128674 | 박원규 | 487~519 | [「경찰관 직무집행법」상 손실보상에 관한 연구 ― 경찰책임자에 대한 구상권 행사를 포함하여 ―](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114596&artlNum=16421450&mmbrId=external&termlDvsnCode=P) | 09f92cfda604a657 |
| 27 | ART003128675 | 박균성 | 521~530 | [행정심판과 행정소송의 관계 재정립의 방향](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114600&artlNum=16421451&mmbrId=external&termlDvsnCode=P) | 0f00150f54b2dbc8 |
| 27 | ART003128676 | 안철상 | 531~537 | [행정소송제도의 개혁 방향](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070114617&artlNum=16421452&mmbrId=external&termlDvsnCode=P) | db43f16ba656834b |
| 30 | ART003325587 | 이진수 | 1~35 | [행정의 정치성과 공무원의 중립성](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010073460616&artlNum=16756172&mmbrId=external&termlDvsnCode=P) | 4fd5ce705fe37e28 |
| 30 | ART003325591 | 이재훈 | 55~87 | [대내외적 상황 변화에 대처하기 위한 정치적ㆍ정책적 판단과 이에 대한 실현 기제로서 행정법 변화에 대한 일고찰 ― 국제정세 불안으로 인한 에너지 수급 위기 대처를 위한 독일 행정법 변화상을 중심으로 ―](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010073460654&artlNum=16756176&mmbrId=external&termlDvsnCode=P) | 8828eb0b507517d1 |
| 30 | ART003325595 | 하명호 | 105~136 | [행정조직 편성권한의 소재와 배분원리](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010073460692&artlNum=16756180&mmbrId=external&termlDvsnCode=P) | 5a75000e56ed64d9 |
| 30 | ART003325596 | 이민영 | 137~179 | [행정권한과 권력분립 ― 행정위원회의 행정조직법적 준거를 중심으로 ―](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010073460706&artlNum=16756181&mmbrId=external&termlDvsnCode=P) | 89f2f955c992858b |
| 30 | ART003325597 | 박동열 | 181~207 | [지방자치단체의 지방채 발행 및 통제에 관한 고찰 ― 지방재정법 제11조 개정에 비추어 ―](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010073460713&artlNum=16756182&mmbrId=external&termlDvsnCode=P) | aad3daab840a51c2 |
| 30 | ART003325599 | 배효성 | 243~276 | [북한 에너지법제 동향과 남북 협력을 위한 법제 연구](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010073460737&artlNum=16756184&mmbrId=external&termlDvsnCode=P) | 54fbbc948215d25c |
| 30 | ART003325600 | 정태종 | 277~310 | [개인형 이동장치(PM) 안전 관리를 위한 법적 과제 ― ｢개인형 이동장치의 안전 및 관리에 관한 법률안｣의 주요 내용을 중심으로 ―](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010073460744&artlNum=16756185&mmbrId=external&termlDvsnCode=P) | b4c523ccd888fe1e |
| 30 | ART003324811 | 채영근 | 311~357 | [EU 순환경제 법제 연구 ― 에코디자인 규정(ESPR)을 중심으로 ―](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010073460751&artlNum=16756186&mmbrId=external&termlDvsnCode=P) | d57ded6d4c60b6a7 |
| 30 | ART003325602 | 송수정 | 359~408 | [난민법상 인도적 체류자의 처우에 관한 공법적 고찰 ― 유럽연합 자격규정과의 비교를 중심으로 ―](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010073460768&artlNum=16756187&mmbrId=external&termlDvsnCode=P) | 536ac9c209a83fe9 |
| 30 | ART003325603 | 전수경 | 409~455 | [디지털 기반 성과-예산 연계 법제에 관한 연구 ― 재정법제와 정보법제의 통합적 접근 ―](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010073460775&artlNum=16756188&mmbrId=external&termlDvsnCode=P) | 3e52c3f04a74b2e0 |
| 30 | ART003325605 | 정선균 | 457~481 | [법치주의 관점에서 본 원화스테이블코인의 당면 과제와 해결 방안에 대한 연구](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010073460782&artlNum=16756189&mmbrId=external&termlDvsnCode=P) | 210c679ea9ffb5b0 |
| 30 | ART003325606 | 김용섭 | 483~524 | [사계(沙溪) 김장생의 예치사상과 유교적 헌정주의 ― 한국행정법학의 정체성 확립을 위한 시론(試論)적 고찰 ―](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010073460799&artlNum=16756190&mmbrId=external&termlDvsnCode=P) | 9d6057a4e0d33e70 |

## 14시 15분 배포 보류

- 자동 승인 검토에서 main 반영을 거절했다. 사유는 앱 시험 실패 경고와 0224·0608 및 index.html의 범위였다. 이 변경은 운영 미배포다. 92db6d55 운영에서는 마지막 1일이 남고 기존 직접 연결은 27종 502편이다. 이 별첨에 적은 잔여 0일과 27종 536편은 검증한 작업본 수치다. Pages 신규 실행은 요청하지 않았다. 20시 41분 정기 작업은 운영 기준으로 진행된다. 다음 대조에서 운영 수집 상태가 바뀌면 예전 상태로 덮어쓰지 않는다.
- 비밀값 0건, 동기화 0, Python 73건 통과, 앱 1,634건 중 1,613건 통과, 실패 21개 이름 비교 종료 코드 0, 서버 시험 및 기타 단계 6건 통과를 확인했다. 세 방 index.html에서 동기화로 바뀐 부분은 파일 해시뿐이다. 버전 표기 방식은 유지했다. 34편의 PDF 주소와 인용 문자열을 별도로 대조해 불일치 0건이다. OAI 기본 형식으로 203건의 서지를 추가 교차 확인했고 남은 1건은 위의 501105다.

## 15시 재검증과 배포 범위

- **원문 연결과 화면 수정은 미배포다.** 검증본의 3개 방 index.html에서 해시 이외 변경이 0건임을 독립 비교했다. 자동 승인 검토가 버전 표기 유지 지시와 앞선 거절을 근거로 동기화 파일 업로드를 거절했다. 중복 시도하지 않았다. 운영 27종 502편, 미배포 53편, 새 연결 0편이다. UI 변경·다른 방 파일·색인 재발행은 모두 제외했다. 화면 문구 변경 없음.
- 개인 보관 패치 KCI-20261221-53.patch의 SHA-256은 3d4801a2d5d7f5e8a0fec485a253c8df84f09b4b6d697bf5b20412f88ce43023이다. 14시 검증 34편을 포함하므로 두 패치를 겹쳐 쓰지 않는다. 원문 자체는 보관하지 않았다.
- 통합 시험본에서 동기화 0, 비밀번호 0건, Python 78건, 정밀검색 32건 통과. 앱 1,634건 중 실패 21개 이름이 기존 목록과 정확히 일치했고 서버 등 나머지 6단계 통과. 새 19편의 인용문과 주소 불일치 0건. 모의 390폭 화면 회전 직후 글자 요소가 교체되어 스크롤 시험이 한 번 중단됐다. 같은 시험을 다시 실행해 통과했고 모의 360쪽 PDF 두 차례 첫 표시 58·43ms, 닫은 뒤 잔류 0개였다. 실제 iPad의 안정성은 미확인이다.

소유자의 추가 배포 승인에 따라 앞선 보류본 c9c05078을 최신 main 92db6d55와 대조했다. 이번 묶음은 수집 상태와 도구·시험·별첨으로 한정한다. 같은 날 별도 기록 커밋은 만들지 않는다. [이 파일을 추가한 커밋](https://github.com/dksdyghks/dksdyghks.github.io/commits/main/_src/kci-harvest/HANDOVER-20261221-history.md)의 번호와 Pages 결과, 앞선 50725902409 성공은 23일 별첨에 적는다.

- 15시 03분 지정 클라우드 Chrome의 1502호는 로그인 화면이었다. 재로그인하지 않았고 종료할 세션도 없었다. 다른 방 실서비스는 열지 않았다. 인증이 필요한 서버 저장, 학술지별 추가 수집, 연도별 API 재조회와 실기기 확인은 미실시다. 별도 계정 조치나 질문은 없다.
- 50596598542 이후 전수 수집 병합 로그와 마지막 50725119580의 0일·0편을 확인했다. 앞서 대조한 204건을 근거로 마지막 하루를 반영한다. 월별 파일 변경 없이 두 곳의 back과 sweep의 done만 바뀐다. 시간별·연쇄 작업을 복구하지 않았다. 색인 자체는 다음 정기 묶음까지 유지한다. 지난 50725902409 이후 중복 실행은 없었다.
- 운영 98,388행 그대로다. 공개 색인 점검기가 15번째 주제어 열과 논문번호 없는 연도별 행을 거부하던 오류를 수정했다. 논문번호 93,863개와 연도별 4,525행을 분리해 집계했다. 원시 파일 58,842,497바이트를 빠른 색인의 해당 내용과 대조했다. 두 형식을 유지하며 번호 위치, 묶음 버전과 행 수도 검사한다.
- 생성기는 내용이 달라진 파일만 쓴다. 같은 자료로 생성기 변경 전후 파일 904개의 내용과 수정 시각 차이가 0개였다. 손상된 묶음 하나를 고치는 경우와 무관한 파일 보존도 시험했다. 이는 디스크 쓰기 절감이다. Git 이력의 실제 증가량은 22·23일 새 전체 복제에서 측정한다.
- 20시 41분 정기 반영 전 시험본에서는 872개 파일이 달라졌다. 14개 기존 필드 변경 0행, 주제어 열 18,207 → 25,728행이며 기존 41행에도 주제어가 덧붙었다. 정기 반영 후 1,165편 복원과 한 번만 배포됐는지 확인해야 한다. Node 로컬 모듈 검색의 운영 자료 → 시험본 결과는 선거관리위원회 57 → 61, 선거범죄 20 → 21, 헌법재판소 2,042 → 2,094, 행정소송 433 → 460이다. 법학연구는 양쪽 모두 10,427행이고 최용의 ART002697662는 한 번만 나온다.
- DOI 공유 15쌍 중 동일 학술지·제목·저자·발행시점·권호·쪽수가 일치하는 두 쌍은 ART002279531/ART002279532, ART002808763/ART002809631이다. 숭실대 자치경찰제 논문이 두 줄인 것을 재현했다. 서로 다른 원문과 책장 기록을 오연결할 수 있어 번호를 합치지 않았다. 연도별 행에 이미 실린 호를 제외하면 권호 공백 후보는 17개다. 공법연구 33권 4호 000436/VOL000000030은 KCI 응답에 논문 목록이 없어 중단했다. 헌법학연구 12권 4호는 기존 연도표에도 없다. 입법과 정책은 월별과 44개 권호 목차의 528개 번호가 일치한다. 단독 목록 총수 529의 차이 1건은 미확인이다.
- 미배포 시험본에 아래 한국행정법학회 2023년 제24호 7편·제25호 12편을 추가했다. 행정법학의 월별 116편은 모두 open=false이고, 미리보기와 공개 표시는 구별했다. 호별 목록의 두 식별자로 로그인 없이 HTTP 200 PDF를 받아 제목·저자·발행연도·권호와 쪽수를 대조했다. 저자를 확인하지 못한 ART002949468은 제외했다. 명지대 연구소 목록은 열렸으나 교보 검색은 시간 초과여서 추가하지 않았다. 기존 502편과 위 34편을 포함한 시험본은 27종 555편이다. 서버 자동 저장 수치는 아니다.
- 문구 신설·변경 없이 ‘행정법학 PDF · 교보 스콜라’를 사용했다. 정밀검색 32건을 통과했다. 1502 로컬 Chromium에서 384·820·1180·1020·1536폭으로 ART003007141을 열어 캡처했다. 초록 너비는 344 또는 583px이고 창 가로 넘침은 모두 0px였다. 세 방 index.html의 자동 생성 해시를 제외한 차이가 없었다. 동기화 종료 0, 신규 비밀번호 검출 0건, 실패 시험 이름이 기존 21개와 일치하고 나머지 단계 통과 시에만 이 묶음을 반영한다.

| 호 | 논문번호 | 저자 | 면 | 개별 PDF | 파일 SHA-256 앞 16자리 |
|---|---|---|---|---|---|
| 24 | ART002949453 | 김용섭 | 27~55 | [조정제도의 혁신을 위한 법정책적 과제](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010047337043&artlNum=14228293&mmbrId=external&termlDvsnCode=P) | bfa7c003c1121aaf |
| 24 | ART002949454 | 왕승혜 | 57~90 | [경계영역 보건의료제품의 안전관리에 관한 행정법적 쟁점](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010047337050&artlNum=14228294&mmbrId=external&termlDvsnCode=P) | 80dad8f4796ef424 |
| 24 | ART002949455 | 김웅기 | 91~119 | [우리 식품법령체계의 벌칙 및 과태료에 대한 정합성 검토](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010047337067&artlNum=14228295&mmbrId=external&termlDvsnCode=P) | c3503758f69362ff |
| 24 | ART002949460 | 이승훈 | 151~187 | [행정소송에서의 소의 변경](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010047337102&artlNum=14228299&mmbrId=external&termlDvsnCode=P) | be14e2c0dfae51e2 |
| 24 | ART002949464 | 정해영 | 201~232 | [개발행위허가에 관한 항고소송에서 사법심사와 증명책임](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010047337133&artlNum=14228302&mmbrId=external&termlDvsnCode=P) | ec1aa01f30a2b346 |
| 24 | ART002949470 | 장휘진 | 263~311 | [러시아연방의 행정쟁송 체계와 구조](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010047337171&artlNum=14228306&mmbrId=external&termlDvsnCode=P) | be9eb245117c08ce |
| 24 | ART002949474 | 김현준 | 343~345 | [\[서평\] Voßkuhle/Eifert/Möllers (Hrsg), Grundlagen des Verwaltungsrechts, 3. Auflage. 2022, LXXIII, 4091 S. C.H.BECK](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010047337195&artlNum=14228308&mmbrId=external&termlDvsnCode=P) | 8c25237947180808 |
| 25 | ART003007141 | 정하중 | 1~64 | [국가임무의 민영화와 헌법적 한계](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067779061&artlNum=16252864&mmbrId=external&termlDvsnCode=P) | 4cf6e8eab8c80c23 |
| 25 | ART003007142 | 이광윤 | 65~87 | [공기업의 법적 개념에 관한 연구](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067779078&artlNum=16252865&mmbrId=external&termlDvsnCode=P) | 3ebc7bf13e01c4c3 |
| 25 | ART003007144 | 배병호 | 135~157 | [특허심판의 임의적 전치주의 채택에 대한 소고](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067779092&artlNum=16252867&mmbrId=external&termlDvsnCode=P) | 0bb0160ae3464cb1 |
| 25 | ART003007145 | 김해룡·권경선 | 159~194 | [좋은 입법을 위한 행정법학적 과제](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067779106&artlNum=16252868&mmbrId=external&termlDvsnCode=P) | 7de8203a97fae76d |
| 25 | ART003007174 | 성중탁 | 195~237 | [우리나라 행정계획 및 관련 법제의 쟁점과 몇 가지 개선방안](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067779113&artlNum=16252869&mmbrId=external&termlDvsnCode=P) | 8eb50be1a05912ab |
| 25 | ART003007146 | 조정찬 | 239~243 | [토론문 『우리나라 행정계획 및 계획 관련 법제의 쟁점과 몇 가지 개선방안』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067779120&artlNum=16252870&mmbrId=external&termlDvsnCode=P) | c9e0d424154c008f |
| 25 | ART003007161 | 방동희 | 249~251 | [토론문 『우리나라 행정계획 및 관련 법제의 문제점과 개선방안』에 대하여](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067779144&artlNum=16252872&mmbrId=external&termlDvsnCode=P) | 6bb5973ef5915fdc |
| 25 | ART003007162 | 황창근 | 253~286 | [좋은 행정 구현을 위한 청문절차 개선과제](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067779151&artlNum=16252873&mmbrId=external&termlDvsnCode=P) | 21a091a47eb63821 |
| 25 | ART003007168 | 박현정 | 337~375 | [권력적 행정조사에 대한 사법통제](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067779203&artlNum=16252878&mmbrId=external&termlDvsnCode=P) | 47dd8d8cc4da4fc4 |
| 25 | ART003007169 | 박종준 | 377~418 | [관광규제 혁신과 규제샌드박스](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067779210&artlNum=16252879&mmbrId=external&termlDvsnCode=P) | f2ab6cca070c8cec |
| 25 | ART003007170 | 강현호 | 419~465 | [법치행정구현을 위한 행정계획법제의 구성체계 및 내용](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067779227&artlNum=16252880&mmbrId=external&termlDvsnCode=P) | 519933e6280a6793 |
| 25 | ART003007172 | 김대인 | 499~505 | [\[서 평\] Cane/Hofmann/Ip/Lindseth, (ed.), The Oxford Handbook of Comparative Administrative Law (Oxford University Press, 2021)](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010067779241&artlNum=16252882&mmbrId=external&termlDvsnCode=P) | f86ca8a2e21ca0b0 |
