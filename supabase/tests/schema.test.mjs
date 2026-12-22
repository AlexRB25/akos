import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
import { parse } from 'libpg-query';

const schema = readFileSync(process.argv[2], 'utf8');
await parse(schema);
console.log('✓ libpg-query parsea el esquema');

const db = new PGlite({ extensions: { btree_gist, pgcrypto } });
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
`);
await db.exec(schema);
await db.exec(schema);
console.log('✓ el esquema corre dos veces');

let ok = 0, fail = 0;
const check = (cond, msg) => { if (cond) { ok++; } else { fail++; console.log('✗', msg); } };
async function as(uid, sql, params) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  await db.exec(uid ? 'set role authenticated' : uid === null ? 'set role anon' : 'reset role');
  try { return (await db.query(sql, params)).rows; } finally { await db.exec('reset role'); }
}
async function err(uid, sql, params, re) {
  try { await as(uid, sql, params); return null; } catch (e) { if (re && !re.test(e.message)) console.log('   (mensaje)', e.message); return e.message; }
}
const su = (sql, p) => as(undefined, sql, p);

const A = '00000000-0000-0000-0000-00000000000a', P = '00000000-0000-0000-0000-00000000000b',
  Q = '00000000-0000-0000-0000-00000000000c', C = '00000000-0000-0000-0000-00000000000d', D = '00000000-0000-0000-0000-00000000000e';
for (const [id, n] of [[A, 'Admin'], [P, 'Pedro Electricista'], [Q, 'Quetzalli Abogada'], [C, 'Carla Cliente'], [D, 'Diego Cliente']])
  await su(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, n.split(' ')[0].toLowerCase() + '@x.com', { full_name: n, terms: true }]);
await su(`update profiles set is_admin = true where id = $1`, [A]);
check((await su(`select count(*)::int n from profiles where terms_accepted_at is not null`))[0].n === 5, 'perfiles creados');

// Categorías
const cat = async (slug) => (await su(`select id from categories where slug = $1`, [slug]))[0].id;
const abog = await cat('abogados'), penal = await cat('abogado-penal'), elec = await cat('electricistas'), resid = await cat('electricista-residencial');
check(await err(A, `insert into categories (parent_id, slug, name) values ($1, 'sub-de-sub', 'X')`, [penal], /subcategor/), 'sub de sub rechazada');
check(await err(C, `insert into categories (slug, name) values ('hack', 'Hack')`), 'usuario no crea categorías');
check((await as(A, `insert into categories (parent_id, slug, name) values ($1, 'abogado-fiscal', 'Fiscal') returning id`, [abog])).length === 1, 'admin crea subcategoría');

// Profesionales (Colima centro 19.2433, -103.7250)
const [pPro] = await as(P, `insert into pros (owner_id, name, headline, lat, lng, city, modes, plan, verified, phone)
  values ($1, 'Pedro Luz', 'Electricista residencial', 19.2433, -103.7250, 'Colima', '{local,domicilio}', 'pro', true, '3121234567') returning *`, [P]);
check(pPro.plan === 'free' && !pPro.verified, 'el profesional no se da plan ni verificación');
check(await err(P, `insert into pros (owner_id, name, lat, lng) values ($1, 'Otro', 1, 1)`, [P]), 'un perfil por cuenta');
const [qPro] = await as(Q, `insert into pros (owner_id, name, headline, lat, lng, city, modes, show_exact_location, kind, license)
  values ($1, 'Lic. Quetzalli Ruiz', 'Abogada penalista', 19.2601, -103.7012, 'Colima', '{local,en_linea}', false, 'persona', '1234567') returning *`, [Q]);
await as(A, `update pros set plan = 'pro', plan_until = null, verified = true where id = $1`, [qPro.id]);
check((await su(`select plan, verified from pros where id = $1`, [qPro.id]))[0].plan === 'pro', 'admin regala plan');
await as(Q, `update pros set license = '7654321' where id = $1`, [qPro.id]);
check((await su(`select verified from pros where id = $1`, [qPro.id]))[0].verified === false, 'cambiar cédula quita verificación');
await as(A, `update pros set verified = true where id = $1`, [qPro.id]);
await as(P, `update pros set plan = 'pro', rating_avg = 5, suspended = false where id = $1`, [pPro.id]);
check((await su(`select plan, rating_avg from pros where id = $1`, [pPro.id]))[0].plan === 'free', 'no se sube de plan con update');

await as(P, `insert into pro_categories values ($1, $2), ($1, $3)`, [pPro.id, elec, resid]);
await as(Q, `insert into pro_categories values ($1, $2)`, [qPro.id, penal]);
check(await err(C, `insert into pro_categories values ($1, $2)`, [pPro.id, abog]), 'otro no edita categorías del pro');

// Servicios
const [sInst] = await as(P, `insert into services (pro_id, name, price, duration_min, modes, category_id) values ($1, 'Instalación de contacto', 350, 60, '{local,domicilio}', $2) returning *`, [pPro.id, resid]);
const [sCot] = await as(P, `insert into services (pro_id, name, price_type, price, duration_min, modes) values ($1, 'Revisión general', 'cotizar', 500, 90, '{domicilio}') returning *`, [pPro.id]);
check(sCot.price === null, 'servicio a cotizar sin precio');
check(await err(P, `insert into services (pro_id, name, price, modes) values ($1, 'Asesoría', 100, '{en_linea}')`, [pPro.id], /lugar de atención/), 'servicio con modo no activado');
check(await err(P, `insert into services (pro_id, name, price_type) values ($1, 'Sin precio', 'fijo')`, [pPro.id]), 'fijo sin precio');
const [sCon] = await as(Q, `insert into services (pro_id, name, price, duration_min, modes) values ($1, 'Consulta penal', 800, 60, '{local,en_linea}') returning *`, [qPro.id]);

// Horarios: todos los días 9-14 y 16-20
for (const pid of [pPro.id, qPro.id]) for (let d = 0; d < 7; d++) {
  await su(`insert into pro_hours (pro_id, weekday, starts, ends) values ($1, $2, '09:00', '14:00'), ($1, $2, '16:00', '20:00')`, [pid, d]);
}
check(await err(P, `insert into pro_hours (pro_id, weekday, starts, ends) values ($1, 1, '13:00', '15:00')`, [pPro.id], /encima/), 'horarios encimados');

// Búsqueda
let r = await as(null, `select * from search_pros(19.2433, -103.7250, 25)`);
check(r.length === 2 && r[0].id === qPro.id && r[0].featured, 'el de plan sale primero aunque esté más lejos');
check(r[1].distance_km === 0, 'distancia 0 para Pedro');
check(Math.abs(r[0].lat - 19.26) < 1e-9, 'ubicación aproximada de la abogada');
r = await as(null, `select * from search_pros(19.2433, -103.7250, 25, null, null, null, null, 'distancia')`);
check(r[0].id === pPro.id, 'orden por distancia');
r = await as(null, `select * from search_pros(19.2433, -103.7250, 25, null, $1)`, [abog]);
check(r.length === 1 && r[0].id === qPro.id, 'categoría padre encuentra subcategoría');
r = await as(null, `select * from search_pros(null, null, 25, 'penal')`);
check(r.length === 1 && r[0].distance_km === null, 'búsqueda por texto sin ubicación');
r = await as(null, `select * from search_pros(19.2433, -103.7250, 25, 'contacto')`);
check(r.length === 1 && r[0].id === pPro.id && Number(r[0].min_price) === 350, 'busca por servicio y precio mínimo');
r = await as(null, `select * from search_pros(19.2433, -103.7250, 25, null, null, 'en_linea')`);
check(r.length === 1 && r[0].id === qPro.id, 'filtro en línea');
r = await as(null, `select * from search_pros(20.6597, -103.3496, 25)`);
check(r.length === 0, 'fuera de radio (Guadalajara)');
r = await as(null, `select * from search_pros(19.2433, -103.7250, 25, null, null, 'domicilio')`);
check(r.length === 1 && r[0].id === pPro.id, 'a domicilio');
r = await as(null, `select * from pro_cards`);
check(r.length === 2 && !('plan' in r[0]) && !('license' in r[0]), 'pro_cards sin plan ni cédula');
check(await err(null, `select * from pros`), 'anon no lee pros');
check((await as(C, `select * from pros`)).length === 0, 'usuario no ve tabla pros ajena');

// Agenda
const tomorrow = (await su(`select ((now() at time zone 'America/Mexico_City')::date + 1)::text d`))[0].d;
let slots = await as(null, `select slot from available_slots($1, $2::date, $3, 'local')`, [pPro.id, tomorrow, sInst.id]);
check(slots.length === 16, 'horarios libres mañana (9-13 cada 30 + 16-19 cada 30 = 9+7... ' + slots.length + ')');
const s10 = (await su(`select (($1::date + time '10:00') at time zone 'America/Mexico_City') t`, [tomorrow]))[0].t;
const apptId = (await as(C, `select book_appointment($1, $2, $3, 'local', 'Se fue la luz') id`, [pPro.id, sInst.id, s10]))[0].id;
let [ap] = await su(`select * from appointments where id = $1`, [apptId]);
check(ap.status === 'pendiente' && ap.respond_by && Number(ap.price) === 350, 'cita pendiente');
check((await su(`select count(*)::int n from notifications where user_id = $1 and data->>'url' = '/profesional/agenda'`, [P]))[0].n === 1, 'aviso al pro');
slots = await as(null, `select slot from available_slots($1, $2::date, $3, 'local')`, [pPro.id, tomorrow, sInst.id]);
check(!slots.some((s) => +s.slot === +s10) && slots.length === 13, 'el horario se ocupa (pendiente aparta): ' + slots.length);
check(await err(D, `select book_appointment($1, $2, $3, 'local')`, [pPro.id, sInst.id, s10], /disponible/), 'doble reserva rechazada');
check(await err(P, `select book_appointment($1, $2, $3, 'local')`, [pPro.id, sInst.id, s10], /contigo/), 'no consigo mismo');
check(await err(C, `update appointments set status = 'completada' where id = $1 returning id`, [apptId]) || (await su(`select status from appointments where id=$1`, [apptId]))[0].status === 'pendiente', 'no se cambia la cita directo');
check(await err(D, `select respond_appointment($1, true)`, [apptId], /no existe/), 'otro no responde');
await as(P, `select respond_appointment($1, true, 'Llevo material')`, [apptId]);
check((await su(`select count(*)::int n from notifications where user_id = $1 and title = 'Cita confirmada'`, [C]))[0].n === 1, 'aviso de confirmación');
check(await err(C, `select confirm_attendance($1)`, [apptId], /30 minutos/), 'asistencia antes de tiempo');
check(await err(P, `select finish_appointment($1, 'completada', 400)`, [apptId], /no empieza/), 'terminar antes de tiempo');
// Domicilio fuera de radio y dentro
const s11 = (await su(`select (($1::date + time '16:00') at time zone 'America/Mexico_City') t`, [tomorrow]))[0].t;
check(await err(D, `select book_appointment($1, $2, $3, 'domicilio', '', 'Calle 1', 19.7, -103.4)`, [pPro.id, sInst.id, s11], /fuera de la zona/), 'domicilio fuera de radio');
check(await err(D, `select book_appointment($1, $2, $3, 'en_linea')`, [pPro.id, sInst.id, s11], /no se da/), 'modo no ofrecido');
const homeId = (await as(D, `select book_appointment($1, $2, $3, 'domicilio', '', 'Calle 1', 19.25, -103.73) id`, [pPro.id, sInst.id, s11]))[0].id;
[ap] = await su(`select * from appointments where id = $1`, [homeId]);
check((new Date(ap.block_end) - new Date(ap.ends_at)) === 30 * 60000, 'traslado apartado');
slots = await as(null, `select slot from available_slots($1, $2::date, $3, 'local')`, [pPro.id, tomorrow, sInst.id]);
check(!slots.some((s) => +s.slot === +new Date(+new Date(s11) + 60 * 60000)), 'el traslado bloquea la siguiente hora');
await as(P, `select respond_appointment($1, false, 'No tengo material')`, [homeId]);
check((await su(`select status from appointments where id = $1`, [homeId]))[0].status === 'rechazada', 'rechazada');
slots = await as(null, `select slot from available_slots($1, $2::date, $3, 'local')`, [pPro.id, tomorrow, sInst.id]);
check(slots.some((s) => +s.slot === +s11), 'rechazada libera horario');

// Pasar la cita a "ahora" y cerrar el flujo
await su(`update appointments set starts_at = now() - interval '10 minutes', ends_at = now() + interval '50 minutes' where id = $1`, [apptId]);
await as(C, `select confirm_attendance($1)`, [apptId]);
check((await su(`select count(*)::int n from notifications where user_id = $1 and title = 'Tu cliente llegó'`, [P]))[0].n === 1, 'aviso de llegada');
check(await err(P, `select finish_appointment($1, 'no_asistio')`, [apptId], /asistió/), 'no_asistio con asistencia marcada');
check(await err(C, `select rate_appointment($1, 5)`, [apptId], /terminadas/), 'no califica antes de terminar');
await as(P, `select finish_appointment($1, 'completada', 420)`, [apptId]);
[ap] = await su(`select * from appointments where id = $1`, [apptId]);
check(ap.status === 'completada' && Number(ap.final_price) === 420, 'completada con cobro');
await as(C, `select rate_appointment($1, 4, 'Muy puntual')`, [apptId]);
check(Number((await su(`select rating_avg from pros where id = $1`, [pPro.id]))[0].rating_avg) === 4, 'promedio');
check((await su(`select count(*)::int n from notifications where user_id = $1 and data->>'url' = '/profesional/resenas'`, [P]))[0].n === 1, 'aviso de reseña');
await as(C, `select rate_appointment($1, 5, 'Excelente')`, [apptId]);
check(Number((await su(`select rating_avg, rating_count from pros where id = $1`, [pPro.id]))[0].rating_avg) === 5, 'corrige reseña');
check(await err(D, `select rate_appointment($1, 1)`, [apptId]), 'otro no califica');
await as(P, `select reply_review((select id from reviews where appointment_id = $1), 'Gracias')`, [apptId]);
r = await as(null, `select * from review_cards`);
check(r.length === 1 && r[0].client_name === 'Carla' && r[0].reply === 'Gracias' && r[0].service_name === 'Instalación de contacto', 'review_cards');
await as(A, `update reviews set hidden = true`);
check(Number((await su(`select rating_count from pros where id = $1`, [pPro.id]))[0].rating_count) === 0, 'ocultar reseña recalcula');
check((await as(null, `select * from review_cards`)).length === 0, 'reseña oculta no sale');

// Perfiles: el pro ve a su cliente, no a otros
check((await as(P, `select id from profiles where id = $1`, [C])).length === 1, 'pro ve a su cliente');
check((await as(Q, `select id from profiles where id = $1`, [C])).length === 0, 'otro pro no ve al cliente');
check((await as(C, `update profiles set is_admin = true where id = $1 returning is_admin`, [C]))[0].is_admin === false, 'no se hace admin');

// Cita manual, expiración y cron
const manualId = (await as(P, `select pro_book(now() + interval '3 days', $1, 'Señora Juana', '312000') id`, [sInst.id]))[0].id;
check((await su(`select status from appointments where id = $1`, [manualId]))[0].status === 'aceptada', 'cita manual aceptada');
check(await err(P, `select pro_book(now() + interval '3 days', $1, 'Otra')`, [sInst.id], /cita a esa hora/), 'manual que choca');
const s12 = (await su(`select (($1::date + time '12:00') at time zone 'America/Mexico_City') t`, [tomorrow]))[0].t;
const pendId = (await as(D, `select book_appointment($1, $2, $3, 'en_linea') id`, [qPro.id, sCon.id, s12]))[0].id;
await su(`update appointments set respond_by = now() - interval '1 minute' where id = $1`, [pendId]);
const jobs = (await su(`select run_jobs() j`))[0].j;
check(jobs.expired === 1 && (await su(`select status from appointments where id = $1`, [pendId]))[0].status === 'expirada', 'pendiente vence');
check(await err(C, `select run_jobs()`), 'run_jobs no es público');
// Auto-completar: aceptada con asistencia hace >24h
const oldId = (await as(P, `select pro_book(now() - interval '3 days', $1, 'Viejo') id`, [sInst.id]))[0].id;
await su(`update appointments set client_id = $2, client_attended_at = now() - interval '3 days' where id = $1`, [oldId, D]);
await su(`select run_jobs()`);
check((await su(`select status from appointments where id = $1`, [oldId]))[0].status === 'completada', 'auto-completada');

// Cancelación
const s13 = (await su(`select (($1::date + time '13:00') at time zone 'America/Mexico_City') t`, [tomorrow]))[0].t;
const cId = (await as(D, `select book_appointment($1, $2, $3, 'local') id`, [qPro.id, sCon.id, s13]))[0].id;
check(await err(C, `select cancel_appointment($1)`, [cId]), 'tercero no cancela');
await as(D, `select cancel_appointment($1, 'Ya no puedo')`, [cId]);
check((await su(`select count(*)::int n from notifications where user_id = $1 and title = 'Cita cancelada'`, [Q]))[0].n === 1, 'aviso de cancelación al pro');

// Estadísticas
const st = (await as(P, `select pro_stats(current_date - 7, current_date + 7) s`))[0].s;
check(Number(st.earned) === 770 && st.by_status.completada === 2 && st.top_services[0].times === 2, 'pro_stats ' + JSON.stringify(st));
check(await err(C, `select admin_stats()`, [], /permiso/), 'admin_stats solo admin');
const ad = (await as(A, `select admin_stats() s`))[0].s;
check(ad.pros === 2 && ad.paying === 1 && ad.by_category.length >= 2, 'admin_stats ' + JSON.stringify({ pros: ad.pros, paying: ad.paying, cat: ad.by_category }));

// Suspensión, pausa, favoritos, reportes, billing
await as(A, `update pros set suspended = true where id = $1`, [qPro.id]);
check((await as(null, `select * from search_pros(null, null)`)).length === 1, 'suspendido no sale');
await as(Q, `update pros set suspended = false, active = true where id = $1`, [qPro.id]);
check((await su(`select suspended from pros where id = $1`, [qPro.id]))[0].suspended === true, 'pro no se quita la suspensión');
await as(A, `update pros set suspended = false where id = $1`, [qPro.id]);
await as(C, `insert into favorites (user_id, pro_id) values ($1, $2)`, [C, pPro.id]);
check(await err(C, `insert into favorites (user_id, pro_id) values ($1, $2)`, [D, pPro.id]), 'favorito ajeno');
await as(C, `insert into reports (reporter_id, pro_id, reason) values ($1, $2, 'Perfil falso')`, [C, qPro.id]);
check((await as(Q, `select * from reports`)).length === 0 && (await as(A, `select * from reports`)).length === 1, 'reportes solo admin');
await su(`insert into billing values ($1, 'cus_1')`, [pPro.id]);
check(await err(P, `select * from billing`), 'billing solo servidor');
// Fotos
await as(P, `insert into pro_photos (pro_id, path) values ($1, $2)`, [pPro.id, P + '/a.jpg']);
check((await as(null, `select * from pro_photos`)).length === 1, 'fotos públicas');
// Quitar modo domicilio quita el modo de sus servicios
await as(P, `update pros set modes = '{local}' where id = $1`, [pPro.id]);
const sv = await su(`select name, modes from services where pro_id = $1 order by name`, [pPro.id]);
check(sv.every((s) => s.modes.join() === 'local'), 'servicios siguen los modos del perfil');


// Profesión: solicitudes de profesión/especialidad nueva
const salud = await cat('salud'), medico = await cat('medico-general');
check((await as(P, `select needs_license($1::uuid[]) n`, [[medico]]))[0].n === true && (await as(P, `select needs_license($1::uuid[]) n`, [[resid]]))[0].n === false, 'needs_license hereda de la categoría');
const [rq1] = await as(P, `insert into category_requests (pro_id, name, note, status) values ($1, ' Reparación de celulares ', 'Arreglo celulares', 'aprobada') returning *`, [pPro.id]);
check(rq1.status === 'pendiente' && rq1.name === 'Reparación de celulares', 'solicitud entra pendiente');
check(await err(P, `insert into category_requests (pro_id, name) values ($1, 'Reparación de celulares')`, [pPro.id]), 'no repite solicitud pendiente');
check(await err(C, `insert into category_requests (pro_id, name) values ($1, 'Hack')`, [pPro.id]), 'solicitud ajena');
check(await err(P, `insert into category_requests (pro_id, parent_id, name) values ($1, $2, 'Sub de sub')`, [pPro.id, penal], /especialidad/), 'especialidad bajo subcategoría rechazada');
const [rq2] = await as(Q, `insert into category_requests (pro_id, parent_id, name) values ($1, $2, 'Agrario') returning *`, [qPro.id, abog]);
check((await as(Q, `select * from category_requests`)).length === 1, 'cada quien ve sus solicitudes');
check(await err(P, `select resolve_category_request($1, true)`, [rq1.id], /permiso/), 'solo admin resuelve');
const newCat = (await as(A, `select resolve_category_request($1, true) c`, [rq1.id]))[0].c;
const nc = (await su(`select slug, parent_id from categories where id = $1`, [newCat]))[0];
check(nc.slug === 'reparacion-de-celulares' && nc.parent_id === null, 'admin crea profesión nueva ' + JSON.stringify(nc));
check((await su(`select count(*)::int n from pro_categories where pro_id = $1 and category_id = $2`, [pPro.id, newCat]))[0].n === 1, 'el profesional queda en la nueva');
check((await su(`select count(*)::int n from notifications where user_id = $1 and title = 'Ya agregamos tu profesión'`, [P]))[0].n === 1, 'aviso al aprobar');
check(await err(A, `select resolve_category_request($1, true)`, [rq1.id], /resolvi/), 'no se resuelve dos veces');
const [rq3] = await as(Q, `insert into category_requests (pro_id, parent_id, name) values ($1, $2, 'Defensa penal') returning *`, [qPro.id, abog]);
check((await as(A, `select resolve_category_request($1, true, $2) c`, [rq3.id, penal]))[0].c === penal, 'admin junta con una que existe');
await as(A, `select resolve_category_request($1, false, null, null, 'Ya existe como Penal')`, [rq2.id]);
check((await su(`select status from category_requests where id = $1`, [rq2.id]))[0].status === 'rechazada', 'rechazo');
await as(P, `update pros set no_specialty = true where id = $1`, [pPro.id]);
check((await su(`select no_specialty from pros where id = $1`, [pPro.id]))[0].no_specialty === true, 'no_specialty');

// Documentos de verificación
const [doc1] = await as(Q, `insert into pro_documents (pro_id, kind, path, status) values ($1, 'cedula', $2, 'aprobado') returning *`, [qPro.id, Q + '/cedula.pdf']);
check(doc1.status === 'pendiente', 'documento entra pendiente');
check(await err(Q, `insert into pro_documents (pro_id, kind, path) values ($1, 'identificacion', $2)`, [qPro.id, P + '/ine.jpg'], /inv/), 'archivo de otra carpeta');
check(await err(P, `insert into pro_documents (pro_id, kind, path) values ($1, 'identificacion', $2)`, [qPro.id, P + '/ine.jpg']), 'documento en perfil ajeno');
check(await err(Q, `update pro_documents set status = 'aprobado' where id = $1`, [doc1.id]) || (await su(`select status from pro_documents where id = $1`, [doc1.id]))[0].status === 'pendiente', 'el pro no se aprueba solo');
check((await as(C, `select * from pro_documents`)).length === 0 && (await as(null, `select * from pro_documents`).catch(() => [])).length === 0, 'documentos privados');
check((await as(A, `select * from pro_documents`)).length === 1, 'admin ve documentos');
await as(A, `update pros set verified = true where id = $1`, [qPro.id]);
await as(A, `update pro_documents set status = 'rechazado', admin_note = 'Se ve borrosa' where id = $1`, [doc1.id]);
const d1 = (await su(`select status, reviewed_at from pro_documents where id = $1`, [doc1.id]))[0];
check(d1.status === 'rechazado' && d1.reviewed_at, 'admin revisa');
check((await su(`select verified from pros where id = $1`, [qPro.id]))[0].verified === false, 'rechazo quita verificado');
check((await su(`select count(*)::int n from notifications where user_id = $1 and title = 'Revisa tu documento'`, [Q]))[0].n === 1, 'aviso de documento');
await as(Q, `delete from pro_documents where id = $1`, [doc1.id]);
check((await su(`select count(*)::int n from pro_documents`))[0].n === 0, 'borra el rechazado');

// Planes con beneficios, prueba gratis, créditos y promociones
check((await as(null, `select * from plan_features`)).length >= 5 && (await as(null, `select trial_days from app_settings`))[0].trial_days === 30, 'catálogo y ajustes públicos');
check(await err(P, `update app_settings set trial_days = 99`) || (await su(`select trial_days from app_settings`))[0].trial_days === 30, 'pro no cambia ajustes');
check(await err(A, `delete from plan_features where key = 'fotos'`, [], /Akos/), 'beneficio de Akos no se borra');
await as(A, `insert into plan_features (key, name) values ('soporte', 'Soporte por WhatsApp')`);
await as(A, `update plans set benefits = benefits || '{"soporte": true, "fotos": 2, "raro": "x", "cero": 0}' where id = 'free'`);
const fb = (await su(`select benefits from plans where id = 'free'`))[0].benefits;
check(fb.soporte === true && fb.fotos === 2 && !('raro' in fb) && !('cero' in fb), 'beneficios se limpian ' + JSON.stringify(fb));
await as(A, `delete from plan_features where key = 'soporte'`);
check(!('soporte' in (await su(`select benefits from plans where id = 'free'`))[0].benefits), 'borrar beneficio lo quita de los planes');
await as(A, `update plans set stripe_price_id = 'price_1' where id = 'pro'`);
await as(A, `update plans set price_mxn = 249 where id = 'pro'`);
check((await su(`select stripe_price_id from plans where id = 'pro'`))[0].stripe_price_id === null, 'cambiar precio pide precio nuevo en Stripe');
check((await as(P, `select plan_limit($1, 'fotos') n`, [pPro.id]))[0].n === 2 && (await as(Q, `select plan_limit($1, 'servicios') n`, [qPro.id]))[0].n === null, 'plan_limit');
await as(P, `insert into pro_photos (pro_id, path) values ($1, $2)`, [pPro.id, P + '/b.jpg']);
check(await err(P, `insert into pro_photos (pro_id, path) values ($1, $2)`, [pPro.id, P + '/c.jpg'], /permite 2 fotos/), 'límite de fotos del plan');
check((await as(null, `select featured from pro_cards where id = $1`, [qPro.id]))[0].featured === true && (await as(null, `select featured from pro_cards where id = $1`, [pPro.id]))[0].featured === false, 'destacado por beneficio');

// Prueba gratis
const pTrial = (await su(`select trial_until, ref_code from pros where id = $1`, [pPro.id]))[0];
check(pTrial.trial_until && /^[0-9A-F]{6}$/.test(pTrial.ref_code), 'prueba y código al crear');
await as(P, `update pros set trial_until = null, credits = 999, ref_code = 'XXXXXX' where id = $1`, [pPro.id]);
const pT2 = (await su(`select trial_until, credits, ref_code from pros where id = $1`, [pPro.id]))[0];
check(pT2.trial_until && pT2.credits === 0 && pT2.ref_code === pTrial.ref_code, 'pro no se cambia prueba, créditos ni código');
await su(`update pros set trial_until = now() - interval '1 day' where id = $1`, [pPro.id]);
check(!(await as(null, `select * from search_pros(null, null)`)).some((r) => r.id === pPro.id), 'prueba vencida no sale en el mapa');
check((await as(null, `select listed from pro_cards where id = $1`, [pPro.id]))[0].listed === false, 'perfil dice que no está disponible');
const free = (await su(`select s.slot from generate_series(1, 14) g(n), available_slots($1, (now() at time zone 'America/Mexico_City')::date + g.n, $2) s limit 1`, [pPro.id, sInst.id]))[0];
check(free && /no está recibiendo/.test(await err(C, `select book_appointment($1, $2, $3, 'local')`, [pPro.id, sInst.id, free.slot])), 'prueba vencida no recibe citas');
check((await su(`select run_jobs() r`))[0].r.trial_notices >= 1, 'aviso de prueba vencida');
check((await su(`select (run_jobs()->>'trial_notices')::int n`))[0].n === 0, 'el aviso no se repite');
const [ext] = await as(P, `select request_trial_extension('Apenas empecé') id`);
check(await err(P, `select request_trial_extension('Otra')`, [], /Ya pediste/), 'una extensión pendiente a la vez');
check(await err(P, `select resolve_trial_extension($1, true, 10)`, [ext.id], /permiso/), 'solo admin extiende');
await as(A, `select resolve_trial_extension($1, true, 10)`, [ext.id]);
const tu = (await su(`select trial_until > now() + interval '9 days' ok, trial_notice from pros where id = $1`, [pPro.id]))[0];
check(tu.ok && tu.trial_notice === 0, 'extensión desde hoy');
check((await as(null, `select * from search_pros(null, null)`)).some((r) => r.id === pPro.id), 'vuelve al mapa');
const before = (await su(`select trial_until from pros where id = $1`, [pPro.id]))[0].trial_until;
check((await as(A, `select extend_trials(5) n`))[0].n === 1, 'extensión general (sin los de pago)');
check((await su(`select trial_until - $2::timestamptz = interval '5 days' ok from pros where id = $1`, [pPro.id, before]))[0].ok, 'suma 5 días');
check((await as(A, `select extend_trials(5, true) n`))[0].n === 0, 'solo vencidos');

// Créditos por invitar
check((await as(C, `select claim_referral($1) n`, [pTrial.ref_code.toLowerCase()]))[0].n === 'Pedro Luz', 'usuario usa el código');
check((await su(`select credits from pros where id = $1`, [pPro.id]))[0].credits === 10, '10 créditos');
check((await as(C, `select claim_referral($1) n`, [pTrial.ref_code]))[0].n === null, 'no se cobra dos veces');
check((await as(P, `select claim_referral($1) n`, [pTrial.ref_code]))[0].n === null, 'no se invita a sí mismo');
await as(C, `update profiles set referred_by = null where id = $1`, [C]);
check((await su(`select referred_by from profiles where id = $1`, [C]))[0].referred_by === pPro.id, 'usuario no borra quién lo invitó');
check(await err(P, `select redeem_credits()`, [], /Necesitas 100/), 'faltan créditos');
check(await err(P, `insert into credit_ledger (pro_id, amount, reason) values ($1, 500, 'admin')`, [pPro.id]), 'pro no se da créditos');
await as(A, `insert into credit_ledger (pro_id, amount, reason, note) values ($1, 95, 'admin', 'Regalo')`, [pPro.id]);
const tBefore = (await su(`select trial_until from pros where id = $1`, [pPro.id]))[0].trial_until;
await as(P, `select redeem_credits()`);
const red = (await su(`select credits, trial_until - $2::timestamptz = interval '30 days' ok from pros where id = $1`, [pPro.id, tBefore]))[0];
check(red.credits === 5 && red.ok, 'canje = 30 días ' + JSON.stringify(red));
check(await err(Q, `select redeem_credits()`, [], /Necesitas|plan de pago/), 'con plan de pago no canjea aquí');

// Promociones
await as(A, `update plans set benefits = benefits || '{"promociones": 1}' where id = 'free'`);
const [pm] = await as(P, `insert into promos (pro_id, title, body, image_path, radius_km, status, clicks) values ($1, '2x1 en instalaciones', 'Solo diciembre', $2, 900, 'aprobada', 50) returning *`, [pPro.id, P + '/promo.jpg']);
check(pm.status === 'pendiente' && pm.clicks === 0 && pm.radius_km === 50, 'promo entra pendiente y con radio máximo');
check(await err(P, `insert into promos (pro_id, title, image_path) values ($1, 'Otra promo', $2)`, [pPro.id, P + '/b.jpg'], /permite 1/), 'límite de promociones');
check(await err(C, `insert into promos (pro_id, title, image_path) values ($1, 'Hack promo', $2)`, [pPro.id, C + '/x.jpg']), 'promo ajena');
check((await as(null, `select * from nearby_promos(19.25, -103.72)`)).length === 0, 'pendiente no se ve');
await as(A, `update promos set status = 'aprobada' where id = $1`, [pm.id]);
check((await su(`select count(*)::int n from notifications where user_id = $1 and title = 'Tu promoción ya se ve'`, [P]))[0].n === 1, 'aviso de promo aprobada');
check((await as(null, `select * from nearby_promos(19.25, -103.72)`)).length === 1, 'se ve cerca');
check((await as(null, `select * from nearby_promos(20.67, -103.35)`)).length === 0, 'no se ve lejos (Guadalajara)');
check((await as(null, `select * from nearby_promos(null, null)`)).length === 0, 'sin ubicación no hay promos');
await as(null, `select promo_click($1)`, [pm.id]);
await as(C, `select promo_click($1)`, [pm.id]);
check((await su(`select clicks from promos where id = $1`, [pm.id]))[0].clicks === 2, 'clics');
await as(P, `update promos set title = '3x1 en instalaciones' where id = $1`, [pm.id]);
check((await su(`select status from promos where id = $1`, [pm.id]))[0].status === 'pendiente', 'editar la vuelve a revisar');
check((await as(C, `select * from promos`)).length === 0, 'promos privadas fuera de nearby_promos');

// Categoría nueva antes de «Otros servicios»
const [rq4] = await as(Q, `insert into category_requests (pro_id, name) values ($1, 'Barista') returning *`, [qPro.id]);
const bar = (await as(A, `select resolve_category_request($1, true, null, null, '', 'coffee') c`, [rq4.id]))[0].c;
const order = await su(`select slug, icon from categories where parent_id is null order by sort`);
check(order[order.length - 1].slug === 'otros' && order.find((c) => c.slug === 'barista')?.icon === 'coffee', 'nueva profesión antes de Otros, con ícono');


// Carrusel por zona y categorías con imagen
await as(A, `update categories set image_path = 'x/cat.jpg' where slug = 'barista'`);
check((await as(null, `select image_path from categories where slug = 'barista'`))[0].image_path === 'x/cat.jpg', 'imagen de categoría');
await as(A, `update promos set status = 'aprobada' where id = $1`, [pm.id]);
const [bAll] = await as(A, `insert into banners (kind, title, image_path, sort) values ('noticia', 'Akos llega a Colima', 'a/n.jpg', 2) returning *`);
const [bCol] = await as(A, `insert into banners (kind, title, image_path, zone_name, lat, lng, radius_km, sort, pro_id) values ('descuento', '50 % en Colima', 'a/c.jpg', 'Colima', 19.24, -103.72, 30, 1, $1) returning *`, [pPro.id]);
await as(A, `insert into banners (title, image_path, zone_name, lat, lng, radius_km) values ('Solo Guadalajara', 'a/g.jpg', 'GDL', 20.67, -103.35, 20)`);
await as(A, `insert into banners (title, image_path, ends_on, starts_on) values ('Vencido', 'a/v.jpg', current_date - 1, current_date - 5)`);
const car = await as(null, `select * from carousel(19.25, -103.72)`);
check(car.length === 3 && car[0].id === bCol.id && car[1].id === bAll.id && car[2].source === 'promo', 'carrusel: zona, general y promo ' + JSON.stringify(car.map((c) => c.title)));
check(car[0].pro_name !== null && car[0].distance_km !== null, 'banner con profesional y distancia');
const carG = await as(null, `select title from carousel(20.67, -103.35)`);
check(carG.length === 2 && carG.some((c) => c.title === 'Solo Guadalajara'), 'carrusel de otra zona');
check((await as(null, `select * from carousel(null, null)`)).length === 1, 'sin ubicación solo lo general');
check(await err(null, `select * from banners`), 'banners no se leen directo');
check(await err(C, `insert into banners (title, image_path) values ('Hack', 'x/y.jpg')`), 'solo admin crea banners');
await as(null, `select banner_click($1)`, [bCol.id]);
check((await su(`select clicks from banners where id = $1`, [bCol.id]))[0].clicks === 1, 'clic de banner');
check((await as(null, `select * from search_pros(19.25, -103.72, 50)`)).length >= 1, 'búsqueda con orden por plan');

console.log(`\n${ok} bien, ${fail} mal`);
process.exit(fail ? 1 : 0);
