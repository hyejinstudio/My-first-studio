# 사이트 파일 초안 — 검색 등록 준비

작성: 홍보실 (2026-12-26) · 상태: **초안** — 반영은 사이트 담당(CEO) 채팅창. 게임 파일(`games/*`) 부분은 CEO가 개발진과 나눠 정한다.

반영 순서 제안: ① robots.txt·sitemap.xml + 배포 워크플로 → ② 숨김 표시 고치기 → ③ 게임별 설명·미리보기 → (혜진님이 구글·네이버 확인 코드를 받으면) ④ 확인용 meta 한 줄씩 추가.

## 0. 점검 결과 (2026-12-26, main `e76e896` 기준)

| 항목 | 지금 | 할 일 |
|---|---|---|
| 홈 title·description·OG·트위터 카드 | 있음 (`preview/swio-b/og.png` 1200×630) | 문구만 다듬기(아래 3장, 선택) |
| robots.txt | **없음** | 1장 추가 |
| sitemap.xml | **없음** | 2장 추가 |
| canonical | **없음** (홈·게임 모두) | 3장 |
| 게임 페이지 description·OG | **없음** (title만) | 3장 |
| `games/hungry-bear/` | 출시됐는데 `<meta name="robots" content="noindex, nofollow">` 남아 있음 → 검색에 안 나옴 | 그 줄 삭제 |
| `lab/games/tiny-company/` | 실험실인데 noindex **없음** | noindex 추가 |
| `preview/` (디자인 시안 16개 폴더) | 배포됨, 숨김 없음 | robots로 막기(1장) |
| 배포 워크플로 `.github/workflows/pages.yml` | 지정한 파일·폴더만 `_site/`로 복사 | **robots.txt·sitemap.xml 복사 줄 추가 필요** — 안 하면 파일을 만들어도 사이트에 안 올라감 |

## 1. robots.txt (저장소 루트에 새 파일)

```
User-agent: *
Disallow: /admin/
Disallow: /lab/
Disallow: /preview/
Allow: /preview/swio-b/

Sitemap: https://swioarcade.com/sitemap.xml
```

- `Allow: /preview/swio-b/` — 홈 아이콘·링크 미리보기 그림(`og.png`)이 이 폴더에 있어서 열어 둔다(구글·네이버 모두 Allow를 지원).
- robots.txt는 "들어오지 마" 안내일 뿐 잠금이 아니다. 관리자·실험실 페이지의 noindex 표시도 그대로 둔다.

## 2. sitemap.xml (저장소 루트에 새 파일)

새 게임을 출시할 때마다 `<url>` 한 덩어리 추가, 홈 `lastmod` 갱신(출시 절차에 한 줄 추가 제안). 연말 트리는 이벤트가 끝나도 페이지가 남으면 그대로 둔다.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://swioarcade.com/</loc><lastmod>2026-12-26</lastmod></url>
  <url><loc>https://swioarcade.com/games/xmas-tree/</loc><lastmod>2026-12-26</lastmod></url>
  <url><loc>https://swioarcade.com/games/swio-maze/</loc><lastmod>2026-12-24</lastmod></url>
  <url><loc>https://swioarcade.com/games/pair-flip/</loc><lastmod>2026-12-24</lastmod></url>
  <url><loc>https://swioarcade.com/games/hungry-bear/</loc><lastmod>2026-12-24</lastmod></url>
  <url><loc>https://swioarcade.com/games/parrot-beat/</loc><lastmod>2026-12-24</lastmod></url>
  <url><loc>https://swioarcade.com/games/poop-rain/</loc><lastmod>2026-12-24</lastmod></url>
  <url><loc>https://swioarcade.com/games/bungeo-snowfight/</loc><lastmod>2026-12-24</lastmod></url>
  <url><loc>https://swioarcade.com/games/mole-pop/</loc><lastmod>2026-12-24</lastmod></url>
  <url><loc>https://swioarcade.com/games/bunny-ten/</loc><lastmod>2026-12-24</lastmod></url>
  <url><loc>https://swioarcade.com/games/snake-garden/</loc><lastmod>2026-12-24</lastmod></url>
  <url><loc>https://swioarcade.com/games/block-stack/</loc><lastmod>2026-12-24</lastmod></url>
</urlset>
```

## 3. 페이지별 검색 문구·링크 미리보기

원칙: 사실만(과장 X), 설명 80자 안팎, 「무료·설치 없음」을 넣어 검색하는 사람이 바로 알게. 미리보기 그림은 게임별 그림이 생기기 전까지 홈과 같은 `og.png`를 쓴다(게임별 그림은 디자인실에 따로 부탁 예정).

### 3-1. 홈 (`index.html`) — 지금 것에서 바꿀 부분만

- `<title>`: `쉬엄쉬엄 오락실 — 무료 미니게임 모음`
- description: `한 판 1~6분, 짧고 굵은 오리지널 미니게임 오락실. 설치·회원가입 없이 폰·아이패드·PC에서 바로 무료로 즐겨요.`
- og:title / twitter:title은 지금처럼 `쉬엄쉬엄 오락실` 유지, og:description은 위 description과 같게.
- 추가: `<link rel="canonical" href="https://swioarcade.com/">`

### 3-2. 게임 페이지 (`games/<slug>/index.html` `<head>`에 추가)

공통 틀 (`{…}` 자리만 바꿈):

```html
<meta name="description" content="{설명}">
<link rel="canonical" href="https://swioarcade.com/games/{slug}/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="쉬엄쉬엄 오락실">
<meta property="og:title" content="{게임 이름} — 쉬엄쉬엄 오락실">
<meta property="og:description" content="{짧은 설명}">
<meta property="og:url" content="https://swioarcade.com/games/{slug}/">
<meta property="og:image" content="https://swioarcade.com/preview/swio-b/og.png">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
```

`<title>`은 `{게임 이름} — 쉬엄쉬엄 오락실`로 바꾸기 제안(검색 결과에 사이트 이름이 같이 보이게).

| slug | 게임 이름 | 설명 (description) | 짧은 설명 (og:description, 홈 카드 문구) |
|---|---|---|---|
| `xmas-tree` | 쉬오의 연말 트리 | 쉬오의 트리에 장식을 걸고 소원 양말을 달아 보세요. 다른 사람들이 건 소원도 구경할 수 있는 연말 이벤트예요. (2027년 1월 7일까지) | 장식 걸고 소원 양말 걸기 |
| `swio-maze` | 쉬오 미로 | 구름 친구들을 피해 반짝 별을 모두 모으는 끝없는 미로 게임. 무료, 설치 없이 바로 플레이! | 구름 피해 별 모으는 끝없는 미로 |
| `pair-flip` | 짝꿍 카드 | 6초 동안 카드를 외우고 같은 그림 두 장을 찾아 판을 비우는 기억력 게임. 한 판 1~2분, 무료 웹게임. | 외우고, 같은 그림 두 장 찾기 |
| `hungry-bear` | 폭식 불곰을 찾아라 | 불곰 세 마리 중 연어를 제일 많이 먹은 곰은 누구? 눈으로 세어 맞히는 관찰력 게임. 무료, 설치 없음. | 누가 제일 많이 먹었을까? |
| `parrot-beat` | 박자 앵무새 | 선생님 새의 북소리를 듣고 내 앵무새가 똑같이 따라 치는 리듬 게임. 소리를 켜고 톡톡! | 듣고 똑같이 톡톡! |
| `poop-rain` | 똥비 피하기 | 쏟아지는 똥비를 요리조리 피하고 별사탕을 주워 점수를 올리는 피하기 게임. 한 판 짧고 굵게! | 똥은 피하고 별사탕은 줍기! |
| `bungeo-snowfight` | 붕어빵 눈싸움 | 붕어빵을 새총처럼 당겨 던져 눈밭을 내 색으로 칠하는 60초 땅따먹기 게임. | 붕어빵 던져 눈밭 땅따먹기 |
| `mole-pop` | 두더지 뿅뿅 | 40초 동안 쏙 올라오는 두더지를 톡! 황금 두더지는 크게, 폭탄은 피하는 반응속도 게임. | 쏙 올라오는 두더지를 톡! |
| `bunny-ten` | 개구리 텐 | 숫자를 품은 개구리들을 네모로 묶어 합이 10이 되면 퐁당! 머리 식히기 좋은 숫자 퍼즐. | 합이 10이 되게 묶는 숫자 퍼즐 |
| `snake-garden` | 뱀 정원 | 정원을 기어 다니며 열매를 먹고 몸이 길어지는 뱀 게임. 무료, 설치 없이 바로! | 열매 먹고 길어지는 뱀 |
| `block-stack` | 블록 스택 | 떨어지는 블록을 쌓아 가로줄을 가득 채워 지우는 퍼즐 게임. 무료 웹게임. | 블록 쌓아 줄 지우는 퍼즐 |

- 설명은 `docs/games/<slug>/design.md`의 한 줄 소개와 홈 카드 문구를 바탕으로 썼다. 게임 내용과 다르면 개발진이 고쳐 주면 된다.
- 연말 트리 설명의 날짜는 이벤트가 끝나면 지우거나 바꾼다.

## 4. 검색 사이트 확인용 한 줄 (나중에)

혜진님이 구글 서치 콘솔·네이버 서치어드바이저에서 받은 줄을 그대로 홈 `index.html` `<head>`에 넣는다. (값은 혜진님이 채팅으로 전달)

```html
<meta name="google-site-verification" content="(혜진님이 받은 값)">
<meta name="naver-site-verification" content="(혜진님이 받은 값)">
```

## 5. 참고 (선택)

- 예전 주소 안내판 저장소 `hyejinstudio/hyejinstudio.github.io`의 페이지는 swioarcade.com으로 보내기만 하므로, 그쪽에 `<link rel="canonical" href="https://swioarcade.com/...">`가 있으면 검색이 새 주소로 합쳐진다. 급하지 않음.
