# 쉬오의 연말 트리 (xmas-tree) — 기획 요약

규칙·흐름·수치의 원본은 승인된 기획안 `docs/proposals/xmas-tree.md`. 이 문서는 그 뒤 바뀐 결정만 적는다.

## 변경·결정 (2026-12-24)
| 항목 | 결정 | 근거 |
|---|---|---|
| 주인공 | 밥알이 → **쉬오**, 가제 「쉬오의 연말 트리」 | 혜진님 「쉬오로 바꿔줘」 |
| 모두의 트리 | **익명**: 공개 목록에 닉네임 없음(서버 list_wishes가 nick을 돌려주지 않음, SQL v13) | 혜진님 「모두가 보이는 트리에는 소원을 익명으로 적게해줘. 닉네임도 밝히지 않게」 |
| 관리자 확인 | hang_wish의 p_nick에 기기의 사이트 닉네임(localStorage `studio-nickname`, 없으면 빈칸)을 자동으로 보냄 → 관리자 페이지에서만 보임. device_id도 관리용으로 저장 | 혜진님 「나한테는 누가 뭘 적었는지 기록되나」 |
| 공개 안내 | "모두의 트리에는 이름 없이 소원만 보여요. 운영자는 관리를 위해 닉네임을 볼 수 있어요. 연락처는 쓰지 마세요." | 투명성 |
| 서버 | hang_wish / list_wishes / report_wish (docs/site/leaderboard-v12-wishes.sql, v13-wishes-anon.sql). 서울 1/8 0시 닫힘 | 사이트(CEO) 채팅 |
| 그림 | 디자인실이 `preview/xmas-tree-art/art.js`(SwioTreeArt)로 제공, 게임에는 복사해서 넣음(preview 경로에 의존하지 않음) | 혜진님 「트리 디자인해야지」 |
| 양말 슬롯 | 폰 21개 / 넓은 화면 30개, 전구 24개, 꼬리표 최대 3줄 | art-ui.md |
| 순위표 | 없음. leaderboard.js 불러오지 않음 | 기획안 |
