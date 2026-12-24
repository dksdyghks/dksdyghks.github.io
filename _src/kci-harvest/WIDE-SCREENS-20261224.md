# 연구실 on a PC and a wide iPad — 24 December 2026

The owner uses a PC (1536 px, or half of it, 1020 px, beside 한글) with a mouse and keys, and an iPad (1180 / 820 px) by finger.

## What was awkward, and what it is now
- **Right click** (책장): the menu stood far to the left of the pointer. Its corner is now at the pointer, as in Windows; over it when there is no room below, moved left only as far as it must be. The menu key and Shift+F10 open it at the row the keys are on. One placing for every menu: `placeMenu`, `menuAt` in `app-ui.js`. A right press beside an open menu goes on to what is under it (`pressOn`; a finger only closes the menu). The folders of the left column have the same menu.
- **A paper from a list of 검색** (논문, 전체) covered and dimmed the list. From 1000 px up it opens beside the list (`app-beside.js`), 400–440 px wide: the list stays alive and undimmed, the chosen row is marked, the next paper fills the same place. Its original is the filled button, in a foot that does not scroll away; for a paper already on the shelf the foot has only 책장에서 열기, its other ways stay in the sheet. ×, Esc and 이전 close it.
- **Keys of a PC**: ↑ ↓ move along the answers and the paper follows once they rest (180 ms); Enter opens the original; Esc closes the paper, and in the search box leaves the box with the asked question put back (× clears it); `/` and Ctrl+K go to the search box of the screen, in a paper to its own search. Nothing is taken while typing or while 한글 is being composed. ↓ goes on after the paper chosen last, also when back from the reader and after 더 보기. In the search box of the 책장 Esc clears, then leaves.
- The round buttons of a phone are not on a PC. In the reader the page number (− 1 / 13쪽 +) still floats at the lower right, and beside a draft or a second paper the dark tools too: the reader's own plan.
- **In the reader**: Esc takes back the last thing first (the words chosen, then what stands beside); after a press in the side panel PageDown and Space read on; no tool moves when the first mark is made (되돌리기 and the colours come at the far left); 맨 위로 leaves the way back; the middle button closes a tab; the undo hint names Ctrl+Z on Windows; Enter in a draft's title goes to its first paragraph. pdf.js left a line-high canvas at the end of the page, which gave Windows a second scroll bar beside the paper: hidden.
- The left column folded to icons names them (`title`).

## How it holds together
- It is the same sheet as elsewhere (`sheet(html, true)`), put in `.main` beside `.content`, never inside the scroller: WebKit cuts off what stands outside one. Below 1000 px, over a paper and in windows it is the sheet over the page, unchanged.
- The papers read beside one list are one place in the history. Going on to another screen or question takes that place, so 이전 goes straight back to the list, at its line.
- The row pressed stays at the same height on the screen when the list becomes narrower or wider (`steady`).
- Below 1440 px the left column (counts, years, journals) steps aside while a paper is open; above it all three stand together.
- A row whose PDF address is a checked one used to open that PDF at once in a new tab, with the sheet; it still does so below 1000 px (iPad upright). From 1000 px up only the panel opens; the PDF is one press further, by the filled button or by the red mark at the row's end. Why: on a wide screen one goes through a list to choose, and each look would leave the 연구실 for another tab.
- Whether the panel stands beside the list is asked of the width (`beside()`), not of a class: made narrower, it is the sheet over the page, and the keys stay in it.
- Room for a scroll bar is kept in the list and the panel, so that a longer list or paper moves nothing on Windows.

## Left as they were
Judgments, statutes and a decision's own screen: planned as screens of their own; they still open as the sheet over the list.
- A paper opened upright and the iPad then turned lying stays a sheet until closed once.
- A paper with a long name on its original and two other ways to it has three rows of buttons in the foot (3 of 41 papers looked at).

## Joining with the work of the same day
- `s-float` (phones): its imports from `app-ui.js` stand on the same lines (keep both). In `app-paper-sheet.js` the own paper's button keeps `primary cs-own`, the `prepend` and its `lead()`; the press that marks a paper as gone to takes `.cs-orig a[href]` and `a.cs-lead`. Its `.cs-lead` shows on phones only, the foot here from 1000 px up.
- `s-ask`: in `app-list.js` its questions with `fileMenu(id, rect)` / `folderMenu(id, rect)` from here; in `app-ui.js` the list of places a second press is watched for takes both `.pp-row` and `.ask`; in `app-law-screens.js` its `frameHtml` with the title of the 검색 button from here.

- In `reader.js`: the 되돌리기 line stands near `s-float`'s lines of the same tools; keep its `title` from here. `x-aff`'s `lit()` goes round the `fileMenu` / `folderMenu` calls here by hand, the new one in the left column (`app-shell.js`) too.

Tests: `test-beside.mjs`, `test-sheet-return.mjs`, `test-move-menu.mjs`, `test-compare.mjs`.
Seen in Chromium with Windows' scroll bars and in WebKitGTK (1180, 820), not on a real iPad or Windows.
What remains for wide screens, ranked: the reader first (contents beside the page, nothing over the text).

## 배포 판단 (소유자 지시: 개선인지 판단하고 배포)

1. **어느 목표에 쓰이나**: 찾기 → 고르기. 논문을 하나 볼 때마다 목록을 덮고 어둡게 하던 것이, 목록 옆에 서게 된다.
2. **나빠지는 것**: 확인된 PDF 주소가 있는 줄을 누르면 전에는 PDF가 바로 새 탭에 열렸다. 1000px 이상에서는 논문이 먼저 옆에 서고, PDF는 줄 끝의 빨간 PDF나 옆 창의 채운 단추로 한 번에 연다. 폰과 세로 iPad는 전과 같다. 받는 코드는 app-beside.js 하나(약 6KB)가 늘었다.
3. **앞뒤 근거**: 논문 다섯 편을 훑을 때, 앞은 열기 5번 + 닫기 5번, 뒤는 누르기 5번(또는 ↓ 다섯 번). 책장의 오른쪽 누르기 메뉴는 포인터에서 멀리 떨어져 서던 것이 포인터 자리에 선다.
4. **결정**: 배포. 떠 있는 단추는 PC에 두지 않는다.

새 문구는 검색 단추의 도움말 '검색 (Ctrl+K)' 하나다(PC에서만).
