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
