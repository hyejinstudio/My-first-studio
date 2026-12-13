-- 쉬오 미로(swio-maze) 순위 추가: score_cap 재정의 (Supabase SQL Editor에 통째로 붙여넣고 한 번 Run)
-- v1 ~ v10 위에 Run. 여러 번 Run해도 안전(함수만 바꾸고 기록은 건드리지 않음).
-- score_cap은 v10(pair-flip 59500)에서 마지막으로 정의됐다. 여기서 swio-maze를 넣으면 순위 제출과 방문·플레이 통계(log_event)가 함께 열린다.
-- 점수 = 별 10 + 해님 사탕 50 + 흩뜨린 구름 200 + 라운드 클리어(400+100n, 최대 1600) + 쉬는 시간 보너스. 끝없는 모드라 상한은 '터무니없는 값'만 막는다.
-- 상한 150000: 고수 봇(반응 0초) 600판 최고 32,920점(라운드 9 도달, 중앙값 18,654)의 약 4.5배.
--   라운드 하나의 이론 최대 ≈ 7,000점(별 122×10 + 사탕 100 + 구름 7마리×2번 퐁 2,800 + 클리어 1,600 + 보너스 약 1,350) → 150000 ≈ 완벽한 라운드 21개 / 보통 고수 라운드(약 3,600점) 40개 이상.
-- 다른 값은 v10 그대로.
create or replace function public.score_cap(p_game text)
returns integer language sql immutable set search_path = public as $$
  select case p_game
    when 'poop-rain'     then 50000
    when 'mole-pop'      then 10000
    when 'bunny-ten'     then 1370
    when 'snake-garden'  then 4000
    when 'block-stack'   then 5000000
    when 'parrot-beat'   then 60000
    when 'bungeo-easy'   then 1000
    when 'bungeo-normal' then 1000
    when 'bungeo-hard'   then 1000
    when 'fake-evidence' then 2000
    when 'tiny-company'  then 50000
    when 'hungry-bear'   then 200
    when 'pair-flip'     then 59500
    when 'swio-maze'     then 150000
    else null end;
$$;
revoke all on function public.score_cap(text) from public, anon, authenticated;
