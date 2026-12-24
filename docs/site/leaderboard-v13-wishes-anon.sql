-- v13: 모두의 트리 익명화 (Supabase SQL Editor에 통째로 붙여넣고 Run). v12(leaderboard-v12-wishes.sql) 위에 Run.
-- 혜진님 요청(2026-12-24, 개발진 채팅): 「모두가 보이는 트리에는 소원을 익명으로 적게해줘. 닉네임도 밝히지 않게.」
-- 1) list_wishes(공개 목록)에서 닉네임을 뺀다 → items: {id, at, wish, sock}. 닉네임은 admin_wishes(관리자)에서만 보인다.
-- 2) hang_wish: 닉네임은 공개되지 않으므로 거절하지 않고 정리 후 10자로 자른다(bad_nick 없음). 소원 검사는 그대로.
-- 여러 번 Run해도 안전. 걸린 소원·신고는 그대로 남는다. 함수 이름·인자·권한은 v12와 같다.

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
  if char_length(v_wish) > 40 then return jsonb_build_object('status', 'bad_wish', 'reason', 'long'); end if;
  v_nick := left(v_nick, 10);   -- 닉네임은 관리자만 봄: 거절하지 않고 10자로 자름
  v_why := public.wish_text_problem(v_wish);
  if v_why is not null then return jsonb_build_object('status', 'bad_wish', 'reason', v_why); end if;

  perform pg_advisory_xact_lock(hashtext('studio-wish'));

  select max(x.at) into v_last from public.wishes x where x.device_id = p_device;
  if v_last is not null and v_last > now() - interval '10 seconds' then
    return jsonb_build_object('status', 'too_fast',
      'seconds_left', greatest(1, ceil(extract(epoch from v_last + interval '10 seconds' - now())))::integer);
  end if;
  if (select count(*) from public.wishes x where x.device_id = p_device and x.at >= v_day0) >= 3 then
    return jsonb_build_object('status', 'limit');
  end if;
  if (select count(*) from public.wishes x where x.at > now() - interval '1 minute') >= 30
     or (select count(*) from public.wishes x where x.at >= v_day0) >= 1000 then
    return jsonb_build_object('status', 'busy');
  end if;

  insert into public.wishes (device_id, nickname, wish, sock)
  values (p_device, v_nick, v_wish, p_sock)
  returning id into v_id;
  return jsonb_build_object('status', 'ok', 'id', v_id);
end;
$$;

create or replace function public.list_wishes(p_mode text default 'new', p_limit integer default 30, p_before bigint default null)
returns jsonb
language sql volatile security definer set search_path = public, pg_temp as $$
  with lim as (select least(greatest(coalesce(p_limit, 30), 1), 60) n),
  pick as (
    select x.* from public.wishes x
     where not x.hidden and coalesce(p_mode, 'new') <> 'mix'
       and (p_before is null or x.id < p_before)
     order by x.id desc limit (select n from lim)
  ),
  recent as (
    select x.* from public.wishes x where not x.hidden and p_mode = 'mix'
     order by x.id desc limit 500
  ),
  mixed as (select r.* from recent r order by random() limit (select n from lim)),
  allx as (select * from pick union all select * from mixed)
  select jsonb_build_object(
    'status', 'ok',
    'open', now() < public.wish_open_until(),
    'total', (select count(*) from public.wishes x where not x.hidden),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'at', a.at, 'wish', a.wish, 'sock', a.sock)
                                        order by case when p_mode = 'mix' then null else a.id end desc nulls last)
                         from allx a), '[]'::jsonb));
$$;
