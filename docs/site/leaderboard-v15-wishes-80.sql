-- v15: 모두의 트리 — 소원 최대 글자 40 → 80 (Supabase SQL Editor에 통째로 붙여넣고 Run). v14 위에 Run.
-- 혜진님 요청(2026-12-24, 개발진 채팅): 「소원글자수제한 좀 늘려줘」
-- 바뀌는 것: wishes 표의 글자 수 제약(1~80)과 hang_wish의 길이 검사. 나머지(걸러내기·10초·전체 상한)는 v14와 같다.
-- 여러 번 Run해도 안전. 걸린 소원·신고는 그대로 남는다.

alter table public.wishes drop constraint if exists wishes_wish_ok;
alter table public.wishes add constraint wishes_wish_ok check (char_length(wish) between 1 and 80);

create or replace function public.hang_wish(p_device uuid, p_wish text, p_nick text default '', p_sock integer default 0)
returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_wish text;
  v_nick text;
  v_why  text;
  v_day0 timestamptz := (date_trunc('day', now() at time zone 'Asia/Seoul')) at time zone 'Asia/Seoul';
  v_last timestamptz;
  v_id   bigint;
begin
  if p_device is null or p_sock is null or p_sock < 0 or p_sock > 2 then
    return jsonb_build_object('status', 'bad');
  end if;
  if now() >= public.wish_open_until() then
    return jsonb_build_object('status', 'closed');
  end if;
  if char_length(coalesce(p_wish, '')) > 400 or char_length(coalesce(p_nick, '')) > 100 then
    return jsonb_build_object('status', 'bad_wish', 'reason', 'long');
  end if;
  v_wish := public.wish_clean(p_wish);
  v_nick := public.wish_clean(p_nick);
  if v_wish = '' then return jsonb_build_object('status', 'bad_wish', 'reason', 'empty'); end if;
  if char_length(v_wish) > 80 then return jsonb_build_object('status', 'bad_wish', 'reason', 'long'); end if;
  v_nick := left(v_nick, 10);   -- 닉네임은 관리자만 봄: 거절하지 않고 10자로 자름
  v_why := public.wish_text_problem(v_wish);
  if v_why is not null then return jsonb_build_object('status', 'bad_wish', 'reason', v_why); end if;

  perform pg_advisory_xact_lock(hashtext('studio-wish'));

  select max(x.at) into v_last from public.wishes x where x.device_id = p_device;
  if v_last is not null and v_last > now() - interval '10 seconds' then
    return jsonb_build_object('status', 'too_fast',
      'seconds_left', greatest(1, ceil(extract(epoch from v_last + interval '10 seconds' - now())))::integer);
  end if;
  if (select count(*) from public.wishes x where x.at > now() - interval '1 minute') >= 30
     or (select count(*) from public.wishes x where x.at >= v_day0) >= 3000 then
    return jsonb_build_object('status', 'busy');
  end if;

  insert into public.wishes (device_id, nickname, wish, sock)
  values (p_device, v_nick, v_wish, p_sock)
  returning id into v_id;
  return jsonb_build_object('status', 'ok', 'id', v_id);
end;
$$;
