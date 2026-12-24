-- v12: 「밥알이의 연말 트리」 모두의 트리(공개 소원 양말) (Supabase SQL Editor에 통째로 붙여넣고 Run)
-- v1 ~ v11(swio-maze) 위에 Run. 여러 번 Run해도 안전(걸린 소원·신고·다른 표는 지워지지 않음).
-- 기획: docs/proposals/xmas-tree.md 「모두의 트리(공개) 규칙」 (2026-12-24 승인)
--
-- 모으는 것: 닉네임(최대 10자, 없으면 빈칸), 소원(최대 40자), 양말 무늬 번호(0~2), 날짜, 무작위 기기 번호.
--           기기 번호는 하루 개수 제한·신고 중복 방지용이며 밖으로 내보내지 않는다. IP·브라우저 정보는 저장하지 않는다.
-- 걸러내기: 길이, 금칙어(욕설·비하어, 띄어쓰기·기호를 빼고 비교), 숫자 6자리 이상(사이 공백·-·. 무시),
--           @, 링크(http, www, 도메인 모양) → 거절. 기기당 서울 하루 3개, 10초에 1개. 사이트 전체 1분 30개·하루 1000개.
-- 신고: 기기마다 소원 하나에 1번. 서로 다른 기기 3번이면 자동 숨김. 기기당 하루 신고 20번까지.
-- 관리자: admin_wishes(목록), admin_wish_hide(숨김/다시 보이기), admin_wish_delete(삭제) — 비밀번호 규칙은 admin_verify(v8).
-- 시즌: 서울 2027-01-08 0시부터 새 소원 걸기를 닫는다(보기·신고는 계속). 날짜는 wish_open_until()만 고치면 된다.

-- 1. 표 ---------------------------------------------------------------
create table if not exists public.wishes (
  id        bigserial   primary key,
  at        timestamptz not null default now(),
  device_id uuid        not null,
  nickname  text        not null default '',
  wish      text        not null,
  sock      smallint    not null default 0,
  hidden    boolean     not null default false,   -- 관리자 숨김 또는 신고 3회 자동 숨김
  reports   integer     not null default 0,
  constraint wishes_nick_ok check (char_length(nickname) <= 10),
  constraint wishes_wish_ok check (char_length(wish) between 1 and 40),
  constraint wishes_sock_ok check (sock between 0 and 2)
);
create index if not exists wishes_at_idx     on public.wishes (id desc) where not hidden;
create index if not exists wishes_device_idx on public.wishes (device_id, at desc);

create table if not exists public.wish_reports (
  wish_id   bigint      not null references public.wishes(id) on delete cascade,
  device_id uuid        not null,
  at        timestamptz not null default now(),
  primary key (wish_id, device_id)
);
create index if not exists wish_reports_device_idx on public.wish_reports (device_id, at desc);

alter table public.wishes       enable row level security;
alter table public.wish_reports enable row level security;
revoke all on public.wishes       from public, anon, authenticated;
revoke all on public.wish_reports from public, anon, authenticated;
revoke all on sequence public.wishes_id_seq from public, anon, authenticated;

-- 2. 내부 도우미 ---------------------------------------------------------
create or replace function public.wish_open_until()
returns timestamptz language sql immutable as $$
  select timestamptz '2027-01-08 00:00:00+09';
$$;

-- 글 정리: 줄바꿈·탭 → 공백, 제어문자·보이지 않는 문자 제거, 공백 여러 개 → 1개, 앞뒤 공백 제거
create or replace function public.wish_clean(p text)
returns text language sql immutable as $$
  select btrim(regexp_replace(
           regexp_replace(
             translate(coalesce(p, ''), E'\r\n\t', '   '),
             E'[\\x01-\\x1f\\x7f-\\x9f\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u2069\\ufeff]', '', 'g'),
           E'\\s+', ' ', 'g'));
$$;

-- 걸러내기: 통과하면 null, 아니면 이유('contact' 연락처·링크 | 'word' 금칙어)
create or replace function public.wish_text_problem(p text)
returns text language plpgsql immutable as $$
declare
  t text := lower(coalesce(p, ''));
  d text;       -- 숫자 검사용: 전각 숫자를 반각으로, 공백·-·.·_·/·괄호 제거
  w text;       -- 금칙어 검사용: 한글·영문만 남김
begin
  -- @, 링크, 도메인 모양
  if t ~ '[@＠]' then return 'contact'; end if;
  t := regexp_replace(t, '\s', '', 'g');   -- 띄어 쓴 w w w · naver . com 도 잡기
  if t ~ '(https?|www|://|\.com|\.net|\.org|\.kr|\.io|\.me|\.co\M|\.ly|\.gg|\.xyz|\.link|\.site|닷컴|카톡|오픈채팅|텔레그램|디엠|dm주)' then
    return 'contact';
  end if;
  -- 숫자 6자리 이상(전화번호·계좌번호 등)
  d := translate(t, '０１２３４５６７８９', '0123456789');
  d := regexp_replace(d, '[\s\-\.\_/()·~,]', '', 'g');
  if d ~ '[0-9]{6,}' then return 'contact'; end if;
  -- 금칙어: 한글·영문만 남겨 비교(띄어쓰기·기호로 쪼갠 것도 잡힘)
  w := regexp_replace(t, '[^가-힣ㄱ-ㅎㅏ-ㅣa-z]', '', 'g');
  if w ~ '(씨발|시발|씨바|씨빨|ㅅㅂ|ㅆㅂ|병신|븅신|빙신|ㅂㅅ|좆|존나|졸라|개새|개색|개세끼|미친놈|미친년|미친새|지랄|ㅈㄹ|닥쳐|꺼져|엿먹|느금|니애미|니엄마|애미|애비|느그|씹|썅|쌍놈|쌍년|창녀|창놈|화냥|섹스|야동|자위|성기|강간|틀딱|한남충|김치녀|된장녀|맘충|급식충|애자|장애새|정신병자|죽어라|자살|fuck|shit|bitch|sex|porn|nigg)' then
    return 'word';
  end if;
  return null;
end;
$$;

-- 3. 소원 걸기 (누구나 호출, 표에는 이 함수로만 씀) -----------------------
-- 결과 jsonb.status: ok(id) | bad_wish(reason: empty|long|contact|word) | bad_nick(reason) | too_fast(seconds_left)
--                   | limit(하루 3개) | busy(전체 상한) | closed(시즌 끝) | bad(기기 번호·무늬가 잘못됨)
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
  if char_length(v_nick) > 10 then return jsonb_build_object('status', 'bad_nick', 'reason', 'long'); end if;
  v_why := public.wish_text_problem(v_wish);
  if v_why is not null then return jsonb_build_object('status', 'bad_wish', 'reason', v_why); end if;
  v_why := public.wish_text_problem(v_nick);
  if v_why is not null then return jsonb_build_object('status', 'bad_nick', 'reason', v_why); end if;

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

-- 4. 소원 보기 (누구나) ----------------------------------------------------
-- p_mode: 'new'(최신순, p_before보다 작은 id부터 = 다음 쪽) | 'mix'(최근 500개 중 무작위)
-- 결과: {status:'ok', open:bool, total, items:[{id, at, nick, wish, sock}]}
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
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'at', a.at, 'nick', a.nickname, 'wish', a.wish, 'sock', a.sock)
                                        order by case when p_mode = 'mix' then null else a.id end desc nulls last)
                         from allx a), '[]'::jsonb));
$$;

-- 5. 신고 (누구나) ---------------------------------------------------------
-- 결과: {status:'ok', hidden:bool} | already(이미 신고함) | limit(하루 20번) | not_found | bad
create or replace function public.report_wish(p_device uuid, p_id bigint)
returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_day0 timestamptz := (date_trunc('day', now() at time zone 'Asia/Seoul')) at time zone 'Asia/Seoul';
  v_n integer;
  v_hidden boolean;
begin
  if p_device is null or p_id is null then return jsonb_build_object('status', 'bad'); end if;
  if not exists (select 1 from public.wishes x where x.id = p_id) then
    return jsonb_build_object('status', 'not_found');
  end if;
  if exists (select 1 from public.wish_reports r where r.wish_id = p_id and r.device_id = p_device) then
    return jsonb_build_object('status', 'already');
  end if;
  if (select count(*) from public.wish_reports r where r.device_id = p_device and r.at >= v_day0) >= 20 then
    return jsonb_build_object('status', 'limit');
  end if;
  insert into public.wish_reports (wish_id, device_id) values (p_id, p_device) on conflict do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('status', 'already'); end if;
  update public.wishes x
     set reports = x.reports + 1,
         hidden  = x.hidden or x.reports + 1 >= 3
   where x.id = p_id
  returning x.hidden into v_hidden;
  return jsonb_build_object('status', 'ok', 'hidden', coalesce(v_hidden, false));
end;
$$;

-- 6. 관리자 ----------------------------------------------------------------
-- 목록: p_filter 'all' | 'hidden' | 'reported'(신고 1번 이상)
-- 결과: {status, total, hidden, reported, items:[{id, at, nick, wish, sock, hidden, reports}] 최신순}
create or replace function public.admin_wishes(p_pass text, p_filter text default 'all', p_limit integer default 200)
returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v jsonb := public.admin_verify(p_pass);
begin
  if v->>'status' <> 'ok' then
    return v;
  end if;
  return jsonb_build_object(
    'status', 'ok',
    'generated_at', now(),
    'open', now() < public.wish_open_until(),
    'total',    (select count(*) from public.wishes),
    'hidden',   (select count(*) from public.wishes x where x.hidden),
    'reported', (select count(*) from public.wishes x where x.reports > 0),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', y.id, 'at', y.at, 'nick', y.nickname, 'wish', y.wish, 'sock', y.sock,
                                          'hidden', y.hidden, 'reports', y.reports) order by y.id desc)
        from (select x.* from public.wishes x
               where case coalesce(p_filter, 'all')
                       when 'hidden' then x.hidden
                       when 'reported' then x.reports > 0
                       else true end
               order by x.id desc
               limit least(greatest(coalesce(p_limit, 200), 1), 1000)) y), '[]'::jsonb));
end;
$$;

-- 숨김/다시 보이기: {status, found}. 다시 보이게 하면 신고 수도 0으로(같은 신고로 바로 다시 숨지 않게 신고 기록도 지움)
create or replace function public.admin_wish_hide(p_pass text, p_id bigint, p_hidden boolean default true)
returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v jsonb := public.admin_verify(p_pass);
  n integer;
begin
  if v->>'status' <> 'ok' then
    return v;
  end if;
  if coalesce(p_hidden, true) then
    update public.wishes set hidden = true where id = p_id;
    get diagnostics n = row_count;
  else
    update public.wishes set hidden = false, reports = 0 where id = p_id;
    get diagnostics n = row_count;
    delete from public.wish_reports where wish_id = p_id;
  end if;
  return jsonb_build_object('status', 'ok', 'found', n > 0);
end;
$$;

-- 삭제: {status, found}
create or replace function public.admin_wish_delete(p_pass text, p_id bigint)
returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v jsonb := public.admin_verify(p_pass);
  n integer;
begin
  if v->>'status' <> 'ok' then
    return v;
  end if;
  delete from public.wishes where id = p_id;
  get diagnostics n = row_count;
  return jsonb_build_object('status', 'ok', 'found', n > 0);
end;
$$;

-- 7. 권한 -------------------------------------------------------------
revoke all on function public.wish_open_until()                           from public, anon, authenticated;
revoke all on function public.wish_clean(text)                            from public, anon, authenticated;
revoke all on function public.wish_text_problem(text)                     from public, anon, authenticated;
revoke all on function public.hang_wish(uuid, text, text, integer)        from public;
revoke all on function public.list_wishes(text, integer, bigint)          from public;
revoke all on function public.report_wish(uuid, bigint)                   from public;
revoke all on function public.admin_wishes(text, text, integer)           from public;
revoke all on function public.admin_wish_hide(text, bigint, boolean)      from public;
revoke all on function public.admin_wish_delete(text, bigint)             from public;
grant execute on function public.hang_wish(uuid, text, text, integer)     to anon, authenticated;
grant execute on function public.list_wishes(text, integer, bigint)       to anon, authenticated;
grant execute on function public.report_wish(uuid, bigint)                to anon, authenticated;
grant execute on function public.admin_wishes(text, text, integer)        to anon, authenticated;
grant execute on function public.admin_wish_hide(text, bigint, boolean)   to anon, authenticated;
grant execute on function public.admin_wish_delete(text, bigint)          to anon, authenticated;
