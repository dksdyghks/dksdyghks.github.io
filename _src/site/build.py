#!/usr/bin/env python3
"""Builds the homepage (0128.kr and 0128.kr/ko/) from the data below, style.css, script.js and doors.js.

    python3 _src/site/build.py --out DIR

writes DIR/index.html, DIR/ko/index.html and the page's own cut fonts (DIR/fonts/home/). Nothing is ever written
anywhere else: to publish, build into an empty folder, look at it, and copy those files over the site's.
(The portraits are cut by make_photo.py; the uncut fonts are found as home_fonts.py says.)

The older steps below the homepage (404.html, the rooms, the Log) still name their old folders and are not run.
"""
import sys
from html import escape as e
import re
from urllib.parse import quote
from pathlib import Path

SRC = Path(__file__).resolve().parent      # _src/site
REPO = SRC.parents[1]                      # the site, as committed (icons, logos: read only)
if '--out' not in sys.argv:
    sys.exit('usage: build.py --out DIR   (the homepage is written into DIR, never into the repository itself)')
OUT = Path(sys.argv[sys.argv.index('--out') + 1]).resolve()
if OUT == REPO:
    sys.exit('build into a folder of its own, then copy index.html, ko/index.html and fonts/home/ over')

PHOTO = __import__('json').loads((Path(__file__).parent / 'photo.json').read_text())  # the profile photo's cuts (make_photo.py)
EN_MONTH = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()

def ko_ym(y, m, d=None): return f'{y}. {m}. {d}.' if d else f'{y}. {m}.'
def en_ym(y, m, d=None): return f'{EN_MONTH[m-1]} {d}, {y}' if d else f'{EN_MONTH[m-1]} {y}'

# ---------------------------------------------------------------- data
# phrases kept on one line in titles: terms and noun groups a line break would cut in two
# (12.18, the owner) a few English titles set a hair tighter at one size of screen, so a named phrase stays on the line
# above (style.css): on a full computer screen “National Election Commission’s”; on a smaller one “Judicial Inclination of
# the Fifth Korean Constitutional”; and there the cybersecurity title's first line set flush at both sides
TT_CLASS = {'National Election Commission': ' tc', 'Judicial Inclination': ' tj', 'Cybersecurity Services': ' tcy'}
KEEP = ['Independence and Authority', 'Investigation in Comparative', 'Warrant Requirement and', 'in Korea’s Military', 'Constitutional Defects in Korea’s Election', '전유화 금지 원칙과', '항공분야의 특수성과']   # (12.18, the owner) these stay on one line
PERSON = {
    'ko': dict(name='안요환', role='공군사관학교 항공우주정책학과',
               fields=['입법정책', '정치관계법', '행정법', '헌법']),
    'en': dict(name='Yohan Ahn', role='Republic of Korea Air\u00a0Force\u00a0Academy',
               fields=['Election & Political Law', 'Legislative Policy', 'Public Law']),
}
EPIGRAPH = '“Drei berichtigende Worte des Gesetzgebers und ganze Bibliotheken werden zu Makulatur.”'
EPIGRAPH_CITE = {
    'ko': 'J. H. von Kirchmann, 「학문으로서 법학의 무가치성」(1847)',
    'en': 'J. H. von Kirchmann, <i>Die Wertlosigkeit der Jurisprudenz als Wissenschaft</i> (1847)',
}
STATEMENT = {
    'ko': ('', '', ''),  # 한국어 화면에는 소개 문단을 두지 않는다
    'en': ('', '', ''),  # no statement in the English view either
}
TERMS = [((2023, 1), 9), ((2023, 2), 9), ((2024, 1), 9), ((2024, 2), 9), ((2025, 1), 9), ((2025, 2), 9), ((2026, 1), 9), ((2026, 2), 6)]  # (year, term): credits taught
TEACHING = {
    'ko': ['법학개론', '융합캡스톤', '행정법', '항공우주법', '헌법과 민주시민'],
    'en': ['Introduction to Law', 'Capstone Design', 'Administrative Law', 'Aviation and Space Law', 'Constitutional Law'],
}
EDUCATION = {  # newest first: (school, department, degree)
    'ko': [('서강대학교', None, '법학박사'), ('서강대학교', None, '법학석사'),
           ('University of Queensland', None, '정치학석사'),
           ('연세대학교', None, '정치학사')],
    'en': [('Sogang University', None, 'Ph.D. in Law'), ('Sogang University', None, 'M.A. in Law'),
           ('The University of Queensland', None, 'Graduate study in International Relations'), ('Yonsei University', None, 'B.A. in Political Science')],
}
EDU_MARKS = [None, 2020, 2018]  # the year on the rule above each school's row (none above the first)
EDU_TOP = 2026  # beside 서강대학교, the newest row (the year alone at its right, as the others)
EDU_START = 2014  # 연세대학교 입학: the year alone under the last row (as 2020 under the affiliations)
AFFILIATION = [  # (start, end or None while current, ko org, ko dept, en org, en dept)
    ((2023, 2), (2026, 12), '공군사관학교', '항공우주정책학과', 'Republic of Korea Air Force Academy', 'Department of Aerospace Policy'),
    ((2021, 4), (2022, 7), '중앙선거관리위원회', '제도연구부', 'National Election Commission', 'Electoral Systems Research Division'),
    ((2020, 1), (2021, 2), '국회입법조사처', '기획법무담당관실', 'National Assembly Research Service', 'Planning and Legal Affairs Division'),
]
# posts at one parent body, shown as one row under the parent's name and logo, the later post first:
# ko org of the row -> (ko parent, en parent, [(ko unit, ko dept, en unit, en dept)])
AFFIL_GROUP = {'국회입법조사처': (None, None, [  # (no parent row: the two posts each with its own logo on the line)
    ('입법조사처', '기획법무담당관실', 'Research Service', 'Planning and Legal Affairs Division', '국회입법조사처', 'National Assembly Research Service'),
    ('예산정책처', '총무담당관실', 'Budget Office', 'General Affairs Division', '국회예산정책처', 'National Assembly Budget Office')])}
THESES = [  # newest first
    dict(date=(2026, 8), ko_kind='박사', en_kind='Ph.D.',
         ko='선거관리위원회의 독립성과 정치적 중립성에 관한 연구',
         en='The Independence and Political Neutrality of Korea’s National Election Commission',
         ko_note='박사학위논문, 서강대학교', en_note='Doctoral dissertation, Sogang University'),
    dict(date=(2022, 8), ko_kind='석사', en_kind='Master’s',
         ko='헌법상 영장주의와 선거관리위원회의 선거범죄 조사에 관한 연구',
         en='A Study on Warrant Requirement and Investigations Conducted by the National Election Commission',
         ko_note='석사학위논문, 서강대학교', en_note='Master’s thesis, Sogang University'),
]

# (date, ko title, ko subtitle, en title, ko journal, ko vol, en journal, en vol, pages, ko authors, en authors, ko fund, en fund)
LP = ('입법과 정책', 'Legislation and Policy Studies')
LJ = ('법조', 'Korean Lawyers Association Journal')
BJ = ('법제', 'Legislation')
MS = ('군사과학논집', 'Journal of Military Science Research')
SE = ('선거연구', 'The Study of Election')
CFE = ('자유기업원 연구비\u00a0지원', 'Funded by the Center for Free Enterprise')
PAPERS = [
    ((2021, 4, 30), '우리나라 중대재해처벌 관련 법제의 개선방안 연구:', '「중대재해처벌법」을 중심으로',
     'A Study on the Improvements of Korea’s Criminal Punishment Law for Severe Accidents',
     LP[0], '제13권 제1호', LP[1], 'Vol. 13, No. 1', '63-88', None, None, None),
    ((2021, 8, 31), '불법원인급여에 대한 반환 금지 규정의 개선방안 연구:', '대법원 1993. 12. 10. 선고 93다12947 판결을 기초로',
     'A Study on the Improvements of Korea’s Civil Act Article Regarding ‘Performance for Illegal Cause’',
     LP[0], '제13권 제2호', LP[1], 'Vol. 13, No. 2', '35-58', None, None, None),
    ((2022, 8, 31), '선거관리위원회 조사권에 관한 일고찰', None,
     'A Study on the Improvements of National Election Commission’s Investigative Powers',
     LP[0], '제14권 제2호', LP[1], 'Vol. 14, No. 2', '31-59', None, None, None),
    ((2022, 8, 31), '헌법상 영장주의에 관한 일고찰', '- 적용범위의 현실화를 위한 개헌안을 중심으로 -',
     'Warrant Requirement for Administrative Institutions',
     '입법학연구', '제19집 제2호', 'Journal of Legislation Studies', 'Vol. 19, No. 2', '159-184', None, None, None),
    ((2023, 12, 31), '제5기 헌법재판소 결정에 대한 성향분석', '- 집회·결사의 자유를 중심으로 -',
     'Judicial Inclination of the Fifth Korean Constitutional Court Regarding Right to Freedom of Assembly and Association',
     MS[0], '제74집', MS[1], 'Vol. 74', '107-124', None, None, None),
    ((2024, 3, 31), '부동산 담보신탁에서 완전한 소유권의 이전 필요성', '- 대법원 2022. 5. 12. 선고 2017다278187 판결을 중심으로 -',
     'A Study Regarding the Necessity of Transferring Absolute Ownership in Collateral Trust',
     'Ewha Law Review', '제13권', 'Ewha Law Review', 'Vol. 13', '71-88', None, None, None),
    ((2024, 4, 28), '군형법상 상관모욕죄의 입법적 및 해석적 오류', None,
     'Legislative and Interpretive Error in Korea’s Military Justice for Insult to Superior',
     LJ[0], '통권 제764호', LJ[1], 'No. 764', '122-147', None, None, None),
    ((2024, 12, 15), '선거 관련 법제에 관한 헌법학적 연구', '- 선거범죄로 인한 당선무효를 중심으로 -',
     'A Constitutional Study on Korea’s Election Law for Overturning of Election due to Election Crime',
     BJ[0], '통권 제707호', BJ[1], 'No. 707', '115-142', None, None, ('서강대학교 연구비\u00a0지원', 'Funded by Sogang University')),
    ((2024, 12, 28), '우리나라의 적극행정 법제에 관한 연구', '- 제도의 모호성과 모순성 및 무가치성 문제를 중심으로 -',
     'Korea’s Legislation for Active Administration',
     LJ[0], '통권 제768호', LJ[1], 'No. 768', '139-159', '이유진·안요환', 'Yu Jin Lee & Yohan Ahn', None),
    ((2025, 7, 31), '재판의 전제성과 예외로서 심판의 필요성', None,
     'Prerequisite for Constitutional Adjudication',
     '명지법학', '제24권 제1호', 'Myongji Law Review', 'Vol. 24, No. 1', '19-37', None, None, CFE),
    ((2025, 9, 15), '선거범죄 조사 관련 헌법재판소의 해석과 일본 사례', None,
     'Constitutional Court of Korea’s Interpretation on Election Crime Investigation in Comparative Perspective with Japan',
     BJ[0], '통권 제710호', BJ[1], 'No. 710', '259-280', None, None, None),
    ((2025, 10, 28), '민간투자법의 입법론적 개선 필요성에 관한 연구', None,
     'Interpretation on ‘Supervision and Order’ for Public-Private Partnership Project Matters',
     LJ[0], '통권 제773호', LJ[1], 'No. 773', '272-293', '안요환·정도준', 'Yohan Ahn & Do-june Jeong', CFE),
    ((2025, 11, 30), '우리 헌법상 선거제도와 선거관리 일반론', None,
     'Constitutional Framework of the Electoral System and Election Management in Korea',
     SE[0], '제23호', SE[1], 'No. 23', '61-88', None, None, None),
    ((2025, 12, 30), '사이버안보 업무에 관한 헌법학적 연구', '- 국가정보기관 직무로서의 문제를 중심으로 -',
     'A Constitutional Study on Cybersecurity Services: Issues Regarding the Duties of Korea’s National Intelligence Service',
     '법과정책', '제31집 제3호', 'Law & Policy Review', 'Vol. 31, No. 3', '181-208', '안요환·최은석', 'Yohan Ahn & Eun-Suk Choi',
     ('국고 연구비\u00a0지원', 'Government-funded')),
    ((2025, 12, 31), '공범과 신분에 관한 규정의 개선방안 연구', None,
     'A Study on the Improvements of Korea’s Criminal Act Article Regarding ‘Complicity and Status’',
     MS[0], '제76집', MS[1], 'Vol. 76', '37-54', None, None, None),
    ((2025, 12, 31), '헌법적 관점에서 본 전유화 금지 원칙과 우주사고 책임', None,
     'Issues on Outer Space Treaty’s Non-Appropriation Principle and Liability Regimes in Korea for Damage Caused by Space Objects: A Constitutional Perspective',
     '법과정책연구', '제25집 제4호', 'Journal of Law and Politics Research', 'Vol. 25, No. 4', '39-65', '안요환·조원용', 'Yohan Ahn & WonYong Cho', None),
    ((2026, 4, 30), '근우주 영역의 규범적 공백에 관한 일고찰', '- 근우주식별구역의 제언 -',
     'A Study on the Normative Gap in Near Space: Proposal for a ‘Near Space Identification Zone’',
     '항공우주정책·법학회지', '제41권 제1호', 'The Korean Journal of Air & Space Law and Policy', 'Vol. 41, No. 1', '129-149',
     '조정흠·이의섭·박세혁·최지웅·안요환', 'JeongHeum Jo, EuiSub Lee, SeHyeok Park, JiUng Choi & Yohan Ahn', None),
    ((2026, 5, 31), '선거관리 주체의 독립성과 권한 통제에 관한 비교연구:', '미국 및 캐나다 법제 사례를 중심으로',
     'Comparative Study on Independence and Authority Control of Election Management Bodies',
     SE[0], '통권 제24호', SE[1], 'No. 24', '65-85', None, None, None),
    ((2026, 12, 15), '선거관리위원회법의 위헌적 요소', None,
     'Constitutional Defects in Korea’s Election Commission Act',
     BJ[0], '통권 제715호', BJ[1], 'No. 715', '231-261', None, None, None),
]
PROJECTS = [  # newest first: (period, ko title, ko sponsor, en title, en sponsor); period = ((y,m),(y,m)) or year
    (((2026, 3), (2026, 11)), '북한 공무원·행정관료제도에 관한 법적 연구', '공군사관학교', 'DPRK’s Civil Service and Administrative Bureaucracy', 'Republic of Korea Air Force Academy'),
    (((2025, 3), (2025, 11)), '사이버안보 업무에 관한 헌법학적 연구', '공군사관학교', 'A Constitutional Study on Cybersecurity Services', 'Republic of Korea Air Force Academy'),
    (((2024, 3), (2025, 2)), '우리나라 공직선거법의 개선방안에 관한 헌법학적 연구', '서강대학교', 'Improving Korea’s Public Official Election Act', 'Sogang University'),
    ((2021, 8), '외국의 재선거와 보궐선거', '중앙선거관리위원회', 'Re-elections and By-elections in Foreign Countries', 'National Election Commission'),
]
TALKS = [  # newest first: (y,m,d, ko role, en role, ko title, ko venue, en title, en venue)
    (2026, 12, 14, '발표', 'Speaker', '위험책임의 법리와「우주손해배상법」', '국회 법제실 전문가 간담회',
     'Risk–Liability Theory and the Space Liability Act', 'National Assembly (Legislative Counsel Office)'),
    (2026, 11, 20, '발표', 'Speaker', '민간투자법상 감독명령 관련 판례에 대한 고찰', '한국공공계약법학회 제11회 세미나',
     'Case Law on Supervisory Orders under the PPP Act',
     'Korean Society of Public Contract Law'),
    (2025, 8, 28, '발표', 'Speaker', '우주법제의 헌법적 쟁점',
     '제7회 한국헌법학자대회',
     'Constitutional Issues in Space Legislation of Korea',
     'Korean Constitutional Law Association'),
    (2025, 4, 19, '발표', 'Speaker', '위헌법률심판의 적법요건 판단에 관한 일고찰', '한국헌법판례연구학회 제149회 월례발표회',
     'Rethinking Admissibility in Constitutional Review', 'Korean Society of Constitutional Case Law'),
    (2024, 8, 30, '발표', 'Speaker', '선거범죄로 인한 당선무효의 존립방안', '제6회 한국헌법학자대회',
     'Invalidating Elected Seats for Electoral Crimes',
     'Korean Constitutional Law Association'),
    (2023, 6, 16, '토론', 'Discussant', '중대재해처벌법의 적용에서 항공분야의 특수성과 관련 법적 쟁점', '한국항공우주정책·법학회 제70회 학술대회',
     'Aviation Under the Serious Accidents Punishment Act',
     'Korean Society of Air & Space Law and Policy'),
]
# institutions: each one's logo stands beside its name under 학력 and 소속, and opens its website
ORGS = [  # (logo file in logos/, ko name, en name, website)
    ('yonsei.svg', '연세대학교', 'Yonsei University', 'https://www.yonsei.ac.kr/'),
    ('uq.svg', 'The University of Queensland', 'The University of Queensland', 'https://www.uq.edu.au/'),
    ('nabo.svg', '국회예산정책처', 'National Assembly Budget Office', 'https://www.nabo.go.kr/ko/index.do'),
    ('nars.png', '국회입법조사처', 'National Assembly Research Service', 'https://www.nars.go.kr/'),
    ('nec.png', '중앙선거관리위원회', 'National Election Commission', 'https://www.nec.go.kr/'),
    ('sogang.png', '서강대학교', 'Sogang University', 'https://www.sogang.ac.kr/'),
    ('afa.png', '공군사관학교', 'Republic of Korea Air Force Academy', 'https://rokaf.airforce.mil.kr/afa/index.do'),
    ('na.png', '국회', 'National Assembly', 'https://www.assembly.go.kr/'),
]
# (the eye, not the file: each mark at one visual size. Measured: a mark's box, how much of it is ink and how dark; a dense
# navy disc (연세, 예산정책처) reads larger than a pale seal or line drawing of the same box (서강, 공사, 선관위), so it is set smaller)
LOGO_SCALE = {'yonsei.svg': 0.86, 'uq.svg': 1.07, 'nabo.svg': 0.88, 'nars.png': 0.98, 'nec.png': 1.13, 'sogang.png': 1.05,
              'afa.png': 1.11, 'na.png': 1.34}
def inst_logo(name, ko):
    """the small logo tile before a school's or a post's name (empty for an institution without one)"""
    for f, k, en, u in ORGS:
        if not (Path(__file__).parent / 'logos' / f).exists():
            continue  # (a logo not yet in logos/: the name stands alone)
        if name in (k, en) or name == k.replace('The ', ''):
            nm = k if ko else en
            lbl = f'{nm} {"홈페이지" if ko else "website"}'
            return (f'<a class="inst-logo" href="{u}" target="_blank" rel="noopener" title="{e(nm)}" aria-label="{e(lbl)}">'
                    f'<img src="{logo_url(f)}" alt="" width="40" height="40" loading="lazy" decoding="async"'
                    + (f' style="transform:scale({LOGO_SCALE[f]})"' if f in LOGO_SCALE else '') + '></a>')
    return ''
def logo_url(name):
    import hashlib
    return f'logos/{name}?v={hashlib.sha256((Path(__file__).parent / "logos" / name).read_bytes()).hexdigest()[:8]}'

# 대한민국헌법 전문 (1987), set as a faint pattern on the right of the hero (decoration only: hidden from screen readers)
PREAMBLE_EN = 'We, the people of Korea, proud of a resplendent history and traditions dating from time immemorial, upholding the cause of the Provisional Republic of Korea Government born of the March First Independence Movement of 1919 and the democratic ideals of the April Nineteenth Uprising of 1960 against injustice, having assumed the mission of democratic reform and peaceful unification of our homeland and having determined to consolidate national unity with justice, humanitarianism and brotherly love, and To destroy all social vices and injustice, and To afford equal opportunities to every person and provide for the fullest development of individual capabilities in all fields, including political, economic, social and cultural life by further strengthening the basic free and democratic order conducive to private initiative and public harmony, and To help each person discharge those duties and responsibilities concomitant to freedoms and rights, and To elevate the quality of life for all citizens and contribute to lasting world peace and the common prosperity of mankind and thereby to ensure security, liberty and happiness for ourselves and our posterity forever, Do hereby amend, through national referendum following a resolution by the National Assembly, the Constitution, ordained and established on the Twelfth Day of July anno Domini Nineteen hundred and forty-eight, and amended eight times subsequently.'  # the English view: the official English translation
PREAMBLE = ('유구한 역사와 전통에 빛나는 우리 대한국민은 3ㆍ1운동으로 건립된 대한민국임시정부의 법통과 불의에 항거한 4ㆍ19민주이념을 계'
    '승하고, 조국의 민주개혁과 평화적 통일의 사명에 입각하여 정의ㆍ인도와 동포애로써 민족의 단결을 공고히 하고, 모든 사회적 폐습'
    '과 불의를 타파하며, 자율과 조화를 바탕으로 자유민주적 기본질서를 더욱 확고히 하여 정치ㆍ경제ㆍ사회ㆍ문화의 모든 영역에 있어서'
    ' 각인의 기회를 균등히 하고, 능력을 최고도로 발휘하게 하며, 자유와 권리에 따르는 책임과 의무를 완수하게 하여, 안으로는 국'
    '민생활의 균등한 향상을 기하고 밖으로는 항구적인 세계평화와 인류공영에 이바지함으로써 우리들과 우리들의 자손의 안전과 자유와 행'
    '복을 영원히 확보할 것을 다짐하면서 1948년 7월 12일에 제정되고 8차에 걸쳐 개정된 헌법을 이제 국회의 의결을 거쳐 국민'
    '투표에 의하여 개정한다.')  # as published in 국가법령정보센터 (middle dots are ㆍ)
LAUREL = ('<svg class="laurel" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.67"'
    ' stroke-linecap="round" stroke-linejoin="round"><g transform="translate(12 12.4) scale(.9) translate(-12 -12)">'
    '<path d="M11.6 20.8C7.2 19.9 4.4 16.4 4.4 12c0-1.9.5-3.7 1.4-5.2"/><path d="M11.6 20.8C7.2 19.9 4.4 16.4 4.4 12c0-1.9.5-3.7 1.4-5.2" transform="matrix(-1 0 0 1 24 0)"/>'
    '<path d="M5.3 16.4Q1.39 17.99 0.53 13.86Q4.44 12.27 5.3 16.4"/><path d="M18.7 16.4Q19.56 12.27 23.47 13.86Q22.61 17.99 18.7 16.4"/><path d="M4.4 11.4Q0.49 10.29 2.28 6.65Q6.19 7.76 4.4 11.4"/><path d="M19.6 11.4Q17.81 7.76 21.72 6.65Q23.51 10.29 19.6 11.4"/><path d="M8.6 19.6Q6.74 22.85 3.87 20.43Q5.74 17.18 8.6 19.6"/><path d="M15.4 19.6Q18.26 17.18 20.13 20.43Q17.26 22.85 15.4 19.6"/><path d="M5.7 6.9Q3.58 4 6.81 2.44Q8.93 5.34 5.7 6.9"/><path d="M18.3 6.9Q15.07 5.34 17.19 2.44Q20.42 4 18.3 6.9"/>'
    '</g></svg>')  # a small gold laurel before an award: a line icon like the rest (the same 24 grid and weight), in the gold kept for honours

AWARDS = [((2024, 5, 16), '최우수 논문상', '이화여자대학교 법학전문대학원',
           'Best Paper Award', 'Ewha Womans University School of Law')]

SHOW_BUCKET = False  # the bucket list is kept here but not shown (taken off the page, Dec 2026); True puts it back
BUCKET = [  # Cleared Bucket List (the Korean page only), newest clear first as every list on the page: (ko goal, en goal, ko detail, en detail, log)
    ('사랑하는 사람과 결혼하기', 'Marry the love of my life', '💍 2026. 12. 5.', '💍 Dec 5, 2026', None),
    ('20대에 박사학위 취득하기', 'Pursue a PhD in my 20s', '🎓 2026. 8. 18. · 만 29세도 20대', '🎓 Aug 18, 2026 · 29 still counts', None),
    ('겨울에 몽골 여행 떠나기', 'Travel to Mongolia in winter', '🐪 2026. 2. 12.~19.', '🐪 Feb 12 ~ 19, 2026', None),
    # (cleared at the first finish, 2024; its log runs newest first too, each race by its year alone: "2024년 춘천마라톤")
    ('풀코스 마라톤 완주하기', 'Finish a full marathon', None, None,
     [('JTBC서울마라톤', 'JTBC Seoul Marathon', 2025, '4:23:36'),
      ('공주백제마라톤', 'Gongju Baekje Marathon', 2025, '4:25:51'),
      ('춘천마라톤', 'Chuncheon Marathon', 2024, '5:18:01')]),
]

# key provisions examined in the research: (group ko, group en, [(law ko, law en, article ko, article en, topic ko, topic en, [work keys])])
PROVISIONS = [
    ('헌법', 'Constitution', [
        ('대한민국헌법', 'Constitution of the Republic of Korea', '제12조 제3항 · 제16조', 'Art. 12(3) · Art. 16', '영장주의', 'Warrant requirement',
         ['헌법상 영장주의에 관한 일고찰', '선거관리위원회 조사권에 관한 일고찰', '선거범죄 조사 관련 헌법재판소의 해석과 일본 사례', '헌법상 영장주의와 선거관리위원회의 선거범죄 조사에 관한 연구']),
        ('대한민국헌법', 'Constitution of the Republic of Korea', '제114조', 'Art. 114', '선거관리위원회', 'Election commissions',
         ['선거관리위원회의 독립성과 정치적 중립성에 관한 연구', '선거관리 주체의 독립성과 권한 통제에 관한 비교연구:', '우리 헌법상 선거제도와 선거관리 일반론',
          '선거관리위원회법의 위헌적 요소']),
        ('대한민국헌법', 'Constitution of the Republic of Korea', '제107조 제1항', 'Art. 107(1)', '재판의 전제성', 'Relevance to the trial',
         ['재판의 전제성과 예외로서 심판의 필요성']),
        ('대한민국헌법', 'Constitution of the Republic of Korea', '제21조', 'Art. 21', '집회·결사의 자유', 'Freedom of assembly and association',
         ['제5기 헌법재판소 결정에 대한 성향분석']),
        ('대한민국헌법', 'Constitution of the Republic of Korea', '제23조', 'Art. 23', '재산권', 'Property rights',
         ['헌법적 관점에서 본 전유화 금지 원칙과 우주사고 책임']),
    ]),
    ('선거법', 'Election law', [
        ('공직선거법', 'Public Official Election Act', '제264조 · 제265조', 'Arts. 264–265', '선거범죄로 인한 당선무효', 'Election annulled for election crimes',
         ['선거 관련 법제에 관한 헌법학적 연구']),
        ('공직선거법', 'Public Official Election Act', '제272조의2', 'Art. 272-2', '선거범죄의 조사', 'Investigation of election crimes',
         ['선거관리위원회 조사권에 관한 일고찰', '선거범죄 조사 관련 헌법재판소의 해석과 일본 사례']),
    ]),
    ('형사법', 'Criminal law', [
        ('형법', 'Criminal Act', '제33조', 'Art. 33', '공범과 신분', 'Complicity and status', ['공범과 신분에 관한 규정의 개선방안 연구']),
        ('군형법', 'Military Criminal Act', '제64조', 'Art. 64', '상관모욕', 'Insulting a superior', ['군형법상 상관모욕죄의 입법적 및 해석적 오류']),
        ('중대재해처벌법', 'Serious Accidents Punishment Act', '법률 전반', 'Act as a whole', '중대재해 처벌', 'Punishment for serious accidents',
         ['우리나라 중대재해처벌 관련 법제의 개선방안 연구:']),
    ]),
    ('민사법', 'Civil law', [
        ('민법', 'Civil Act', '제746조', 'Art. 746', '불법원인급여', 'Performance for an illegal cause', ['불법원인급여에 대한 반환 금지 규정의 개선방안 연구:']),
    ]),
    ('행정·안보법', 'Administrative and security law', [
        ('행정기본법', 'General Act on Public Administration', '제4조', 'Art. 4', '적극행정', 'Proactive administration', ['우리나라의 적극행정 법제에 관한 연구']),
        ('민간투자법', 'Act on Public-Private Partnerships in Infrastructure', '제45조 제1항', 'Art. 45(1)', '감독명령', 'Supervisory orders', ['민간투자법의 입법론적 개선 필요성에 관한 연구']),
        ('국가정보원법', 'National Intelligence Service Act', '제4조', 'Art. 4', '국가정보원의 직무', 'Duties of the NIS', ['사이버안보 업무에 관한 헌법학적 연구']),
        ('군용기운용법', 'Military Aircraft Operation Act', '제2조', 'Art. 2', '근우주 영역', 'Near space', ['근우주 영역의 규범적 공백에 관한 일고찰']),
    ]),
]

TEACH_EN = {0}  # course indexes also taught in English (법학개론)

AUTHOR_ROLE = {'sole': ('단독', 'Sole author'), 'first': ('주저자', 'First author'), 'corr': ('교신저자', 'Corresponding author')}

LABELS = {
    'ko': dict(intro='소개', teaching='강의', education='학력', affiliation='경력', theses='학위논문',
               papers='연구논문', projects='연구과제·보고서', talks='학술대회 발표·토론', awards='수상', other='Cleared Bucket List', nav_other='버킷리스트',
               nav_talks='학술대회', nav_projects='연구과제', lang='언어', contents='목차', fields='관심 연구 분야'),
    'en': dict(intro='Introduction', teaching='Teaching', education='Education', affiliation='Career', theses='Theses',
               papers='Publications', projects='Projects', talks='Talks', awards='Awards', other='Bucket List', nav_other='Bucket List',
               nav_talks='Talks', nav_projects='Projects', lang='Language', contents='Contents', fields='Research Interests',
               welcome='Welcome'),
}

# the small English line over each Korean section title
# the English page's welcome, under the menu and before Education (the Korean page has none)
# 12.13, the owner: the English letter (epigraph + three paragraphs) hidden for now, kept here to bring back later.
# True puts it back exactly as it was.
SHOW_WELCOME = False
WELCOME_EN = [
    'Kirchmann delivered this critique to argue that jurisprudence is worthless as a science. I read it as a statement of what legal scholarship is for. At its best, scholarship helps bring about the very reforms that render its own findings obsolete. If three words of a statute could be changed to make life better for the people I love, I would gladly see those libraries become waste paper. Finding those words and making the case for changing them is what drives my research.',
    'I spent much of my childhood abroad, in Australia, China, Kenya, and the United States. Those years taught me that what one society takes for granted, another may call into question. The lesson still shapes my comparative approach to law.',
    'Trained under Professor Jibong Lim, I specialize in constitutional law. My research asks how a constitution allocates public power, limits its exercise, and protects individual rights. Comparison is usually my starting point when weighing reforms to Korean law: how have other jurisdictions tackled the same problem? The harder question is whether their solutions would work within Korea’s own constitutional and institutional framework.',
]


# the letter's snowman: drawn for the page, in colour (12.11, the owner: "colour, not the letters' grey"), the same on every
# phone, where the emoji came in each maker's own style: snow-white with a blue-grey shade, a navy hat with a gold band,
# a muted red scarf, a carrot nose, twig arms
SNOWMAN = ('<svg class="snowman" viewBox="0 0 24 28" role="img" aria-label="snowman">'
    '<defs><radialGradient id="sm-g" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".62" stop-color="#EEF3F9"/>'
    '<stop offset="1" stop-color="#B9C8DA"/></radialGradient></defs>'
    '<path d="M5.6 17.2 1.4 14.4M2.9 15.4 2.2 13.6M18.4 17.2l4.2-2.8M21.1 15.4l.7-1.8" fill="none" stroke="#8C6A4C" stroke-width="1.1" stroke-linecap="round"/>'
    '<circle cx="12" cy="20.6" r="6.6" fill="url(#sm-g)"/><circle cx="12" cy="10.4" r="4.6" fill="url(#sm-g)"/>'
    '<path d="M7.7 13.3c2.8 1.3 5.8 1.3 8.6 0l.3 1.7c-3 1.3-6.2 1.3-9.2 0z" fill="#B5463C"/><path d="M14.2 14.4l1 4 1.7-.5-1-3.9z" fill="#9E3B33"/>'
    '<rect x="7" y="5.6" width="10" height="1.5" rx=".75" fill="#22304D"/><rect x="8.6" y="0.6" width="6.8" height="5.6" rx="1" fill="#22304D"/>'
    '<rect x="8.6" y="4.1" width="6.8" height="1.1" fill="#C8AD78"/>'
    '<circle cx="10.4" cy="9.6" r=".75" fill="#22304D"/><circle cx="13.6" cy="9.6" r=".75" fill="#22304D"/>'
    '<path d="M12 10.9l3.4.9-3.4.7z" fill="#E2873F"/>'
    '<circle cx="12" cy="18.6" r=".8" fill="#22304D"/><circle cx="12" cy="21.6" r=".8" fill="#22304D"/></svg>')


# the foot of the page: a small winter scene over the contact link, drawn for the page in the snowman's colours (12.11, the
# owner: "a little custom illustration"), the site's cat beside the snowman (12.11, the owner); the same on every screen and on
# both pages
FOOT_ART = '<svg class="foot-art" viewBox="0 0 210 84" aria-hidden="true" focusable="false"><defs><radialGradient id="ft-g" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".62" stop-color="#EEF3F9"/><stop offset="1" stop-color="#B9C8DA"/></radialGradient><linearGradient id="ft-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9EFF6"/><stop offset=".45" stop-color="#C3D0E0"/><stop offset="1" stop-color="#8FA3BC" stop-opacity="0"/></linearGradient><linearGradient id="ft-f" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".2" stop-color="#fff"/><stop offset=".8" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="ft-m"><rect width="210" height="84" fill="url(#ft-f)"/></mask><mask id="ft-c"><circle cx="182" cy="15" r="7" fill="#fff"/><circle cx="185.6" cy="12.4" r="6" fill="#000"/></mask><g id="ft-p"><ellipse cx="0" cy=".55" rx="1.3" ry="1"/><circle cx="-1.25" cy="-.95" r=".45"/><circle cx="-.43" cy="-1.55" r=".45"/><circle cx=".43" cy="-1.55" r=".45"/><circle cx="1.25" cy="-.95" r=".45"/></g></defs><rect x="170" y="2" width="24" height="24" fill="#D9BE86" mask="url(#ft-c)"/><circle cx="14" cy="22" r="0.9" fill="#E6EDF6" opacity="0.8"/><circle cx="30" cy="10" r="1.1" fill="#E6EDF6" opacity="0.8"/><circle cx="70" cy="16" r="0.8" fill="#E6EDF6" opacity="0.55"/><circle cx="86" cy="6" r="1.2" fill="#E6EDF6" opacity="0.8"/><circle cx="96" cy="30" r="0.7" fill="#E6EDF6" opacity="0.55"/><circle cx="128" cy="12" r="1" fill="#E6EDF6" opacity="0.8"/><circle cx="142" cy="28" r="0.8" fill="#E6EDF6" opacity="0.55"/><circle cx="150" cy="6" r="0.7" fill="#E6EDF6" opacity="0.55"/><circle cx="186" cy="34" r="0.9" fill="#E6EDF6" opacity="0.8"/><circle cx="196" cy="14" r="0.8" fill="#E6EDF6" opacity="0.55"/><circle cx="60" cy="36" r="0.6" fill="#E6EDF6" opacity="0.55"/><circle cx="118" cy="40" r="0.6" fill="#E6EDF6" opacity="0.55"/><circle cx="172" cy="48" r="0.7" fill="#E6EDF6" opacity="0.55"/><circle cx="8" cy="44" r="0.7" fill="#E6EDF6" opacity="0.55"/><circle cx="22" cy="4" r="0.7" fill="#E6EDF6" opacity="0.55"/><circle cx="44" cy="18" r="1.3" fill="#E6EDF6" opacity="0.8"/><circle cx="52" cy="6" r="0.6" fill="#E6EDF6" opacity="0.55"/><circle cx="78" cy="28" r="1" fill="#E6EDF6" opacity="0.8"/><circle cx="104" cy="20" r="0.7" fill="#E6EDF6" opacity="0.55"/><circle cx="112" cy="4" r="0.9" fill="#E6EDF6" opacity="0.8"/><circle cx="136" cy="36" r="1.2" fill="#E6EDF6" opacity="0.8"/><circle cx="158" cy="18" r="1" fill="#E6EDF6" opacity="0.8"/><circle cx="164" cy="34" r="0.6" fill="#E6EDF6" opacity="0.55"/><circle cx="204" cy="26" r="1.1" fill="#E6EDF6" opacity="0.8"/><circle cx="4" cy="30" r="1" fill="#E6EDF6" opacity="0.8"/><circle cx="92" cy="46" r="0.8" fill="#E6EDF6" opacity="0.55"/><circle cx="150" cy="50" r="0.9" fill="#E6EDF6" opacity="0.8"/><circle cx="200" cy="46" r="0.6" fill="#E6EDF6" opacity="0.55"/><circle cx="40" cy="32" r="0.7" fill="#E6EDF6" opacity="0.55"/><circle cx="124" cy="26" r="0.6" fill="#E6EDF6" opacity="0.55"/><circle cx="178" cy="6" r="0.8" fill="#E6EDF6" opacity="0.55"/><circle cx="66" cy="48" r="0.9" fill="#E6EDF6" opacity="0.8"/><g mask="url(#ft-m)"><rect x="46.29" y="66.4" width="3.42" height="7.6" fill="#6B5240"/><path d="M31.28 67.92L48 51.2L64.72 67.92Z" fill="#2F5257"/><path d="M31.88 67.52q5.57 -3.42 11.15 0q5.57 -3.42 11.15 0q5.57 -3.42 11.15 0" fill="none" stroke="#EEF3F9" stroke-width="1.71" stroke-linecap="round"/><path d="M35.08 58.04L48 42.08L60.92 58.04Z" fill="#3A6267"/><path d="M35.68 57.64q4.31 -3.42 8.61 0q4.31 -3.42 8.61 0q4.31 -3.42 8.61 0" fill="none" stroke="#EEF3F9" stroke-width="1.71" stroke-linecap="round"/><path d="M39.26 48.92L48 36L56.74 48.92Z" fill="#2F5257"/><path d="M39.86 48.52q2.91 -3.42 5.83 0q2.91 -3.42 5.83 0q2.91 -3.42 5.83 0" fill="none" stroke="#EEF3F9" stroke-width="1.71" stroke-linecap="round"/><path d="M45.34 39.8L48 36L50.66 39.8Z" fill="#F7FAFD"/><rect x="27.57" y="65.2" width="4.86" height="10.8" fill="#6B5240"/><path d="M6.24 67.36L30 43.6L53.76 67.36Z" fill="#355C61"/><path d="M6.84 66.96q7.92 -4.86 15.84 0q7.92 -4.86 15.84 0q7.92 -4.86 15.84 0" fill="none" stroke="#EEF3F9" stroke-width="2.43" stroke-linecap="round"/><path d="M11.64 53.32L30 30.64L48.36 53.32Z" fill="#2B4D52"/><path d="M12.24 52.92q6.12 -4.86 12.24 0q6.12 -4.86 12.24 0q6.12 -4.86 12.24 0" fill="none" stroke="#EEF3F9" stroke-width="2.43" stroke-linecap="round"/><path d="M17.58 40.36L30 22L42.42 40.36Z" fill="#355C61"/><path d="M18.18 39.96q4.14 -4.86 8.28 0q4.14 -4.86 8.28 0q4.14 -4.86 8.28 0" fill="none" stroke="#EEF3F9" stroke-width="2.43" stroke-linecap="round"/><path d="M26.22 27.4L30 22L33.78 27.4Z" fill="#F7FAFD"/><rect x="168.02" y="65.2" width="3.96" height="8.8" fill="#6B5240"/><path d="M150.64 66.96L170 47.6L189.36 66.96Z" fill="#355C61"/><path d="M151.24 66.56q6.45 -3.96 12.91 0q6.45 -3.96 12.91 0q6.45 -3.96 12.91 0" fill="none" stroke="#EEF3F9" stroke-width="1.98" stroke-linecap="round"/><path d="M155.04 55.52L170 37.04L184.96 55.52Z" fill="#2B4D52"/><path d="M155.64 55.12q4.99 -3.96 9.97 0q4.99 -3.96 9.97 0q4.99 -3.96 9.97 0" fill="none" stroke="#EEF3F9" stroke-width="1.98" stroke-linecap="round"/><path d="M159.88 44.96L170 30L180.12 44.96Z" fill="#355C61"/><path d="M160.48 44.56q3.37 -3.96 6.75 0q3.37 -3.96 6.75 0q3.37 -3.96 6.75 0" fill="none" stroke="#EEF3F9" stroke-width="1.98" stroke-linecap="round"/><path d="M166.92 34.4L170 30L173.08 34.4Z" fill="#F7FAFD"/><path d="M0 84V72c24-6 46-7 70-4 20 2 34 5 56 3 28-3 52-7 84-2V84z" fill="url(#ft-s)"/><g class="ft-paw" fill="#6E86A8" opacity=".8"><use href="#ft-p" transform="translate(14 76.2) scale(1.45 .95) rotate(90)"/><use href="#ft-p" transform="translate(23 74.4) scale(1.45 .95) rotate(90)"/><use href="#ft-p" transform="translate(32 76.0) scale(1.45 .95) rotate(90)"/><use href="#ft-p" transform="translate(41 74.2) scale(1.45 .95) rotate(90)"/><use href="#ft-p" transform="translate(50 75.8) scale(1.45 .95) rotate(90)"/><use href="#ft-p" transform="translate(59 74.2) scale(1.45 .95) rotate(90)"/><use href="#ft-p" transform="translate(68 75.6) scale(1.45 .95) rotate(90)"/></g></g><g transform="translate(80 53)"><path d="M15.6 18.6c3.8.6 5.6-2.2 4.2-5.6" fill="none" stroke="#F5C46C" stroke-width="2.3" stroke-linecap="round"/><ellipse cx="10" cy="15.4" rx="6.6" ry="5.4" fill="#F5C46C"/><ellipse cx="7.6" cy="20.2" rx="2" ry="1.2" fill="#FBE3A8"/><ellipse cx="12.4" cy="20.2" rx="2" ry="1.2" fill="#FBE3A8"/><path d="M4.6 6.4 5.4 1.2Q5.6.4 6.4.9L9 3.4z" fill="#F5C46C"/><path d="M15.4 6.4 14.6 1.2Q14.4.4 13.6.9L11 3.4z" fill="#F5C46C"/><path d="M5.9 4.6 6.3 2.4 7.9 3.9z" fill="#F2A98F"/><path d="M14.1 4.6 13.7 2.4 12.1 3.9z" fill="#F2A98F"/><ellipse cx="10" cy="7.9" rx="5.9" ry="5" fill="#F5C46C"/><path d="M9 3.6l.2 1.1M10 3.3v1.2M11 3.6l-.2 1.1" stroke="#E2A94E" stroke-width=".55" stroke-linecap="round"/><path d="M4.9 11.8c3.3 1.4 6.9 1.4 10.2 0l.3 1.5c-3.5 1.4-7.3 1.4-10.8 0z" fill="#B5463C"/><g fill="#E5323B"><path transform="translate(7.7 8) scale(1.25)" d="M0 .78C-.22 .58-1 .18-1-.28-1-.64-.76-.86-.5-.86-.25-.86-.06-.7 0-.52.06-.7.25-.86.5-.86.76-.86 1-.64 1-.28 1 .18.22 .58 0 .78Z"/><path transform="translate(12.3 8) scale(1.25)" d="M0 .78C-.22 .58-1 .18-1-.28-1-.64-.76-.86-.5-.86-.25-.86-.06-.7 0-.52.06-.7.25-.86.5-.86.76-.86 1-.64 1-.28 1 .18.22 .58 0 .78Z"/></g><ellipse cx="6.1" cy="9.9" rx="1" ry=".6" fill="#F49A8A" opacity=".8"/><ellipse cx="13.9" cy="9.9" rx="1" ry=".6" fill="#F49A8A" opacity=".8"/><path d="M9.6 9.3h.8l-.4.45z" fill="#E9877A"/></g><g transform="translate(105.4 34.2) scale(.29)"><g transform="translate(-0.4 4) scale(5.036)"><path d="M5.6 17.2 1.4 14.4M2.9 15.4 2.2 13.6M18.4 17.2l4.2-2.8M21.1 15.4l.7-1.8" fill="none" stroke="#8C6A4C" stroke-width="1.1" stroke-linecap="round"/><circle cx="12" cy="20.6" r="6.6" fill="url(#ft-g)"/><circle cx="12" cy="10.4" r="4.6" fill="url(#ft-g)"/><path d="M7.7 13.3c2.8 1.3 5.8 1.3 8.6 0l.3 1.7c-3 1.3-6.2 1.3-9.2 0z" fill="#B5463C"/><path d="M14.2 14.4l1 4 1.7-.5-1-3.9z" fill="#9E3B33"/><rect x="7" y="5.6" width="10" height="1.5" rx=".75" fill="#22304D"/><rect x="8.6" y="0.6" width="6.8" height="5.6" rx="1" fill="#22304D"/><rect x="8.6" y="4.1" width="6.8" height="1.1" fill="#C8AD78"/><circle cx="10.4" cy="9.6" r=".75" fill="#22304D"/><circle cx="13.6" cy="9.6" r=".75" fill="#22304D"/><path d="M12 10.9l3.4.9-3.4.7z" fill="#E2873F"/><circle cx="12" cy="18.6" r=".8" fill="#22304D"/><circle cx="12" cy="21.6" r=".8" fill="#22304D"/></g></g></svg>'
# beside the Welcome letter, the same snowman (no book: 12.11, the owner; drawn as the letter's own snowman, large: 12.11) with the same cat (12.11, the owner: "the same snowman above and below, and the
# cat up there too"): under the heading on a wide screen, at its right on a narrower one
WEL_ART = '<svg class="wel-art" viewBox="0 0 186 150" aria-hidden="true" focusable="false"><defs><radialGradient id="wa-g" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".62" stop-color="#EEF3F9"/><stop offset="1" stop-color="#B9C8DA"/></radialGradient><radialGradient id="wa-sh" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#7F93AE" stop-opacity=".45"/><stop offset="1" stop-color="#7F93AE" stop-opacity="0"/></radialGradient></defs><ellipse cx="92" cy="142" rx="80" ry="7" fill="url(#wa-sh)"/><g transform="translate(-0.4 4) scale(5.036)"><path d="M5.6 17.2 1.4 14.4M2.9 15.4 2.2 13.6M18.4 17.2l4.2-2.8M21.1 15.4l.7-1.8" fill="none" stroke="#8C6A4C" stroke-width="1.1" stroke-linecap="round"/><circle cx="12" cy="20.6" r="6.6" fill="url(#wa-g)"/><circle cx="12" cy="10.4" r="4.6" fill="url(#wa-g)"/><path d="M7.7 13.3c2.8 1.3 5.8 1.3 8.6 0l.3 1.7c-3 1.3-6.2 1.3-9.2 0z" fill="#B5463C"/><path d="M14.2 14.4l1 4 1.7-.5-1-3.9z" fill="#9E3B33"/><rect x="7" y="5.6" width="10" height="1.5" rx=".75" fill="#22304D"/><rect x="8.6" y="0.6" width="6.8" height="5.6" rx="1" fill="#22304D"/><rect x="8.6" y="4.1" width="6.8" height="1.1" fill="#C8AD78"/><circle cx="10.4" cy="9.6" r=".75" fill="#22304D"/><circle cx="13.6" cy="9.6" r=".75" fill="#22304D"/><path d="M12 10.9l3.4.9-3.4.7z" fill="#E2873F"/><circle cx="12" cy="18.6" r=".8" fill="#22304D"/><circle cx="12" cy="21.6" r=".8" fill="#22304D"/></g><g transform="translate(122 80) scale(2.8)"><path d="M15.6 18.6c3.8.6 5.6-2.2 4.2-5.6" fill="none" stroke="#F5C46C" stroke-width="2.3" stroke-linecap="round"/><ellipse cx="10" cy="15.4" rx="6.6" ry="5.4" fill="#F5C46C"/><ellipse cx="7.6" cy="20.2" rx="2" ry="1.2" fill="#FBE3A8"/><ellipse cx="12.4" cy="20.2" rx="2" ry="1.2" fill="#FBE3A8"/><path d="M4.6 6.4 5.4 1.2Q5.6.4 6.4.9L9 3.4z" fill="#F5C46C"/><path d="M15.4 6.4 14.6 1.2Q14.4.4 13.6.9L11 3.4z" fill="#F5C46C"/><path d="M5.9 4.6 6.3 2.4 7.9 3.9z" fill="#F2A98F"/><path d="M14.1 4.6 13.7 2.4 12.1 3.9z" fill="#F2A98F"/><ellipse cx="10" cy="7.9" rx="5.9" ry="5" fill="#F5C46C"/><path d="M9 3.6l.2 1.1M10 3.3v1.2M11 3.6l-.2 1.1" stroke="#E2A94E" stroke-width=".55" stroke-linecap="round"/><path d="M4.9 11.8c3.3 1.4 6.9 1.4 10.2 0l.3 1.5c-3.5 1.4-7.3 1.4-10.8 0z" fill="#B5463C"/><g fill="#E5323B"><path transform="translate(7.7 8) scale(1.25)" d="M0 .78C-.22 .58-1 .18-1-.28-1-.64-.76-.86-.5-.86-.25-.86-.06-.7 0-.52.06-.7.25-.86.5-.86.76-.86 1-.64 1-.28 1 .18.22 .58 0 .78Z"/><path transform="translate(12.3 8) scale(1.25)" d="M0 .78C-.22 .58-1 .18-1-.28-1-.64-.76-.86-.5-.86-.25-.86-.06-.7 0-.52.06-.7.25-.86.5-.86.76-.86 1-.64 1-.28 1 .18.22 .58 0 .78Z"/></g><ellipse cx="6.1" cy="9.9" rx="1" ry=".6" fill="#F49A8A" opacity=".8"/><ellipse cx="13.9" cy="9.9" rx="1" ry=".6" fill="#F49A8A" opacity=".8"/><path d="M9.6 9.3h.8l-.4.45z" fill="#E9877A"/></g><g fill="#C9D6E6"><circle cx="12" cy="30" r="1.6"/><circle cx="104" cy="16" r="1.3"/><circle cx="150" cy="40" r="1.6"/><circle cx="176" cy="68" r="1.2"/><circle cx="20" cy="112" r="1.2"/></g></svg>'

def snowman(t):
    # (with the word before it, never on a line of its own: a drawing, unlike a letter, may otherwise part from a no-break space)
    return re.sub('(\\S+)\u00a0\u2603\ufe0f?', lambda m: f'<span class="sm-w">{m.group(1)}\u00a0{SNOWMAN}</span>', t)


def tie_lines(t):
    """the welcome's lines (justified and hyphenated, a phone's too): "United States" never parts ("the" may end the line
    before: on a phone's short line, tied to it, the three words leave wide spaces behind them), "Kirchmann" may break
    where the name is made ("Kirch-mann"), and a paragraph's last line never holds one word alone (the
    snowman goes with the word before it, never on a line of its own); the closing line, where it must break, keeps
    "in the sections below." whole"""
    pass  # (United States may part: 12.11)
    t = t.replace('Jibong Lim', 'Jibong\u00a0Lim')
    t = t.replace('Kirchmann', 'Kirch\u00admann')
    t = t.replace('in the sections below.', 'in\u00a0the\u00a0sections\u00a0below.')
    head, tail = t.rsplit(' ', 1)
    return t if '\u00a0' in tail else head + '\u00a0' + tail


H_EN = dict(education='Education', affiliation='Career', papers='Publications', projects='Projects',
            talks='Talks', awards='Awards')  # (none over the bucket list: its title is in English already)

# ---------------------------------------------------------------- render
DOI = {
    '우리나라 중대재해처벌 관련 법제의 개선방안 연구:': '10.22809/nars.2021.13.1.003',
    '불법원인급여에 대한 반환 금지 규정의 개선방안 연구:': '10.22809/nars.2021.13.2.002',
    '선거관리위원회 조사권에 관한 일고찰': '10.22809/nars.2022.14.2.002',
    '헌법상 영장주의에 관한 일고찰': '10.31536/jols.2022.19.2.007',
    '군형법상 상관모욕죄의 입법적 및 해석적 오류': '10.17007/klaj.2024.73.2.004',
    '우리나라의 적극행정 법제에 관한 연구': '10.17007/klaj.2024.73.6.005',
    '재판의 전제성과 예외로서 심판의 필요성': '10.53066/mlr.2025.24.1.19',
    '민간투자법의 입법론적 개선 필요성에 관한 연구': '10.17007/klaj.2025.74.5.009',
    '우리 헌법상 선거제도와 선거관리 일반론': '10.23018/nec.2025.1.23.003',
    '사이버안보 업무에 관한 헌법학적 연구': '10.36727/jjlpr.31.3.202512.007',
    '헌법적 관점에서 본 전유화 금지 원칙과 우주사고 책임': '10.17926/kaolp.2025.25.4.39',
    '근우주 영역의 규범적 공백에 관한 일고찰': '10.31691/KASL41.1.4.',
    '선거관리 주체의 독립성과 권한 통제에 관한 비교연구:': '10.23018/nec.2026.1.24.003',
}
# direct article pages for papers without a DOI (fill in RISS/KCI detail URLs as they are found)
DIRECT = {
    '선거 관련 법제에 관한 헌법학적 연구': ('KCI', 'https://www.kci.go.kr/kciportal/landing/article.kci?arti_id=ART003148455'),
    '선거범죄 조사 관련 헌법재판소의 해석과 일본 사례': ('KCI', 'https://www.kci.go.kr/kciportal/landing/article.kci?arti_id=ART003243892'),
    '선거관리위원회법의 위헌적 요소': ('KCI', 'https://www.kci.go.kr/kciportal/landing/article.kci?arti_id=ART003416346'),
    '제5기 헌법재판소 결정에 대한 성향분석': ('RISS', 'https://www.riss.kr/search/detail/DetailView.do?p_mat_type=1a0202e37d52c72d&control_no=45a7ec7c82856b0bc85d2949c297615a'),
    '공범과 신분에 관한 규정의 개선방안 연구': ('RISS', 'https://www.riss.kr/search/detail/DetailView.do?p_mat_type=1a0202e37d52c72d&control_no=a4dc7e3c0e39ae3ad18150b21a227875'),
    '부동산 담보신탁에서 완전한 소유권의 이전 필요성': ('RISS', 'https://www.riss.kr/search/detail/DetailView.do?p_mat_type=1a0202e37d52c72d&control_no=00f74ab16c5965fac85d2949c297615a'),
}
THESIS_URL = {
    '헌법상 영장주의와 선거관리위원회의 선거범죄 조사에 관한 연구': 'https://www.riss.kr/search/detail/DetailView.do?p_mat_type=be54d9b8bc7cdb09&control_no=e502ac393cc5d3a1ffe0bdc3ef48d419',
    '선거관리위원회의 독립성과 정치적 중립성에 관한 연구': 'https://www.riss.kr/search/detail/DetailView.do?p_mat_type=be54d9b8bc7cdb09&control_no=2496df649a4b4eccffe0bdc3ef48d419',
}

KCI = {'법조': 'excellent', '군사과학논집': 'other', 'Ewha Law Review': 'other'}
KCI_TXT = {'excellent': ('KCI 우수등재', 'KCI Excellent Accredited'), 'listed': ('KCI 등재', 'KCI Accredited'), 'other': ('', '')}  # non-KCI journals carry no label

LINK_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>'

MAIL = 'yhahn0128@sogang.ac.kr'
LOG_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4.5h11.5a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h11.5"/><path d="M9 8.5h6"/></svg>'
UP_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5.5 11.5 6.5-6.5 6.5 6.5"/></svg>'
MAIL_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg>'
ROCKET = ('<svg class="rocket" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor"'
          ' stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'  # the back-to-top button: a small launcher, in line
          '<path class="flame" stroke="none" d="M10.1 18.4h3.8c0 2.4-1.1 3.9-1.9 5-.8-1.1-1.9-2.6-1.9-5z"/>'
          '<path d="M12 2.6c2.4 1.9 3.8 4.8 3.8 8.3v5.8H8.2v-5.8c0-3.5 1.4-6.4 3.8-8.3z"/>'
          '<path d="M8.2 12.3 5.4 15.2v2.7l2.8-1.2M15.8 12.3l2.8 2.9v2.7l-2.8-1.2"/>'
          '<circle class="win" cx="12" cy="9.7" r="1.7"/><path d="M10.4 19.2h3.2"/></svg>')
GLOBE = '<svg class="globe" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/></svg>'


SITE = 'https://0128.kr/'
HANGUL = re.compile(r'[가-힣]')

CASE_NO = re.compile(r'\d{2,4}[가-힣]{1,3}\d{3,}')  # Korean court case numbers such as 93다12947, 2017다278187
DOC_TITLE = {'ko': '0128', 'en': '0128'}  # the page is named after its address (0128.kr); who and what are in the description
SHARE_TITLE = {'en': 'Yohan Ahn · 0128', 'ko': '안요환 · 0128'}
SHARE_DESC = {'ko': '입법정책 · 정치관계법 · 행정법 · 헌법', 'en': 'Election & Political Law · Legislative Policy · Public Law'}
DOC_DESC = {'ko':'안요환 — ' + SHARE_DESC['ko'], 'en':'Yohan Ahn — ' + SHARE_DESC['en']}



# Stable bilingual fragments remain independent of publication dates, order and external URLs.
PAPER_REFS = {
    '선거관리위원회법의 위헌적 요소': 'election-commission-act',
    '선거관리 주체의 독립성과 권한 통제에 관한 비교연구:': 'election-bodies',
    '근우주 영역의 규범적 공백에 관한 일고찰': 'near-space',
    '헌법적 관점에서 본 전유화 금지 원칙과 우주사고 책임': 'outer-space',
    '공범과 신분에 관한 규정의 개선방안 연구': 'accomplice-status',
    '사이버안보 업무에 관한 헌법학적 연구': 'cybersecurity',
    '우리 헌법상 선거제도와 선거관리 일반론': 'electoral-system',
    '민간투자법의 입법론적 개선 필요성에 관한 연구': 'private-infrastructure',
    '선거범죄 조사 관련 헌법재판소의 해석과 일본 사례': 'election-investigations',
    '재판의 전제성과 예외로서 심판의 필요성': 'constitutional-review',
    '우리나라의 적극행정 법제에 관한 연구': 'active-administration',
    '선거 관련 법제에 관한 헌법학적 연구': 'election-convictions',
    '군형법상 상관모욕죄의 입법적 및 해석적 오류': 'military-insult',
    '부동산 담보신탁에서 완전한 소유권의 이전 필요성': 'collateral-trust',
    '제5기 헌법재판소 결정에 대한 성향분석': 'assembly-association',
    '헌법상 영장주의에 관한 일고찰': 'warrants',
    '선거관리위원회 조사권에 관한 일고찰': 'electoral-powers',
    '불법원인급여에 대한 반환 금지 규정의 개선방안 연구:': 'illegal-cause',
    '우리나라 중대재해처벌 관련 법제의 개선방안 연구:': 'severe-accidents',
}

CRYSTAL = """<svg class="crystal" aria-hidden="true" viewBox="-23 -23 46 46" stroke="currentColor" stroke-width="1.44" fill="none" stroke-linejoin="round" stroke-linecap="round"><g transform="rotate(0)"><path d="M0-3V-20M-3.7-16.1 0-12.6 3.7-16.1 M-6.2-13 0-7.5 6.2-13 M-4.3-7.7 0-3.2 4.3-7.7"/><circle cy="-20" r="1.35" fill="currentColor" stroke="none"/></g><g transform="rotate(60)"><path d="M0-3V-20M-3.7-16.1 0-12.6 3.7-16.1 M-6.2-13 0-7.5 6.2-13 M-4.3-7.7 0-3.2 4.3-7.7"/><circle cy="-20" r="1.35" fill="currentColor" stroke="none"/></g><g transform="rotate(120)"><path d="M0-3V-20M-3.7-16.1 0-12.6 3.7-16.1 M-6.2-13 0-7.5 6.2-13 M-4.3-7.7 0-3.2 4.3-7.7"/><circle cy="-20" r="1.35" fill="currentColor" stroke="none"/></g><g transform="rotate(180)"><path d="M0-3V-20M-3.7-16.1 0-12.6 3.7-16.1 M-6.2-13 0-7.5 6.2-13 M-4.3-7.7 0-3.2 4.3-7.7"/><circle cy="-20" r="1.35" fill="currentColor" stroke="none"/></g><g transform="rotate(240)"><path d="M0-3V-20M-3.7-16.1 0-12.6 3.7-16.1 M-6.2-13 0-7.5 6.2-13 M-4.3-7.7 0-3.2 4.3-7.7"/><circle cy="-20" r="1.35" fill="currentColor" stroke="none"/></g><g transform="rotate(300)"><path d="M0-3V-20M-3.7-16.1 0-12.6 3.7-16.1 M-6.2-13 0-7.5 6.2-13 M-4.3-7.7 0-3.2 4.3-7.7"/><circle cy="-20" r="1.35" fill="currentColor" stroke="none"/></g><circle r="1.2" stroke="none" fill="currentColor"/></svg>"""
BRIDGE = """<svg class="gwangandaegyo" viewBox="0 0 60 28" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
<path d="M2 18Q9 14.8 15.5 4C22.8 17.5 37.2 17.5 44.5 4Q51 14.8 58 18" stroke-width="1.65"/>
<path d="M15.5 2.8V22M44.5 2.8V22" stroke-width="2.1"/>
<path d="M10.7 11v7.5m9.6-8.7v8.7m4.8-5.9v5.9m4.9-5v5m4.9-5.9v5.9m4.8-8.7v8.7m9.6-7.5v7.5" stroke-width="1.1"/>
<path d="M1 18.9H59" stroke-width="1.85"/>
<path d="M7 23H24M36 23H53M21 26h18" stroke-width="1.2" opacity=".76"/>
</svg>"""
CLIP = """<svg aria-hidden="true" class="brass" viewBox="0 0 36 84" fill="none">
      <defs>
        <linearGradient id="brass" x2=".69" y2="1" gradientUnits="objectBoundingBox">
          <stop stop-color="#c1944e"/><stop offset=".13" stop-color="#fff0b8"/><stop offset=".19" stop-color="#c99754"/><stop offset=".36" stop-color="#be8d43"/><stop offset=".43" stop-color="#f8df9d"/><stop offset=".56" stop-color="#fff9dc"/><stop offset=".60" stop-color="#edca80"/><stop offset=".78" stop-color="#b07c38"/><stop offset=".90" stop-color="#fbce79"/><stop offset="1" stop-color="#fff6c4"/>
        </linearGradient>
        <path id="wire" d="M29 18V64C29 80 5 80 5 64V12C5 -1 24 -1 24 12V59C24 68 11 68 11 59V18"/>
        <clipPath id="paper"><path d="M0 0H36V82H0V0ZM1 19L1 62L9 62L9 19Z" fill-rule="evenodd" clip-rule="evenodd"/></clipPath>
      </defs>
      <g stroke-linecap="round" clip-path="url(#paper)">
        <use href="#wire" stroke="#3c2312" stroke-width="4.1" opacity=".6" transform="translate(1.2 1.6)"/>
        <use href="#wire" stroke="#875c2f" stroke-width="3.9"/>
        <use href="#wire" stroke="url(#brass)" stroke-width="3.3"/>
        <use href="#wire" stroke="#fff7d5" stroke-width=".78" opacity=".85" transform="translate(-.6 -.65)"/>
      </g>
    </svg>"""

# (12.18, the owner) on a Korean phone the Log is reached from the hero, at the right end of the name's English line
ALT_LOG = ('<a class="alt-log" href="/log/" aria-label="로그">Log<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" '
           'stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M9 7h8v8"/></svg></a>')
GLYPH_EXT = ('<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M3.5 8.5l5-5M4.5 3.5h4v4" fill="none" stroke="currentColor"'
             ' stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>')
_P = lambda k: PHOTO[k]
PHOTO_SIZES = '(max-width: 480px) 52vw, (max-width: 900px) 241px, (max-width: 965px) 157px, (max-width: 1517px) 16.3vw, 246px'
def _srcset(k): return ', '.join(f'/img/{n} {w}w' for n, w in PHOTO[k]['webp'])
def profile(lang, sid):
    """The cover: the name, the card with the portrait, the research interests under the level line. Both languages are
    set in boxes of one size, so nothing moves when the language changes."""
    ko = lang == 'ko'
    alt = 'en' if ko else 'ko'
    who = PERSON[lang]
    name = e(who['name'])
    lines = [name] if ko else name.split(' ', 1)
    heading = ''.join(f'<span><b>{t}</b></span>' for t in lines)
    fields = [f'<li>{e(t)}</li>' for t in who['fields']]  # (one line at every width: style.css)
    return f"""<header class="hero" id="{sid('top')}">
<div class="hero-in">
  <div class="h-l">
    <p class="alt" lang="{alt}">{e(PERSON[alt]['name'])}{ALT_LOG if lang == 'ko' else ''}</p>
    <h1 class="name">{heading}</h1>
  </div>
  <div class="h-r"><div class="stage">
    <div class="pl pl-a" data-p="-.03" data-r="-6"></div>
    <div class="pl shape" data-p="-.06"><span class="sun"></span><span class="sea"></span><span class="no" aria-hidden="true">0128.</span><span class="pt"></span></div>
    <div class="pl arch photo">
      <picture><source type="image/webp" srcset="{_srcset('suit')}" sizes="{PHOTO_SIZES}"><img src="/img/{PHOTO['suit']['jpg']}" sizes="{PHOTO_SIZES}" fetchpriority="high" decoding="async" alt="{name}" width="960" height="1280" draggable="false"></picture>
    </div>
  </div></div>
  <div class="ri">
    <h2 id="{sid('fields')}">{e(LABELS[lang]['fields'])}</h2>
    <ul class="areas" aria-labelledby="{sid('fields')}">{''.join(fields)}</ul>
  </div>
</div>
</header>"""


# The shelf at the foot. The cat is the Log's own drawing (an ink line, a white body, a scarf), in this page's colours; the
# second cat, the same drawing turned to face it with a scarf of another colour, walks in only while a note waits unread.
def _cat(scarf, g):
    # (g: the view's own id prefix, so the two views' drawings never share a gradient: one of them is always hidden)
    return ('<g fill="none" stroke="#1B1A17" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round">'
            '<path d="M138 164c26 6 40-10 30-30" stroke-width="15"/><path d="M138 164c26 6 40-10 30-30" stroke="#FFFDF8" stroke-width="7"/>'
            f'<path class="cat-f" fill="url(#{g}fur)" d="M92 176c-26 0-40-16-40-40 0-30 18-54 44-58"/><path class="cat-f" fill="url(#{g}fur)" d="M96 176c30 0 46-18 46-44 0-24-12-44-30-52"/><path d="M52 176h92"/>'
            '<path d="M40 62l18 4M40 76l18-3M156 62l-18 4M156 76l-18-3" stroke="#FFFDF8" stroke-width="5.4"/><path d="M40 62l18 4M40 76l18-3M156 62l-18 4M156 76l-18-3" stroke-width="2.2"/>'
            f'<path class="cat-f" fill="url(#{g}fur)" d="M66 58l-4-30 26 14M128 58l6-30-26 14"/><path class="cat-f" fill="url(#{g}fur)" d="M62 60c0-22 16-34 36-34s36 12 36 34-16 36-36 36-36-14-36-36z"/>'
            '<path d="M84 58v6M112 58v6" stroke-width="5.2"/><path d="M94 70l4 4 4-4M98 74v5"/>'
            f'<path d="M68 92c20 10 40 10 60 0l3 12c-22 10-44 10-66 0z" fill="url(#{g}{scarf})"/><path d="M72 97c18 7 34 7 52 0" stroke="#FFF4D8" stroke-width="1.2" opacity=".55"/></g>')
def foot_scene(ko):
    """The shelf: the cats (the Log's own drawing) among things made of real stuff — cloth-bound books with gilt bands, a pile
    of notebooks, a ball of wool, a small arched window onto the cover's dusk sea, a celadon vase. One light from the upper
    left: each spine is lit on its left edge and falls into shade on its right; each thing casts a contact shadow on the board."""
    SH = 262  # the shelf's top
    g = 'ko-' if ko else 'en-'
    def lin(i, stops, x2=0, y2=1):
        return (f'<linearGradient id="{g}{i}" x1="0" y1="0" x2="{x2}" y2="{y2}">' +
                ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops) + '</linearGradient>')
    defs = ('<defs>'
            # the spine's light: a lit left edge, the round of the back, a shaded right edge (laid over the cloth's colour)
            f'<linearGradient id="{g}spine" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset=".18" stop-color="#fff" stop-opacity=".1"/>'
            '<stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient>'
            + lin('gilt', [(0, '#F7DD9C'), (.5, '#D3A247'), (1, '#8E6514')])
            + lin('scarf-a', [(0, '#E9BD62'), (1, '#A97818')])
            + lin('scarf-b', [(0, '#D88E74'), (1, '#9C5640')])
            + f'<radialGradient id="{g}fur" cx=".38" cy=".3" r=".9"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="#FBF7EE"/><stop offset="1" stop-color="#E3DBCA"/></radialGradient>'
            + f'<radialGradient id="{g}wool" cx=".36" cy=".32" r=".8"><stop offset="0" stop-color="#C4CEEE"/><stop offset=".6" stop-color="#8592C6"/><stop offset="1" stop-color="#4A568E"/></radialGradient>'
            + f'<radialGradient id="{g}globe" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#F7DCCB"/><stop offset=".55" stop-color="#D59A7E"/><stop offset="1" stop-color="#8E5640"/></radialGradient>'
            + f'<radialGradient id="{g}vase" cx=".34" cy=".3" r=".9"><stop offset="0" stop-color="#E6EEE4"/><stop offset=".5" stop-color="#AFC2AE"/><stop offset="1" stop-color="#5F7660"/></radialGradient>'
            + lin('sky', [(0, '#F7F2E6'), (.6, '#F1DFC4'), (1, '#E9C9A0')])
            + lin('sea', [(0, '#6F7FBE'), (.25, '#3E4E98'), (1, '#141E4E')])
            + f'<radialGradient id="{g}sun" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#FFE7A6"/><stop offset=".6" stop-color="#F2B84E"/><stop offset="1" stop-color="#D98E2C"/></radialGradient>'
            + f'<radialGradient id="{g}shade" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>'
            + '</defs>')
    def shade(cx, w):  # a thing's contact shadow on the board
        return f'<ellipse cx="{cx}" cy="{SH}" rx="{w / 2}" ry="3.2" fill="url(#{g}shade)"/>'
    def book(x, w, h, c, band=True, lean=0):
        t = f' transform="rotate({lean} {x + w} {SH})"' if lean else ''
        b = ''
        if band:
            b = (f'<rect x="{x}" y="{SH - h + 12}" width="{w}" height="2.4" fill="url(#{g}gilt)"/>'
                 f'<rect x="{x}" y="{SH - 17}" width="{w}" height="1" fill="url(#{g}gilt)" opacity=".7"/>'
                 )
        return (f'<g{t}><rect x="{x}" y="{SH - h}" width="{w}" height="{h}" rx="2" fill="{c}"/>{b}'
                f'<rect x="{x}" y="{SH - h}" width="{w}" height="{h}" rx="2" fill="url(#{g}spine)"/></g>')
    def flat(x, y, w, h, c, page='#F4EEDF'):
        return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="2" fill="{c}"/>'
                f'<rect x="{x + w - 8}" y="{y + 2.5}" width="6.5" height="{h - 5}" rx="1" fill="{page}"/><path d="M{x + w - 8} {y + 5}h6.5M{x + w - 8} {y + h / 2}h6.5M{x + w - 8} {y + h - 5}h6.5" stroke="#CFC6B2" stroke-width=".6"/>'
                f'<rect x="{x}" y="{y}" width="{w}" height="1" fill="#fff" opacity=".3"/><rect x="{x}" y="{y + h - 1.5}" width="{w}" height="1.5" fill="#000" opacity=".25"/>')
    k, k2 = .86, .78
    NAVY, CREAM, MIST, CLAY, OCHRE, INK = '#1F2A57', '#EFE7D6', '#C7CDDD', '#B97C64', '#C99536', '#2A2825'
    parts = [
        defs,
        # far left (wide screens): a terracotta globe on a brass foot, and two books
        f'<g class="out">{shade(262, 58)}<path d="M254 {SH}h16l-3-8h-10z" fill="url(#{g}gilt)"/><circle cx="262" cy="{SH - 34}" r="25" fill="url(#{g}globe)"/>'
        f'<path d="M262 {SH - 59}a25 25 0 0 1 0 50M240 {SH - 40}q22 8 44 0" fill="none" stroke="#FFF1E4" stroke-width=".8" opacity=".5"/>'
        + shade(321, 44) + book(300, 22, 98, MIST) + book(324, 18, 78, OCHRE) + '</g>',
        # a pile of notebooks
        '<g class="mid">' + shade(416, 90) + flat(374, SH - 15, 84, 15, MIST) + flat(382, SH - 29, 70, 14, NAVY) + flat(376, SH - 43, 78, 14, OCHRE) + '</g>',
        # a ball of wool keeps the visitor's seat (the second cat sits down in front of it)
        f'<g class="yarn">{shade(560, 46)}<circle cx="560" cy="{SH - 21}" r="21" fill="url(#{g}wool)"/>'
        f'<path d="M543 {SH - 30}q17 -9 34 3M541 {SH - 19}q19 -8 38 4M546 {SH - 8}q14 -7 29 2M552 {SH - 39}q-6 18 2 36M566 {SH - 41}q8 18 -2 39" fill="none" stroke="#E4E9FA" stroke-width="1.1" stroke-linecap="round" opacity=".55"/>'
        f'<path d="M578 {SH - 12}q14 6 30 10" fill="none" stroke="#8592C6" stroke-width="1.4" stroke-linecap="round"/></g>',
        # the second cat, then the cat (each with its shadow on the board)
        f'<g class="xcat">{shade(556, 88)}<g class="xbob"><g transform="translate({556 + 98 * k2:.1f} {SH - 176 * k2:.1f}) scale(-{k2} {k2})">{_cat("scarf-b", g)}</g></g></g>',
        # (the cat itself is the Log's door, and the window 책장's: three presses on either, nothing else on the shelf: doors.js)
        f'{shade(716, 104)}<g class="d-log"><rect x="662" y="{SH - 132}" width="108" height="132" rx="40" fill="none" pointer-events="all"/><g transform="translate({716 - 98 * k:.1f} {SH - 176 * k:.1f}) scale({k})">{_cat("scarf-a", g)}</g></g>',
        # a small arched window: the cover's dusk sea and sun again, in a frame of oak with a brass sill
        f'{shade(862, 84)}<g class="d-win"><path d="M826 {SH}v-76a36 36 0 0 1 72 0v76z" fill="#B48A55"/><path d="M826 {SH}v-76a36 36 0 0 1 72 0v76z" fill="url(#{g}spine)"/>'
        f'<path d="M831 {SH - 4}v-72a31 31 0 0 1 62 0v72z" fill="url(#{g}sky)"/>'
        f'<circle cx="845" cy="{SH - 34}" r="9" fill="url(#{g}sun)"/><path d="M831 {SH - 34}h62v30h-62z" fill="url(#{g}sea)"/>'
        f'<path d="M843 {SH - 31}h4M842 {SH - 27}h6M843 {SH - 22}h4" stroke="#FFD68C" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>'
        f'<path d="M862 {SH - 106}v102M831 {SH - 62}h62" stroke="#B48A55" stroke-width="2.4"/><path d="M820 {SH - 4}h84v4h-84z" fill="url(#{g}gilt)"/></g>',
        # books standing
        shade(948, 80) + book(914, 19, 104, NAVY) + book(935, 24, 116, CREAM) + book(961, 18, 92, MIST),
        '<g class="mid">' + book(984, 18, 96, CLAY, lean=14) + '</g>',
        # far right (wide screens): two books and a celadon vase with a sprig
        '<g class="out">' + shade(1158, 50) + book(1136, 22, 98, CLAY) + book(1160, 18, 80, NAVY)
        + f'{shade(1227, 50)}<path d="M1227 {SH - 58}c-8 -18 -2 -40 14 -52M1227 {SH - 58}c4 -16 16 -26 30 -30M1233 {SH - 82}q-12 -4 -18 -14M1238 {SH - 96}q8 -2 14 -10" fill="none" stroke="#7E9A6E" stroke-width="2" stroke-linecap="round"/>'
        f'<path d="M1215 {SH - 62}h24c0 8 12 14 12 34s-10 28 -24 28 -24 -8 -24 -28 12 -26 12 -34z" fill="url(#{g}vase)"/><path d="M1213 {SH - 62}h28" stroke="#E6EEE4" stroke-width="2" stroke-linecap="round"/></g>',
    ]
    label = '책장 위에 앉은 고양이' if ko else 'A cat sitting on a bookshelf'
    return (f'<svg class="sc" viewBox="10 0 1440 262" preserveAspectRatio="xMidYMax slice" role="img" aria-label="{label}" focusable="false">'
            + ''.join(parts) + '</svg>')


# A long name of a body is set in its natural pieces (class "u"): on a narrow screen it breaks between them, never inside
# one ("National Assembly / Research Service"), and script.js fills each line with whole pieces (12.18, the owner)
NAME_UNITS = {
    'Republic of Korea Air Force Academy': ('Republic of Korea', 'Air Force Academy'),
    'National Assembly Research Service': ('National Assembly', 'Research Service'),
    'National Assembly Budget Office': ('National Assembly', 'Budget Office'),
    'Graduate study in International Relations': ('Graduate study in', 'International Relations'),
    'The University of Queensland': ('The University', 'of Queensland'),
}
def named(t):
    parts = NAME_UNITS.get(t)
    return ' '.join(f'<span class="u">{e(p)}</span>' for p in parts) if parts else e(t)


def view(lang):
    L, P = LABELS[lang], PERSON[lang]
    ko = lang == 'ko'
    pre = '' if ko else 'en-'
    sid = lambda k: f'{pre}{k}'
    ym = ko_ym if ko else en_ym
    out = []
    w = out.append
    nav = [('education', L['education']), ('affiliation', L['affiliation']),
           ('papers', L['papers']), ('projects', L['nav_projects']), ('talks', L['nav_talks']), ('awards', L['awards'])]
    if ko and SHOW_BUCKET: nav.append(('other', L['nav_other']))  # (the bucket list is the Korean page's own: in English it read as a private note)
    open_lbl = '논문 페이지 열기' if ko else 'Open article page'
    DOT = '<span class="dot" aria-hidden="true">·</span>'  # rides at the end of the item before it, so no line starts with it
    def glue(text, badge, after=''):
        """The badge stays with the last word; a closing parenthetical such as (한국헌법학회 et al.) moves as one piece."""
        badge_html = f'<span class="badge">{e(badge)}</span>' if badge else ''
        text = text.rstrip().replace(' et al.', '\u00a0et\u00a0al.').replace(' 등)', '\u00a0등)').replace(' 외)', '\u00a0외)')
        text = re.sub(r'\b(Vol\.|No\.|통권) ', '\\1\u00a0', text)  # "No. 1", "통권 제24호" never split
        text = re.sub(r'(제\d+집) 통권', '\\1\u00a0통권', text)  # the journal's own "제74집 통권" stays in one piece
        if text.endswith(')') and '(' in text:
            k = text.rfind('(')
            paren = text[k:]
            if ' ' in paren:  # "(Korean Constitutional Law Association et al.)"
                i = paren.rfind(' ')
                return (f'{e(text[:k])}<wbr><span class="nwd">{e(paren[:i + 1])}<span class="nw">{e(paren[i + 1:])}'
                        f'{badge_html}{after}</span></span>')
        sep = ' ' if ' ' in text else '·'  # author lists like 조정흠·이의섭·안요환 break after a middle dot
        i = text.rfind(sep)
        head, tail = (text[:i + 1], text[i + 1:]) if i >= 0 else ('', text)
        j, brk = tail.find('('), ''
        if j > 0:
            head, tail, brk = head + tail[:j], tail[j:], '<wbr>'
        head_html = e(head) if sep == ' ' else e(head).replace('·', '·<wbr>')
        return f'{head_html}{brk}<span class="nw">{e(tail)}{badge_html}{after}</span>'

    def nowidow(t):
        """Titles fill each line before the next (style.css: text-wrap: pretty); a phrase in KEEP is never broken inside."""
        held = [k for k in KEEP if k in t]
        for k in held:
            t = t.replace(k, k.replace(' ', '\u00a0'))
        if held and ' ' in t:   # (and its last two words together: the line after the held words is never one word)
            a, _, b = t.rpartition(' ')
            t = a + '\u00a0' + b
        return t.replace('Public-Private', 'Public-\u2060Private')   # (no break after the hyphen: a word joiner, unseen)

    def titled(t):
        """A title with a subtitle after ": " sets the subtitle on a line of its own, at every width (12.18, the owner)."""
        h, c, tl = nowidow(t).partition(': ')
        return f'<span class="tm">{e(h)}:</span><span class="sub">{e(tl)}</span>' if c else e(h)

    def linked(main, sub=None, href=None):
        main, sub = nowidow(main), (nowidow(sub) if sub else sub)
        """Title (and subtitle) as one link. Line-break care:
        - the link icon is glued to the last word, so it never wraps alone;
        - a Korean subtitle's opening "-" stays with the word after it, its closing "-" with the word before it;
        - a short last word (연구, 오류, 검토 …) is kept with the word before it, so it never sits alone on a line;
        - a subtitle is a line of its own (12.18, the owner)."""
        def split_last(t, short_widow=False):
            t = t.rstrip()
            i = t.rfind(' ')
            if i > 0 and t[i + 1:] in ('-', '–', '—'):  # closing dash of "- 부제 -" travels with its last word
                i = t.rfind(' ', 0, i)
            head, last = (t[:i + 1], t[i + 1:]) if i >= 0 else ('', t)
            if False and not ko and head.strip():  # (off: gluing the last two words left wide gaps on a phone; a full line comes first)
                head, prev = widow_pair(head)
                last = prev + last
            return head, last

        def widow_pair(h):
            """Split off the word before the last one, if the last line on a phone would otherwise hold one short word."""
            j = h.rstrip().rfind(' ')
            prev = h.rstrip()[j + 1:]
            return (h[:j + 1], prev + ' ') if j >= 0 else ('', h)

        def sub_html(sub, tail_extra=''):
            # (a Korean subtitle "- 부제 -" is shown with 줄표, "―부제―", as the 문장 부호 rules write it; the stored title keeps its own marks)
            if sub.startswith('- ') and sub.rstrip().endswith(' -'):
                sub = '―' + sub[2:].rstrip()[:-2] + '―'
            h, l = split_last(sub)
            lead = ''
            if h.startswith('―'):
                rest = h[1:]
                j = rest.find(' ')
                if j < 0:
                    h, l = '', h + l
                else:
                    lead, h = f'<span class="nw">―{e(rest[:j])}</span>', rest[j:]
            elif h.startswith('- '):
                rest = h[2:]
                j = rest.find(' ')
                if j < 0:  # "- X -": the whole subtitle is one unit
                    h, l = '', h + l
                else:
                    lead, h = f'<span class="nw">-\u00a0{e(rest[:j])}</span>', rest[j:]
            cls = 'sub dash' if lead.startswith('<span class="nw">―') else 'sub'  # (a Korean "―부제―" subtitle: on a phone it starts its own line)
            return f'<span class="{cls}">{lead}{e(h)}<span class="nw">{e(l)}{tail_extra}</span></span>'

        if not href:
            return f'<span class="tm">{e(main)}</span>' + sub_html(sub) if sub else e(main)
        icon = f'<span class="ext" aria-hidden="true">{LINK_ICON}</span>'
        if sub:
            inner = f'<span class="tm">{e(main)}</span>' + sub_html(sub, icon)   # (each a block of its own, set by script.js on its own)
        else:
            h, l = split_last(main)
            inner = e(h) + f'<span class="nw">{e(l)}{icon}</span>'
        return f'<a class="ttl-link" href="{e(href)}" target="_blank" rel="noopener" title="{open_lbl}">{inner}</a>'

    def ext(href):
        return f'<a class="ext" href="{e(href)}" target="_blank" rel="noopener" aria-label="{open_lbl}" title="{open_lbl}">{LINK_ICON}</a>'

    w(f'<div class="view" id="view-{lang}" lang="{lang}" data-title="{e(DOC_TITLE[lang])}"{" hidden" if ko else ""}>')  # (the English page is the one shown first: 0128.kr is the English homepage, 12.11)
    w(f'<a class="skip" href="#{sid("main")}">{"본문 바로가기" if ko else "Skip to content"}</a>')
    target, tlabel, taria = ('en', 'English', 'View this page in English') if ko else ('ko', '한국어', '한국어로 보기')
    switch = (f'<button type="button" class="lang-btn" data-lang="{target}" lang="{target}" aria-label="{taria}">'
              f'{GLOBE}<span>{tlabel}</span></button>')

    mail_lbl = ('이메일 보내기: ' if ko else 'Send an email: ') + MAIL
    # the menu: a pill that floats over the page. 로그 (0128.kr/log/): a page of its own, last in both menus
    # (12.18, the owner) and on a phone, at the top of the Korean page, a 로그 button beside English (the menu is hidden there)
    LOG_TAB = f'<a class="nav-ext" href="/log/">로그{GLYPH_EXT}</a>' if ko else ''   # (12.18, the owner) not in the English menu; its footer has it
    w(f'<header class="nav"><div class="nav-in"><a class="wm profile-logo" href="#{sid("top")}" aria-label="0128">0128<i>.</i></a>'
      f'<nav class="links" aria-label="{L["contents"]}"><span class="ind" aria-hidden="true"></span>' +
      ''.join(f'<a href="#{sid(k)}">{e(t)}</a>' for k, t in nav) + LOG_TAB + f'</nav><div class="nav-r">{switch}</div></div></header>')
    w(profile(lang, sid))
    w(f'<main class="main" id="{sid("main")}">')

    sheet = [0]
    def card(key, body, n=None, aside=''):
        # a sheet: its number (§1 …), its heading (on the Korean page the English name in small capitals over it), its list.
        # No count is shown beside any heading. The section's address (#papers, #en-papers) is a mark of its own just
        # before the sheet, because the sheet itself comes to rest as the page moves.
        sheet[0] += 1
        over = ko and key in H_EN
        eyebrow = f'<span class="h-en" aria-hidden="true">{e(H_EN[key])}</span>' if over else ''
        title = e(L[key]).replace('·', '·<wbr>')
        if key == 'affiliation': body = body.replace('<ol class="rows">', '<ol class="rows car">', 1)
        w(f'<span class="anchor" id="{sid(key)}"></span>'
          f'<section class="card c-{key}" data-id="{sid(key)}" aria-labelledby="{sid(key)}-h"><div class="c-h"><span class="ix" aria-hidden="true">§{sheet[0]}</span>'
          f'<div class="c-t">{eyebrow}<h2 class="h" id="{sid(key)}-h"{' lang="en"' if ko and key == 'other' else ''}>{title}</h2>{aside}</div></div>'
          f'<div class="c-b">{body}</div></section>')

    if not ko and SHOW_WELCOME:
        w('<section class="card" id="en-welcome" aria-label="About Yohan Ahn">'
          '<figure class="epigraph"><blockquote><span class="opening"><i>“</i></span><span class="clause">Three corrective words from the legislator,</span> <span class="clause">and whole libraries become waste paper.”</span></blockquote>'
          '<figcaption>Julius von Kirchmann, <time datetime="1847">1847</time></figcaption></figure>'
          '<div class="welcome">' + ''.join(f'<p>{e(tie_lines(x))}</p>' for x in WELCOME_EN) + '</div></section>')

    # education, with each Sogang dissertation beside its degree
    thesis_for = {0: THESES[0], 1: THESES[1]}
    groups = []   # one row per school: its degrees, newest first, each with its thesis (서강대학교: 박사, 석사)
    for i, (school, dept, deg) in enumerate(EDUCATION[lang]):
        if groups and groups[-1][0] == school:
            groups[-1][2].append((deg, thesis_for.get(i)))
        else:
            groups.append((school, dept, [(deg, thesis_for.get(i))]))
    items = []
    for gi, (school, dept, degs) in enumerate(groups):
        th = ''
        for deg, t in degs:
            if not t:
                continue
            doc = t['ko_kind'] == '박사'
            label = f'{t["ko_kind"]}학위논문' if ko else ('Doctoral Dissertation' if doc else 'Master’s Thesis')
            # (the dot rides at the end of the label, so a narrow screen breaks after it, never before; script.js clears it there)
            when = f'<span class="dot" aria-hidden="true">·</span> <span class="nw">{ym(*t["date"])}</span>' if t['date'] else ''
            ttl = linked(t['ko'] if ko else t['en'], None, THESIS_URL.get(t['ko']) if ko else None)  # (the English page links no Korean-language text)
            th += f'<div class="edu-thesis"><span class="edu-label">{label}{when}</span><span class="edu-ttl">{ttl}</span></div>'
        if th:
            th = f'<div class="edu-theses">{th}</div>'
        dep = f' <span class="edu-dept">{e(dept)}</span>' if dept else ''  # Korean page only
        deg_line = '<span class="dot" aria-hidden="true"> · </span>'.join(
            f'<span class="deg-top">{e(d)}</span>' if d in ('법학박사', 'Ph.D. in Law') else named(d) for d, _ in degs)  # the doctorate, in bold
        mark = f'<span class="tl-mark">{EDU_MARKS[gi]}</span>' if gi < len(EDU_MARKS) and EDU_MARKS[gi] else ''
        if gi == 0 and EDU_TOP:
            mark += f'<span class="tl-mark tl-start" aria-hidden="true">{EDU_TOP}</span>'
        if gi == len(groups) - 1 and EDU_START:  # the earliest school's start year, under its row at the right, with no rule
            mark += f'<span class="tl-mark tl-end" aria-hidden="true">{EDU_START}</span>'
        items.append(f'<li{"" if th else " class=\"solo\""}>{mark}<div class="edu-main inst">{inst_logo(school, ko)}<div class="inst-t">'
                     f'<span class="edu-school">{named(school)}{dep}</span><span class="sub-line">{deg_line}</span></div></div>{th}</li>')
    card('education', f'<ul class="edu">{"".join(items)}</ul>')

    # appointments, with the courses taught at the current post
    def inst_block(kor, org, dep, ko):
        if kor in AFFIL_GROUP:
            pk, pe, units = AFFIL_GROUP[kor]
            if pk is None or not inst_logo(pk, ko):  # (no logo for the parent yet: each post its own row with its own logo, as before)
                return ''.join(f'<div class="inst inst-one">{inst_logo(fk, ko)}<div class="inst-t"><p class="ttl sm">{named(fk if ko else fe)}</p>{f"<p class=\"sub-line\">{named(b if ko else d)}</p>" if (b if ko else d) else ""}</div></div>'
                               for a, b, c, d, fk, fe in units)
            # the parent's logo and name, then under it, in the text column, each post with its own logo (the later one first)
            rows = ''.join(f'<div class="inst inst-one">{inst_logo(fk, ko)}<div class="inst-t"><p class="ttl sm">{named(fk if ko else c)}</p><p class="sub-line">{named(b if ko else d)}</p></div></div>'
                           for a, b, c, d, fk, fe in units)
            return (f'<div class="inst">{inst_logo(pk, ko)}<div class="inst-t"><p class="ttl sm">{named(pk if ko else pe)}</p></div></div>'
                    f'<div class="units">{rows}</div>')
        return f'<div class="inst">{inst_logo(kor, ko)}<div class="inst-t"><p class="ttl sm">{named(org)}</p><p class="sub-line">{named(dep)}</p></div></div>'
    items = []
    for i, ((sy, sm), end, kor, kdep, eor, edep) in enumerate(AFFILIATION):
        org, dep = (kor, kdep) if ko else (eor, edep)
        courses = ''
        if i == 0:
            term_name = (lambda y, t: f'{y}학년도 {t}학기') if ko else (lambda y, t: f'{"Spring" if t == 1 else "Fall"} {y}')
            total, top = sum(c for _, c in TERMS), max(c for _, c in TERMS)
            nw = lambda t: f'<span class="nw">{e(t)}</span>'
            # the dot rides at the end of the piece before it, so a line can break after a dot but never start with one
            parts = ((f'{TERMS[0][0][0]}~{TERMS[-1][0][0]}학년도', f'{len(TERMS)}개 학기', f'총 {total}학점') if ko else
                     (f'{TERMS[0][0][0]} ~ {TERMS[-1][0][0]}', f'{len(TERMS)} semesters', f'{total} credits'))
            dot = '<span class="dot" aria-hidden="true">·</span>'
            summary = ' '.join(f'<span class="nw">{e(t)}{dot if k < len(parts) - 1 else ""}</span>' for k, t in enumerate(parts))
            chart = ''
            # the language a course is taught in, after its name in small quiet text: no mark to decode, no note below. In
            # Korean only the course also taught in English says so (EN); in English every course says it is taught in Korean
            # (KR), and that one in English too (KR EN)
            tag = lambda c, k, full: f'<abbr class="{k}" title="{e(full)}" aria-hidden="true">{c}</abbr>'
            def langs(j):
                if ko:
                    return (tag('EN', 'c-en', '영어강의') + '<span class="vh"> (영어강의)</span>') if j in TEACH_EN else ''
                both = j in TEACH_EN
                return (tag('KR', 'c-kr', 'Taught in Korean') + (tag('EN', 'c-en', 'Taught in English') if both else '')
                        + f'<span class="vh"> (taught in Korean{" and English" if both else ""})</span>')
            # KO in 가나다 order of the Korean names, EN in alphabetical order of the English names (12.17, the owner; Hangul
            # syllables sort in 가나다 order by code point). Each pill: the name, then its language marks at the pill's end
            order = sorted(range(len(TEACHING[lang])), key=lambda j: TEACHING[lang][j].casefold())
            pills = ''.join(f'<li><span class="c-n">{e(TEACHING[lang][j])}</span>{f"<span class=\"c-lg\">{langs(j)}</span>" if langs(j) else ""}</li>' for j in order)
            # the post he teaches in, in the doctorate's gold: in Korean it stands alone where "강의" was ("조교수"; a screen
            # reader still hears "강의, 조교수"), in English beside the heading ("Teaching (Assistant Professor)")
            role = f'<span class="c-role">{"조교수" if ko else "Assistant Professor"}</span>'
            head = f'<span class="vh">{e(L["teaching"])}, </span>{role}' if ko else f'{e(L["teaching"])}<span class="vh">, </span>{role}'
            courses = (f'<div class="courses"><div class="courses-top"><p class="courses-head">{head}</p>'
                       f'<p class="courses-when">{summary}</p></div>{chart}<ul class="course-list">{pills}</ul>'
                       '</div>')
        until = ym(*end) if end else ('현재' if ko else 'Present')
        # (where one post began, at the right end of the rule above the row after it; the current post's end has no mark.
        # The whole period stays in the row for a screen reader: .when, not shown)
        marks = f'<span class="tl-mark">{AFFILIATION[i - 1][0][0]}</span>' if i > 0 else ''  # the year alone
        if i == 0 and end:  # beside the newest post, its own end year (공군사관학교: 2026)
            marks += f'<span class="tl-mark tl-start" aria-hidden="true">{end[0]}</span>'
        if i == len(AFFILIATION) - 1:  # the earliest post's own start year, under its row at the right, with no rule
            marks += f'<span class="tl-mark tl-end" aria-hidden="true">{sy}</span>'
        items.append(f'<li>{marks}<span class="when">{ym(sy, sm)}{"~" if ko else " ~ "}{until}</span>'
                     f'<div>{inst_block(kor, org, dep, ko)}{courses}</div></li>')
    card('affiliation', f'<ol class="rows">{"".join(items)}</ol>')

    # journal articles, newest first
    items = []
    for (date, kt, ks, et, kj, kv, ej, ev, pages, ka, ea, fund) in reversed(PAPERS):
        slug = PAPER_REFS.get(kt)
        doi = DOI.get(kt)
        href = f'https://doi.org/{doi}' if doi else DIRECT.get(kt, (None, None))[1]
        if ko:
            shown = None if (ks and CASE_NO.search(ks)) else ks  # e.g. "대법원 … 93다12947 판결을 기초로" is omitted
            title = linked(kt.rstrip(': ') if (ks and not shown) else kt, shown, href)
        else:
            title = titled(et)  # (the English page links no Korean-language text: every article is in Korean)
        j, v = (kj, kv) if ko else (ej, ev)
        pg = pages if ko else 'pp. ' + pages.replace('-', '–')
        role = 'sole' if not ka else ('corr' if ka.endswith('안요환') else 'first')
        full = ((ka if ko else ea) if ka else P['name'])  # every author, for the tooltip and a screen reader
        kci = KCI_TXT[KCI.get(kj, 'listed')][0 if ko else 1]
        fund_txt = None  # (the funding is kept in PAPERS but no longer shown, on either page: role · KCI on one line)
        # under the title, two lines: the journal with its volume and pages, then the owner's part · KCI's grade
        # (the volume and its pages go together: where the line is too short for all, the journal stands alone above them)
        kt = f'<span class="kt">{e(kci)}</span>' if kci and ko else ''   # (12.18, the owner) KCI's grade as words, before the journal; on the Korean page only (abroad few know it)
        jv = f'<span class="jv">{kt}<span class="jr">{e(j if j.count(" ") < 2 else "\u00a0".join(j.rsplit(" ", 1)))}</span> <span class="vp"><span class="u">{glue(v, None, DOT)}</span>\u00a0<span class="nw pg">{e(pg)}</span></span></span>'
        # (12.18, the owner) on the English page the volume and its pages always stand on the line under the journal
        grade = KCI.get(kj, 'listed')
        extra = f'<span class="badge">{e(fund_txt)}</span>' if fund_txt else ''
        # "선거연구 통권 제24호 · 65-85", then "단독저자 · KCI 등재" ("The Study of Election No. 24 · pp. 65–85", then "Sole
        # author · KCI Accredited"): the journal, the longer, above, the same two lines under every title on a phone; on a wider
        # screen one line where it fits ("… · 65-85 · 단독저자 · KCI 등재"), else those two.
        # The owner's part alone: every author is on the article's own page behind the link, and a screen reader still hears them
        part = ({'sole': '단독저자', 'first': '주저자', 'corr': '교신저자'} if ko else
                {'sole': 'Sole author', 'first': 'First author', 'corr': 'Corresponding author'})[role]
        by = f'{jv}<span class="ab"><span class="au" title="{e(full)}"><span class="vh">{e(full)}, </span>{part}</span>{extra}</span>'
        when = ym(*date)
        ref = ''
        if slug:
            fragment = sid('paper-' + slug)
            ref = f' id="{fragment}"'
            label = '이 논문의 고유 주소' if ko else 'Permalink to this publication'
            when = f'<a href="#{fragment}" title="{label}" aria-label="{when} · {label}">{when}</a>'
        items.append(f'<li class="pub"{ref}><span class="wh"><span class="when">{when}</span><span class="au au-m" aria-hidden="true">{part}</span></span><div>'   # (on a phone the owner's part beside the date)
                     f'<h3 class="ttl{" tt" if "Insult" in title else ""}{TT_CLASS.get(next((k for k in TT_CLASS if k in title), ""), "")}">{title}</h3>'   # (12.18, the owner) this one is always set justified; that one a hair tighter on a phone, so “in Korea’s Military” stays on line 1
                     f'<p class="by">{by}</p>'
                     '</div></li>')
    card('papers', f'<ol class="rows pubs">{"".join(items)}</ol>', len(items))

    def period(v):
        """a project's time, short enough for the date column: 2026. 3.~11. within one year, 2024. 3.~2025. 2. across two (English: Mar–Nov 2026)"""
        if isinstance(v, int):
            return str(v)
        if isinstance(v[0], int):
            return ym(*v)
        (y1, m1), (y2, m2) = v
        if ko:
            return f'{y1}. {m1}.~{m2}.' if y1 == y2 else f'{y1}. {m1}.~{y2}. {m2}.'
        return f'{EN_MONTH[m1-1]} ~ {EN_MONTH[m2-1]} {y1}' if y1 == y2 else f'{EN_MONTH[m1-1]} {y1} ~ {EN_MONTH[m2-1]} {y2}'  # (a period takes ~ in English as in Korean: the owner's choice)
    kind = lambda ks: (('보고서', 'Report') if ks == '중앙선거관리위원회' else ('연구과제', 'Research project'))[0 if ko else 1]
    def meta(text, badge):
        """A sponsor or a meeting, then the owner's role. Each name in it is one piece (class "u": "Korean Society of Public
        Contract Law", "한국헌법판례연구학회", "제149회 월례발표회"); script.js breaks inside a piece only where it is wider than
        the line or where keeping it whole would cost a line. The role's badge may take the next line."""
        text = text.rstrip().replace(' et al.', '\u00a0et\u00a0al.')
        if ko:  # 「학회」 「제N회 행사」 「(주최)」
            parts = re.split(r' (?=제\d)|(?=\()', text)
        else:   # "11th Seminar," "Korean Society of Public Contract Law"
            parts = re.split(r'(?<=,) ', text)
        units = ''
        for k, t in enumerate(parts):
            if k:
                units += '<wbr>' if t.startswith('(') else ' '
            # (a name longer than a phone's line, "Legislative Counsel Office of the National Assembly", breaks only before its
            # "of the …")
            k2 = t.find(' of the ') if not ko and len(t) > 40 else -1
            inner = f'<span class="nw">{e(t[:k2])}</span> <span class="nw">{e(t[k2 + 1:])}</span>' if k2 > 0 else e(t)
            units += f'<span class="u">{inner}</span>'
        # (12.18, the owner) the role at the end of the line, a badge as a paper's KCI mark is
        return units + (f' <span class="badge aside">{e(badge)}</span>' if badge else '')
    def bm(badge):   # (12.18, the owner) on a phone the role's badge beside the date, as a paper's author pill
        return f'<span class="sub-line bm" aria-hidden="true"><span class="badge">{e(badge)}</span></span>' if badge else ''
    items = ''.join(f'<li class="bd"><span class="wh"><span class="when">{period(y)}</span>{bm(kind(ks))}</span><div><p class="ttl sm">{titled(kt if ko else et)}</p>'
                    f'<p class="sub-line">{meta(ks if ko else es, kind(ks))}</p></div></li>'
                    for y, kt, ks, et, es in PROJECTS)
    card('projects', f'<ol class="rows">{items}</ol>')

    items = []
    for y, m, d, kr, er, kt, kv, et, ev in TALKS:
        # (no '예정' mark for a talk still to come: the owner's decision — a row reads the same before and after its day)
        items.append(f'<li class="bd"><span class="wh"><span class="when">{ym(y, m, d)}</span>{bm(kr if ko else er)}</span><div><p class="ttl sm">{titled(kt if ko else et)}</p>'
                     f'<p class="sub-line">{meta(kv if ko else ev, kr if ko else er)}</p></div></li>')
    card('talks', f'<ol class="rows">{"".join(items)}</ol>')

    # (12.18, the owner) the school beside the award, where the line has room for both (else under it, whole)
    items = ''.join(f'<li><span class="when">{ym(*y) if isinstance(y, tuple) else y}</span><div class="aw"><p class="ttl sm">{LAUREL}{titled(kt if ko else et)}</p>'
                    f'<p class="sub-line">{e(ks if ko else es)}</p></div></li>' for y, kt, ks, et, es in AWARDS)
    card('awards', f'<ol class="rows">{items}</ol>')

    # the bucket list (Korean page only): each goal with a gold check, done
    CHECK = '<span class="bk-check" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M4 10.6l3.9 3.9L16.2 5.6"/></svg></span>'
    done = '<span class="vh">완료: </span>' if ko else '<span class="vh">Done: </span>'
    items = []
    for kg, eg, kd, ed, log in (BUCKET if ko else []):
        body = f'<p class="ttl sm">{done}{e(kg if ko else eg)}</p>'
        if log:
            body += '<ol class="bk-log">' + ''.join(
                f'<li><span class="bk-yr">{y}{"년" if ko else ""}</span><span class="bk-race">{e(kr if ko else er)}</span><span class="bk-time">{t}</span></li>'
                for kr, er, y, t in log) + '</ol>'
        else:
            d = kd if ko else ed
            if isinstance(d, tuple):  # a day, then the paper it was: its title on a line of its own, a "―부제―" never split
                day, paper = d
                m = re.match(r'(.*?) (―.*―)$', paper)
                paper_html = f'{e(m.group(1))} <span class="nw">{e(m.group(2))}</span>' if m else e(paper)
                body += f'<p class="sub-line">{e(day)}</p><p class="sub-line bk-paper">{paper_html}</p>'
            else:
                body += f'<p class="sub-line">{e(d)}</p>'
        items.append(f'<li>{CHECK}<div>{body}</div></li>')
    if ko and SHOW_BUCKET: card('other', f'<ul class="bucket">{"".join(items)}</ul>')

    w('</main>')
    # the page ends with the shelf: Contact, which a first tap turns into the address (script.js); a tap on the address
    # then writes to it
    # and beside it the Log, a pill of the same glass
    w(f'<footer class="foot"><div class="foot-acts"><a class="log-foot" href="/log/" aria-label="{"로그" if ko else "Log"}">{LOG_ICON}<span>Log</span></a>'
      f'<a class="mail-foot" data-mail="{MAIL}" href="mailto:{MAIL}" aria-label="Contact · {mail_lbl}" title="{MAIL}">{MAIL_ICON}<span class="mf-t">Contact</span></a>'
      f'<button class="top-foot" type="button" aria-label="{"맨 위로" if ko else "Back to top"}" title="{"맨 위로" if ko else "Back to top"}">{UP_ICON}</button></div>'
      f'<div class="scene"><div class="ft-wm" aria-hidden="true">0128<i>.</i></div>{foot_scene(ko)}</div></footer>')
    w('</div>')
    return '\n'.join(out)


CSS = (SRC / 'style.css').read_text()
JS = (SRC / 'script.js').read_text() + '\n' + (SRC / 'doors.js').read_text()
# ---- minify (comments and indentation out; every string, regular expression and line break kept)
_JS_KW = {'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await'}
def mini_js(src):
    """The script without its comments and with each line's indentation and trailing spaces taken out. A string, a template
    and a regular expression are copied as they are; a comment that held a line break leaves one, so no statement runs into
    the next; runs of spaces between tokens become one."""
    out, i, n, last = [], 0, len(src), ''   # last: the last significant token, to tell a regular expression from a division
    def regex_ok():
        if not last: return True
        if re.match(r'[A-Za-z_$][\w$]*$', last): return last in _JS_KW
        if re.match(r'[\d.]', last) or last in (')', ']', '}'): return False   # ('}': a block's end before a division never happens in these files)
        return True
    while i < n:
        c = src[i]
        if c in '\'"`':
            j = i + 1
            while j < n and src[j] != c:
                if src[j] == '\\': j += 1
                elif c == '`' and src[j] == '$' and j + 1 < n and src[j + 1] == '{': raise ValueError('template with ${} not handled')
                elif c != '`' and src[j] == '\n': raise ValueError('unclosed string at %d' % i)
                j += 1
            out.append(src[i:j + 1]); last = 'str'; i = j + 1; continue
        if src.startswith('//', i):
            j = src.find('\n', i); j = n if j < 0 else j; i = j; continue
        if src.startswith('/*', i):
            j = src.find('*/', i + 2); assert j >= 0
            out.append('\n' if '\n' in src[i:j] else ' '); i = j + 2; continue
        if c == '/' and regex_ok():
            j, cls = i + 1, False
            while True:
                d = src[j]
                if d == '\\': j += 2; continue
                if d == '\n': raise ValueError('regex runs over a line at %d' % i)
                if d == '[': cls = True
                elif d == ']': cls = False
                elif d == '/' and not cls: break
                j += 1
            j += 1
            while j < n and re.match(r'[a-z]', src[j]): j += 1
            out.append(src[i:j]); last = 're'; i = j; continue
        if c in ' \t\r\n':
            j = i
            while j < n and src[j] in ' \t\r\n': j += 1
            out.append('\n' if '\n' in src[i:j] else ' '); i = j; continue
        m = re.compile(r'[A-Za-z_$][\w$]*|\d[\w.]*|.').match(src, i)
        out.append(m.group(0)); last = m.group(0); i = m.end()
    s = ''.join(out)
    s = re.sub(r'[ \t]*\n[ \t\n]*', '\n', s)   # (a line break with the spaces around it, and empty lines: one line break)
    return s.strip() + '\n'
def mini_css(src):
    """The style sheet without its comments, its indentation and its empty lines (strings and every line break kept)."""
    out, i, n = [], 0, len(src)
    while i < n:
        c = src[i]
        if c in '\'"':
            j = i + 1
            while j < n and src[j] != c:
                if src[j] == '\\': j += 1
                j += 1
            out.append(src[i:j + 1]); i = j + 1; continue
        if src.startswith('/*', i):
            j = src.find('*/', i + 2); assert j >= 0
            out.append(' '); i = j + 2; continue
        if c in ' \t\r\n':
            j = i
            while j < n and src[j] in ' \t\r\n': j += 1
            out.append('\n' if '\n' in src[i:j] else ' '); i = j; continue
        out.append(c); i += 1
    s = ''.join(out)
    s = re.sub(r' ?\n[ \n]*', '\n', s)   # (outside strings only: a string holds no line break)
    return s.strip() + '\n'
def _js_ok(js):
    """node --check on the shrunk script (where node is at hand): the page takes it only if it parses."""
    import shutil, subprocess, tempfile
    if not shutil.which('node'): return True
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False) as f: f.write(js)
    try: return subprocess.run(['node', '--check', f.name], capture_output=True).returncode == 0
    finally: Path(f.name).unlink()
# ---- the Log's script, shrunk (12.12): like mini_js, but a template's ${…} is read as code again (log.js builds its page in
# templates); a template's text, every string and regular expression are copied exactly, and every line break between
# statements stays one. A space goes only where it touches a bracket, a brace, ';' or ',' (which never join another sign)
_JS_TIGHT = set('(){}[];,')
def mini_js_t(src):
    out, i, n, last, pend = [], 0, len(src), '', ''   # pend: the space or line break owed before the next token
    stack = []   # for each ${ open: how many { are open inside it
    def regex_ok():
        if not last: return True
        if re.match(r'[A-Za-z_$][\w$]*$', last): return last in _JS_KW
        if re.match(r'[\d.]', last) or last in (')', ']', '}', 'str', 're'): return False
        return True
    def emit(tok, kind=None):
        nonlocal pend, last
        if pend and out:
            if pend == '\n' or not (out[-1][-1] in _JS_TIGHT or tok[0] in _JS_TIGHT): out.append(pend)
        pend = ''; out.append(tok); last = kind or tok
    while i < n:
        c = src[i]
        if c == '`' or (c == '}' and stack and stack[-1] == 0):   # a template's text: to its end, or to the next ${
            if c == '}': stack.pop()
            j = i + 1
            while True:
                if j >= n: raise ValueError('unclosed template at %d' % i)
                if src[j] == '\\': j += 2; continue
                if src[j] == '`' or src.startswith('${', j): break
                j += 1
            if src[j] == '`': emit(src[i:j + 1], 'str'); i = j + 1
            else: emit(src[i:j + 2], '('); stack.append(0); i = j + 2
            continue
        if c in '\'"':
            j = i + 1
            while j < n and src[j] != c:
                if src[j] == '\\': j += 1
                elif src[j] == '\n': raise ValueError('unclosed string at %d' % i)
                j += 1
            emit(src[i:j + 1], 'str'); i = j + 1; continue
        if src.startswith('//', i):
            j = src.find('\n', i); i = n if j < 0 else j; continue
        if src.startswith('/*', i):
            j = src.find('*/', i + 2)
            if j < 0: raise ValueError('unclosed comment at %d' % i)
            ws = '\n' if '\n' in src[i:j] else ' '; pend = '\n' if '\n' in (pend, ws) else ws; i = j + 2; continue
        if c == '/' and regex_ok():
            j, cls = i + 1, False
            while True:
                if j >= n: raise ValueError('unclosed regular expression at %d' % i)
                d = src[j]
                if d == '\\': j += 2; continue
                if d == '\n': raise ValueError('regex runs over a line at %d' % i)
                if d == '[': cls = True
                elif d == ']': cls = False
                elif d == '/' and not cls: break
                j += 1
            j += 1
            while j < n and re.match(r'[a-z]', src[j]): j += 1
            emit(src[i:j], 're'); i = j; continue
        if c in ' \t\r\n':
            j = i
            while j < n and src[j] in ' \t\r\n': j += 1
            ws = '\n' if '\n' in src[i:j] else ' '; pend = '\n' if '\n' in (pend, ws) else ws; i = j; continue
        m = re.compile(r'[A-Za-z_$][\w$]*|\d[\w.]*|.').match(src, i)
        t = m.group(0)
        if stack and t == '{': stack[-1] += 1
        elif stack and t == '}': stack[-1] -= 1
        emit(t); i = m.end()
    if stack: raise ValueError('unclosed ${')
    return ''.join(out).strip() + '\n'
_JS_SAME = r'''
const fs = require('fs'), [a, b] = process.argv.slice(2).map((f) => fs.readFileSync(f, 'utf8'));
let acorn = null;
for (const p of [undefined, '/opt/node-tools/node_modules', '/usr/lib/node_modules', '/usr/local/lib/node_modules']) { try { acorn = require(require.resolve('acorn', p ? { paths: [p] } : undefined)); break; } catch (e) {} }
if (!acorn) { console.log('check'); process.exit(3); }
const strip = (n) => JSON.stringify(acorn.parse(n, { ecmaVersion: 'latest', sourceType: 'module' }), (k, v) => (k === 'start' || k === 'end' ? undefined : v));
process.exit(strip(a) === strip(b) ? 0 : 1);
'''
def _js_same(src, mini):
    """The shrunk script is taken only if it is the same program: the same syntax tree as the source (acorn, where node has
    it), or, where node has no acorn, if node parses it as a module. With no node at hand it is not taken."""
    import shutil, subprocess, tempfile
    if not shutil.which('node'): return False
    d = Path(tempfile.mkdtemp())
    try:
        (d / 'a.mjs').write_text(src); (d / 'b.mjs').write_text(mini); (d / 'same.cjs').write_text(_JS_SAME)
        r = subprocess.run(['node', str(d / 'same.cjs'), str(d / 'a.mjs'), str(d / 'b.mjs')], capture_output=True)
        if r.returncode == 3: return subprocess.run(['node', '--check', str(d / 'b.mjs')], capture_output=True).returncode == 0
        return r.returncode == 0
    finally: shutil.rmtree(d, ignore_errors=True)
def mini_log(name, text):
    """The Log's script or style sheet, shrunk; as it is where shrinking fails or the result is not the same program."""
    try:
        if name.endswith('.js'):
            m = mini_js_t(text)
            if not _js_same(text, m): raise ValueError('the shrunk script is not the same program')
            return m
        if name.endswith('.css'): return mini_css(text)
    except Exception as err:
        print('WARNING: log', name, 'not shrunk:', err)
    return text
# the homepage's own copies, shrunk (the sources keep their comments; the display faces are still cut from the full page)
try:
    JS_MIN, CSS_MIN = mini_js(JS), mini_css(CSS)
    if not _js_ok(JS_MIN): raise ValueError('the shrunk script does not parse')
except Exception as err:
    print('WARNING: script and style not shrunk:', err); JS_MIN, CSS_MIN = JS, CSS
PRECONNECT = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
              '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n')
FONT_SIG = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Kaushan+Script&family=Nanum+Brush+Script&text=%EC%95%88%EC%9A%94%ED%99%98Yohan%20Ahn&display=block">\n'
FONT_SERIF = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;600&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&display=swap">\n'
# Pretendard is served from this site (fonts/pretendard, SIL OFL), so no third-party CDN can hold up the first paint
FONT_PRETENDARD = '<link rel="stylesheet" href="/fonts/pretendard/pretendardvariable-dynamic-subset.css">\n'
FONT_FALLBACK = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700;800&display=swap">\n'
NAMES_EN = ['National Election Commission', 'National Intelligence Service', 'Public Official Election Act', 'Outer Space Treaty',
            'Space Liability Act', 'Criminal Punishment Law', 'Criminal Act', 'Civil Act', 'Election Crime', 'Election Management', 'Military Justice']
def keep_compounds(html):
    """A word joined by a hyphen or dash ("Non-Appropriation", "Public-Private", "Risk–Liability") never breaks at it:
    each such word, in the page text only (not in tags or attributes), is held in one piece."""
    word = re.compile(r'[A-Za-z0-9’\'.]+(?:[-–][A-Za-z][A-Za-z0-9’\'.]*)+')
    month = re.compile(r'\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (?=\d)')  # "Aug 2026", "Dec 14": the month stays with its number
    ordinal = re.compile(r'\b(\d+(?:st|nd|rd|th)) (?=[A-Z])')  # "149th Monthly Meeting": an ordinal stays with what it counts
    pair = re.compile(r'\b(Air|Constitutional|National|Supreme|North) (Force|Court|Assembly|Korea)\b')  # a name's two halves stay together
    out = re.sub(r'>([^<>]+)<', lambda m: '>' + pair.sub('\\1\u00a0\\2', ordinal.sub('\\1\u00a0', month.sub('\\1\u00a0', word.sub(lambda w: f'<span class="nh">{w.group(0)}</span>', m.group(1))))) + '<', html)
    # (12.18, the owner) this one title may break between the two: “…the Fifth Korean Constitutional | Court Regarding…”
    out = out.replace('Fifth Korean Constitutional\u00a0Court', 'Fifth Korean Constitutional Court')
    # (12.18, the owner) and on a small computer screen it is set in three lines: “…Fifth Korean Constitutional | Court Regarding
    # Right to Freedom of Assembly | and Association” (the breaks show only there: style.css)
    out = out.replace('Fifth Korean Constitutional Court Regarding Right to Freedom of Assembly and Association',
                      'Fifth Korean Constitutional<br class="tjb"> Court Regarding Right to Freedom of\u00a0Assembly<br class="tjb"> and Association')
    # (Korean) a statute in 「 」 keeps the particle that follows it: never "「중대재해처벌법」 | 을 중심으로"
    out = re.sub(r'>([^<>]+)<', lambda m: '>' + re.sub(r'「[^」]{1,24}」[가-힣]+', lambda w: f'<span class="nw">{w.group(0)}</span>', m.group(1)) + '<', out)
    # (a title fills each line before the next, a proper name in it included: 12.17, the owner. In the lines under a title
    # the names of a journal, a body or a meeting are held whole instead: class "u", script.js)
    return out


BODY = keep_compounds(view('ko')) + '\n' + keep_compounds(view('en')) + f'\n<script>\n{JS}</script>\n'
assert BODY.count(f'<script>\n{JS}</script>') == 1
BODY_MIN = BODY.replace(f'<script>\n{JS}</script>', f'<script>\n{JS_MIN}</script>')

import json as _json
LD = {
    '@context': 'https://schema.org', '@type': 'Person',
    'name': '안요환', 'alternateName': 'Yohan Ahn', 'url': SITE, 'email': 'mailto:' + MAIL, 'image': SITE + 'img/' + PHOTO['suit']['jpg'],
    'alumniOf': [{'@type': 'CollegeOrUniversity', 'name': n} for n in ('Sogang University', 'The University of Queensland', 'Yonsei University')],
    'knowsAbout': ['입법정책', '정치관계법', '행정법', '헌법', 'Legislative Policy', 'Election and Political Law', 'Public Law'],
}
def icon_url(name):
    """The icon's address with a short hash of its bytes, so a browser that cached an older icon picks up a new one at once
    (the share card too: KakaoTalk and the like keep a card by its address, so a new photo needs a new address)."""
    import hashlib
    f = REPO / name
    return f'{name}?v={hashlib.sha256(f.read_bytes()).hexdigest()[:8]}' if f.exists() else name


HEAD_META = (
    f'<title>{DOC_TITLE["en"]}</title>\n'
    f'<meta name="description" content="{e(DOC_DESC["en"])}">\n'
    '<meta name="author" content="Yohan Ahn (안요환)">\n'
    '<meta name="theme-color" content="#131210">\n'
    '<meta name="color-scheme" content="light dark">\n'
    '<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">\n'
    f'<link rel="canonical" href="{SITE}">\n'
    f'<link rel="alternate" hreflang="ko" href="{SITE}ko/">\n'
    f'<link rel="alternate" hreflang="en" href="{SITE}">\n'
    f'<link rel="alternate" hreflang="x-default" href="{SITE}">\n'
    f'<link rel="icon" type="image/png" sizes="32x32" href="{icon_url("favicon-32.png")}" data-sleep="{icon_url("favicon-32-sleep.png")}"'
    f' data-night="{icon_url("favicon-32-night.png")}" data-night-sleep="{icon_url("favicon-32-night-sleep.png")}"'
    f' data-art="{icon_url("favicon-art.png")}" data-art-night="{icon_url("favicon-art-night.png")}">\n'
    f'<link rel="icon" type="image/png" sizes="16x16" href="{icon_url("favicon-16.png")}" data-sleep="{icon_url("favicon-16-sleep.png")}"'
    f' data-night="{icon_url("favicon-16-night.png")}" data-night-sleep="{icon_url("favicon-16-night-sleep.png")}">\n'
    f'<link rel="icon" type="image/png" sizes="192x192" href="{icon_url("icon-192.png")}">\n'
    f'<link rel="apple-touch-icon" sizes="180x180" href="{icon_url("apple-touch-icon.png")}">\n'
    '<meta property="og:type" content="profile">\n'
    f'<meta property="og:url" content="{SITE}">\n'
    '<meta property="og:site_name" content="Yohan Ahn 안요환">\n'
    f'<meta property="og:title" content="{e(SHARE_TITLE["en"])}">\n'
    f'<meta property="og:description" content="{e(SHARE_DESC["en"])}">\n'
    f'<meta property="og:image" content="{SITE}{icon_url("img/share-card-en.jpg")}">\n'
    '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n'
    '<meta property="og:image:alt" content="Yohan Ahn, Ph.D. in Law · yhahn0128@sogang.ac.kr · 0128.kr">\n'
    '<meta property="og:locale" content="en_US">\n<meta property="og:locale:alternate" content="ko_KR">\n'
    '<meta property="profile:first_name" content="Yohan">\n<meta property="profile:last_name" content="Ahn">\n'
    '<meta name="twitter:card" content="summary_large_image">\n'
    f'<meta name="twitter:title" content="{e(SHARE_TITLE["en"])}">\n'
    f'<meta name="twitter:description" content="{e(SHARE_DESC["en"])}">\n'
    f'<meta name="twitter:image" content="{SITE}{icon_url("img/share-card-en.jpg")}">\n'
    f'<script type="application/ld+json">{_json.dumps(LD, ensure_ascii=False)}</script>\n'
)

import home_fonts   # the page's own faces, cut to the letters it sets in them and served from this site
HOME_FONT_CSS, HOME_PRELOAD, _FONT_FILES = home_fonts.build(BODY, OUT)
HEAD_FONTS = HOME_PRELOAD + FONT_PRETENDARD
# the portrait is the largest thing in the first screen: it is asked for at once, in the cut the screen will paint
HERO_PRELOAD = f'<link rel="preload" as="image" type="image/webp" imagesrcset="{_srcset("suit")}" imagesizes="{PHOTO_SIZES}" fetchpriority="high">\n'
page = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        + HERO_PRELOAD + HEAD_META + HEAD_FONTS +
        f'<style>\n{HOME_FONT_CSS}{CSS_MIN}\n</style>\n</head>\n<body>\n' + BODY_MIN + '</body>\n</html>\n')
# (its own addresses made absolute: the language switch moves the page between / and /ko/ without loading it again, and a
# picture or icon fetched after that would otherwise be looked for under /ko/)
ABS = lambda h: re.sub(r'\b(src|href|data-sleep|data-night|data-night-sleep|data-art|data-art-night)="(?![a-z][a-z0-9+.-]*:|/|#)([^"]+)"', r'\1="/\2"', h)
page_raw = page

# the Korean page at its own address, 0128.kr/ko/ (12.11, the owner): the same page, opening in Korean, its title, description
# and share card in Korean, so a link to it shared or found reads in Korean. Its relative addresses are made absolute (it sits
# one folder down); the language switch moves between the two addresses (script.js)
KO_DESC = DOC_DESC['ko']
def _ko_head(h):
    for a, b in ((f'<meta name="description" content="{e(DOC_DESC["en"])}">', f'<meta name="description" content="{e(KO_DESC)}">'),
                 (f'<link rel="canonical" href="{SITE}">', f'<link rel="canonical" href="{SITE}ko/">'),
                 (f'<meta property="og:url" content="{SITE}">', f'<meta property="og:url" content="{SITE}ko/">'),
                 (f'<meta name="twitter:title" content="{e(SHARE_TITLE["en"])}">', f'<meta name="twitter:title" content="{e(SHARE_TITLE["ko"])}">'),
                 (f'<meta property="og:image" content="{SITE}{icon_url("img/share-card-en.jpg")}">', f'<meta property="og:image" content="{SITE}{icon_url("img/share-card-ko.jpg")}">'),
                 (f'<meta name="twitter:image" content="{SITE}{icon_url("img/share-card-en.jpg")}">', f'<meta name="twitter:image" content="{SITE}{icon_url("img/share-card-ko.jpg")}">'),
                 (f'<meta property="og:title" content="{e(SHARE_TITLE["en"])}">', f'<meta property="og:title" content="{e(SHARE_TITLE["ko"])}">'),
                 (f'<meta property="og:description" content="{e(SHARE_DESC["en"])}">', f'<meta property="og:description" content="{e(SHARE_DESC["ko"])}">'),
                 ('<meta property="og:image:alt" content="Yohan Ahn, Ph.D. in Law · yhahn0128@sogang.ac.kr · 0128.kr">',
                  '<meta property="og:image:alt" content="안요환 법학박사 · yhahn0128@sogang.ac.kr · 0128.kr">'),
                 ('<meta property="og:locale" content="en_US">\n<meta property="og:locale:alternate" content="ko_KR">',
                  '<meta property="og:locale" content="ko_KR">\n<meta property="og:locale:alternate" content="en_US">'),
                 (f'<meta name="twitter:description" content="{e(SHARE_DESC["en"])}">', f'<meta name="twitter:description" content="{e(SHARE_DESC["ko"])}">'),
                 ('<meta name="author" content="Yohan Ahn (안요환)">', '<meta name="author" content="안요환 (Yohan Ahn)">')):
        assert h.count(a) == 1, a
        h = h.replace(a, b)
    return h
def _switch_values(head, alternate):
    """Keep the right static tags for crawlers and include the alternate values for in-page switching."""
    fields = re.compile(r'<(meta (?:name|property)="[^"]+" content|link rel="canonical" href)="([^"]*)">')
    other = dict(fields.findall(alternate))
    def mirror(m):
        value = other[m.group(1)]
        if value == m.group(2):
            return m.group(0)
        return m.group(0)[:-1] + f' data-other-lang="{value}">'
    return fields.sub(mirror, head)

assert page_raw.count(HEAD_META) == 1
KO_META = _ko_head(HEAD_META)
page = ABS(page_raw.replace(HEAD_META, _switch_values(HEAD_META, KO_META), 1))
OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'index.html').write_text(page)
ko_page = page_raw.replace('<html lang="en">', '<html lang="ko">', 1).replace(HEAD_META, _switch_values(KO_META, HEAD_META), 1)
_vk, _ve = f'<div class="view" id="view-ko" lang="ko" data-title="{e(DOC_TITLE["ko"])}" hidden>', f'<div class="view" id="view-en" lang="en" data-title="{e(DOC_TITLE["en"])}">'
assert ko_page.count(_vk) == 1 and ko_page.count(_ve) == 1
ko_page = ko_page.replace(_vk, _vk.replace(' hidden>', '>')).replace(_ve, _ve.replace('>', ' hidden>'))   # (Korean shown from the first paint)
# (the Korean name is the largest text of the Korean first screen and is set in Pretendard, which comes in many small files
# picked by letter: the ones holding the name's letters are asked for at once, not after the list of files has been read)
def _pretendard_files(text):
    base = REPO / 'fonts' / 'pretendard'
    out = []
    for blk in re.findall(r'@font-face\s*{(.*?)}', (base / 'pretendardvariable-dynamic-subset.css').read_text(), re.S):
        url = re.search(r'url\(([^)]+)\)', blk).group(1).strip('\'"')
        for part in re.search(r'unicode-range:\s*([^;]+)', blk).group(1).split(','):
            lo, _, hi = part.strip()[2:].partition('-')
            if any(int(lo, 16) <= ord(c) <= int(hi or lo, 16) for c in text):
                f = '/fonts/pretendard/' + url.lstrip('./')
                if f not in out: out.append(f)
    return out
_KO_NAME = re.sub(r'<[^>]+>', '', re.search(r'<div class="view" id="view-ko".*?<h1 class="name"[^>]*>(.*?)</h1>', page_raw, re.S).group(1))
assert 0 < len(_KO_NAME) < 12, _KO_NAME
# (12.18) the page's Hangul is now one file of its own (home_fonts.py): that file is asked for with the page
_KO_PRELOAD = f'<link rel="preload" href="/fonts/home/{_FONT_FILES["text-ko"]}" as="font" type="font/woff2" crossorigin>\n'
assert ko_page.count(HOME_PRELOAD) == 1
ko_page = ko_page.replace(HOME_PRELOAD, HOME_PRELOAD + _KO_PRELOAD, 1)
ko_page = ABS(ko_page)
(OUT / 'ko').mkdir(exist_ok=True)
(OUT / 'ko' / 'index.html').write_text(ko_page)
print(f'homepage: {OUT}/index.html ({len(page.encode())} bytes), {OUT}/ko/index.html ({len(ko_page.encode())} bytes)')
sys.exit(0)   # (what follows is the older build of the other pages; it is not run: see the top of this file)


# a mistyped or outdated address gets the site's own page (GitHub Pages serves 404.html with status 404)
NOT_FOUND = f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>페이지를 찾을 수 없습니다 | 안요환</title>
<meta name="robots" content="noindex">
<meta name="color-scheme" content="light dark">
<link rel="icon" type="image/png" sizes="32x32" href="/{icon_url('favicon-32.png')}">
<link rel="icon" type="image/png" sizes="16x16" href="/{icon_url('favicon-16.png')}">
<link rel="apple-touch-icon" sizes="180x180" href="/{icon_url('apple-touch-icon.png')}">
<link rel="stylesheet" href="/fonts/pretendard/pretendardvariable-dynamic-subset.css">
<style>
  :root {{ --bg: #F2F4F7; --card: #FFFFFF; --ink: #141C29; --muted: #586374; --rule: #E2E6EC; --btn: #0A1426; --on-btn: #F7F9FC; }}
  @media (prefers-color-scheme: dark) {{ :root {{ --bg: #080B11; --card: #0F1520; --ink: #EEF2F7; --muted: #9AA6B6; --rule: #1E2633; --btn: #F2D7A6; --on-btn: #0A1426; }} }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px 16px; background: var(--bg); color: var(--ink);
         font-family: "Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif; }}
  main {{ width: 100%; max-width: 420px; text-align: center; background: var(--card); border: 1px solid var(--rule); border-radius: 20px; padding: 36px 24px 30px; }}
  img {{ width: 88px; height: 88px; border-radius: 22px; }}
  h1 {{ margin: 18px 0 6px; font-size: 1.25rem; letter-spacing: -0.02em; }}
  p {{ margin: 0; color: var(--muted); line-height: 1.6; }}
  .en {{ margin-top: 2px; font-size: .875rem; }}
  a {{ display: inline-block; margin-top: 22px; padding: 11px 20px; border-radius: 999px; background: var(--btn); color: var(--on-btn); font-weight: 600; text-decoration: none; }}
  a:focus-visible {{ outline: 2px solid var(--ink); outline-offset: 3px; }}
</style>
</head>
<body>
<main>
  <img src="/{icon_url('icon-192.png')}" alt="" width="88" height="88">
  <h1>페이지를 찾을 수 없습니다</h1>
  <p>주소가 바뀌었거나 없는 페이지입니다.</p>
  <p class="en" lang="en">This page could not be found.</p>
  <a href="/">안요환 홈페이지로 · Home</a>
</main>
</body>
</html>
"""
Path('/home/user/dksdyghks.github.io/404.html').write_text(NOT_FOUND)

# the apps behind the doors (송공: psat/, 연구실 책장: shelf/) — each folder stands alone
import hashlib, shutil
try:  # 송공's passage face, cut to the letters 송공 shows: rebuilt only when those letters change
    import serif_subset
    if serif_subset.build():
        print('rebuilt fonts/noto-serif-kr')
except ImportError as err:
    print('WARNING: fonts/noto-serif-kr was not checked against new letters (pip install fonttools brotli):', err)
fsrc, fdst = Path('/home/user/yohan-ahn/fonts'), Path('/home/user/dksdyghks.github.io/fonts')
if fsrc.exists():  # self-hosted web fonts shared by the homepage and both apps
    if fdst.exists():
        shutil.rmtree(fdst)
    shutil.copytree(fsrc, fdst)
ldst = Path('/home/user/dksdyghks.github.io/logos')  # institution logos for the row at the end of the page
if ldst.exists():
    shutil.rmtree(ldst)
shutil.copytree(Path('/home/user/yohan-ahn/logos'), ldst)
# 연구실 책장's first screens follow this page: the provisions examined in the research (PROVISIONS) and the cases a work
# names in its title are written into the app's folder as research.json, so the app and the page never differ
def shelf_research():
    import json
    works = [(w[1].rstrip(':').strip(), ' '.join(x for x in w[1:3] if x)) for w in PAPERS] + [(t['ko'], t['ko']) for t in THESES]
    cases = []
    for title, text in works:
        for m in re.finditer(r'(대법원|헌법재판소)\s*((?:19|20)\d{2}\.\s*\d{1,2}\.\s*\d{1,2}\.)\s*(?:선고|자)?\s*((?:19|20)?\d{2}[가-힣]{1,3}\d{1,7})', text):
            cases.append(dict(court=m.group(1), date=m.group(2), no=m.group(3), work=title))
    data = dict(
        provisions=[dict(group=g, items=[dict(law=x[0], arts=[a.strip() for a in x[2].split('·')], topic=x[4],
                                              works=[k.rstrip(':').strip() for k in x[6]]) for x in items])
                    for g, _, items in PROVISIONS],
        cases=cases,
        # the owner's own papers, so a copy put on the shelf is named and described from here when its first page cannot
        # be read (title and authors drawn as outlines) and the libraries do not have it yet
        own=[dict(title=kt.rstrip(':').strip(), sub=(ks or '').strip(), authors=(ka or '안요환').split('·'), journal=kj, issue=kv,
                  date=f'{d[0]}-{d[1]:02d}') for (d, kt, ks, et, kj, kv, ej, ev, pages, ka, ea, fund) in PAPERS],
    )
    out = json.dumps(data, ensure_ascii=False, indent=1) + '\n'
    p = Path('/home/user/yohan-ahn/shelf/research.json')
    if not (p.parent / 'prec').exists():
        print('WARNING: shelf/prec/ (the index of the courts\' judgments) is missing: run shelf/_tools/prec_index.py')
    if p.parent.exists() and (not p.exists() or p.read_text() != out):
        p.write_text(out)


shelf_research()


def stamp_imports(js, ver):
    """연구실 책장's modules import one another as './name.js': each such import gets ?v=<ver>, as app.js does in index.html,
    so a page of one version only ever runs modules of that version (no older copy from a cache mixed in)"""
    return re.sub(r"""(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])\./([A-Za-z0-9_-]+\.js)\2""",
                  lambda m: f"{m.group(1)}{m.group(2)}./{m.group(3)}?v={ver}{m.group(2)}", js)


# (연구실 1502호 is published at 0128.kr/1502/ — its sources stay in shelf/; the old address shelf/ only sends one on, below)
for app, out in (('psat', 'psat'), ('shelf', '1502')):
    src = Path('/home/user/yohan-ahn') / app
    if not src.exists():
        continue
    dst = Path('/home/user/dksdyghks.github.io') / out
    if dst.exists():
        shutil.rmtree(dst)
    dst.mkdir(parents=True)
    files = sorted(p for p in src.iterdir() if p.is_file() and p.suffix in ('.js', '.css', '.html', '.svg', '.png', '.json', '.webmanifest', '.hwpx', '.txt'))
    shared = [Path('/home/user/yohan-ahn/fonts/noto-serif-kr/noto-serif-kr.css')]  # the serif face both apps use is part of each
    ver = hashlib.sha256(b''.join(p.read_bytes() for p in files + [f for f in shared if f.exists()])).hexdigest()[:10]
    import re as _re
    for p in files:
        if p.suffix == '.html':
            (dst / p.name).write_text(p.read_text().replace('__V__', ver))
        elif p.suffix == '.js' and app == 'shelf':
            (dst / p.name).write_text(stamp_imports(p.read_text(), ver))
        else:
            shutil.copy2(p, dst / p.name)
    for sub in (p for p in src.iterdir() if p.is_dir() and not p.name.startswith(('_', '.'))):  # fixed-version third-party code, if any
        shutil.copytree(sub, dst / sub.name)
    print('copied', app, len(files), 'files, version', ver)
import make_rooms; make_rooms.build()   # 연구실 608호 (0128.kr/0608/), made from shelf/ like 1502/

# 로그 (0128.kr/log/): its page, styles and script, each asked for with ?v=<version> so a new one is never mixed with an old
_lsrc, _ldst = Path('/home/user/yohan-ahn/log'), Path('/home/user/dksdyghks.github.io/log')
if _lsrc.exists():
    if _ldst.exists():
        shutil.rmtree(_ldst)
    _ldst.mkdir(parents=True)
    _lfiles = sorted(q for q in _lsrc.iterdir() if q.is_file())
    _lver = hashlib.sha256(b''.join(q.read_bytes() for q in _lfiles)).hexdigest()[:10]
    for q in _lfiles:
        if q.suffix == '.html':
            (_ldst / q.name).write_text(q.read_text().replace('__V__', _lver))
        elif q.suffix in ('.js', '.css'):   # (shrunk, 12.12: see mini_log; the version is the sources')
            (_ldst / q.name).write_text(mini_log(q.name, q.read_text()))
        else:
            shutil.copy2(q, _ldst / q.name)
    print('copied log', len(_lfiles), 'files, version', _lver)
# 연구실 1502호 moved from 0128.kr/shelf/ to 0128.kr/1502/ (2026-12). The old address keeps a page that goes on to the new one
# (with whatever followed it: ?…#…) and a service worker that, on a device where the app was opened before, unregisters the
# old one and takes its open windows to the new address. Its saved copies are left: the new worker (same names) tidies them.
odst = Path('/home/user/dksdyghks.github.io/shelf')
if odst.exists():
    shutil.rmtree(odst)
odst.mkdir(parents=True)
(odst / 'index.html').write_text("""<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>연구실 1502호</title><meta name="robots" content="noindex"><link rel="canonical" href="https://0128.kr/1502/">
<script>location.replace('/1502/' + location.search + location.hash);</script>
<noscript><meta http-equiv="refresh" content="0; url=/1502/"></noscript>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0A1426;color:#C7D0DD;font:15px/1.6 system-ui,sans-serif}a{color:#F2D7A6}</style>
</head><body><p>연구실 1502호는 <a href="/1502/">0128.kr/1502</a>로 옮겼습니다.</p></body></html>
""")
(odst / 'sw.js').write_text("""/* 연구실 1502호 moved to /1502/. This worker unregisters the old one and takes its windows to the new address. */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) {
      const u = new URL(c.url);
      c.navigate('/1502/' + (u.pathname.startsWith('/shelf/') ? u.pathname.slice(7) : '').replace(/^index[.]html$/, '') + u.search + u.hash).catch(() => {});
    }
  })());
});
""")
# YO아이 was closed (2026-11). Its old address keeps only a service worker that, on the next visit of a phone or computer
# where YO아이 was installed, deletes YO아이's saved copies and unregisters itself, so the closed app no longer opens from cache.
# (Records a visitor kept in their own browser storage are left as they are; nothing is read or sent.)
ydst = Path('/home/user/dksdyghks.github.io/yoai')
if ydst.exists():
    shutil.rmtree(ydst)
ydst.mkdir(parents=True)
(ydst / 'sw.js').write_text("""/* YO아이 has been closed. This worker removes YO아이's saved copies and unregisters itself. */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('yoai-')) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate('/');
  })());
});
""")
print('built', len(artifact), len(page))

# keep the sources beside the site, in _src/ (Jekyll does not publish folders starting with _), so a fresh workspace can
# rebuild from the repository alone; PINs are never in these files (the doors hold only salted digests)
sdst = Path('/home/user/dksdyghks.github.io/_src/site')
sdst.mkdir(parents=True, exist_ok=True)
for name in ('build.py', 'taegukgi.py', 'topicmap.py', 'serif_subset.py', 'home_fonts.py', 'style.css', 'script.js',
             'doors.css', 'doors.js', 'photo.json', 'photo-src.jpg', 'make_photo.py', 'make_hero.py', 'hero.json', 'hero-src.jpg', 'hero-src-wide.jpg', 'catwalk.svg', 'catpeek.svg'):
    shutil.copy2(Path('/home/user/yohan-ahn') / name, sdst / name)
if (sdst / 'logos').exists():
    shutil.rmtree(sdst / 'logos')
shutil.copytree(Path('/home/user/yohan-ahn/logos'), sdst / 'logos')
if (sdst / 'yoai').exists():  # YO아이 was closed: its sources are no longer kept
    shutil.rmtree(sdst / 'yoai')
for app in ('psat', 'shelf', 'shelf-server', 'shelf-icon', 'log'):
    if (sdst / app).exists():
        shutil.rmtree(sdst / app)
    # 연구실 책장's third-party code (vendor/: pdf.js, pdf-lib) and its index of the courts' judgments (prec/, made by
    # shelf/_tools/prec_index.py) are published with the app; they are not kept twice here
    shutil.copytree(Path('/home/user/yohan-ahn') / app, sdst / app, ignore=shutil.ignore_patterns('__pycache__', 'vendor', 'node_modules', 'prec', 'precq', 'kci', 'kciq', 'lawhist'))
print('sources kept in _src/site')
