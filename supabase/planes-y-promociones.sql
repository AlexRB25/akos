-- Akos · 2026-12-18 · Planes configurables (beneficios con cantidades y Stripe), prueba gratis con extensiones,
-- créditos por invitar usuarios, promociones en banner por cercanía y orden de las categorías nuevas.
-- Se puede correr varias veces. Va después de profesion-y-documentos.sql (y está copiado al final de schema.sql).

-- ── Ajustes generales (una sola fila, los cambia el administrador) ──────────
create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  -- Días de prueba gratis de cada profesional nuevo; 0 = el plan gratis no vence.
  trial_days int not null default 30 check (trial_days between 0 and 365),
  -- Créditos que gana un profesional por cada cuenta nueva que se registra con su enlace.
  referral_credits int not null default 10 check (referral_credits between 0 and 10000),
  -- Créditos que se canjean por un mes gratis.
  credits_per_month int not null default 100 check (credits_per_month between 1 and 100000),
  -- true = las promociones esperan a que el administrador las apruebe.
  promo_review boolean not null default true,
  -- Distancia máxima a la que un profesional puede mostrar su promoción.
  promo_max_radius_km int not null default 50 check (promo_max_radius_km between 1 and 500),
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

create or replace function public.app_config()
returns public.app_settings language sql stable security definer set search_path = public as $$
  select * from public.app_settings where id = 1
$$;

-- Las funciones de confianza (canjes, invitaciones, clics) marcan la transacción para que las guardas las dejen pasar.
create or replace function public.trusted()
returns boolean language sql stable as $$
  select coalesce(current_setting('akos.trusted', true), '') = '1'
$$;

-- ── Beneficios de los planes ────────────────────────────────────────────────
-- Catálogo de beneficios. system = lo aplica Akos (límite de fotos, servicios…); los demás solo se muestran.
-- cantidad: el plan dice cuántos (o ilimitado); si_no: el plan lo incluye o no.
create table if not exists public.plan_features (
  key text primary key check (key ~ '^[a-z0-9_]{2,30}$'),
  name text not null check (length(trim(name)) between 2 and 60),
  kind text not null default 'si_no' check (kind in ('si_no', 'cantidad')),
  unit text not null default '' check (length(unit) <= 30),
  description text not null default '' check (length(description) <= 200),
  system boolean not null default false,
  sort int not null default 0,
  active boolean not null default true
);
insert into public.plan_features (key, name, kind, unit, description, system, sort) values
  ('fotos', 'Fotos de trabajos', 'cantidad', 'fotos', 'Cuántas fotos de sus trabajos puede subir a su perfil.', true, 1),
  ('servicios', 'Servicios', 'cantidad', 'servicios', 'Cuántos servicios con precio puede ofrecer.', true, 2),
  ('categorias', 'Profesiones y especialidades', 'cantidad', 'categorías', 'En cuántas categorías y especialidades puede aparecer.', true, 3),
  ('promociones', 'Promociones en banner', 'cantidad', 'promociones activas', 'Banners que ven los usuarios cerca de él.', true, 4),
  ('destacado', 'Insignia «Destacado»', 'si_no', '', 'Sale con la insignia de profesional destacado.', true, 5)
on conflict (key) do nothing;

-- Los beneficios de Akos no se borran ni cambian de clave o tipo; al borrar uno propio se quita de los planes.
create or replace function public.plan_features_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.system then raise exception 'Ese beneficio lo usa Akos; desactívalo en los planes en lugar de borrarlo.'; end if;
    update public.plans set benefits = benefits - old.key where benefits ? old.key;
    return old;
  end if;
  if tg_op = 'INSERT' then
    new.system := false;
  else
    new.key := old.key;
    new.system := old.system;
    if old.system then new.kind := old.kind; end if;
  end if;
  return new;
end $$;
drop trigger if exists plan_features_guard on public.plan_features;
create trigger plan_features_guard before insert or update or delete on public.plan_features
  for each row execute function public.plan_features_guard();

-- benefits: {"fotos": 10, "servicios": true, "destacado": true}. Número = cuántos; true = ilimitado (o incluido);
-- si no está = no lo incluye. features (texto) queda para líneas extra de la página de precios.
alter table public.plans add column if not exists benefits jsonb not null default '{}';
alter table public.plans add column if not exists description text not null default '';
alter table public.plans add column if not exists stripe_product_id text;
alter table public.plans add column if not exists stripe_price_id text;
alter table public.plans add column if not exists stripe_synced_at timestamptz;

update public.plans set
  benefits = '{"fotos": 10, "servicios": 10, "categorias": 3}',
  features = array['Perfil en el mapa', 'Agenda de citas en web y app', 'Calificaciones de tus clientes']
where id = 'free' and benefits = '{}';
update public.plans set
  benefits = '{"fotos": 60, "servicios": true, "categorias": 10, "promociones": 2, "destacado": true}',
  features = array['Todo lo del plan Gratis', 'Apareces primero en las búsquedas']
where id = 'pro' and benefits = '{}';

-- Solo valores válidos en benefits; si cambia el precio o el cobro, Stripe necesita un precio nuevo.
create or replace function public.plans_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  k text;
  v jsonb;
  clean jsonb := '{}';
begin
  if jsonb_typeof(coalesce(new.benefits, '{}')) <> 'object' then raise exception 'Beneficios no válidos.'; end if;
  for k, v in select * from jsonb_each(coalesce(new.benefits, '{}')) loop
    if v = 'true'::jsonb then
      clean := clean || jsonb_build_object(k, true);
    elsif jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric > 0 then
      clean := clean || jsonb_build_object(k, least(floor((v #>> '{}')::numeric), 100000)::int);
    end if;
  end loop;
  new.benefits := clean;
  if new.id = 'free' then
    new.price_mxn := 0;
    new.active := true;
  end if;
  if tg_op = 'UPDATE' and (new.price_mxn is distinct from old.price_mxn or new.billing_interval is distinct from old.billing_interval) then
    new.stripe_price_id := null;
  end if;
  return new;
end $$;
drop trigger if exists plans_guard on public.plans;
create trigger plans_guard before insert or update on public.plans for each row execute function public.plans_guard();

-- Cuántos permite el plan vigente del profesional: null = ilimitado, 0 = no lo incluye.
create or replace function public.plan_limit(p_pro uuid, p_key text)
returns int language sql stable security definer set search_path = public as $$
  select case
    when v is null or v = 'false'::jsonb then 0
    when v = 'true'::jsonb then null
    when jsonb_typeof(v) = 'number' then greatest(floor((v #>> '{}')::numeric), 0)::int
    else 0 end
  from (select (public.pro_plan(p_pro)).benefits -> p_key as v) x
$$;

create or replace function public.plan_has(p_pro uuid, p_key text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.plan_limit(p_pro, p_key), 1) > 0
$$;

-- ── Prueba gratis, créditos y código de invitación del profesional ─────────
-- trial_until: hasta cuándo puede estar en el mapa sin plan de pago (null = sin vencimiento, lo regala el admin).
-- Los profesionales que ya existían reciben 30 días desde hoy.
do $$
begin
  if not exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'pros' and column_name = 'trial_until') then
    alter table public.pros add column trial_until timestamptz;
    update public.pros set trial_until = now() + interval '30 days';
  end if;
end $$;
-- 0 = sin avisar, 1 = avisado de que vence pronto, 2 = avisado de que venció.
alter table public.pros add column if not exists trial_notice smallint not null default 0;
alter table public.pros add column if not exists credits int not null default 0;
alter table public.pros add column if not exists ref_code text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pros_credits_check') then
    alter table public.pros add constraint pros_credits_check check (credits >= 0);
  end if;
end $$;
update public.pros set ref_code = upper(substr(md5(id::text || clock_timestamp()::text), 1, 6)) where ref_code is null;
create unique index if not exists pros_ref_code on public.pros (ref_code);

-- ¿Paga un plan (o el admin se lo regaló) y sigue vigente?
create or replace function public.pro_paid(p_pro uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pros s where s.id = p_pro and s.plan <> 'free' and (s.plan_until is null or s.plan_until > now()))
$$;

-- ¿Aparece en el mapa? Con plan de pago vigente, o con la prueba gratis sin vencer.
create or replace function public.pro_listed(p_pro uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pros s where s.id = p_pro and (
    (s.plan <> 'free' and (s.plan_until is null or s.plan_until > now()))
    or s.trial_until is null or s.trial_until > now()))
$$;

-- Plan, verificación, calificación, prueba y créditos solo los cambia el servidor (Stripe), el administrador o los disparadores.
create or replace function public.pros_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  cfg public.app_settings := public.app_config();
begin
  new.updated_at := now();
  if tg_op = 'INSERT' and new.trial_until is null then
    new.trial_until := case when coalesce(cfg.trial_days, 30) > 0 then now() + make_interval(days => coalesce(cfg.trial_days, 30)) end;
  end if;
  if tg_op = 'UPDATE' and new.trial_until is distinct from old.trial_until then new.trial_notice := 0; end if;
  if new.ref_code is null then
    loop
      new.ref_code := upper(substr(md5(gen_random_uuid()::text), 1, 6));
      exit when not exists (select 1 from public.pros where ref_code = new.ref_code);
    end loop;
  end if;
  if auth.uid() is null or public.is_admin() or pg_trigger_depth() > 1 or public.trusted() then return new; end if;
  if tg_op = 'INSERT' then
    new.owner_id := auth.uid();
    new.plan := 'free';
    new.plan_until := null;
    new.verified := false;
    new.suspended := false;
    new.rating_avg := 0;
    new.rating_count := 0;
    new.credits := 0;
    new.trial_notice := 0;
    new.trial_until := case when coalesce(cfg.trial_days, 30) > 0 then now() + make_interval(days => coalesce(cfg.trial_days, 30)) end;
    if (select blocked from public.profiles where id = auth.uid()) then
      raise exception 'Tu cuenta está bloqueada.';
    end if;
  else
    new.owner_id := old.owner_id;
    new.plan := old.plan;
    new.plan_until := old.plan_until;
    new.rating_avg := old.rating_avg;
    new.rating_count := old.rating_count;
    -- Si cambia la cédula se vuelve a revisar.
    new.verified := old.verified and new.license is not distinct from old.license;
    new.suspended := old.suspended;
    new.trial_until := old.trial_until;
    new.trial_notice := old.trial_notice;
    new.credits := old.credits;
    new.ref_code := old.ref_code;
  end if;
  return new;
end $$;
drop trigger if exists pros_guard on public.pros;
create trigger pros_guard before insert or update on public.pros for each row execute function public.pros_guard();

-- Quién invitó a cada cuenta (para los créditos). Solo lo pone claim_referral.
alter table public.profiles add column if not exists referred_by uuid references public.pros (id) on delete set null;
alter table public.profiles add column if not exists referred_at timestamptz;

create or replace function public.profiles_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() and not public.trusted() then
    new.is_admin := old.is_admin;
    new.blocked := old.blocked;
    new.email := old.email;
    new.referred_by := old.referred_by;
    new.referred_at := old.referred_at;
  end if;
  return new;
end $$;

-- ── Límites del plan ────────────────────────────────────────────────────────
create or replace function public.pro_photos_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  n int := least(coalesce(public.plan_limit(new.pro_id, 'fotos'), 200), 200);
begin
  if public.is_admin() then return new; end if;
  if n = 0 then raise exception 'Tu plan no incluye fotos de trabajos. Mejora tu plan para subirlas.'; end if;
  if (select count(*) from public.pro_photos where pro_id = new.pro_id) >= n then
    raise exception 'Tu plan permite % fotos. Borra alguna o mejora tu plan para subir más.', n;
  end if;
  return new;
end $$;

create or replace function public.services_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pro_modes text[] := (select modes from public.pros where id = new.pro_id);
  n int;
begin
  if not (new.modes <@ pro_modes) then
    raise exception 'Este servicio usa un lugar de atención que no tienes activado en tu perfil.';
  end if;
  if new.price_type = 'cotizar' then new.price := null; end if;
  if (select count(*) from public.services where pro_id = new.pro_id and id <> new.id) >= 100 then
    raise exception 'Puedes tener hasta 100 servicios.';
  end if;
  if tg_op = 'INSERT' and not public.is_admin() then
    n := public.plan_limit(new.pro_id, 'servicios');
    if n = 0 then raise exception 'Tu plan no incluye servicios. Mejora tu plan para agregarlos.'; end if;
    if n is not null and (select count(*) from public.services where pro_id = new.pro_id) >= n then
      raise exception 'Tu plan permite % servicios. Mejora tu plan para agregar más.', n;
    end if;
  end if;
  return new;
end $$;

create or replace function public.pro_categories_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  if public.is_admin() or pg_trigger_depth() > 1 or public.trusted() then return new; end if;
  n := least(coalesce(public.plan_limit(new.pro_id, 'categorias'), 30), 30);
  if (select count(*) from public.pro_categories where pro_id = new.pro_id) >= greatest(n, 1) then
    raise exception 'Tu plan permite % categorías. Quita alguna o mejora tu plan.', greatest(n, 1);
  end if;
  return new;
end $$;
drop trigger if exists pro_categories_guard on public.pro_categories;
create trigger pro_categories_guard before insert on public.pro_categories
  for each row execute function public.pro_categories_guard();

-- Con la prueba vencida y sin plan, el profesional no recibe citas nuevas de usuarios (él sí puede anotar las suyas).
create or replace function public.appointments_listed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and auth.uid() is distinct from (select owner_id from public.pros where id = new.pro_id)
    and not public.is_admin() and not public.pro_listed(new.pro_id) then
    raise exception 'Este profesional no está recibiendo citas por ahora.';
  end if;
  return new;
end $$;
drop trigger if exists appointments_listed on public.appointments;
create trigger appointments_listed before insert on public.appointments
  for each row execute function public.appointments_listed();

-- ── Vista pública y búsqueda ────────────────────────────────────────────────
-- featured = su plan incluye «Destacado»; listed = aparece en el mapa (plan de pago o prueba vigente).
create or replace view public.pro_cards as
select p.id, p.kind, p.name, p.headline, p.about, p.avatar_path, p.cover_path,
  p.phone, p.whatsapp, p.public_email, p.website, p.instagram, p.facebook, p.years_experience,
  case when p.show_exact_location then p.address else '' end as address, p.city,
  case when p.show_exact_location then p.lat else round(p.lat::numeric, 2)::double precision end as lat,
  case when p.show_exact_location then p.lng else round(p.lng::numeric, 2)::double precision end as lng,
  p.show_exact_location, p.timezone, p.modes, p.home_radius_km, p.auto_accept, p.verified,
  public.plan_has(p.id, 'destacado') as featured,
  p.license <> '' as has_license,
  p.rating_avg, p.rating_count, p.created_at,
  coalesce((select array_agg(pc.category_id) from public.pro_categories pc where pc.pro_id = p.id), '{}') as category_ids,
  public.pro_listed(p.id) as listed
from public.pros p
join public.profiles o on o.id = p.owner_id
where p.active and not p.suspended and not o.blocked;

create or replace function public.search_pros(
  p_lat double precision default null, p_lng double precision default null, p_radius_km double precision default 25,
  p_query text default null, p_category uuid default null, p_mode text default null,
  p_min_rating numeric default null, p_sort text default 'relevancia', p_limit int default 100)
returns table (
  id uuid, kind text, name text, headline text, avatar_path text, cover_path text, city text,
  lat double precision, lng double precision, distance_km double precision,
  rating_avg numeric, rating_count int, verified boolean, featured boolean,
  modes text[], min_price numeric, categories text[], open_now boolean)
language sql stable security definer set search_path = public as $$
  with q as (
    select nullif(trim(coalesce(p_query, '')), '') as text,
      case when p_mode in ('local', 'domicilio', 'en_linea') then p_mode end as mode,
      p_lat is not null and p_lng is not null as located
  ),
  base as (
    select c.*,
      case when q.located then public.distance_km(p_lat, p_lng, c.lat, c.lng) end as d,
      (public.pro_plan(c.id)).search_boost as boost
    from public.pro_cards c
    cross join q
    where c.listed
      and (p_category is null or exists (
        select 1 from public.pro_categories pc where pc.pro_id = c.id and pc.category_id in (select public.category_family(p_category))))
      and (q.mode is null or q.mode = any (c.modes))
      and (p_min_rating is null or c.rating_avg >= p_min_rating)
      and (q.text is null
        or c.name ilike '%' || q.text || '%' or c.headline ilike '%' || q.text || '%' or c.city ilike '%' || q.text || '%'
        or exists (select 1 from public.services s where s.pro_id = c.id and s.active and s.name ilike '%' || q.text || '%')
        or exists (select 1 from public.pro_categories pc join public.categories ct on ct.id = pc.category_id
          where pc.pro_id = c.id and ct.name ilike '%' || q.text || '%'))
  )
  select b.id, b.kind, b.name, b.headline, b.avatar_path, b.cover_path, b.city, b.lat, b.lng, round(b.d::numeric, 2)::double precision,
    b.rating_avg, b.rating_count, b.verified, b.featured, b.modes,
    (select min(s.price) from public.services s where s.pro_id = b.id and s.active and s.price is not null),
    coalesce((select array_agg(ct.name order by ct.parent_id nulls first, ct.sort) from public.pro_categories pc
      join public.categories ct on ct.id = pc.category_id where pc.pro_id = b.id and ct.active), '{}'),
    exists (select 1 from public.pro_hours h
      where h.pro_id = b.id
        and h.weekday = extract(dow from now() at time zone b.timezone)::int
        and (now() at time zone b.timezone)::time >= h.starts and (now() at time zone b.timezone)::time < h.ends
        and not exists (select 1 from public.time_off o where o.pro_id = b.id and now() >= o.starts_at and now() < o.ends_at))
  from base b cross join q
  where (b.d is null or b.d <= least(coalesce(p_radius_km, 25), 500))
    and (q.mode is distinct from 'domicilio' or b.d is null or b.d <= b.home_radius_km)
  order by
    case when p_sort in ('distancia', 'calificacion') then 0 else -b.boost end,
    case when p_sort = 'calificacion' then -b.rating_avg else 0 end,
    b.d nulls last,
    b.rating_avg desc, b.rating_count desc
  limit least(coalesce(p_limit, 100), 300)
$$;

-- ── Extensiones de la prueba ────────────────────────────────────────────────
create table if not exists public.trial_extensions (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros (id) on delete cascade,
  reason text not null default '' check (length(reason) <= 500),
  status text not null default 'pendiente' check (status in ('pendiente', 'aprobada', 'rechazada')),
  days int check (days between 1 and 365),
  admin_note text not null default '' check (length(admin_note) <= 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index if not exists trial_extensions_pending on public.trial_extensions (pro_id) where status = 'pendiente';
create index if not exists trial_extensions_status on public.trial_extensions (status, created_at);

-- El profesional pide más días de prueba (una solicitud pendiente a la vez).
create or replace function public.request_trial_extension(p_reason text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  pr public.pros;
  new_id uuid;
begin
  select * into pr from public.pros where owner_id = auth.uid();
  if pr.id is null then raise exception 'Primero crea tu perfil profesional.'; end if;
  if public.pro_paid(pr.id) then raise exception 'Ya tienes un plan de pago.'; end if;
  if pr.trial_until is null then raise exception 'Tu plan gratis no vence.'; end if;
  if exists (select 1 from public.trial_extensions where pro_id = pr.id and status = 'pendiente') then
    raise exception 'Ya pediste una extensión; te avisamos cuando la revisemos.';
  end if;
  if (select count(*) from public.trial_extensions where pro_id = pr.id and created_at > now() - interval '30 days') >= 3 then
    raise exception 'Ya pediste varias extensiones este mes.';
  end if;
  insert into public.trial_extensions (pro_id, reason) values (pr.id, left(trim(coalesce(p_reason, '')), 500)) returning id into new_id;
  return new_id;
end $$;

-- Suma días a una prueba: desde hoy si ya venció, desde su fin si sigue vigente.
create or replace function public.extend_trial_until(p_until timestamptz, p_days int)
returns timestamptz language sql stable as $$
  select greatest(p_until, now()) + make_interval(days => p_days)
$$;

create or replace function public.resolve_trial_extension(p_id uuid, p_approve boolean, p_days int default 15, p_note text default '')
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  r public.trial_extensions;
  pr public.pros;
  v_until timestamptz;
begin
  if not public.is_admin() then raise exception 'No tienes permiso.'; end if;
  select * into r from public.trial_extensions where id = p_id for update;
  if r.id is null then raise exception 'La solicitud no existe.'; end if;
  if r.status <> 'pendiente' then raise exception 'Esa solicitud ya se resolvió.'; end if;
  select * into pr from public.pros where id = r.pro_id;
  if not p_approve then
    update public.trial_extensions set status = 'rechazada', admin_note = left(coalesce(p_note, ''), 300), resolved_at = now() where id = r.id;
    perform public.notify(pr.owner_id, 'Revisamos tu solicitud de extensión',
      'No pudimos darte más días de prueba.' || case when coalesce(p_note, '') <> '' then ' ' || p_note else '' end,
      jsonb_build_object('url', '/profesional/plan'));
    return null;
  end if;
  if coalesce(p_days, 0) not between 1 and 365 then raise exception 'Elige de 1 a 365 días.'; end if;
  if pr.trial_until is not null then
    v_until := public.extend_trial_until(pr.trial_until, p_days);
    update public.pros set trial_until = v_until where id = pr.id;
  end if;
  update public.trial_extensions set status = 'aprobada', days = p_days, admin_note = left(coalesce(p_note, ''), 300), resolved_at = now()
  where id = r.id;
  perform public.notify(pr.owner_id, 'Te dimos más días de prueba',
    format('Tu prueba gratis ahora termina el %s.', to_char(coalesce(v_until, now()) at time zone pr.timezone, 'DD/MM/YYYY')),
    jsonb_build_object('url', '/profesional/plan'));
  return v_until;
end $$;

-- Extensión general: suma días a todos los profesionales en prueba (o solo a los que ya vencieron).
create or replace function public.extend_trials(p_days int, p_only_expired boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  if not public.is_admin() then raise exception 'No tienes permiso.'; end if;
  if coalesce(p_days, 0) not between 1 and 365 then raise exception 'Elige de 1 a 365 días.'; end if;
  with up as (
    update public.pros s set trial_until = public.extend_trial_until(s.trial_until, p_days)
    where s.trial_until is not null and not public.pro_paid(s.id)
      and (not coalesce(p_only_expired, false) or s.trial_until <= now())
    returning s.owner_id, s.trial_until, s.timezone
  ), sent as (
    insert into public.notifications (user_id, title, body, data)
    select owner_id, 'Te regalamos más días de prueba',
      format('Tu prueba gratis ahora termina el %s.', to_char(trial_until at time zone timezone, 'DD/MM/YYYY')),
      jsonb_build_object('url', '/profesional/plan')
    from up
    returning 1
  )
  select count(*) into n from sent;
  return n;
end $$;

-- ── Créditos por invitar ────────────────────────────────────────────────────
-- Movimientos de créditos: referido (+), canje (−, un mes gratis), admin (ajuste a mano).
create table if not exists public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros (id) on delete cascade,
  amount int not null check (amount <> 0),
  reason text not null check (reason in ('referido', 'canje', 'admin')),
  note text not null default '' check (length(note) <= 200),
  -- La cuenta invitada (en los de tipo referido).
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists credit_ledger_pro on public.credit_ledger (pro_id, created_at desc);
create unique index if not exists credit_ledger_referral on public.credit_ledger (user_id) where reason = 'referido';

-- El saldo vive en pros.credits (no puede quedar negativo).
create or replace function public.credit_ledger_apply()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.pros set credits = credits + new.amount where id = new.pro_id;
  return new;
end $$;
drop trigger if exists credit_ledger_apply on public.credit_ledger;
create trigger credit_ledger_apply after insert on public.credit_ledger
  for each row execute function public.credit_ledger_apply();

-- La cuenta recién creada dice quién la invitó (código del enlace ?ref=). Da los créditos al profesional.
create or replace function public.claim_referral(p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  pf public.profiles;
  pr public.pros;
  n int := (public.app_config()).referral_credits;
begin
  if me is null then raise exception 'Inicia sesión.'; end if;
  select * into pf from public.profiles where id = me;
  if pf.referred_by is not null then return null; end if;
  if pf.created_at < now() - interval '7 days' then return null; end if;
  select * into pr from public.pros where ref_code = upper(trim(coalesce(p_code, '')));
  if pr.id is null or pr.owner_id = me then return null; end if;
  perform set_config('akos.trusted', '1', true);
  update public.profiles set referred_by = pr.id, referred_at = now() where id = me;
  if n > 0 then
    insert into public.credit_ledger (pro_id, amount, reason, user_id) values (pr.id, n, 'referido', me) on conflict do nothing;
    if found then
      perform public.notify(pr.owner_id, format('Ganaste %s créditos', n),
        format('%s se registró con tu enlace. Ya tienes %s créditos.',
          split_part(coalesce(nullif(pf.full_name, ''), 'Alguien'), ' ', 1), (select credits from public.pros where id = pr.id)),
        jsonb_build_object('url', '/profesional/creditos'));
    end if;
  end if;
  perform set_config('akos.trusted', '', true);
  return pr.name;
end $$;

-- Canjea créditos por un mes gratis (30 días más de prueba). Con suscripción de Stripe el canje lo hace el
-- servidor (saldo a favor en la siguiente factura).
create or replace function public.redeem_credits()
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  pr public.pros;
  cost int := (public.app_config()).credits_per_month;
  v_until timestamptz;
begin
  select * into pr from public.pros where owner_id = auth.uid() for update;
  if pr.id is null then raise exception 'Primero crea tu perfil profesional.'; end if;
  if pr.credits < cost then raise exception 'Necesitas % créditos para un mes gratis; tienes %.', cost, pr.credits; end if;
  if public.pro_paid(pr.id) then raise exception 'Tienes un plan de pago: canjea desde la página de tu plan.'; end if;
  if pr.trial_until is null then raise exception 'Tu plan gratis no vence; guarda tus créditos para cuando lo necesites.'; end if;
  v_until := public.extend_trial_until(pr.trial_until, 30);
  perform set_config('akos.trusted', '1', true);
  insert into public.credit_ledger (pro_id, amount, reason, note) values (pr.id, -cost, 'canje', 'Un mes gratis');
  update public.pros set trial_until = v_until where id = pr.id;
  perform set_config('akos.trusted', '', true);
  return v_until;
end $$;

-- ── Promociones en banner ───────────────────────────────────────────────────
-- Las ven los usuarios que están a menos de radius_km del profesional (bucket "media", <user_id>/<archivo>).
create table if not exists public.promos (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros (id) on delete cascade,
  title text not null check (length(trim(title)) between 3 and 60),
  body text not null default '' check (length(body) <= 160),
  image_path text not null check (length(image_path) between 3 and 300),
  radius_km int not null default 15 check (radius_km between 1 and 500),
  starts_on date not null default current_date,
  ends_on date,
  status text not null default 'pendiente' check (status in ('pendiente', 'aprobada', 'rechazada')),
  admin_note text not null default '' check (length(admin_note) <= 300),
  paused boolean not null default false,
  clicks int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check (ends_on is null or ends_on >= starts_on)
);
create index if not exists promos_pro on public.promos (pro_id);
create index if not exists promos_status on public.promos (status, created_at);

create or replace function public.promos_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  cfg public.app_settings := public.app_config();
  n int;
begin
  new.updated_at := now();
  new.radius_km := least(new.radius_km, cfg.promo_max_radius_km);
  if public.is_admin() or pg_trigger_depth() > 1 or public.trusted() then
    if tg_op = 'UPDATE' and new.status is distinct from old.status then new.reviewed_at := now(); end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if split_part(new.image_path, '/', 1) <> auth.uid()::text then raise exception 'Imagen no válida.'; end if;
    new.clicks := 0;
    new.admin_note := '';
    new.reviewed_at := null;
    new.status := case when cfg.promo_review then 'pendiente' else 'aprobada' end;
    n := public.plan_limit(new.pro_id, 'promociones');
    if n = 0 then raise exception 'Tu plan no incluye promociones. Mejora tu plan para publicarlas.'; end if;
    if n is not null and (select count(*) from public.promos where pro_id = new.pro_id and status <> 'rechazada'
        and (ends_on is null or ends_on >= current_date)) >= n then
      raise exception 'Tu plan permite % promociones activas. Borra una o mejora tu plan.', n;
    end if;
  else
    new.pro_id := old.pro_id;
    new.clicks := old.clicks;
    new.admin_note := old.admin_note;
    new.reviewed_at := old.reviewed_at;
    new.status := old.status;
    if new.image_path is distinct from old.image_path and split_part(new.image_path, '/', 1) <> auth.uid()::text then
      raise exception 'Imagen no válida.';
    end if;
    -- Si cambia lo que se ve, se vuelve a revisar.
    if (new.title, new.body, new.image_path) is distinct from (old.title, old.body, old.image_path) then
      new.status := case when cfg.promo_review then 'pendiente' else 'aprobada' end;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists promos_guard on public.promos;
create trigger promos_guard before insert or update on public.promos for each row execute function public.promos_guard();

create or replace function public.promos_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid := (select owner_id from public.pros where id = new.pro_id);
begin
  if new.status is distinct from old.status and new.status in ('aprobada', 'rechazada') and old.status = 'pendiente' then
    perform public.notify(v_owner,
      case when new.status = 'aprobada' then 'Tu promoción ya se ve' else 'Revisamos tu promoción' end,
      case when new.status = 'aprobada' then format('«%s» ya aparece a los usuarios cerca de ti.', new.title)
        else format('«%s» no se publicó.%s', new.title, case when new.admin_note <> '' then ' ' || new.admin_note else '' end) end,
      jsonb_build_object('url', '/profesional/promociones'));
  end if;
  return new;
end $$;
drop trigger if exists promos_notify on public.promos;
create trigger promos_notify after update on public.promos for each row execute function public.promos_notify();

-- Promociones vigentes cerca de un punto (los de plan con más prioridad primero, el resto al azar).
create or replace function public.nearby_promos(p_lat double precision, p_lng double precision, p_limit int default 8)
returns table (id uuid, pro_id uuid, pro_name text, avatar_path text, title text, body text, image_path text, distance_km double precision)
language sql stable security definer set search_path = public as $$
  select pm.id, p.id, p.name, p.avatar_path, pm.title, pm.body, pm.image_path, round(x.d::numeric, 1)::double precision
  from public.promos pm
  join public.pros p on p.id = pm.pro_id
  join public.profiles o on o.id = p.owner_id
  cross join lateral (select public.distance_km(p_lat, p_lng, p.lat, p.lng) as d) x
  where p_lat is not null and p_lng is not null
    and pm.status = 'aprobada' and not pm.paused
    and pm.starts_on <= current_date and (pm.ends_on is null or pm.ends_on >= current_date)
    and p.active and not p.suspended and not o.blocked and public.pro_listed(p.id)
    and x.d <= pm.radius_km
  order by (public.pro_plan(p.id)).search_boost desc, random()
  limit least(greatest(coalesce(p_limit, 8), 1), 20)
$$;

create or replace function public.promo_click(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('akos.trusted', '1', true);
  update public.promos set clicks = clicks + 1 where id = p_id and status = 'aprobada';
  perform set_config('akos.trusted', '', true);
end $$;

-- ── Avisos de la prueba (los manda run_jobs cada hora) ─────────────────────
create or replace function public.run_jobs()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  n_rem int;
  n_exp int;
  n_done int;
  n_trial int;
begin
  with due as (
    update public.appointments a set reminded_at = now()
    where a.status = 'aceptada' and a.reminded_at is null and a.client_id is not null
      and a.starts_at between now() + interval '2 hours' and now() + interval '30 hours'
    returning a.*
  ), sent as (
    insert into public.notifications (user_id, title, body, data)
    select d.client_id, 'Recordatorio de tu cita',
      p.name || ' · ' || public.local_label(d.starts_at, p.timezone),
      jsonb_build_object('url', '/panel/citas', 'appointment_id', d.id)
    from due d join public.pros p on p.id = d.pro_id
    returning 1
  )
  select count(*) into n_rem from sent;

  update public.appointments set status = 'expirada'
  where status = 'pendiente' and respond_by is not null and respond_by < now();
  get diagnostics n_exp = row_count;

  update public.appointments set status = 'completada', completed_at = now(), final_price = coalesce(final_price, price)
  where status = 'aceptada' and client_attended_at is not null and ends_at < now() - interval '24 hours';
  get diagnostics n_done = row_count;

  with soon as (
    update public.pros s set trial_notice = 1
    where s.trial_notice = 0 and s.trial_until > now() and s.trial_until <= now() + interval '3 days' and not public.pro_paid(s.id)
    returning s.owner_id, s.trial_until, s.timezone
  ), ended as (
    update public.pros s set trial_notice = 2
    where s.trial_notice < 2 and s.trial_until <= now() and not public.pro_paid(s.id)
    returning s.owner_id
  ), sent as (
    insert into public.notifications (user_id, title, body, data)
    select owner_id, 'Tu prueba gratis termina pronto',
      format('Termina el %s. Elige un plan para seguir apareciendo en el mapa.', to_char(trial_until at time zone timezone, 'DD/MM/YYYY')),
      jsonb_build_object('url', '/profesional/plan')
    from soon
    union all
    select owner_id, 'Tu prueba gratis terminó',
      'Ya no apareces en el mapa. Elige un plan, canjea tus créditos o pide más días de prueba.',
      jsonb_build_object('url', '/profesional/plan')
    from ended
    returning 1
  )
  select count(*) into n_trial from sent;

  return jsonb_build_object('reminders', n_rem, 'expired', n_exp, 'auto_completed', n_done, 'trial_notices', n_trial);
end $$;
revoke execute on function public.run_jobs() from public, anon, authenticated;

-- ── Categorías nuevas antes de «Otros servicios» ───────────────────────────
drop function if exists public.resolve_category_request(uuid, boolean, uuid, text, text);
create or replace function public.resolve_category_request(
  p_request uuid, p_approve boolean, p_category uuid default null, p_name text default null, p_note text default '',
  p_icon text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r public.category_requests;
  v_cat uuid := p_category;
  v_slug text;
  v_owner uuid;
  v_sort int;
begin
  if not public.is_admin() then raise exception 'No tienes permiso.'; end if;
  select * into r from public.category_requests where id = p_request for update;
  if r.id is null then raise exception 'La solicitud no existe.'; end if;
  if r.status <> 'pendiente' then raise exception 'Esa solicitud ya se resolvió.'; end if;
  select owner_id into v_owner from public.pros where id = r.pro_id;

  if not p_approve then
    update public.category_requests set status = 'rechazada', admin_note = coalesce(p_note, ''), resolved_at = now() where id = r.id;
    perform public.notify(v_owner, 'Revisamos tu solicitud',
      format('No agregamos «%s».%s', r.name, case when coalesce(p_note, '') <> '' then ' ' || p_note else '' end),
      jsonb_build_object('url', '/profesional/perfil'));
    return null;
  end if;

  if v_cat is null then
    v_slug := public.slugify(coalesce(nullif(trim(p_name), ''), r.name));
    if length(v_slug) < 2 then v_slug := 'categoria'; end if;
    if exists (select 1 from public.categories where slug = v_slug) then
      v_slug := left(v_slug, 44) || '-' || substr(md5(random()::text), 1, 5);
    end if;
    -- Va al final de su nivel, pero «Otros servicios» siempre queda al último.
    v_sort := coalesce((select max(sort) + 1 from public.categories
      where parent_id is not distinct from r.parent_id and slug <> 'otros'), 1);
    update public.categories set sort = v_sort + 1 where slug = 'otros' and parent_id is null and r.parent_id is null and sort <= v_sort;
    insert into public.categories (parent_id, slug, name, icon, sort)
    values (r.parent_id, v_slug, coalesce(nullif(trim(p_name), ''), r.name),
      case when r.parent_id is null then coalesce(nullif(trim(p_icon), ''), 'star') else '' end, v_sort)
    returning id into v_cat;
  end if;

  insert into public.pro_categories (pro_id, category_id) values (r.pro_id, v_cat) on conflict do nothing;
  update public.category_requests set status = 'aprobada', category_id = v_cat, admin_note = coalesce(p_note, ''), resolved_at = now()
  where id = r.id;
  perform public.notify(v_owner, 'Ya agregamos tu profesión',
    format('Ya apareces en «%s».', (select name from public.categories where id = v_cat)),
    jsonb_build_object('url', '/profesional/perfil'));
  return v_cat;
end $$;

-- Las categorías que ya se crearon después de «Otros servicios» pasan antes de ella.
do $$
declare
  v_otros int := (select sort from public.categories where slug = 'otros' and parent_id is null);
  v_max int := (select max(sort) from public.categories where parent_id is null and slug <> 'otros');
begin
  if v_otros is not null and v_max >= v_otros then
    update public.categories set sort = v_max + 1 where slug = 'otros' and parent_id is null;
  end if;
end $$;
update public.categories set icon = 'coffee' where slug = 'barista' and icon = '';
update public.categories set icon = 'star' where parent_id is null and icon = '';

-- ── Seguridad ───────────────────────────────────────────────────────────────
alter table public.app_settings enable row level security;
alter table public.plan_features enable row level security;
alter table public.trial_extensions enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.promos enable row level security;

drop policy if exists a_settings_read on public.app_settings;
create policy a_settings_read on public.app_settings for select using (true);
drop policy if exists a_settings_admin on public.app_settings;
create policy a_settings_admin on public.app_settings for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists a_plan_features_read on public.plan_features;
create policy a_plan_features_read on public.plan_features for select using (true);
drop policy if exists a_plan_features_admin on public.plan_features;
create policy a_plan_features_admin on public.plan_features for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists a_trial_ext_read on public.trial_extensions;
create policy a_trial_ext_read on public.trial_extensions for select using (public.is_pro_owner(pro_id) or public.is_admin());

drop policy if exists a_credits_read on public.credit_ledger;
create policy a_credits_read on public.credit_ledger for select using (public.is_pro_owner(pro_id) or public.is_admin());
drop policy if exists a_credits_admin on public.credit_ledger;
create policy a_credits_admin on public.credit_ledger for insert with check (public.is_admin() and reason = 'admin');

drop policy if exists a_promos_read on public.promos;
create policy a_promos_read on public.promos for select using (public.is_pro_owner(pro_id) or public.is_admin());
drop policy if exists a_promos_insert on public.promos;
create policy a_promos_insert on public.promos for insert with check (public.is_pro_owner(pro_id));
drop policy if exists a_promos_update on public.promos;
create policy a_promos_update on public.promos for update using (public.is_pro_owner(pro_id) or public.is_admin());
drop policy if exists a_promos_delete on public.promos;
create policy a_promos_delete on public.promos for delete using (public.is_pro_owner(pro_id) or public.is_admin());

-- Permisos (los proyectos nuevos de Supabase no dan acceso a las tablas creadas por SQL).
grant select on public.app_settings, public.plan_features to anon, authenticated;
grant update on public.app_settings to authenticated;
grant insert, update, delete on public.plan_features to authenticated;
grant select on public.trial_extensions to authenticated;
grant select, insert on public.credit_ledger to authenticated;
grant select, insert, update, delete on public.promos to authenticated;
grant all on public.app_settings, public.plan_features, public.trial_extensions, public.credit_ledger, public.promos to service_role;
revoke all on public.trial_extensions, public.credit_ledger, public.promos from anon;
grant select on public.pro_cards to anon, authenticated;

grant execute on function public.app_config() to anon, authenticated;
grant execute on function public.plan_limit(uuid, text) to anon, authenticated;
grant execute on function public.plan_has(uuid, text) to anon, authenticated;
grant execute on function public.pro_paid(uuid) to anon, authenticated;
grant execute on function public.pro_listed(uuid) to anon, authenticated;
grant execute on function public.search_pros(double precision, double precision, double precision, text, uuid, text, numeric, text, int) to anon, authenticated;
grant execute on function public.nearby_promos(double precision, double precision, int) to anon, authenticated;
grant execute on function public.promo_click(uuid) to anon, authenticated;
grant execute on function public.request_trial_extension(text) to authenticated;
grant execute on function public.resolve_trial_extension(uuid, boolean, int, text) to authenticated;
grant execute on function public.extend_trials(int, boolean) to authenticated;
grant execute on function public.claim_referral(text) to authenticated;
grant execute on function public.redeem_credits() to authenticated;
grant execute on function public.resolve_category_request(uuid, boolean, uuid, text, text, text) to authenticated;
revoke execute on function public.request_trial_extension(text), public.resolve_trial_extension(uuid, boolean, int, text),
  public.extend_trials(int, boolean), public.claim_referral(text), public.redeem_credits(),
  public.resolve_category_request(uuid, boolean, uuid, text, text, text) from anon;
