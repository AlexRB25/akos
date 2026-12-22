-- ══ Inicio de la app: carrusel por zona, categorías con imagen y orden por plan (2026-12-21) ══
-- Requiere «planes, prueba, créditos y promociones» (2026-12-18). Se puede correr varias veces.

-- ── Imagen de cada categoría (tarjetas del inicio; sin imagen se usa el ícono) ──
alter table public.categories add column if not exists image_path text not null default '';

-- ── Carrusel: espacios que el administrador vende o publica por zona ─────────
-- Ofertas, descuentos, noticias o anuncios. Sin centro (lat/lng null) se ven en todas las zonas;
-- con centro, solo a quien esté a radius_km o menos. Llevan a un profesional, a un enlace o a nada.
create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'oferta' check (kind in ('oferta', 'descuento', 'noticia', 'anuncio')),
  title text not null check (length(trim(title)) between 2 and 80),
  body text not null default '' check (length(body) <= 200),
  image_path text not null check (length(image_path) between 3 and 300),
  pro_id uuid references public.pros (id) on delete set null,
  url text not null default '' check (url = '' or url ~ '^https?://'),
  zone_name text not null default '' check (length(zone_name) <= 80),
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  radius_km numeric not null default 25 check (radius_km between 1 and 1000),
  -- Quién pagó el espacio y cuánto (solo para el administrador).
  sponsor text not null default '' check (length(sponsor) <= 120),
  price_mxn numeric not null default 0 check (price_mxn >= 0),
  starts_on date not null default current_date,
  ends_on date,
  sort int not null default 0,
  active boolean not null default true,
  clicks int not null default 0,
  created_at timestamptz not null default now(),
  check ((lat is null) = (lng is null)),
  check (ends_on is null or ends_on >= starts_on)
);
create index if not exists banners_live on public.banners (active, starts_on, ends_on);

alter table public.banners enable row level security;
drop policy if exists a_banners_read on public.banners;
create policy a_banners_read on public.banners for select using (public.is_admin());
drop policy if exists a_banners_admin on public.banners;
create policy a_banners_admin on public.banners for all using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.banners to authenticated;
grant all on public.banners to service_role;
revoke all on public.banners from anon;

-- Lo que sale en el carrusel de un punto: primero los espacios del administrador de esa zona (por orden),
-- después las promociones aprobadas de profesionales cercanos (los de plan con más prioridad primero).
create or replace function public.carousel(p_lat double precision default null, p_lng double precision default null, p_limit int default 10)
returns table (
  id uuid, source text, kind text, title text, body text, image_path text,
  pro_id uuid, pro_name text, url text, distance_km double precision)
language sql stable security definer set search_path = public as $$
  (
    select b.id, 'banner', b.kind, b.title, b.body, b.image_path, b.pro_id, p.name, b.url,
      case when b.lat is not null and p_lat is not null then round(public.distance_km(p_lat, p_lng, b.lat, b.lng)::numeric, 1)::double precision end
    from public.banners b
    left join public.pros p on p.id = b.pro_id and p.active and not p.suspended
    where b.active
      and b.starts_on <= current_date and (b.ends_on is null or b.ends_on >= current_date)
      and (b.lat is null or (p_lat is not null and p_lng is not null and public.distance_km(p_lat, p_lng, b.lat, b.lng) <= b.radius_km))
    order by b.sort, b.created_at desc
    limit least(greatest(coalesce(p_limit, 10), 1), 20)
  )
  union all
  (
    select n.id, 'promo', 'oferta', n.title, n.body, n.image_path, n.pro_id, n.pro_name, '', n.distance_km
    from public.nearby_promos(p_lat, p_lng, least(greatest(coalesce(p_limit, 10), 1), 20)) n
  )
$$;

create or replace function public.banner_click(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.banners set clicks = clicks + 1 where id = p_id and active
$$;

grant execute on function public.carousel(double precision, double precision, int) to anon, authenticated;
grant execute on function public.banner_click(uuid) to anon, authenticated;

-- ── Búsqueda: con la misma prioridad, primero el plan más caro; luego la distancia ──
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
      (public.pro_plan(c.id)).search_boost as boost,
      (public.pro_plan(c.id)).price_mxn as tier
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
    -- Con la misma prioridad va primero el plan más caro (los que pagan arriba, luego los gratis).
    case when p_sort in ('distancia', 'calificacion') then 0 else -b.tier end,
    case when p_sort = 'calificacion' then -b.rating_avg else 0 end,
    b.d nulls last,
    b.rating_avg desc, b.rating_count desc
  limit least(coalesce(p_limit, 100), 300)
$$;
