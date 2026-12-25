/* 연구실 1502호's settings, written by _src/sync-research.py from _src/rooms.json (change them there, not here).
   api: where its 책장 server lives (a Cloudflare Worker); room: its number; name: its name when not '연구실 <room>호';
   firstPin: its first visitor sets the PIN; kci: 1502호's own KCI view (its topics and filters);
   research: its first screens are made for its owner's research (내 논문, the provisions and topics);
   judgments: where the owner reads a judgment that is not published (its front page, and a judgment's address). */
window.SHELF_CONFIG = {"api": "https://bookshelf.yhahn0128.workers.dev", "room": "1502", "kci": true, "research": true, "judgments": {"name": "엘박스", "home": "https://lbox.kr/", "case": "https://lbox.kr/case/{court}/{no}"}};
