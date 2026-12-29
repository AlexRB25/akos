// Imagen destacada (1024x500) e ícono (512x512) de Google Play para Akos y Akos Pro.
import fs from "fs"; import path from "path"; import { createRequire } from "module"; import { fileURLToPath } from "url";
const pp = createRequire("C:/Users/AlexR/AppData/Roaming/npm/node_modules/hyperframes/package.json")("puppeteer-core");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const b64 = (f) => "data:image/png;base64," + fs.readFileSync(f).toString("base64");
const APPS = {
  usuario: { name: "Akos", line: "Encuentra profesionales cerca de ti y agenda tu cita", shots: ["inicio", "perfil"] },
  profesional: { name: "Akos Pro", line: "Recibe citas, organiza tu agenda y crece tu negocio", shots: ["agenda", "resumen"] },
};
const browser = await pp.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const pg = await browser.newPage();
for (const [app, a] of Object.entries(APPS)) {
  const out = path.join(HERE, app, "google_play");
  const icon = path.join(HERE, "..", "apps", app, "assets", "images", "icon.png");
  await pg.setViewport({ width: 512, height: 512 });
  await pg.setContent(`<style>*{margin:0}img{width:512px;height:512px;display:block}</style><img src="${b64(icon)}">`);
  await pg.screenshot({ path: path.join(out, "icono_512.png") });
  const shots = a.shots.map((s) => b64(path.join(HERE, app, "crudas", s + ".png")));
  await pg.setViewport({ width: 1024, height: 500 });
  await pg.setContent(`<style>*{margin:0;box-sizing:border-box}body{width:1024px;height:500px;overflow:hidden;background:linear-gradient(120deg,#1D1D1B 45%,#D0131A);font-family:'Segoe UI',Arial;color:#fff;position:relative}
    .t{position:absolute;left:60px;top:120px;width:480px}.t img{width:110px;height:110px;border-radius:24px;display:block;margin-bottom:22px}
    h1{font-size:62px;font-weight:800;line-height:1}p{font-size:28px;line-height:1.25;margin-top:14px;color:#f1f1f1}
    .s{position:absolute;top:40px;height:560px;border-radius:26px;border:6px solid #111;box-shadow:0 20px 50px rgba(0,0,0,.5)}</style>
    <div class="t"><img src="${b64(icon)}"><h1>${a.name}</h1><p>${a.line}</p></div>
    <img class="s" style="left:600px;transform:rotate(-5deg)" src="${shots[1]}"><img class="s" style="left:790px;top:70px;transform:rotate(4deg)" src="${shots[0]}">`);
  await pg.screenshot({ path: path.join(out, "destacada_1024x500.png") });
  console.log(app, "listo");
}
await browser.close();
