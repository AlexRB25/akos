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
