-- ════════════════════════════════════════════════════════════════════════════
-- Akos · esquema de Supabase
-- Directorio de profesionales y servicios cercanos (abogados, electricistas, panaderías, wedding planners…)
-- en un mapa: el usuario busca por distancia, nombre o categoría/subcategoría, ve fotos, servicios y
-- calificaciones y agenda una cita según los horarios del profesional. El profesional acepta o rechaza,
-- el usuario marca que asistió, el profesional la termina y el usuario califica.
-- Profesionales: gratis o con suscripción (Stripe); los de suscripción salen primero en la búsqueda.
-- Administrador: categorías, subcategorías, profesionales, planes, reseñas, reportes.
--
-- Se puede correr varias veces: todo usa "if not exists", "or replace" o se borra antes.
-- Pégalo completo en Supabase → SQL Editor → Run.
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;
-- Para la restricción que impide dos citas del mismo profesional a la misma hora.
create extension if not exists btree_gist;

-- ── Planes de los profesionales ─────────────────────────────────────────────
-- search_boost > 0 = aparece antes que los gratuitos en la búsqueda (entre ellos, mayor primero).
-- Por ahora es el único beneficio; features es el texto que se muestra en la página de precios.
create table if not exists public.plans (
  id text primary key check (id ~ '^[a-z0-9_]{2,30}$'),
  name text not null,
  price_mxn numeric(10, 2) not null default 0 check (price_mxn >= 0),
  -- 'month' o 'year' (lo usa Stripe Checkout).
  billing_interval text not null default 'month' check (billing_interval in ('month', 'year')),
  search_boost int not null default 0 check (search_boost >= 0),
  features text[] not null default '{}',
  active boolean not null default true,
  sort int not null default 0
);

insert into public.plans (id, name, price_mxn, search_boost, features, sort) values
  ('free', 'Gratis', 0, 0,
    array['Perfil en el mapa', 'Servicios, fotos y horarios', 'Agenda de citas en web y app', 'Calificaciones de tus clientes'], 1),
  ('pro', 'Pro', 199, 10,
    array['Todo lo del plan Gratis', 'Apareces primero en las búsquedas', 'Insignia de profesional destacado'], 2)
on conflict (id) do nothing;

-- ── Categorías y subcategorías ──────────────────────────────────────────────
-- Dos niveles: categoría (parent_id null) y subcategoría (parent_id = categoría). Las edita el administrador.
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null check (length(trim(name)) between 2 and 60),
  -- Nombre de un ícono de lucide (web) / Ionicons (app); si no existe se usa uno genérico.
  icon text not null default '',
  sort int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (parent_id is distinct from id)
);
create index if not exists categories_parent on public.categories (parent_id, sort);

-- Solo dos niveles: una subcategoría no puede tener hijas.
create or replace function public.categories_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.parent_id is not null then
    if exists (select 1 from public.categories where id = new.parent_id and parent_id is not null) then
      raise exception 'Las subcategorías no pueden tener subcategorías.';
    end if;
    if tg_op = 'UPDATE' and exists (select 1 from public.categories where parent_id = new.id) then
      raise exception 'Esta categoría tiene subcategorías; no puede ser subcategoría de otra.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists categories_guard on public.categories;
create trigger categories_guard before insert or update of parent_id on public.categories
  for each row execute function public.categories_guard();

insert into public.categories (slug, name, icon, sort) values
  ('abogados', 'Abogados', 'scale', 1),
  ('electricistas', 'Electricistas', 'zap', 2),
  ('plomeros', 'Plomeros', 'droplet', 3),
  ('hogar', 'Hogar y mantenimiento', 'home', 4),
  ('eventos', 'Eventos y bodas', 'party-popper', 5),
  ('panaderias', 'Panaderías y repostería', 'cake', 6),
  ('salud', 'Salud', 'stethoscope', 7),
  ('belleza', 'Belleza y cuidado personal', 'sparkles', 8),
  ('autos', 'Autos y mecánica', 'car', 9),
  ('tecnologia', 'Tecnología y reparaciones', 'smartphone', 10),
  ('contadores', 'Contadores y finanzas', 'calculator', 11),
  ('clases', 'Clases y tutorías', 'graduation-cap', 12),
  ('mascotas', 'Mascotas', 'paw-print', 13),
  ('otros', 'Otros servicios', 'star', 99)
on conflict (slug) do nothing;

insert into public.categories (parent_id, slug, name, sort)
select c.id, s.slug, s.name, s.sort
from (values
  ('abogados', 'abogado-penal', 'Penal', 1),
  ('abogados', 'abogado-familiar', 'Familiar', 2),
  ('abogados', 'abogado-laboral', 'Laboral', 3),
  ('abogados', 'abogado-civil', 'Civil', 4),
  ('abogados', 'abogado-mercantil', 'Mercantil', 5),
  ('abogados', 'abogado-migratorio', 'Migratorio', 6),
  ('electricistas', 'electricista-residencial', 'Residencial', 1),
  ('electricistas', 'electricista-industrial', 'Industrial', 2),
  ('electricistas', 'paneles-solares', 'Paneles solares', 3),
  ('hogar', 'jardineria', 'Jardinería', 1),
  ('hogar', 'limpieza', 'Limpieza', 2),
  ('hogar', 'pintura', 'Pintura', 3),
  ('hogar', 'carpinteria', 'Carpintería', 4),
  ('hogar', 'cerrajeria', 'Cerrajería', 5),
  ('hogar', 'albanileria', 'Albañilería', 6),
  ('hogar', 'aire-acondicionado', 'Aire acondicionado', 7),
  ('eventos', 'wedding-planner', 'Wedding planner', 1),
  ('eventos', 'fotografia', 'Fotografía y video', 2),
  ('eventos', 'dj-musica', 'DJ y música', 3),
  ('eventos', 'banquetes', 'Banquetes', 4),
  ('eventos', 'decoracion', 'Decoración', 5),
  ('panaderias', 'pasteles', 'Pasteles por encargo', 1),
  ('panaderias', 'pan-artesanal', 'Pan artesanal', 2),
  ('salud', 'medico-general', 'Médico general', 1),
  ('salud', 'dentista', 'Dentista', 2),
  ('salud', 'psicologia', 'Psicología', 3),
  ('salud', 'nutricion', 'Nutrición', 4),
  ('salud', 'fisioterapia', 'Fisioterapia', 5),
  ('belleza', 'estetica', 'Estética', 1),
  ('belleza', 'barberia', 'Barbería', 2),
  ('belleza', 'unas', 'Uñas', 3),
  ('autos', 'mecanica-general', 'Mecánica general', 1),
  ('autos', 'hojalateria', 'Hojalatería y pintura', 2),
  ('tecnologia', 'celulares', 'Celulares', 1),
  ('tecnologia', 'computadoras', 'Computadoras', 2),
  ('clases', 'idiomas', 'Idiomas', 1),
  ('clases', 'regularizacion', 'Regularización escolar', 2),
  ('clases', 'musica', 'Música', 3),
  ('mascotas', 'veterinaria', 'Veterinaria', 1),
  ('mascotas', 'estetica-canina', 'Estética canina', 2)
) as s(parent, slug, name, sort)
join public.categories c on c.slug = s.parent
on conflict (slug) do nothing;

-- ── Perfiles ────────────────────────────────────────────────────────────────
-- Toda cuenta es usuario. Es profesional si tiene una fila en pros, y administrador si is_admin.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text not null default '',
  avatar_path text,
  is_admin boolean not null default false,
  blocked boolean not null default false,
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, phone, terms_accepted_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    case when new.raw_user_meta_data ? 'terms' then now() end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Cuentas creadas antes de correr este archivo.
insert into public.profiles (id, full_name, email, phone)
select u.id, coalesce(u.raw_user_meta_data ->> 'full_name', ''), coalesce(u.email, ''), coalesce(u.raw_user_meta_data ->> 'phone', '')
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

-- ── Profesionales ───────────────────────────────────────────────────────────
-- Un perfil profesional por cuenta: una persona (electricista, abogada) o un negocio (panadería).
create table if not exists public.pros (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles (id) on delete cascade,
  kind text not null default 'persona' check (kind in ('persona', 'negocio')),
  name text not null check (length(trim(name)) between 2 and 80),
  -- Una línea bajo el nombre: "Abogada familiar", "Electricista certificado".
  headline text not null default '' check (length(headline) <= 100),
  about text not null default '' check (length(about) <= 3000),
  avatar_path text,
  cover_path text,
  phone text not null default '',
  whatsapp text not null default '',
  public_email text not null default '',
  website text not null default '',
  instagram text not null default '',
  facebook text not null default '',
  -- Cédula o licencia profesional (opcional; el administrador la revisa para verificar).
  license text not null default '',
  years_experience int not null default 0 check (years_experience between 0 and 80),
  address text not null default '',
  city text not null default '',
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  -- false = en el mapa sale una ubicación aproximada (~1 km) y no se muestra la dirección (quien trabaja en casa).
  show_exact_location boolean not null default true,
  -- Las horas de pro_hours son de esta zona horaria.
  timezone text not null default 'America/Mexico_City',
  -- Dónde atiende: en su local/oficina, a domicilio o en línea (videollamada).
  modes text[] not null default '{local}' check (modes <@ array['local', 'domicilio', 'en_linea'] and cardinality(modes) > 0),
  -- A domicilio: hasta qué distancia va y cuántos minutos de traslado se apartan antes y después de la cita.
  home_radius_km numeric(5, 1) not null default 10 check (home_radius_km between 0.5 and 200),
  travel_min int not null default 30 check (travel_min between 0 and 240),
  -- Agenda: true = las citas quedan aceptadas solas; false = el profesional acepta o rechaza cada una.
  auto_accept boolean not null default false,
  -- Con cuánta anticipación mínima se puede agendar y hasta cuántos días adelante.
  min_notice_min int not null default 120 check (min_notice_min between 0 and 10080),
  max_days_ahead int not null default 60 check (max_days_ahead between 1 and 365),
  -- Cada cuántos minutos se ofrecen horarios (9:00, 9:30, 10:00…).
  slot_step_min int not null default 30 check (slot_step_min in (10, 15, 20, 30, 45, 60, 90, 120)),
  -- Plan de pago: plan_until null con plan de pago = regalado por el administrador sin vencimiento.
  plan text not null default 'free' references public.plans (id) on update cascade,
  plan_until timestamptz,
  verified boolean not null default false,
  -- active: el profesional pausa su perfil; suspended: lo suspende el administrador (solo él lo quita).
  active boolean not null default true,
  suspended boolean not null default false,
  rating_avg numeric(3, 2) not null default 0,
  rating_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pros_geo on public.pros (lat, lng);

-- Categorías y subcategorías en las que aparece el profesional (elige varias).
create table if not exists public.pro_categories (
  pro_id uuid not null references public.pros (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  primary key (pro_id, category_id)
);
create index if not exists pro_categories_category on public.pro_categories (category_id);

-- Cliente de Stripe de cada profesional que paga. Solo el servidor la lee y escribe (sin políticas).
create table if not exists public.billing (
  pro_id uuid primary key references public.pros (id) on delete cascade,
  stripe_customer_id text not null,
  stripe_subscription_id text,
  status text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists billing_customer on public.billing (stripe_customer_id);

-- Servicios que ofrece: lo que el usuario elige al agendar.
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  name text not null check (length(trim(name)) between 2 and 80),
  description text not null default '' check (length(description) <= 1000),
  -- fijo: cuesta price; desde: a partir de price; cotizar: el precio se acuerda en la cita (price null).
  price_type text not null default 'fijo' check (price_type in ('fijo', 'desde', 'cotizar')),
  price numeric(10, 2) check (price >= 0),
  duration_min int not null default 60 check (duration_min between 10 and 720),
  -- Dónde se da este servicio (subconjunto de los modos del profesional).
  modes text[] not null default '{local}' check (modes <@ array['local', 'domicilio', 'en_linea'] and cardinality(modes) > 0),
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  check (price_type = 'cotizar' or price is not null)
);
create index if not exists services_pro on public.services (pro_id, sort);

-- Horario semanal: varios rangos por día (0 = domingo … 6 = sábado) para poder poner descansos.
create table if not exists public.pro_hours (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros (id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  starts time not null,
  ends time not null check (ends > starts)
);
create index if not exists pro_hours_pro on public.pro_hours (pro_id, weekday);

-- Días u horas sin servicio (vacaciones, permisos).
create table if not exists public.time_off (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  reason text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists time_off_pro on public.time_off (pro_id, starts_at);

-- Fotos de sus trabajos.
create table if not exists public.pro_photos (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros (id) on delete cascade,
  path text not null,
  caption text not null default '' check (length(caption) <= 200),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists pro_photos_pro on public.pro_photos (pro_id, sort);

-- ── Citas ───────────────────────────────────────────────────────────────────
-- pendiente → (el profesional) aceptada | rechazada; sin respuesta a tiempo → expirada.
-- aceptada → (el usuario marca que asistió) → (el profesional) completada | no_asistio → el usuario califica.
-- pendiente o aceptada → cancelada (cualquiera de los dos).
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros (id) on delete cascade,
  -- Usuario con cuenta, o solo nombre y teléfono si el profesional la registró a mano.
  client_id uuid references public.profiles (id) on delete set null,
  client_name text not null default '',
  client_phone text not null default '',
  -- Copia del servicio al agendar (si después cambia el precio, la cita conserva el suyo).
  service_id uuid references public.services (id) on delete set null,
  service_name text not null default '',
  price_type text not null default 'fijo' check (price_type in ('fijo', 'desde', 'cotizar')),
  price numeric(10, 2) check (price >= 0),
  -- Lo que se cobró al final (lo anota el profesional al terminar; informativo, el pago es fuera de Akos).
  final_price numeric(10, 2) check (final_price >= 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  mode text not null default 'local' check (mode in ('local', 'domicilio', 'en_linea')),
  -- A domicilio: dirección del usuario. En línea: el enlace lo comparte el profesional en pro_message.
  address text not null default '',
  lat double precision,
  lng double precision,
  -- Tiempo que ocupa en la agenda (a domicilio suma el traslado antes y después). Lo pone appointments_block.
  block_start timestamptz not null,
  block_end timestamptz not null,
  status text not null default 'pendiente'
    check (status in ('pendiente', 'aceptada', 'rechazada', 'cancelada', 'expirada', 'completada', 'no_asistio')),
  -- Hasta cuándo puede responder el profesional una cita pendiente.
  respond_by timestamptz,
  responded_at timestamptz,
  notes text not null default '' check (length(notes) <= 1000),
  -- Mensaje del profesional al aceptar o rechazar (motivo, enlace de videollamada, indicaciones).
  pro_message text not null default '' check (length(pro_message) <= 1000),
  -- El usuario marcó "asistí / ya estoy aquí".
  client_attended_at timestamptz,
  cancelled_by uuid references public.profiles (id) on delete set null,
  cancel_reason text not null default '',
  completed_at timestamptz,
  reminded_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (mode <> 'domicilio' or (lat is not null and lng is not null))
);
create index if not exists appointments_client on public.appointments (client_id, starts_at desc);
create index if not exists appointments_pro on public.appointments (pro_id, starts_at);
create index if not exists appointments_status on public.appointments (status, respond_by);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'appointments_no_overlap') then
    alter table public.appointments add constraint appointments_no_overlap
      exclude using gist (pro_id with =, tstzrange(block_start, block_end) with &&)
      where (status in ('pendiente', 'aceptada', 'completada'));
  end if;
end $$;

-- Lo que ocupa la cita en la agenda: a domicilio suma el traslado del profesional antes y después.
create or replace function public.appointments_block()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  travel int := case when new.mode = 'domicilio'
    then coalesce((select travel_min from public.pros where id = new.pro_id), 0) else 0 end;
begin
  new.block_start := new.starts_at - make_interval(mins => travel);
  new.block_end := new.ends_at + make_interval(mins => travel);
  return new;
end $$;
drop trigger if exists appointments_block on public.appointments;
create trigger appointments_block before insert or update of starts_at, ends_at, mode on public.appointments
  for each row execute function public.appointments_block();

-- Una reseña por cita completada.
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique references public.appointments (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  pro_id uuid not null references public.pros (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text not null default '' check (length(comment) <= 1000),
  reply text not null default '',
  replied_at timestamptz,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists reviews_pro on public.reviews (pro_id, created_at desc);

-- Reportes de usuarios sobre un profesional o una reseña (los revisa el administrador).
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  pro_id uuid references public.pros (id) on delete cascade,
  review_id uuid references public.reviews (id) on delete cascade,
  reason text not null check (length(trim(reason)) between 5 and 1000),
  status text not null default 'abierto' check (status in ('abierto', 'resuelto', 'descartado')),
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  check (pro_id is not null or review_id is not null)
);
create index if not exists reports_status on public.reports (status, created_at desc);

-- ── Favoritos, avisos, push ─────────────────────────────────────────────────
create table if not exists public.favorites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  pro_id uuid not null references public.pros (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, pro_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null default '',
  -- { "url": "/panel/citas", ... } para abrir la pantalla correcta. Las que empiezan con /profesional
  -- van a la app de profesionales; las demás a la app de usuarios.
  data jsonb not null default '{}',
  read_at timestamptz,
  pushed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user on public.notifications (user_id, created_at desc);
create index if not exists notifications_unpushed on public.notifications (created_at) where pushed_at is null;

create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null default '',
  app text not null default 'usuario' check (app in ('usuario', 'profesional')),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user on public.push_tokens (user_id);

-- ════════════════════════════════════════════════════════════════════════════
-- Funciones de apoyo
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

-- Mi perfil profesional (null si no tengo).
create or replace function public.my_pro_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.pros where owner_id = auth.uid()
$$;

-- Dueño del perfil profesional (o administrador).
create or replace function public.is_pro_owner(p_pro uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pros where id = p_pro and owner_id = auth.uid()) or public.is_admin()
$$;

-- Plan vigente de un profesional (si venció, el gratis).
create or replace function public.pro_plan(p_pro uuid)
returns public.plans language sql stable security definer set search_path = public as $$
  select p.* from public.plans p
  where p.id = coalesce(
    (select s.plan from public.pros s where s.id = p_pro and (s.plan_until is null or s.plan_until > now())),
    'free')
$$;

-- Avisa a una persona (aparece en la campana y llega como push).
create or replace function public.notify(p_user uuid, p_title text, p_body text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, title, body, data)
  select p_user, p_title, p_body, coalesce(p_data, '{}') where p_user is not null
$$;

-- Fecha y hora legible en la zona del profesional, para los avisos.
create or replace function public.local_label(p_at timestamptz, p_tz text)
returns text language sql immutable as $$
  select to_char(p_at at time zone coalesce(p_tz, 'America/Mexico_City'), 'DD/MM/YYYY HH24:MI')
$$;

create or replace function public.distance_km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 6371 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ))
$$;

-- Categoría y todas sus subcategorías (para buscar por "Abogados" y encontrar a la abogada penal).
create or replace function public.category_family(p_category uuid)
returns setof uuid language sql stable set search_path = public as $$
  select id from public.categories where id = p_category or parent_id = p_category
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Reglas (disparadores)
-- ════════════════════════════════════════════════════════════════════════════

-- El usuario no puede darse permisos de administrador ni desbloquearse.
create or replace function public.profiles_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.is_admin := old.is_admin;
    new.blocked := old.blocked;
    new.email := old.email;
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles for each row execute function public.profiles_guard();

-- Plan, verificación y calificación solo los cambia el servidor (Stripe), el administrador o los disparadores.
create or replace function public.pros_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null or public.is_admin() or pg_trigger_depth() > 1 then return new; end if;
  if tg_op = 'INSERT' then
    new.owner_id := auth.uid();
    new.plan := 'free';
    new.plan_until := null;
    new.verified := false;
    new.suspended := false;
    new.rating_avg := 0;
    new.rating_count := 0;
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
  end if;
  return new;
end $$;
drop trigger if exists pros_guard on public.pros;
create trigger pros_guard before insert or update on public.pros for each row execute function public.pros_guard();

-- Un servicio solo se da en modos que el profesional ofrece.
create or replace function public.services_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pro_modes text[] := (select modes from public.pros where id = new.pro_id);
begin
  if not (new.modes <@ pro_modes) then
    raise exception 'Este servicio usa un lugar de atención que no tienes activado en tu perfil.';
  end if;
  if new.price_type = 'cotizar' then new.price := null; end if;
  if (select count(*) from public.services where pro_id = new.pro_id and id <> new.id) >= 100 then
    raise exception 'Puedes tener hasta 100 servicios.';
  end if;
  return new;
end $$;
drop trigger if exists services_guard on public.services;
create trigger services_guard before insert or update on public.services
  for each row execute function public.services_guard();

-- Al quitar un modo del perfil, los servicios lo pierden (y si se quedan sin ninguno, toman los del perfil).
create or replace function public.pros_modes_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.modes is distinct from old.modes then
    update public.services set modes = coalesce(
      nullif(array(select m from unnest(modes) m where m = any (new.modes)), '{}'), new.modes)
    where pro_id = new.id and not (modes <@ new.modes);
  end if;
  return null;
end $$;
drop trigger if exists pros_modes_sync on public.pros;
create trigger pros_modes_sync after update of modes on public.pros
  for each row execute function public.pros_modes_sync();

-- Horario: los rangos del mismo día no se pueden encimar.
create or replace function public.pro_hours_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  clash public.pro_hours;
begin
  select * into clash from public.pro_hours
  where pro_id = new.pro_id and weekday = new.weekday and id <> new.id and starts < new.ends and new.starts < ends
  limit 1;
  if found then
    raise exception 'Ese horario se encima con el de % a % del mismo día.', to_char(clash.starts, 'HH24:MI'), to_char(clash.ends, 'HH24:MI');
  end if;
  return new;
end $$;
drop trigger if exists pro_hours_guard on public.pro_hours;
create trigger pro_hours_guard before insert or update on public.pro_hours
  for each row execute function public.pro_hours_guard();

-- Hasta 60 fotos de trabajos.
create or replace function public.pro_photos_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.pro_photos where pro_id = new.pro_id) >= 60 then
    raise exception 'Puedes subir hasta 60 fotos. Borra alguna para subir otra.';
  end if;
  return new;
end $$;
drop trigger if exists pro_photos_guard on public.pro_photos;
create trigger pro_photos_guard before insert on public.pro_photos
  for each row execute function public.pro_photos_guard();

-- Promedio de calificación del profesional (sin las reseñas ocultas por el administrador).
create or replace function public.reviews_aggregate()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pro uuid := coalesce(new.pro_id, old.pro_id);
begin
  update public.pros set (rating_avg, rating_count) = (
    select coalesce(round(avg(rating), 2), 0), count(*) from public.reviews where pro_id = pro and not hidden)
  where id = pro;
  return null;
end $$;
drop trigger if exists reviews_aggregate on public.reviews;
create trigger reviews_aggregate after insert or update of rating, hidden or delete on public.reviews
  for each row execute function public.reviews_aggregate();

-- Avisos de citas a la otra parte.
create or replace function public.appointments_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p public.pros;
  who text := coalesce(nullif((select full_name from public.profiles where id = new.client_id), ''), nullif(new.client_name, ''), 'Un usuario');
  label text;
begin
  select * into p from public.pros where id = new.pro_id;
  label := coalesce(nullif(new.service_name, ''), 'Cita') || ' · ' || public.local_label(new.starts_at, p.timezone);
  if tg_op = 'INSERT' then
    if new.created_by is distinct from p.owner_id then
      perform public.notify(p.owner_id,
        case when new.status = 'pendiente' then 'Nueva solicitud de cita' else 'Nueva cita' end,
        who || ' · ' || label, jsonb_build_object('url', '/profesional/agenda', 'appointment_id', new.id));
    elsif new.client_id is not null then
      perform public.notify(new.client_id, 'Te agendaron una cita', p.name || ' · ' || label,
        jsonb_build_object('url', '/panel/citas', 'appointment_id', new.id));
    end if;
    return null;
  end if;
  if new.status = old.status then return null; end if;
  if new.status = 'aceptada' and old.status = 'pendiente' then
    perform public.notify(new.client_id, 'Cita confirmada', p.name || ' · ' || label
      || case when new.pro_message <> '' then ' · ' || left(new.pro_message, 120) else '' end,
      jsonb_build_object('url', '/panel/citas', 'appointment_id', new.id));
  elsif new.status = 'rechazada' then
    perform public.notify(new.client_id, 'Tu cita no fue aceptada', p.name || ' · ' || label
      || case when new.pro_message <> '' then ' · ' || left(new.pro_message, 120) else '' end,
      jsonb_build_object('url', '/panel/citas', 'appointment_id', new.id));
  elsif new.status = 'expirada' then
    perform public.notify(new.client_id, 'Tu solicitud venció', p.name || ' no respondió a tiempo. Puedes agendar con alguien más.',
      jsonb_build_object('url', '/panel/citas', 'appointment_id', new.id));
  elsif new.status = 'cancelada' then
    if new.cancelled_by is distinct from new.client_id then
      perform public.notify(new.client_id, 'Tu cita fue cancelada', p.name || ' · ' || label
        || case when new.cancel_reason <> '' then ' · ' || new.cancel_reason else '' end,
        jsonb_build_object('url', '/panel/citas', 'appointment_id', new.id));
    end if;
    if new.cancelled_by is distinct from p.owner_id then
      perform public.notify(p.owner_id, 'Cita cancelada', who || ' · ' || label
        || case when new.cancel_reason <> '' then ' · ' || new.cancel_reason else '' end,
        jsonb_build_object('url', '/profesional/agenda', 'appointment_id', new.id));
    end if;
  elsif new.status = 'completada' then
    perform public.notify(new.client_id, '¿Qué tal te fue?', 'Califica a ' || p.name,
      jsonb_build_object('url', '/panel/citas', 'appointment_id', new.id, 'rate', true));
  end if;
  return null;
end $$;
drop trigger if exists appointments_notify on public.appointments;
create trigger appointments_notify after insert or update of status on public.appointments
  for each row execute function public.appointments_notify();

-- Avisa al profesional de cada reseña nueva.
create or replace function public.reviews_notify()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify((select owner_id from public.pros where id = new.pro_id),
    'Nueva calificación: ' || repeat('★', new.rating), left(new.comment, 140),
    jsonb_build_object('url', '/profesional/resenas', 'review_id', new.id));
  return null;
end $$;
drop trigger if exists reviews_notify on public.reviews;
create trigger reviews_notify after insert on public.reviews
  for each row execute function public.reviews_notify();

-- ════════════════════════════════════════════════════════════════════════════
-- Vistas públicas (sin datos privados: plan, cédula, ubicación exacta si se pidió ocultarla)
-- ════════════════════════════════════════════════════════════════════════════

drop view if exists public.pro_cards;
create view public.pro_cards as
select p.id, p.kind, p.name, p.headline, p.about, p.avatar_path, p.cover_path,
  p.phone, p.whatsapp, p.public_email, p.website, p.instagram, p.facebook, p.years_experience,
  case when p.show_exact_location then p.address else '' end as address, p.city,
  case when p.show_exact_location then p.lat else round(p.lat::numeric, 2)::double precision end as lat,
  case when p.show_exact_location then p.lng else round(p.lng::numeric, 2)::double precision end as lng,
  p.show_exact_location, p.timezone, p.modes, p.home_radius_km, p.auto_accept, p.verified,
  (public.pro_plan(p.id)).search_boost > 0 as featured,
  p.license <> '' as has_license,
  p.rating_avg, p.rating_count, p.created_at,
  coalesce((select array_agg(pc.category_id) from public.pro_categories pc where pc.pro_id = p.id), '{}') as category_ids
from public.pros p
join public.profiles o on o.id = p.owner_id
where p.active and not p.suspended and not o.blocked;

-- Reseñas con el nombre de pila de quien la escribió.
drop view if exists public.review_cards;
create view public.review_cards as
select r.id, r.pro_id, r.rating, r.comment, r.reply, r.replied_at, r.created_at,
  split_part(coalesce(nullif(p.full_name, ''), 'Usuario'), ' ', 1) as client_name, p.avatar_path as client_avatar,
  a.service_name
from public.reviews r
left join public.profiles p on p.id = r.client_id
left join public.appointments a on a.id = r.appointment_id
where not r.hidden;

-- ════════════════════════════════════════════════════════════════════════════
-- Operaciones (RPC)
-- ════════════════════════════════════════════════════════════════════════════

-- Búsqueda de profesionales para el mapa y la lista.
-- p_lat/p_lng: ubicación del usuario (null = sin distancia: no filtra por radio).
-- p_query: nombre, titular, ciudad, servicios o nombre de categoría. p_category: categoría (incluye sus
-- subcategorías) o subcategoría. p_mode: local | domicilio | en_linea (domicilio: que llegue hasta el usuario).
-- p_sort: relevancia (los de plan de pago primero, luego cercanía), distancia, calificacion.
drop function if exists public.search_pros(double precision, double precision, double precision, text, uuid, text, numeric, text, int);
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
    where (p_category is null or exists (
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
    b.rating_avg, b.rating_count, b.verified, b.boost > 0, b.modes,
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

-- Horarios libres de un día para un servicio: cada slot_step_min dentro del horario del profesional, sin
-- encimarse con otras citas (pendientes, aceptadas o completadas, con traslados) ni con días libres, respetando
-- la anticipación mínima y los días hacia adelante. A domicilio aparta también el traslado antes y después.
drop function if exists public.available_slots(uuid, date, uuid, text, int);
create or replace function public.available_slots(
  p_pro uuid, p_date date, p_service uuid default null, p_mode text default 'local', p_duration int default null)
returns table (slot timestamptz)
language sql stable security definer set search_path = public as $$
  with p as (
    select pr.*,
      coalesce(p_duration, (select s.duration_min from public.services s where s.id = p_service and s.pro_id = pr.id), 60) as dur,
      case when p_mode = 'domicilio' then pr.travel_min else 0 end as travel
    from public.pros pr join public.profiles o on o.id = pr.owner_id
    where pr.id = p_pro and pr.active and not pr.suspended and not o.blocked
      and coalesce(p_mode, 'local') = any (pr.modes)
  ),
  candidates as (
    select p.id, p.dur, p.travel, p.min_notice_min, p.max_days_ahead, (t at time zone p.timezone) as slot
    from p
    join public.pro_hours h on h.pro_id = p.id and h.weekday = extract(dow from p_date)::int
    cross join lateral generate_series(p_date + h.starts, p_date + h.ends - make_interval(mins => p.dur),
      make_interval(mins => p.slot_step_min)) as t
    where h.ends - h.starts >= make_interval(mins => p.dur)
  )
  select distinct c.slot
  from candidates c
  where c.slot >= now() + make_interval(mins => greatest(c.min_notice_min, c.travel))
    and c.slot < now() + make_interval(days => c.max_days_ahead)
    and not exists (
      select 1 from public.appointments a
      where a.pro_id = c.id and a.status in ('pendiente', 'aceptada', 'completada')
        and a.block_start < c.slot + make_interval(mins => c.dur + c.travel)
        and c.slot - make_interval(mins => c.travel) < a.block_end)
    and not exists (
      select 1 from public.time_off o
      where o.pro_id = c.id and o.starts_at < c.slot + make_interval(mins => c.dur) and c.slot < o.ends_at)
  order by c.slot
$$;

-- El usuario agenda. Queda pendiente (o aceptada si el profesional acepta todo solo). A domicilio pide
-- dirección dentro del radio del profesional. El usuario no puede tener dos citas que se encimen ni más de 5 por venir.
drop function if exists public.book_appointment(uuid, uuid, timestamptz, text, text, text, double precision, double precision);
create or replace function public.book_appointment(
  p_pro uuid, p_service uuid, p_starts_at timestamptz, p_mode text default 'local', p_notes text default '',
  p_address text default '', p_lat double precision default null, p_lng double precision default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  pr public.pros;
  sv public.services;
  v_mode text := coalesce(nullif(p_mode, ''), 'local');
  v_address text := left(trim(coalesce(p_address, '')), 300);
  v_lat double precision := p_lat;
  v_lng double precision := p_lng;
  new_id uuid;
begin
  if me is null then raise exception 'Inicia sesión para agendar.'; end if;
  if (select blocked from public.profiles where id = me) then raise exception 'Tu cuenta está bloqueada.'; end if;
  select * into pr from public.pros where id = p_pro;
  if pr.id is null or not pr.active or pr.suspended then raise exception 'Este profesional no está disponible.'; end if;
  if pr.owner_id = me then raise exception 'No puedes agendar contigo mismo.'; end if;
  select * into sv from public.services where id = p_service and pro_id = pr.id and active;
  if sv.id is null then raise exception 'Ese servicio ya no está disponible.'; end if;
  if v_mode not in ('local', 'domicilio', 'en_linea') or not (v_mode = any (sv.modes)) or not (v_mode = any (pr.modes)) then
    raise exception 'Este servicio no se da de esa forma.';
  end if;
  if (select count(*) from public.appointments where client_id = me and status in ('pendiente', 'aceptada') and starts_at > now()) >= 5 then
    raise exception 'Ya tienes 5 citas por venir. Cancela alguna para agendar otra.';
  end if;

  if v_mode = 'domicilio' then
    if v_lat is null or v_lng is null or v_address = '' then raise exception 'Escribe la dirección donde quieres el servicio.'; end if;
    if public.distance_km(pr.lat, pr.lng, v_lat, v_lng) > pr.home_radius_km then
      raise exception 'Tu dirección está fuera de la zona que cubre este profesional (% km).', pr.home_radius_km;
    end if;
  else
    v_address := '';
    v_lat := null;
    v_lng := null;
  end if;

  if exists (select 1 from public.appointments a where a.client_id = me and a.status in ('pendiente', 'aceptada')
      and a.starts_at < p_starts_at + make_interval(mins => sv.duration_min) and p_starts_at < a.ends_at) then
    raise exception 'Ya tienes otra cita a esa hora.';
  end if;

  if not exists (select 1 from public.available_slots(pr.id, (p_starts_at at time zone pr.timezone)::date, sv.id, v_mode) s
      where s.slot = p_starts_at) then
    raise exception 'Ese horario ya no está disponible. Elige otro.';
  end if;

  begin
    insert into public.appointments (pro_id, client_id, client_name, client_phone, service_id, service_name, price_type, price,
      starts_at, ends_at, mode, address, lat, lng, status, respond_by, responded_at, notes, created_by)
    select pr.id, me, p.full_name, p.phone, sv.id, sv.name, sv.price_type, sv.price,
      p_starts_at, p_starts_at + make_interval(mins => sv.duration_min), v_mode, v_address, v_lat, v_lng,
      case when pr.auto_accept then 'aceptada' else 'pendiente' end,
      case when pr.auto_accept then null else least(p_starts_at, now() + interval '24 hours') end,
      case when pr.auto_accept then now() end,
      left(coalesce(p_notes, ''), 1000), me
    from public.profiles p where p.id = me
    returning id into new_id;
  exception when exclusion_violation then
    raise exception 'Ese horario se acaba de ocupar. Elige otro.';
  end;
  return new_id;
end $$;

-- El profesional registra una cita a mano (alguien que llamó o llegó). Queda aceptada. No revisa su horario
-- (puede atender fuera de él) pero sí que no choque con otra cita.
drop function if exists public.pro_book(timestamptz, uuid, text, text, int, numeric, text, text, text);
create or replace function public.pro_book(
  p_starts_at timestamptz, p_service uuid default null, p_client_name text default '', p_client_phone text default '',
  p_duration int default null, p_price numeric default null, p_notes text default '', p_mode text default 'local',
  p_address text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  pr public.pros;
  sv public.services;
  new_id uuid;
begin
  select * into pr from public.pros where owner_id = auth.uid();
  if pr.id is null then raise exception 'Primero crea tu perfil profesional.'; end if;
  if coalesce(p_mode, 'local') not in ('local', 'domicilio', 'en_linea') then raise exception 'Lugar no válido.'; end if;
  if trim(coalesce(p_client_name, '')) = '' then raise exception 'Escribe el nombre de la persona.'; end if;
  if p_service is not null then
    select * into sv from public.services where id = p_service and pro_id = pr.id;
    if sv.id is null then raise exception 'Ese servicio no es tuyo.'; end if;
  end if;
  begin
    insert into public.appointments (pro_id, client_name, client_phone, service_id, service_name, price_type, price,
      starts_at, ends_at, mode, address, status, responded_at, notes, created_by)
    values (pr.id, left(trim(p_client_name), 80), left(coalesce(p_client_phone, ''), 30), sv.id, coalesce(sv.name, ''),
      coalesce(sv.price_type, 'fijo'), coalesce(p_price, sv.price),
      p_starts_at, p_starts_at + make_interval(mins => coalesce(p_duration, sv.duration_min, 60)),
      coalesce(p_mode, 'local'), case when p_mode = 'domicilio' then left(coalesce(p_address, ''), 300) else '' end,
      'aceptada', now(), left(coalesce(p_notes, ''), 1000), auth.uid())
    returning id into new_id;
  exception
    when exclusion_violation then raise exception 'Ya tienes una cita a esa hora (contando traslados).';
    when check_violation then raise exception 'Datos de la cita no válidos.';
  end;
  return new_id;
end $$;

-- El profesional acepta o rechaza una cita pendiente (con un mensaje opcional: indicaciones, enlace, motivo).
create or replace function public.respond_appointment(p_id uuid, p_accept boolean, p_message text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  a public.appointments;
begin
  select * into a from public.appointments where id = p_id for update;
  if a.id is null or not public.is_pro_owner(a.pro_id) then raise exception 'Esa cita no existe.'; end if;
  if a.status <> 'pendiente' then raise exception 'Esta cita ya fue respondida.'; end if;
  if p_accept and a.starts_at <= now() then raise exception 'La hora de esta cita ya pasó.'; end if;
  update public.appointments set
    status = case when p_accept then 'aceptada' else 'rechazada' end,
    pro_message = left(coalesce(p_message, ''), 1000),
    responded_at = now()
  where id = p_id;
end $$;

-- Cancelar: el usuario (antes de la hora) o el profesional, si está pendiente o aceptada.
create or replace function public.cancel_appointment(p_id uuid, p_reason text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  a public.appointments;
  is_pro boolean;
begin
  select * into a from public.appointments where id = p_id for update;
  if a.id is null then raise exception 'Esa cita no existe.'; end if;
  is_pro := public.is_pro_owner(a.pro_id);
  if not (is_pro or a.client_id = auth.uid()) then raise exception 'Esa cita no existe.'; end if;
  if a.status not in ('pendiente', 'aceptada') then raise exception 'Esta cita ya no se puede cancelar.'; end if;
  if not is_pro and a.starts_at <= now() then raise exception 'La cita ya empezó; avísale directamente al profesional.'; end if;
  update public.appointments set status = 'cancelada', cancelled_by = auth.uid(), cancel_reason = left(coalesce(p_reason, ''), 300)
  where id = p_id;
end $$;

-- El usuario marca que asistió (desde 30 minutos antes de la hora). Si el profesional no la termina,
-- el cron la da por completada 24 horas después de la hora de término.
create or replace function public.confirm_attendance(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  a public.appointments;
begin
  select * into a from public.appointments where id = p_id for update;
  if a.id is null or a.client_id is distinct from auth.uid() then raise exception 'Esa cita no existe.'; end if;
  if a.status <> 'aceptada' then raise exception 'Solo puedes marcar asistencia en una cita aceptada.'; end if;
  if now() < a.starts_at - interval '30 minutes' then raise exception 'Podrás marcar tu asistencia 30 minutos antes de la cita.'; end if;
  update public.appointments set client_attended_at = coalesce(client_attended_at, now()) where id = p_id;
  if a.client_attended_at is null then
    perform public.notify((select owner_id from public.pros where id = a.pro_id), 'Tu cliente llegó',
      coalesce(nullif(a.client_name, ''), 'Tu cliente') || ' marcó que ya está en su cita.',
      jsonb_build_object('url', '/profesional/agenda', 'appointment_id', a.id));
  end if;
end $$;

-- El profesional termina la cita (completada, con lo que cobró) o marca que no llegó.
create or replace function public.finish_appointment(p_id uuid, p_status text, p_final_price numeric default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  a public.appointments;
begin
  select * into a from public.appointments where id = p_id for update;
  if a.id is null or not public.is_pro_owner(a.pro_id) then raise exception 'Esa cita no existe.'; end if;
  if p_status not in ('completada', 'no_asistio') then raise exception 'Estado no válido.'; end if;
  if a.status not in ('aceptada', 'completada', 'no_asistio') then raise exception 'Esta cita no está aceptada.'; end if;
  if a.starts_at > now() + interval '30 minutes' then raise exception 'La cita todavía no empieza.'; end if;
  if p_status = 'no_asistio' and a.client_attended_at is not null then
    raise exception 'El cliente marcó que sí asistió. Si no fue así, repórtalo a soporte.';
  end if;
  update public.appointments set
    status = p_status,
    final_price = case when p_status = 'completada' and coalesce(p_final_price, a.final_price, a.price) is not null
      then greatest(coalesce(p_final_price, a.final_price, a.price), 0) end,
    completed_at = case when p_status = 'completada' then coalesce(a.completed_at, now()) end
  where id = p_id;
end $$;

-- Reseña del usuario sobre una cita completada (una sola; se puede corregir).
create or replace function public.rate_appointment(p_id uuid, p_rating int, p_comment text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  a public.appointments;
begin
  select * into a from public.appointments where id = p_id;
  if a.id is null or a.client_id is distinct from auth.uid() then raise exception 'Esa cita no existe.'; end if;
  if a.status <> 'completada' then raise exception 'Solo puedes calificar citas terminadas.'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'La calificación va de 1 a 5.'; end if;
  insert into public.reviews (appointment_id, client_id, pro_id, rating, comment)
  values (a.id, a.client_id, a.pro_id, p_rating, left(coalesce(p_comment, ''), 1000))
  on conflict (appointment_id) do update set rating = excluded.rating, comment = excluded.comment;
end $$;

create or replace function public.reply_review(p_id uuid, p_reply text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.reviews set reply = left(coalesce(p_reply, ''), 1000), replied_at = now()
  where id = p_id and public.is_pro_owner(pro_id);
  if not found then raise exception 'No puedes responder esta reseña.'; end if;
end $$;

-- Resumen del profesional entre dos fechas (incluidas): citas por estado, lo cobrado y calificación.
create or replace function public.pro_stats(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  pr public.pros;
  t_from timestamptz;
  t_to timestamptz;
begin
  select * into pr from public.pros where owner_id = auth.uid();
  if pr.id is null then raise exception 'Primero crea tu perfil profesional.'; end if;
  t_from := p_from::timestamp at time zone pr.timezone;
  t_to := (p_to + 1)::timestamp at time zone pr.timezone;
  return jsonb_build_object(
    'from', p_from, 'to', p_to,
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (
      select status, count(*) as n from public.appointments
      where pro_id = pr.id and starts_at >= t_from and starts_at < t_to group by status) x),
    'earned', (select coalesce(sum(final_price), 0) from public.appointments
      where pro_id = pr.id and status = 'completada' and starts_at >= t_from and starts_at < t_to),
    'pending_now', (select count(*) from public.appointments where pro_id = pr.id and status = 'pendiente' and starts_at > now()),
    'upcoming', (select count(*) from public.appointments where pro_id = pr.id and status = 'aceptada' and starts_at > now()),
    'new_clients', (select count(distinct client_id) from public.appointments a
      where a.pro_id = pr.id and a.client_id is not null and a.starts_at >= t_from and a.starts_at < t_to
        and not exists (select 1 from public.appointments b where b.pro_id = pr.id and b.client_id = a.client_id and b.starts_at < t_from)),
    'rating_avg', pr.rating_avg, 'rating_count', pr.rating_count,
    'favorites', (select count(*) from public.favorites where pro_id = pr.id),
    'by_day', (select coalesce(jsonb_agg(row_to_json(z) order by z.day), '[]') from (
      select (starts_at at time zone pr.timezone)::date as day, count(*) as appointments,
        coalesce(sum(final_price) filter (where status = 'completada'), 0) as earned
      from public.appointments where pro_id = pr.id and starts_at >= t_from and starts_at < t_to
        and status in ('aceptada', 'completada', 'no_asistio')
      group by 1) z),
    'top_services', (select coalesce(jsonb_agg(row_to_json(z)), '[]') from (
      select service_name as name, count(*) as times from public.appointments
      where pro_id = pr.id and status = 'completada' and starts_at >= t_from and starts_at < t_to and service_name <> ''
      group by service_name order by count(*) desc limit 8) z)
  );
end $$;

-- Tareas periódicas (las llama el cron del servidor cada hora):
-- recordatorio ~1 día antes, pendientes sin respuesta → expirada, aceptadas con asistencia del usuario
-- que el profesional no cerró en 24 h → completada.
create or replace function public.run_jobs()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  n_rem int;
  n_exp int;
  n_done int;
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

  return jsonb_build_object('reminders', n_rem, 'expired', n_exp, 'auto_completed', n_done);
end $$;
revoke execute on function public.run_jobs() from public, anon, authenticated;

-- Métricas del administrador.
create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'No tienes permiso.'; end if;
  return jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'users_30d', (select count(*) from public.profiles where created_at > now() - interval '30 days'),
    'blocked', (select count(*) from public.profiles where blocked),
    'pros', (select count(*) from public.pros),
    'pros_active', (select count(*) from public.pros where active and not suspended),
    'suspended', (select count(*) from public.pros where suspended),
    'pros_30d', (select count(*) from public.pros where created_at > now() - interval '30 days'),
    'unverified', (select count(*) from public.pros where not verified and active),
    'paying', (select count(*) from public.pros where plan <> 'free' and (plan_until is null or plan_until > now())),
    'mrr', (select coalesce(sum(case when pl.billing_interval = 'year' then pl.price_mxn / 12 else pl.price_mxn end), 0)
      from public.pros s join public.plans pl on pl.id = s.plan
      where s.plan <> 'free' and s.plan_until is not null and s.plan_until > now()),
    'appointments_30d', (select count(*) from public.appointments where created_at > now() - interval '30 days'),
    'completed_30d', (select count(*) from public.appointments where status = 'completada' and starts_at > now() - interval '30 days'),
    'cancelled_30d', (select count(*) from public.appointments where status in ('cancelada', 'rechazada', 'expirada') and starts_at > now() - interval '30 days'),
    'pending_now', (select count(*) from public.appointments where status = 'pendiente'),
    'reviews_avg', (select coalesce(round(avg(rating), 2), 0) from public.reviews where not hidden),
    'open_reports', (select count(*) from public.reports where status = 'abierto'),
    'by_day', (select coalesce(jsonb_agg(row_to_json(z) order by z.day), '[]') from (
      select d::date as day,
        (select count(*) from public.profiles where created_at::date = d::date) as users,
        (select count(*) from public.pros where created_at::date = d::date) as pros,
        (select count(*) from public.appointments where created_at::date = d::date) as appointments
      from generate_series(current_date - 29, current_date, interval '1 day') d) z),
    'by_category', (select coalesce(jsonb_agg(row_to_json(z)), '[]') from (
      select c.name, count(distinct pc.pro_id) as pros
      from public.categories c
      join public.pro_categories pc on pc.category_id in (select public.category_family(c.id))
      where c.parent_id is null
      group by c.name order by count(distinct pc.pro_id) desc limit 12) z)
  );
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- Seguridad por fila (RLS)
-- ════════════════════════════════════════════════════════════════════════════

alter table public.plans enable row level security;
alter table public.categories enable row level security;
alter table public.profiles enable row level security;
alter table public.pros enable row level security;
alter table public.pro_categories enable row level security;
alter table public.billing enable row level security;
alter table public.services enable row level security;
alter table public.pro_hours enable row level security;
alter table public.time_off enable row level security;
alter table public.pro_photos enable row level security;
alter table public.appointments enable row level security;
alter table public.reviews enable row level security;
alter table public.reports enable row level security;
alter table public.favorites enable row level security;
alter table public.notifications enable row level security;
alter table public.push_tokens enable row level security;

-- Borra las políticas anteriores de este esquema para poder volver a correrlo.
do $$
declare
  pol record;
begin
  for pol in select policyname, tablename from pg_policies where schemaname = 'public' and policyname like 'a\_%' loop
    execute format('drop policy %I on public.%I', pol.policyname, pol.tablename);
  end loop;
end $$;

create policy a_plans_read on public.plans for select using (true);
create policy a_plans_admin on public.plans for all using (public.is_admin()) with check (public.is_admin());

create policy a_categories_read on public.categories for select using (true);
create policy a_categories_admin on public.categories for all using (public.is_admin()) with check (public.is_admin());

-- Perfiles: el propio, el administrador y el profesional con quien se tiene o tuvo una cita.
create policy a_profiles_read on public.profiles for select using (
  id = auth.uid() or public.is_admin()
  or exists (select 1 from public.appointments a where a.client_id = profiles.id and a.pro_id = public.my_pro_id())
);
create policy a_profiles_update on public.profiles for update using (id = auth.uid() or public.is_admin());

-- La tabla completa (con plan y ubicación exacta) solo la ve su dueño y el administrador; el público usa pro_cards.
create policy a_pros_read on public.pros for select using (owner_id = auth.uid() or public.is_admin());
create policy a_pros_insert on public.pros for insert with check (owner_id = auth.uid());
create policy a_pros_update on public.pros for update using (owner_id = auth.uid() or public.is_admin());
create policy a_pros_delete on public.pros for delete using (owner_id = auth.uid() or public.is_admin());

create policy a_pro_categories_read on public.pro_categories for select using (true);
create policy a_pro_categories_write on public.pro_categories for all
  using (public.is_pro_owner(pro_id)) with check (public.is_pro_owner(pro_id));

create policy a_services_read on public.services for select using (active or public.is_pro_owner(pro_id));
create policy a_services_write on public.services for all using (public.is_pro_owner(pro_id)) with check (public.is_pro_owner(pro_id));

create policy a_hours_read on public.pro_hours for select using (true);
create policy a_hours_write on public.pro_hours for all using (public.is_pro_owner(pro_id)) with check (public.is_pro_owner(pro_id));

create policy a_time_off_read on public.time_off for select using (public.is_pro_owner(pro_id));
create policy a_time_off_write on public.time_off for all using (public.is_pro_owner(pro_id)) with check (public.is_pro_owner(pro_id));

create policy a_photos_read on public.pro_photos for select using (true);
create policy a_photos_write on public.pro_photos for all using (public.is_pro_owner(pro_id)) with check (public.is_pro_owner(pro_id));

-- Citas: se leen por las partes; se crean y cambian solo con las RPC.
create policy a_appointments_read on public.appointments for select using (
  client_id = auth.uid() or public.is_pro_owner(pro_id));

-- Reseñas: públicas por la vista review_cards; se escriben con rate_appointment y reply_review.
create policy a_reviews_read on public.reviews for select using (
  not hidden or client_id = auth.uid() or public.is_pro_owner(pro_id));
create policy a_reviews_admin on public.reviews for update using (public.is_admin()) with check (public.is_admin());
create policy a_reviews_admin_delete on public.reviews for delete using (public.is_admin());

create policy a_reports_insert on public.reports for insert with check (reporter_id = auth.uid() and status = 'abierto');
create policy a_reports_read on public.reports for select using (reporter_id = auth.uid() or public.is_admin());
create policy a_reports_admin on public.reports for update using (public.is_admin()) with check (public.is_admin());

create policy a_favorites_all on public.favorites for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy a_notifications_read on public.notifications for select using (user_id = auth.uid());
create policy a_notifications_update on public.notifications for update using (user_id = auth.uid());
create policy a_notifications_delete on public.notifications for delete using (user_id = auth.uid());

create policy a_push_all on public.push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── Permisos ────────────────────────────────────────────────────────────────
-- Los proyectos nuevos de Supabase ya no dan acceso solo a las tablas creadas por SQL.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
revoke all on all tables in schema public from anon;
-- Lo que se ve sin iniciar sesión (mapa, perfiles, reseñas, categorías, planes, fotos, horarios, servicios).
grant select on public.pro_cards, public.review_cards, public.categories, public.plans, public.pro_photos,
  public.pro_hours, public.services, public.pro_categories to anon;
grant select on public.pro_cards, public.review_cards to authenticated;
-- billing solo la toca el servidor.
revoke all on public.billing from authenticated;
grant execute on function public.search_pros(double precision, double precision, double precision, text, uuid, text, numeric, text, int) to anon, authenticated;
grant execute on function public.available_slots(uuid, date, uuid, text, int) to anon, authenticated;
grant execute on function public.category_family(uuid) to anon, authenticated;
grant execute on function public.pro_plan(uuid) to anon, authenticated;
grant execute on function public.distance_km(double precision, double precision, double precision, double precision) to anon, authenticated;

-- Las funciones internas no se llaman desde fuera.
revoke execute on function public.notify(uuid, text, text, jsonb) from public, anon, authenticated;

-- ── Archivos ────────────────────────────────────────────────────────────────
-- Bucket público "media": fotos de perfil, portadas y fotos de trabajos (<user_id>/<archivo>).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists a_media_insert on storage.objects;
create policy a_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists a_media_update on storage.objects;
create policy a_media_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists a_media_delete on storage.objects;
create policy a_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ══ Profesión y documentos (2026-12-18) ══════════════════════════════════════
-- Akos · 2026-12-18 · Profesión con selector, solicitudes de profesión/especialidad nueva y documentos de verificación.
-- Se puede correr varias veces. Va después de schema.sql (y está copiado al final de schema.sql para instalaciones nuevas).

-- ── Profesión ───────────────────────────────────────────────────────────────
-- Categorías cuyo ejercicio pide cédula o certificado (Salud, Abogados…). Una subcategoría hereda el de su categoría.
alter table public.categories add column if not exists requires_license boolean not null default false;
update public.categories set requires_license = true where slug in ('abogados', 'salud') and not requires_license;

-- El profesional dijo «mi profesión no tiene especialidad» aunque su categoría tenga subcategorías (para que el admin lo sepa).
alter table public.pros add column if not exists no_specialty boolean not null default false;

-- ¿Alguna de estas categorías (o su categoría padre) pide cédula o certificado?
create or replace function public.needs_license(p_categories uuid[])
returns boolean language sql stable set search_path = public as $$
  select exists (
    select 1 from public.categories c left join public.categories p on p.id = c.parent_id
    where c.id = any (p_categories) and (c.requires_license or coalesce(p.requires_license, false)))
$$;

-- «No encuentro mi profesión / especialidad»: el profesional la escribe y el administrador la agrega (o la junta con una que ya existe).
-- parent_id null = profesión nueva (categoría); con parent_id = especialidad nueva dentro de esa categoría.
create table if not exists public.category_requests (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros (id) on delete cascade,
  parent_id uuid references public.categories (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 60),
  -- Qué hace, en sus palabras («arreglo celulares y tablets»), para que el admin la ubique bien.
  note text not null default '' check (length(note) <= 300),
  status text not null default 'pendiente' check (status in ('pendiente', 'aprobada', 'rechazada')),
  -- La categoría que quedó (nueva o una que ya existía).
  category_id uuid references public.categories (id) on delete set null,
  admin_note text not null default '' check (length(admin_note) <= 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists category_requests_status on public.category_requests (status, created_at);
create unique index if not exists category_requests_one_pending
  on public.category_requests (pro_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(trim(name)))
  where status = 'pendiente';

create or replace function public.category_requests_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if not public.is_pro_owner(new.pro_id) then raise exception 'No es tu perfil.'; end if;
    if new.parent_id is not null and exists (select 1 from public.categories where id = new.parent_id and parent_id is not null) then
      raise exception 'Elige una categoría, no una especialidad.';
    end if;
    if (select count(*) from public.category_requests where pro_id = new.pro_id and status = 'pendiente') >= 5 then
      raise exception 'Ya tienes 5 solicitudes en revisión.';
    end if;
    new.name := trim(new.name);
    new.status := 'pendiente';
    new.category_id := null;
    new.admin_note := '';
    new.resolved_at := null;
  end if;
  return new;
end $$;
drop trigger if exists category_requests_guard on public.category_requests;
create trigger category_requests_guard before insert on public.category_requests
  for each row execute function public.category_requests_guard();

-- Slug para las categorías que se crean desde una solicitud ("Reparación de celulares" → reparacion-de-celulares).
create or replace function public.slugify(p_text text)
returns text language sql immutable as $$
  select left(trim(both '-' from regexp_replace(
    translate(lower(coalesce(p_text, '')), 'áéíóúüñàèìòùç', 'aeiouunaeiouc'), '[^a-z0-9]+', '-', 'g')), 50)
$$;

-- El administrador aprueba (crea la categoría, o usa p_category si ya existía) o rechaza la solicitud.
-- Al aprobar, el profesional queda en esa categoría y se le avisa.
create or replace function public.resolve_category_request(
  p_request uuid, p_approve boolean, p_category uuid default null, p_name text default null, p_note text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r public.category_requests;
  v_cat uuid := p_category;
  v_slug text;
  v_owner uuid;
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
    insert into public.categories (parent_id, slug, name, sort)
    values (r.parent_id, v_slug, coalesce(nullif(trim(p_name), ''), r.name),
      coalesce((select max(sort) + 1 from public.categories where parent_id is not distinct from r.parent_id), 1))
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

-- ── Documentos de verificación ──────────────────────────────────────────────
-- Privados: solo el profesional y el administrador los ven (bucket "docs", <user_id>/<archivo>).
-- foto_titular: foto de la persona responsable; identificacion: INE o pasaporte;
-- cedula: cédula profesional; certificado: títulos, diplomas, certificaciones; otro.
create table if not exists public.pro_documents (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.pros (id) on delete cascade,
  kind text not null check (kind in ('foto_titular', 'identificacion', 'cedula', 'certificado', 'otro')),
  label text not null default '' check (length(label) <= 100),
  path text not null,
  status text not null default 'pendiente' check (status in ('pendiente', 'aprobado', 'rechazado')),
  admin_note text not null default '' check (length(admin_note) <= 300),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists pro_documents_pro on public.pro_documents (pro_id, kind);
create index if not exists pro_documents_pending on public.pro_documents (created_at) where status = 'pendiente';

create or replace function public.pro_documents_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then
    if tg_op = 'UPDATE' and new.status is distinct from old.status then new.reviewed_at := now(); end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if not public.is_pro_owner(new.pro_id) then raise exception 'No es tu perfil.'; end if;
    if new.path not like auth.uid()::text || '/%' then raise exception 'Archivo inválido.'; end if;
    if (select count(*) from public.pro_documents where pro_id = new.pro_id) >= 20 then
      raise exception 'Máximo 20 documentos.';
    end if;
    new.status := 'pendiente';
    new.admin_note := '';
    new.reviewed_at := null;
  else
    raise exception 'Solo el administrador revisa los documentos.';
  end if;
  return new;
end $$;
drop trigger if exists pro_documents_guard on public.pro_documents;
create trigger pro_documents_guard before insert or update on public.pro_documents
  for each row execute function public.pro_documents_guard();

-- Al revisar un documento se avisa al profesional; si se rechaza, ya no está verificado.
create or replace function public.pro_documents_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  if new.status is not distinct from old.status or new.status = 'pendiente' then return null; end if;
  select owner_id into v_owner from public.pros where id = new.pro_id;
  if new.status = 'rechazado' then
    update public.pros set verified = false where id = new.pro_id and verified;
  end if;
  perform public.notify(v_owner,
    case new.status when 'aprobado' then 'Documento aprobado' else 'Revisa tu documento' end,
    case new.status when 'aprobado' then 'Revisamos tu documento y está correcto.'
      else 'No pudimos validar tu documento.' || case when new.admin_note <> '' then ' ' || new.admin_note else ' Súbelo otra vez.' end end,
    jsonb_build_object('url', '/profesional/perfil'));
  return null;
end $$;
drop trigger if exists pro_documents_notify on public.pro_documents;
create trigger pro_documents_notify after update on public.pro_documents
  for each row execute function public.pro_documents_notify();

-- ── Permisos ────────────────────────────────────────────────────────────────
alter table public.category_requests enable row level security;
alter table public.pro_documents enable row level security;

drop policy if exists a_category_requests_own on public.category_requests;
create policy a_category_requests_own on public.category_requests for select using (public.is_pro_owner(pro_id));
drop policy if exists a_category_requests_insert on public.category_requests;
create policy a_category_requests_insert on public.category_requests for insert with check (public.is_pro_owner(pro_id));
drop policy if exists a_category_requests_delete on public.category_requests;
create policy a_category_requests_delete on public.category_requests for delete using (public.is_pro_owner(pro_id) and status = 'pendiente');

drop policy if exists a_pro_documents_own on public.pro_documents;
create policy a_pro_documents_own on public.pro_documents for select using (public.is_pro_owner(pro_id));
drop policy if exists a_pro_documents_insert on public.pro_documents;
create policy a_pro_documents_insert on public.pro_documents for insert with check (public.is_pro_owner(pro_id));
drop policy if exists a_pro_documents_delete on public.pro_documents;
create policy a_pro_documents_delete on public.pro_documents for delete using (public.is_pro_owner(pro_id) and status <> 'aprobado');
drop policy if exists a_pro_documents_admin_update on public.pro_documents;
create policy a_pro_documents_admin_update on public.pro_documents for update using (public.is_admin()) with check (public.is_admin());

grant select, insert, delete on public.category_requests, public.pro_documents to authenticated;
grant update on public.pro_documents to authenticated;
grant all on public.category_requests, public.pro_documents to service_role;
revoke all on public.category_requests, public.pro_documents from anon;
grant execute on function public.needs_license(uuid[]) to anon, authenticated;
grant execute on function public.resolve_category_request(uuid, boolean, uuid, text, text) to authenticated;
revoke execute on function public.resolve_category_request(uuid, boolean, uuid, text, text) from anon;

-- Bucket privado "docs": identificaciones, cédulas y certificados (<user_id>/<archivo>). Imágenes o PDF, hasta 10 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('docs', 'docs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false;

drop policy if exists a_docs_insert on storage.objects;
create policy a_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'docs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists a_docs_select on storage.objects;
create policy a_docs_select on storage.objects for select to authenticated
  using (bucket_id = 'docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists a_docs_delete on storage.objects;
create policy a_docs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'docs' and (storage.foldername(name))[1] = auth.uid()::text);

-- ══ Planes, prueba, créditos y promociones (2026-12-18) ══════════════════════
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

-- Akos: nombres de categorías en otros idiomas (2026-12-23).
-- categories.names guarda las traducciones: {"en": "Plumbers"}. Vacío = se muestra el nombre en español.
-- Se puede correr más de una vez.

alter table public.categories add column if not exists names jsonb not null default '{}'::jsonb;

do $mig$ begin
  if not exists (select 1 from pg_constraint where conname = 'categories_names_object') then
    alter table public.categories add constraint categories_names_object check (jsonb_typeof(names) = 'object');
  end if;
end $mig$;

-- Inglés de las categorías que ya existen (solo si aún no tienen).
update public.categories c set names = c.names || jsonb_build_object('en', v.en)
from (values
  ('veterinaria', 'Veterinary'),
  ('jardineria', 'Gardening'),
  ('idiomas', 'Languages'),
  ('celulares', 'Cell phones'),
  ('mecanica-general', 'General mechanics'),
  ('estetica', 'Beauty salon'),
  ('medico-general', 'General practitioner'),
  ('abogado-penal', 'Criminal'),
  ('abogados', 'Lawyers'),
  ('electricista-residencial', 'Residential'),
  ('pasteles', 'Custom cakes'),
  ('wedding-planner', 'Wedding planner'),
  ('barberia', 'Barbershop'),
  ('limpieza', 'Cleaning'),
  ('electricista-industrial', 'Industrial'),
  ('fotografia', 'Photo and video'),
  ('estetica-canina', 'Dog grooming'),
  ('electricistas', 'Electricians'),
  ('regularizacion', 'School tutoring'),
  ('abogado-familiar', 'Family'),
  ('computadoras', 'Computers'),
  ('pan-artesanal', 'Artisan bread'),
  ('hojalateria', 'Body and paint'),
  ('dentista', 'Dentist'),
  ('abogado-laboral', 'Labor'),
  ('plomeros', 'Plumbers'),
  ('paneles-solares', 'Solar panels'),
  ('pintura', 'Painting'),
  ('dj-musica', 'DJ and music'),
  ('psicologia', 'Psychology'),
  ('unas', 'Nails'),
  ('musica', 'Music'),
  ('hogar', 'Home and maintenance'),
  ('abogado-civil', 'Civil'),
  ('carpinteria', 'Carpentry'),
  ('nutricion', 'Nutrition'),
  ('banquetes', 'Catering'),
  ('cerrajeria', 'Locksmith'),
  ('fisioterapia', 'Physical therapy'),
  ('abogado-mercantil', 'Commercial'),
  ('eventos', 'Events and weddings'),
  ('decoracion', 'Decoration'),
  ('abogado-migratorio', 'Immigration'),
  ('panaderias', 'Bakeries and pastry'),
  ('albanileria', 'Masonry'),
  ('aire-acondicionado', 'Air conditioning'),
  ('salud', 'Health'),
  ('belleza', 'Beauty and personal care'),
  ('autos', 'Cars and mechanics'),
  ('tecnologia', 'Tech and repairs'),
  ('contadores', 'Accountants and finance'),
  ('clases', 'Classes and tutoring'),
  ('mascotas', 'Pets'),
  ('barista', 'Barista'),
  ('wellness', 'Wellness'),
  ('otros', 'Other services')
) as v(slug, en)
where c.slug = v.slug and not (c.names ? 'en');

-- Traducciones automáticas (Google Cloud Translation) de lo que escriben las personas: descripciones, servicios,
-- promociones, espacios del carrusel y reseñas. Cada texto se traduce una sola vez por idioma y queda aquí;
-- si el texto cambia, cambia su huella y se traduce de nuevo. Solo la usa el servidor (llave secreta).
create table if not exists public.translations (
  -- sha256 (hex) del texto original.
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  lang text not null check (lang ~ '^[a-z]{2}$'),
  -- Idioma que detectó Google en el original.
  source_lang text not null default '' check (length(source_lang) <= 10),
  -- null = el original ya está en ese idioma (no hay nada que traducir).
  text text check (length(text) <= 6000),
  created_at timestamptz not null default now(),
  primary key (hash, lang)
);
alter table public.translations enable row level security;
revoke all on public.translations from anon, authenticated;
grant all on public.translations to service_role;
