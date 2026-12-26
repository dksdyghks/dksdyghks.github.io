# 대리 기간 기록 별첨 · 2026년 12월 21일 16시 KST

> **2026년 12월 21일의 기록입니다.** 지금의 구조, 명령, 배포 방법은 [README](../README.md)가 기준입니다.

[13시](HANDOVER-20261221-batch.md)와 [14시](HANDOVER-20261221-history.md) 기록을 이어 쓴다. 수요일 인계에는 92db6d55의 [Pages 50725902409](https://github.com/dksdyghks/dksdyghks.github.io/actions/runs/50725902409)와 a0bf814e의 [50741577849](https://github.com/dksdyghks/dksdyghks.github.io/actions/runs/50741577849)가 각각 한 번 성공한 결과와 [이 별첨을 추가한 커밋](https://github.com/dksdyghks/dksdyghks.github.io/commits/main/_src/kci-harvest/HANDOVER-20261221-myongji.md)의 배포 결과를 함께 옮긴다.

## 용량과 수집

- 오늘 전체 main 이력의 git count-objects -vH 결과는 13시 별첨의 size-pack 548.02 → 635.62 MiB다. 22일과 23일에도 같은 조건으로 측정한다. 이 변경에는 색인 파일이 없다. 시간별·연쇄 실행이나 추가 배포 작업을 만들지 않았다.
- 다음 색인을 임시로 생성하면 904개 중 872개 파일의 내용이 바뀐다. 1502/kciq만 대상으로 한 격리 실험에서 현재 한 버전은 55,068,793바이트, 시험본까지 두 버전은 66,856,290바이트였다. 차이 11.24 MiB는 전체 저장소의 실측 증가량과 구별한다. git pack-objects의 window 10, depth 50, threads 2, 개체·델타 재사용 끔.
- 공개 fast/v.json은 law-78dddf46121c541f, 98,388행(변동 0), 고유 논문번호 93,863개와 번호 없는 4,525행이다. a4628a44의 90,215개 번호가 전부 남았다. 주제어가 사라진 1,165개 번호를 독립 비교해 시험본 15열에서 모두 복원되고 앞 14열은 그대로임을 확인했다. 주제어 열이 있는 행은 18,207 → 25,728이다. 운영 복원 및 단일 배포 확인은 20시 41분 정기 작업 이후에 한다.
- 전수 병합 이력을 대조했다. 50596598542는 1,476일·37,383건, 50631424646은 2,831일·30,996건, 50658916931은 67일·17건, 50719101063은 202일·5,833건, 50725119580은 0일·0건이다. 합계로 색인 편수를 계산하지 않는다. 이전 별첨에서 처리한 2019-05-12를 포함해 공개 state와 law/index는 2013-03-21~2026-12-20, 월별 92,506건이다. sweep의 done과 parts는 비었고 남은 수집 날짜는 0일이다. 학술지별 완전성은 별도 과제다. 목록 2,097개 중 법학 65개가 대기열 165개에 모두 있다. 상사법연구 000120과 SER000009168도 있어 추가하지 않았다.

## 명지법학 · 명지대학교 법학연구소 · SER000003515

- 월별 자료에서 57종 중 53종은 공개값이 있고 교육법학연구는 모름 21편이지만 기존 KCI 다운로드 근거가 있어 제외했다. 명지법학은 공개 0, 비공개 114, 모름 0이다. 아래 18개 ID는 모두 open=false이고 별도 KCI 내려받기 확인 목록에도 없다. 이번에 KCI 서버에서 직접 재판정하지 않았다.
- 2026-12-21 [연구소 원문 목록](https://www.mjulaw.ac.kr/subList/32000001963)과 교보 스콜라 발행기관 번호 20807의 호별 목록에서 제목·저자·권호·시작면·끝면으로 찾았다. 로그인 없이 개별 PDF 25건을 열었다. 명지법학 한자 표제와 ISSN, 발행 연월, 권호, 제목, 저자, 시작면, 다음 면과 전체 쪽수까지 일치한 18편만 기존 sources.json의 official에 추가한다. 확인한 범위는 2024~2026년 4개 호이며 전 호를 보장하지 않는다. PDF는 저장하지 않았다.
- 23권 1호 ART003107293, ART003107298, ART003107302, ART003107307, ART003107308, ART003107309, ART003107311은 각각 서지보다 PDF가 한 쪽 짧아 보류했다. 원인 미확인이다.
- 14시 별첨의 행정법학 34편은 a0bf814e의 화면 변경 제외로 운영에 포함되지 않았다. 이후 보류한 53편과 중복 합산하지 않는다. 기준 27종 502편에서 기존 1종 18편을 추가한 검증 대상은 27종 520편이다. 서버의 자동 저장 가능 편수는 확인하지 않았다.
- 각 링크는 검색 결과의 schlrCmdtcode와 artlNum 두 번호를 함께 사용한다. [회귀 시험](../test-precise-search.mjs)은 각 ID의 단일 검색 결과, 서지, 각주, URL, KCI 공개 우선순위와 매핑 부재 시 동작을 대조한다.

| KCI 번호 | 권·호 | 인쇄면 | 개별 원문 |
|---|---|---|---|
| ART003303528 | 2026 24권 2호 | 1–22 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071873009&artlNum=16596161&mmbrId=external&termlDvsnCode=P) |
| ART003303531 | 2026 24권 2호 | 23–48 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071873016&artlNum=16596162&mmbrId=external&termlDvsnCode=P) |
| ART003303533 | 2026 24권 2호 | 49–72 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071873023&artlNum=16596163&mmbrId=external&termlDvsnCode=P) |
| ART003303535 | 2026 24권 2호 | 73–106 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071873030&artlNum=16596164&mmbrId=external&termlDvsnCode=P) |
| ART003303548 | 2026 24권 2호 | 107–122 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071873047&artlNum=16596165&mmbrId=external&termlDvsnCode=P) |
| ART003303549 | 2026 24권 2호 | 123–136 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071873054&artlNum=16596166&mmbrId=external&termlDvsnCode=P) |
| ART003303550 | 2026 24권 2호 | 137–158 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071873061&artlNum=16596167&mmbrId=external&termlDvsnCode=P) |
| ART003173741 | 2025 23권 2호 | 177–194 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433141&artlNum=16453554&mmbrId=external&termlDvsnCode=P) |
| ART003231744 | 2025 24권 1호 | 19–37 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010071476479&artlNum=16556860&mmbrId=external&termlDvsnCode=P) |
| ART003107292 | 2024 23권 1호 | 1–22 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069702531&artlNum=16380312&mmbrId=external&termlDvsnCode=P) |
| ART003107297 | 2024 23권 1호 | 49–72 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069702555&artlNum=16380314&mmbrId=external&termlDvsnCode=P) |
| ART003107299 | 2024 23권 1호 | 101–122 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069702579&artlNum=16380316&mmbrId=external&termlDvsnCode=P) |
| ART003107300 | 2024 23권 1호 | 123–142 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069702586&artlNum=16380317&mmbrId=external&termlDvsnCode=P) |
| ART003107301 | 2024 23권 1호 | 143–160 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069702593&artlNum=16380318&mmbrId=external&termlDvsnCode=P) |
| ART003107304 | 2024 23권 1호 | 187–214 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069702614&artlNum=16380320&mmbrId=external&termlDvsnCode=P) |
| ART003107306 | 2024 23권 1호 | 215–238 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069702621&artlNum=16380321&mmbrId=external&termlDvsnCode=P) |
| ART003107313 | 2024 23권 1호 | 321–338 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069702676&artlNum=16380326&mmbrId=external&termlDvsnCode=P) |
| ART003107315 | 2024 23권 1호 | 339–364 | [PDF](https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010069702683&artlNum=16380327&mmbrId=external&termlDvsnCode=P) |

## 점검과 미확인 사항

- 기존 문구 ‘명지법학 PDF · 교보 스콜라’와 ‘PDF’를 유지한다. 로컬 Chromium 384·820·1180·1020·1536 폭에서 ART003303528의 결과와 논문 창 주소가 같고 가로 넘침이 없었다. 화면 캡처로 확인했다. 실기기 시험은 하지 않았다.
- 15시 56분 지정 클라우드 Chrome의 1502호는 이미 로그인 화면이었다. 재로그인과 로그아웃을 실행하지 않았다. 다른 방 실서비스는 열지 않았다. 인증이 필요한 검색·읽기, 학술지 수집, 2021~2024 연도키 재조회, 운영 서버 책장 저장은 미검증이다.
- 배포 조건은 동기화 종료 0, 비밀번호 검출 0건, 나머지 단계 통과와 [기존 실패 21개](../predeploy-known.txt) 이름의 정확한 일치다. 앞선 기록의 출입문 foot 호출 3건, 홈페이지 논문 BLOCKS 탐색 1건, 한영 홈페이지 화면 기대값 17건은 범위 밖이다. 별도 소유자 질문은 없다.
