// Capturas de tienda de Akos y Akos Pro: las apps reales (export web) con datos FICTICIOS (datos.mjs).
//   node tienda/capturas.mjs <usuario|profesional> <carpeta del export web> [--probar]
// Salida: tienda/<app>/google_play/{telefono,tableta}/*.png
import http from "http"; import fs from "fs"; import path from "path"; import { createRequire } from "module"; import { fileURLToPath } from "url";
import { build, HOY, USER, OWNER, ME, COLORS } from "./datos.mjs";
const pp = createRequire("C:/Users/AlexR/AppData/Roaming/npm/node_modules/hyperframes/package.json")("puppeteer-core");
const [APP, DIST, probar] = [process.argv[2], process.argv[3], process.argv.includes("--probar")];
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, APP, "google_play"), RAW = path.join(HERE, APP, "crudas");
fs.mkdirSync(RAW, { recursive: true });
const REAL = "https://tblzuujzmmyiodtgegcc.supabase.co", PUB = "sb_publishable_BMU3jDGjxOyGaPXTvupaeg_1DBwpYOu";
const categories = await (await fetch(`${REAL}/rest/v1/categories?select=*&active=eq.true&order=sort`, { headers: { apikey: PUB } })).json();
const D = build(categories);
const pro = APP === "profesional";
const me = pro ? OWNER : USER;

const svg = (body, w = 400, h = 400) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`;
function image(name) {
  const m = name.match(/^(p\d)-(avatar|cover)\.svg$/);
  if (m) {
    const [color, emoji] = COLORS[m[1]];
    if (m[2] === "avatar") return svg(`<rect width="400" height="400" fill="${color}"/><text x="200" y="265" font-size="200" text-anchor="middle">${emoji}</text>`);
    return svg(`<defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#1D1D1B"/></linearGradient></defs><rect width="800" height="400" fill="url(#g)"/><text x="620" y="290" font-size="220" opacity=".35" text-anchor="middle">${emoji}</text>`, 800, 400);
  }
  if (/^foto\d/.test(name)) { const n = +name[4]; return svg(`<rect width="400" height="400" fill="${["#E0F2F1", "#E3F2FD", "#FCE4EC", "#FFF8E1"][n - 1]}"/><text x="200" y="260" font-size="170" text-anchor="middle">${["😁", "🦷", "🪥", "✨"][n - 1]}</text>`); }
  if (/^promo\d/.test(name)) { const n = +name[5]; return svg(`<defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="${n === 1 ? "#0E9F6E" : "#E74694"}"/><stop offset="1" stop-color="#1D1D1B"/></linearGradient></defs><rect width="800" height="400" fill="url(#g)"/><text x="640" y="280" font-size="200" opacity=".5" text-anchor="middle">${n === 1 ? "🦷" : "🎂"}</text>`, 800, 400); }
  return svg(`<rect width="400" height="400" fill="#eee"/>`);
}

function filter(rows, params) {
  for (const [k, v] of params) {
    if (["select", "order", "limit", "offset"].includes(k)) continue;
    if (v.startsWith("eq.")) rows = rows.filter((r) => !(k in r) || String(r[k]) === v.slice(3));
    else if (v.startsWith("in.(")) { const set = v.slice(4, -1).split(",").map((x) => x.replace(/"/g, "")); rows = rows.filter((r) => !(k in r) || set.includes(String(r[k]))); }
  }
  return rows;
}
const tables = () => ({
  pro_cards: D.pros, pros: D.pros, services: D.services, pro_hours: D.hours, pro_photos: D.photos, review_cards: D.reviews, reviews: D.reviews,
  appointments: pro ? D.appointments : D.myAppointments, profiles: [pro ? D.ownerProfile : D.profile], plans: D.plans, plan_features: D.features,
  favorites: pro ? [] : ["p3", "p1", "p6", "p8"].map((pro_id) => ({ pro_id, user_id: USER, created_at: HOY.toISOString() })), promos: [], time_off: [], notifications: [],
  pro_categories: D.pros[0].category_ids.map((category_id) => ({ pro_id: "p1", category_id })), app_settings: [{ trial_days: 30, referral_credits: 1, credits_per_month: 1, promo_review: true, promo_max_radius_km: 10 }],
});
function rpc(name, body) {
  if (name === "search_pros") return D.search;
  if (name === "carousel") return D.carousel;
  if (name === "nearby_promos") return D.promos;
  if (name === "pro_stats") return D.stats;
  if (name === "available_slots") {
    const day = body?.p_date ?? HOY.toISOString().slice(0, 10);
    return ["09:00", "09:30", "10:30", "11:00", "12:30", "16:00", "16:30", "17:30", "18:00", "19:00"].map((h) => ({ slot: new Date(`${day}T${h}:00-06:00`).toISOString() }));
  }
  if (name === "plan_limit") return 99;
  return null;
}

const server = http.createServer(async (q, r) => {
  const u = new URL(q.url, "http://x"), p = decodeURIComponent(u.pathname);
  for (const k of ["origin", "headers", "methods"]) r.setHeader("access-control-allow-" + k, "*");
  r.setHeader("access-control-expose-headers", "*");
  if (q.method === "OPTIONS") return r.end();
  let raw = ""; for await (const c of q) raw += c;
  const body = raw ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : null;
  const J = (o) => { r.setHeader("content-type", "application/json"); r.end(JSON.stringify(o)); };
  if (p.startsWith("/auth/v1/user")) return J(session.user);
  if (p.startsWith("/auth/")) return J(session);
  if (p.startsWith("/storage/")) { r.setHeader("content-type", "image/svg+xml"); return r.end(image(p.split("/").pop())); }
  if (p.startsWith("/rest/v1/rpc/")) return J(rpc(p.slice(13), body));
  if (p === "/rest/v1/categories") return J(filter(categories, u.searchParams));
  if (p.startsWith("/rest/v1/")) {
    if (q.method !== "GET") return J([]);
    const t = tables()[p.slice(9)];
    if (!t) console.log("tabla sin datos:", p.slice(9));
    let rows = filter(t ?? [], u.searchParams);
    if (p === "/rest/v1/pros" && pro) rows = D.pros.filter((x) => x.owner_id === OWNER);
    if (p === "/rest/v1/pros" && !pro && u.searchParams.get("owner_id")) rows = [];
    if (/pgrst.object/.test(q.headers.accept || "")) return J(rows[0] ?? null);
    return J(rows);
  }
  let f = path.join(DIST, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, "index.html");
  r.setHeader("content-type", { ".js": "text/javascript", ".html": "text/html", ".png": "image/png", ".ttf": "font/ttf", ".css": "text/css", ".json": "application/json" }[path.extname(f)] || "application/octet-stream");
  r.end(fs.readFileSync(f));
}).listen(4600);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const user = { id: me, aud: "authenticated", role: "authenticated", email: "demo@example.com", app_metadata: { provider: "email" }, user_metadata: {}, created_at: HOY.toISOString() };
const session = { access_token: b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: me, exp: 4e9, role: "authenticated" }) + ".eA", refresh_token: "x", token_type: "bearer", expires_in: 1e8, expires_at: 4e9, user };

const browser = await pp.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--lang=es-MX"] });
const ctx = browser.defaultBrowserContext();
await ctx.overridePermissions("http://localhost:4600", ["geolocation"]);
const pg = await browser.newPage();
pg.on("pageerror", (e) => console.log("ERR", e.message.slice(0, 200)));
await pg.setGeolocation({ latitude: ME.lat, longitude: ME.lng });
await pg.evaluateOnNewDocument((s, t) => {
  try { localStorage.setItem("sb-localhost-auth-token", JSON.stringify(s)); localStorage.setItem("akos.idioma", "es"); } catch {}
  const R = Date, off = t - R.now();
  globalThis.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } };
}, session, +HOY);
await pg.setViewport({ width: 412, height: 860, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });

const SHOTS = pro
  ? [["agenda", "/", "Tu agenda del día, en orden"], ["resumen", "/resumen", "Cuánto ganas y cuántas citas tienes"], ["resenas", "/resenas", "Responde a tus reseñas"], ["perfil", "/perfil", "Tu perfil en el mapa de Akos"], ["horarios", "/horarios", "Tu horario, sin choques"], ["plan", "/plan", "Sal primero en tu zona"]]
  : [["inicio", "/", "Encuentra profesionales cerca de ti"], ["mapa", "/mapa", "Míralos en el mapa"], ["perfil", "/pro/p1", "Mira precios, fotos y reseñas"], ["agendar", "/agendar/p1", "Agenda tu cita en segundos", 0, ["Limpieza dental", "11:00"]], ["citas", "/citas", "Tus citas, siempre a la mano"], ["favoritos", "/favoritos", "Guarda a tus favoritos"]];
const only = process.argv.find((a) => a.startsWith("--solo="))?.slice(7);
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
for (const [k, url, , scroll, click] of SHOTS) {
  if (only && only !== k) continue;
  await pg.goto("http://localhost:4600" + url, { waitUntil: "load" }); await wait(4500);
  await pg.addStyleTag({ content: "[role=tablist]{height:74px!important;padding-bottom:12px!important}" }); await wait(300);
  if (click) {
    for (const txt of [].concat(click)) {
      await pg.evaluate((txt) => { const el = [...document.querySelectorAll("div")].filter((d) => d.textContent.trim() === txt).pop(); el?.click(); }, txt);
      await wait(2000);
    }
    await pg.evaluate(() => { for (const e of document.querySelectorAll("*")) if (e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY)) e.scrollTop = 520; });
    await wait(800);
  }
  if (scroll) { await pg.evaluate((y) => { for (const e of document.querySelectorAll("*")) if (e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY)) e.scrollTop = y; }, scroll); await wait(600); }
  await pg.screenshot({ path: path.join(RAW, k + ".png") });
  console.log("cruda", k);
}
if (!probar) {
  const css = "*{margin:0;box-sizing:border-box}body{background:linear-gradient(165deg,#D0131A,#1D1D1B 70%);font-family:'Segoe UI',Arial;color:#fff;overflow:hidden}";
  const q = await browser.newPage();
  let n = 0;
  for (const [k, , cap] of SHOTS) {
    const img = fs.readFileSync(path.join(RAW, k + ".png")).toString("base64"); n++;
    for (const [s, w, h, ph] of [["telefono", 1080, 1920, 1580], ["tableta", 1440, 2560, 2120]]) {
      await q.setViewport({ width: w, height: h });
      await q.setContent(`<style>${css}h1{height:${h - ph - 60}px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:${w * 0.064}px;font-weight:800;padding:0 ${w * 0.06}px;line-height:1.15}img{display:block;margin:auto;height:${ph}px;border-radius:44px;border:8px solid #111}</style><h1>${cap}</h1><img src="data:image/png;base64,${img}">`);
      fs.mkdirSync(path.join(OUT, s), { recursive: true }); await q.screenshot({ path: path.join(OUT, s, `${n}-${k}.png`) });
    }
  }
  console.log("listas", n);
}
await browser.close(); server.close();
