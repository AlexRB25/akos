# Akos

Directorio de profesionales y servicios cercanos en un mapa: abogados (penal, familiar…), electricistas,
panaderías, wedding planners y lo que el administrador agregue. El usuario busca por distancia, nombre o
categoría/subcategoría, ve fotos de trabajos, servicios, horarios y calificaciones, y agenda una cita.
El profesional acepta o rechaza, el usuario marca que asistió, el profesional la termina y el usuario califica.

Los profesionales se registran gratis o pagan el plan **Pro** (Stripe): por ahora su único beneficio es
aparecer primero en las búsquedas (con insignia «Destacado»).

| Pieza | Carpeta | Qué es |
| --- | --- | --- |
| Base de datos | `supabase/schema.sql` | Tablas, reglas, RPC, RLS y permisos. Se pega completo en Supabase → SQL Editor → Run (se puede correr varias veces). |
| Pruebas del esquema | `supabase/tests/` | `npm i && npm test`: corre el esquema en PGlite con ~75 comprobaciones. |
| Web de usuarios | `web/` | Next.js (puerto 3000). Mapa, perfiles, agendar, panel del usuario (`/panel`), cron, push, borrar cuenta. |
| Web de profesionales | `pro/` | Next.js (puerto 3002). Portada con beneficios y precios, panel del profesional (`/profesional`), Stripe. |
| Panel de administración | `admin/` | Next.js aparte (puerto 3001). Entra con Supabase y exige `profiles.is_admin`. |
| Apps | `mobile/` | Monorepo Expo: `apps/usuario` (Akos), `apps/profesional` (Akos Pro), `packages/shared` (`@akos/shared`). |
| Marca | `brand/` | Logo maestro e íconos generados de él. |

## Marca

- Rojo `#D0131A`, negro `#1D1D1B`, blanco `#FFFFFF`. Tipografía Montserrat.
- Logo maestro: `brand/akos-logo-master.jpg` (copia en `OneDrive\Documentos\Proyectos\apps\Akos\assets\logos`).

## Contrato común

### Flujo de una cita

```
pendiente ──(profesional)──► aceptada ──(usuario: confirm_attendance)──► (profesional: finish_appointment)
   │                           │                                            ├─► completada ──► rate_appointment
   │                           │                                            └─► no_asistio
   ├─► rechazada (respond_appointment false)
   ├─► expirada  (run_jobs: nadie respondió antes de respond_by)
   └─► cancelada (cancel_appointment, cualquiera de los dos; también desde aceptada)
```

Si el profesional tiene `auto_accept`, la cita nace aceptada. Si el usuario marcó asistencia y el profesional
no la cerró en 24 h, `run_jobs` la completa sola.

### RPC principales

| RPC | Quién | Para qué |
| --- | --- | --- |
| `search_pros(lat, lng, radius_km, query, category, mode, min_rating, sort, limit)` | cualquiera | Mapa y lista. `category` incluye sus subcategorías. `sort`: relevancia (Pro primero) / distancia / calificacion. |
| `available_slots(pro, date, service, mode)` | cualquiera | Horarios libres de un día. |
| `book_appointment(pro, service, starts_at, mode, notes, address, lat, lng)` | usuario | Agenda. |
| `respond_appointment(id, accept, message)` | profesional | Acepta o rechaza. |
| `cancel_appointment(id, reason)` | ambos | Cancela. |
| `confirm_attendance(id)` | usuario | «Ya estoy aquí / asistí» (desde 30 min antes). |
| `finish_appointment(id, 'completada' \| 'no_asistio', final_price)` | profesional | Cierra la cita. |
| `rate_appointment(id, rating, comment)` / `reply_review(id, reply)` | usuario / profesional | Reseñas. |
| `pro_book(starts_at, service, client_name, client_phone, duration, price, notes, mode, address)` | profesional | Cita a mano. |
| `pro_stats(from, to)` | profesional | Resumen. |
| `admin_stats()` | administrador | Métricas. |
| `run_jobs()` | solo servidor | Recordatorios, vencimientos, autocompletar. Cron cada hora. |

Lectura pública: vistas `pro_cards` (sin plan, cédula ni ubicación exacta si el profesional la oculta) y
`review_cards`; tablas `categories`, `plans`, `services`, `pro_hours`, `pro_photos`, `pro_categories`.
La tabla `pros` solo la leen su dueño y el administrador.

### Avisos (`notifications.data.url`)

- `/panel/...` → app **Akos** (usuario): `/panel/citas`.
- `/profesional/...` → app **Akos Pro**: `/profesional/agenda`, `/profesional/resenas`.

### Archivos

Bucket público `media`, carpeta `<user_id>/…` (fotos de perfil, portada, fotos de trabajos; máx. 10 MB, jpg/png/webp).

### Variables de entorno

Cada sitio tiene su `.env.example` (`web/`, `pro/`, `admin/`). Las variables del navegador usan el prefijo `PB_` y se
listan en `next.config.ts`.

## Más adelante (no hecho)

- Comprar un servicio (p. ej. jardinería a domicilio) o pedir cotización y aceptarla en la app.
- Más beneficios del plan Pro.
- Pagos dentro de la app (hoy el servicio se paga directo al profesional).

## Panel de administración

```bash
cd admin
cp .env.example .env.local   # PB_SUPABASE_URL, PB_SUPABASE_PUBLISHABLE_KEY (mismo proyecto que la web), PB_WEB_URL
npm install
npm run dev                  # http://localhost:3001
```

Entra con una cuenta normal de Akos (correo y contraseña) que sea administradora. Para hacerte admin, en
Supabase → SQL Editor:

```sql
update public.profiles set is_admin = true where email = 'tu@correo.com';
```

No usa llave secreta: todo lo permite `profiles.is_admin` con la seguridad por fila del esquema. Secciones:
Resumen (`admin_stats`), Usuarios (bloquear, hacer admin), Profesionales (verificar, suspender, regalar plan),
Categorías (árbol de dos niveles), Citas, Reseñas (ocultar/borrar), Reportes y Planes.

## Apps

Monorepo Expo SDK 57 en `mobile/` (npm workspaces). Una sola cuenta sirve en las dos apps.

| App | Carpeta | Nombre / paquete | Qué hace |
| --- | --- | --- | --- |
| Usuarios | `apps/usuario` | Akos · `com.akos.app` · esquema `akos` | Explorar (mapa o lista, filtros, categorías y subcategorías), perfil del profesional, agendar, mis citas (cancelar, «ya estoy aquí», calificar), favoritos, cuenta. |
| Profesionales | `apps/profesional` | Akos Pro · `com.akos.pro` · esquema `akospro` | Asistente para crear el perfil, agenda (aceptar/rechazar, terminar, no asistió, cita a mano), resumen, perfil (datos, ubicación, categorías, servicios, horarios y días libres, fotos, pausa), reseñas, plan (se paga en la web). |
| Compartido | `packages/shared` | `@akos/shared` | Supabase, sesión, tipos, formatos, tema (rojo/negro/blanco), push, ubicación, selector de mapa, pantallas de entrar/registro/notificaciones/cuenta. |

```bash
cd mobile
npm install
cp apps/usuario/.env.example apps/usuario/.env          # y lo mismo en apps/profesional
npm run usuario        # o: npm run profesional
```

Variables (`.env` de cada app): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY` (llave publicable),
`EXPO_PUBLIC_WEB_URL` (sitio de usuarios: términos, privacidad y, en Akos, borrar cuenta), `EXPO_PUBLIC_PRO_URL`
(sitio de profesionales: `/profesional/plan` para pagar el plan y, en Akos Pro, borrar cuenta) —en desarrollo la IP de tu PC—,
`GOOGLE_MAPS_API_KEY` y `EAS_PROJECT_ID` (push; vacío = sin push).

**Llave de Google Maps:** el mapa usa `react-native-maps`. En Android necesita una llave de *Maps SDK for
Android* (Google Cloud → APIs y servicios → Credenciales; restríngela a los paquetes `com.akos.app` y
`com.akos.pro`). Se lee en `app.config.js` desde `GOOGLE_MAPS_API_KEY` (en `.env` o como secreto de EAS) al
compilar; sin ella el mapa sale gris. En Expo Go funciona sin llave. iOS usa Apple Maps y no la necesita.

Revisar: `npm run typecheck` y `npm run lint` dentro de `mobile/`.

## Web de usuarios (`web/`) y web de profesionales (`pro/`)

Son dos proyectos de Vercel aparte desde el mismo repositorio (Root Directory `web` y `pro`), los dos con el mismo
Supabase. Las cuentas son las mismas: quien entra en uno también existe en el otro.

| | `web/` (usuarios) | `pro/` (profesionales) |
| --- | --- | --- |
| Correr | `cd web && npm i && npm run dev` → http://localhost:3000 | `cd pro && npm i && npm run dev` → http://localhost:3002 |
| Páginas | `/`, `/buscar` (mapa Leaflet + OpenStreetMap), `/p/[id]`, `/agendar/[id]`, `/panel/{citas,favoritos,notificaciones,perfil}`, `/entrar`, `/registro`, `/nueva-contrasena`, `/terminos`, `/privacidad` | `/` (beneficios y precios), `/profesional` (resumen), `/profesional/{agenda,perfil,servicios,horarios,fotos,resenas,plan,notificaciones}`, `/entrar`, `/registro`, `/nueva-contrasena`, `/pago`, `/terminos`, `/privacidad` |
| API | `/api/geo`, `/api/cuenta` (DELETE), `/api/cron/jobs`, `/api/push` | `/api/geo`, `/api/cuenta` (DELETE), `/api/stripe/checkout`, `/api/stripe/portal`, `/api/stripe/webhook` |
| Variables | Supabase, `SITE_URL`, `PB_USUARIOS_URL`, `PB_PRO_URL`, `CRON_SECRET`, `EXPO_ACCESS_TOKEN` | Supabase, `SITE_URL`, `PB_USUARIOS_URL`, `PB_PRO_URL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |

- Enlaces cruzados: el sitio de usuarios lleva «¿Eres profesional?» a `PB_PRO_URL`; el de profesionales lleva «Buscar
  profesionales», «Ver mi perfil público» y «Mis citas como usuario» a `PB_USUARIOS_URL`. Un aviso abierto en el sitio
  equivocado se manda al otro (`/profesional/...` → profesionales; lo demás → usuarios).
- **Stripe** (en `pro/`): Developers → Webhooks → `<PRO SITE_URL>/api/stripe/webhook` con `checkout.session.completed`,
  `customer.subscription.created`, `customer.subscription.updated` y `customer.subscription.deleted`. El precio y el
  periodo salen de la tabla `plans` (`price_mxn`, `billing_interval`); el webhook pone `pros.plan` y `plan_until`.
- **Push** (en `web/`): Supabase → Database → Webhooks → INSERT en `public.notifications` → POST
  `<USUARIOS SITE_URL>/api/push` con el encabezado `x-cron-secret: <CRON_SECRET>`. Cada token va a su app según la url
  del aviso (`/profesional…` → Akos Pro; lo demás → Akos).
- **Cron** (en `web/`): `vercel.json` llama `/api/cron/jobs` una vez al día (lo que permite Vercel Hobby). Para que los
  recordatorios y vencimientos corran **cada hora**, programa un cron externo (p. ej. cron-job.org) a
  `GET <USUARIOS SITE_URL>/api/cron/jobs` con `Authorization: Bearer <CRON_SECRET>`.
- Supabase → Authentication → URL Configuration: agrega los dos dominios en Redirect URLs (confirmación de correo y
  `/nueva-contrasena`).
- **Apps móviles**: usan la web de usuarios para `DELETE /api/cuenta` y abren `{PRO_URL}/profesional/plan` para
  contratar el plan.

