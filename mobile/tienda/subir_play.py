"""Sube a Google Play la ficha (es-419) y el .aab de una app de Akos.

  python subir_play.py <usuario|profesional> <ruta del .aab> --probar   -> arma y valida, pero descarta el cambio
  python subir_play.py <usuario|profesional> <ruta del .aab>            -> lo confirma
Ficha: <app>/ficha-google-play.md y <app>/google_play/ (capturas.mjs, destacada.mjs).
El .aab va a producción (o a la pista de --pista=alpha|internal); si la app nunca se publicó queda como borrador y se manda
a revisión desde la consola. Cuentas personales nuevas: Google no abre producción hasta pasar una prueba cerrada (alpha).
La llave de la cuenta de servicio está en ~/.playconsole.json (no se imprime).
"""
import glob
import os
import re
import sys

import httplib2
from google.oauth2 import service_account
from google_auth_httplib2 import AuthorizedHttp
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

APP, AAB = sys.argv[1], sys.argv[2]
PKG = {"usuario": "com.akos.app", "profesional": "com.akos.pro"}[APP]
LANG = "es-419"
TRACK = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--pista=")), "production")
NOTAS = "Primera versión de Akos." if APP == "usuario" else "Primera versión de Akos Pro."
DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), APP)
G = os.path.join(DIR, "google_play")

md = open(os.path.join(DIR, "ficha-google-play.md"), encoding="utf-8").read().replace("\r", "")


def seccion(nombre):
    return re.search(r"## %s[^\n]*\n\n(.*?)(?=\n## |\Z)" % nombre, md, re.S).group(1).strip()


title = re.search(r"Nombre de la app[^|]*\| ([^|]+?) \|", md).group(1)
short = seccion("Descripción breve").split("\n")[0]
full = seccion("Descripción completa")
assert len(title) <= 30 and len(short) <= 80 and len(full) <= 4000
tel = sorted(glob.glob(os.path.join(G, "telefono", "*.png")))
tab = sorted(glob.glob(os.path.join(G, "tableta", "*.png")))
assert 2 <= len(tel) <= 8 and len(tab) <= 8 and os.path.isfile(AAB)

cr = service_account.Credentials.from_service_account_file(
    os.path.expanduser("~/.playconsole.json"), scopes=["https://www.googleapis.com/auth/androidpublisher"])
http = httplib2.Http(timeout=1800)
http.redirect_codes = http.redirect_codes - {308}
s = build("androidpublisher", "v3", http=AuthorizedHttp(cr, http=http), cache_discovery=False).edits()
e = s.insert(packageName=PKG, body={}).execute()["id"]
ok = False
try:
    s.listings().update(packageName=PKG, editId=e, language=LANG, body={
        "language": LANG, "title": title, "shortDescription": short, "fullDescription": full}).execute()
    for tipo, files in [("icon", [G + "/icono_512.png"]), ("featureGraphic", [G + "/destacada_1024x500.png"]),
                        ("phoneScreenshots", tel), ("sevenInchScreenshots", tab), ("tenInchScreenshots", tab)]:
        s.images().deleteall(packageName=PKG, editId=e, language=LANG, imageType=tipo).execute()
        for f in files:
            s.images().upload(packageName=PKG, editId=e, language=LANG, imageType=tipo,
                              media_body=MediaFileUpload(f, mimetype="image/png")).execute()
        print(tipo, len(files))

    req = s.bundles().upload(packageName=PKG, editId=e,
                             media_body=MediaFileUpload(AAB, mimetype="application/octet-stream", resumable=True, chunksize=8 * 1024 * 1024))
    res = None
    while res is None:
        _, res = req.next_chunk()
    code = res["versionCode"]
    print("aab subido, versionCode", code)

    for status in ("completed", "draft"):
        try:
            s.tracks().update(packageName=PKG, editId=e, track=TRACK, body={"track": TRACK, "releases": [{
                "status": status, "versionCodes": [str(code)], "releaseNotes": [{"language": LANG, "text": NOTAS}]}]}).execute()
            s.validate(packageName=PKG, editId=e).execute()
            print(TRACK, "como", status)
            break
        except Exception as ex:  # app nunca publicada: solo acepta borrador
            if status == "draft":
                raise
            print("no acepta", status, "->", str(ex)[:160])
    print("válida:", title, "|", short, "|", len(full))
    if "--probar" not in sys.argv:
        s.commit(packageName=PKG, editId=e).execute()
        ok = True
        print("confirmado en Play")
finally:
    if not ok:
        s.delete(packageName=PKG, editId=e).execute()
