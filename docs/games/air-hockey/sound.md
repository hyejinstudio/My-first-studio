# 쉬오 바람하키 (air-hockey) — 사운드 명세

- 모든 소리는 Web Audio API 실시간 합성. 음원 파일 없음. 코드: `docs/games/air-hockey/sound-module.js`(게임 `index.html`에 독립 `<script>` 블록으로 그대로 붙인다, `const Sound = ...`).
- 톤: **짧고 굵게.** 플라스틱 말렛 '탁', 나무 테두리 '텅', 유리 바람막이 '팅', 마림바 음악 신호. A 장조 5음 음계(A B C# E F#).
- 쉬오(내 편)는 밝고 높게, 꼬마 먹구름(컴퓨터)은 같은 소리를 조금 낮고 둥글게 + 먹구름 '뿌~'(바람 노이즈).
- 버저·사이렌·긴 하강 글리산도 없음. 져도 무섭거나 슬프지 않게. 기존 게임 음악·효과음을 흉내 내지 않은 오리지널.

## 1. 신호 경로
```
sfxBus ───┐
windBus ──┼→ 로우패스 9kHz → master(음소거 0 / 0.6) → 리미터(−9dB, 12:1) → 출력
musicBus ─┘
```
모든 엔벨로프는 0.0001에서 지수 어택(1~6ms)·지수 감쇠라 클릭 잡음이 없다. 노이즈는 고정 시드 2초 버퍼.

## 2. 효과음 목록 (레시피 · 언제)

| 이름 | 언제 | 레시피 | 길이 | 피크 dBFS* |
|---|---|---|---|---|
| `hit {power, who}` | 말렛이 퍽을 칠 때 | BP 노이즈 '탁'(2.2→4.8kHz, power로 밝아짐) + sine 몸통 f×1.6→f, f = 380+520·power Hz(±3% 무작위). 크기 0.05+0.13·power. power>0.6이면 triangle f/2 굵기 추가. `who:'cpu'`는 f×0.8 | 0.07~0.11s | −29.8(0) ~ −16.6(1) |
| `wall {power}` | 퍽이 벽에 튕길 때 | LP 노이즈 0.9~1.8kHz 40ms + sine (170+110·power)→120Hz '텅' | 0.1s | −21.8 |
| `shield {power}` | 가운데 투명 곡선 바람막이에 튕길 때 | 유리 '팅': sine E6/F#6/A6(power로 고름) + 비정수 배음 ×2.76·×5.4 + 고역 노이즈 '쉭' 90ms | 0.25~0.45s | −20.0 |
| `serve` | 퍽이 판에 놓일 때(서브) | sine 520→380Hz '톡' + BP 노이즈 0.6→1.4kHz '후' | 0.25s | −28.3 |
| `countdown {n}` | 3·2·1 숫자마다 | 나무 '똑'(BP 노이즈 1.5kHz, n=1은 2kHz) + 마림바 A4(n=1은 E5) | 0.15s | −22.4 |
| `start` | 카운트다운 끝, 경기 시작 | 나무 '탁' 2.4kHz + 마림바 A5·E6 + 반짝 노이즈 | 0.35s | −20.4 |
| `goalFor` | 내가 골 넣음 | '쑥'(sine 300→140Hz + LP 노이즈) → 마림바 A5 C#6 E6 A6(70ms) → 유리 반짝. BGM 덕킹 | 0.9s | −19.8 |
| `goalAgainst` | 먹구름이 골 넣음 | '쑥' → 먹구름 '뿌~'(BP 노이즈 400→900Hz + triangle 260Hz) → 마림바 E5→B4 | 0.75s | −21.6 |
| `stageUp` | 다음 단계로 | 마림바 E5 F#5 A5(80ms) + 유리 C#7 | 0.8s | −22.2 |
| `win` | 경기 승리 | 마림바 E5 A5 C#6 E6 → A add9 화음(A3 E4 A4 B4 C#5) + triangle A2 + 유리 A6·E7 | 1.4s | −14.8 |
| `lose` | 경기 패배 | 먹구름 '뿌' → 마림바 C#6 B5 F#5 → F#m7 화음 + sine F#2 + 작은 '똑' | 1.3s | −16.9 |
| `uiTap` | 버튼 누름 | sine 1250Hz 50ms | 0.05s | −30.6 |

\* OfflineAudioContext 48kHz 렌더 값(power=1). 레벨 순서: 바람·BGM(배경) < uiTap·serve < hit(약)·countdown < wall·shield·start·goal·stageUp < hit(강)·lose·win.

**연타 제한(같은 이름 최소 간격 / 동시 최대)**: hit 45ms/3, wall 30ms/3, shield 50ms/2, countdown 250ms/1, serve 200ms/1, goalFor·goalAgainst 공동 400ms/1, win·lose 공동 800ms/1, uiTap 50ms/2. 퍽이 구석에 끼어 매 프레임 hit를 불러도 초당 약 22번까지만 난다.

## 3. 바람 판 배경 바람 — `Sound.wind(true|false)`
- 루프 노이즈 → 밴드패스 650Hz(Q 0.7), LFO 0.13Hz로 중심 ±250Hz 오르내림, 크기 LFO 0.21Hz ±25% 살랑임. 버스 0.022(RMS 약 −52 dBFS, 아주 작게).
- 켜면 0.5초 시간상수로 서서히 커지고, 끄면 0.12초로 줄어든 뒤 1초 뒤 노드 정리.
- 일시정지 중에는 0.

## 4. BGM (선택, 기본 꺼짐)
- 오리지널 4/4박 4마디 루프, 112 BPM, 8분음표 32칸(약 8.6초). 화성 A | F#m | D | E.
- 마림바 멜로디(작게 0.04) + triangle 베이스(1·4·7번째 8분음표) + 고역 셰이커 틱. RMS 약 −50 dBFS.
- 골·단계·승패 효과음 때 25%로 덕킹 후 복귀.
- 설정 키 `air-hockey-music`(`'1'`일 때만 켬). 게임 설정 화면에 BGM 토글을 둘 때만 쓰고, 토글이 없으면 소리 나지 않음.

## 5. API
```
Sound.unlock()                 사용자 제스처 핸들러 맨 앞에서(여러 번 안전)
Sound.play(name, opts?)        2장의 12종. 알 수 없는 이름·잘못된 값(NaN·문자열)은 무시/기본값
Sound.wind(bool)               배경 바람 켜기/끄기(unlock 전에 불러도 unlock 때 반영)
Sound.setPaused(bool)          일시정지: 바람·BGM 0, play() 무시
Sound.stopAll()                바람·BGM 끔
Sound.startMusic()/stopMusic() 경기 시작/끝 (BGM 설정이 켜졌을 때만 실제로 남)
Sound.setMusic(bool)/isMusicOn()
Sound.setMuted(bool)/toggleMuted()/isMuted()
```
- 저장(localStorage, 읽기·쓰기 모두 try/catch): `air-hockey-muted` `'1'` 음소거(기본 켬), `air-hockey-music` `'1'` BGM 켬(기본 꺼짐). 저장소가 막혀도 기본값으로 동작(확인함).

## 6. iPad Safari
- AudioContext는 **첫 사용자 제스처 안에서** `Sound.unlock()`이 만들고 `resume()` + 1샘플 무음 재생으로 출력 경로를 연다. **시작 버튼 click/pointerdown에서 반드시 호출.** 판 위 `pointerdown`·`keydown`에서도 불러 둔다.
- **무음 스위치/무음 모드에서는 소리가 나지 않을 수 있다(오류 아님).** 소리 없이도 플레이에 지장 없음.
- 탭 전환: 모듈이 `visibilitychange`에서 `suspend()`/`resume()`. 게임이 자동 일시정지한다면 `Sound.setPaused(true)`도 함께.
- AudioContext 미지원·실패 시 모든 메서드는 조용히 무시.

## 7. Developer 호출 지점

| 위치 | 호출 |
|---|---|
| 모든 입력 핸들러 맨 앞 | `Sound.unlock()` |
| 버튼(시작·다시·음소거 외) | `Sound.play('uiTap')` |
| 카운트다운 숫자 3·2·1 | `Sound.play('countdown', {n})` |
| 카운트다운 끝 | `Sound.play('start'); Sound.wind(true); Sound.startMusic();` |
| 퍽 놓임(서브, 골 뒤 재개) | `Sound.play('serve')` |
| 말렛-퍽 충돌 | `Sound.play('hit', {power: clamp(상대속도/최대속도,0,1), who: 'me'|'cpu'})` |
| 퍽-벽 충돌 | `Sound.play('wall', {power: clamp(속도/최대속도,0,1)})` |
| 퍽-바람막이 충돌 | `Sound.play('shield', {power: …})` |
| 내 골 / 먹힌 골 | `Sound.play('goalFor')` / `Sound.play('goalAgainst')` |
| 단계 올라감 | `Sound.play('stageUp')` |
| 경기 끝 | `Sound.wind(false); Sound.stopMusic(); Sound.play('win' 또는 'lose');` |
| 일시정지 / 계속 | `Sound.setPaused(true/false)` |
| 처음 화면으로 | `Sound.stopAll()` |
| 음소거 버튼 | `Sound.setMuted(!Sound.isMuted())` (아이콘 갱신) |

충돌 판정이 한 접촉에서 여러 프레임 연속으로 나면 게임 쪽에서 접촉 시작 프레임에만 부르는 것이 좋다(모듈 연타 제한이 있지만 보조 장치).

## 8. 검증 기록
- `node --check` 통과.
- Chromium OfflineAudioContext 렌더: 12종 + hit power 0/cpu, hit 60연타, 바람 6초, BGM 8.6초, 최악 겹침(바람+BGM+12종 동시) — NaN 0, 클리핑 0, 최악 피크 −6.0 dBFS. 바람 일시정지 1초 뒤 무음(−200 dB).
- 실시간 API(iPad gen 7 에뮬레이션, 탭 unlock): unlock 전 호출 무시, 잘못된 이름·값, 일시정지·음소거 중 play, wind 켜기/끄기 반복, BGM 켜기/끄기 — 페이지 오류 0, 저장 키 정상, 저장소 차단 환경도 오류 0.
- `node tests/smoke.js --lab air-hockey`: 게임 페이지가 아직 없어 미실행. Developer 연결 후 확인 필요.

**청취 확인 필요(미검증 — 헤드리스라 실제 소리를 듣지 못함)**
1. hit의 power 차이(약하게/세게)가 귀로 구분되는지, 연속 랠리에서 귀가 피곤하지 않은지.
2. shield '팅'이 유리 느낌인지, hit·wall과 확실히 구분되는지.
3. 배경 바람이 들릴 듯 말 듯한지(iPad 스피커에서 너무 작으면 `WIND_VOL` 0.022 → 0.035).
4. goalAgainst·lose가 무섭거나 슬프지 않은지, 먹구름 '뿌'가 귀여운지.
5. BGM(켰을 때) 8.6초 루프가 금방 질리지 않는지.
6. iPad Safari 실기기: 시작 버튼 뒤 소리, 무음 스위치, 탭 전환 복귀, 일시정지 중 무음.
