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
