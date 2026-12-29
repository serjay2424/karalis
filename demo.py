from pathlib import Path
import base64, json, sys


def read(path):
    return Path(path).read_text(encoding="utf8")


html = read("frontend/index.html")
html = html[: html.index("<script src=")]
html=html.replace('<meta charset="utf-8">', """<meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">""")
photos = {
    p.stem: "data:image/webp;base64," + base64.b64encode(p.read_bytes()).decode()
    for p in Path("static").glob("*.webp")
}
if "--web" in sys.argv:
    photos = {key: "./static/" + key + ".webp" for key in photos}
    html = html.replace("img-src data:", "img-src 'self' data:")
html = html.replace(
    '<link rel="stylesheet" href="/frontend/style.css">',
    "<style>" + read("frontend/style.css") + "</style>",
)
html += (
    "<script>window.seed="
    + read("business.json").replace("</", r"<\/")
    + ";window.pantrySeed=" + read("pantry.json").replace("</", r"<\/")
    + ";window.photos="
    + json.dumps(photos, sort_keys=True)
    + ";</script><script>"
    + read("frontend/locale.js") + "\n"
    + read("frontend/branding.js") + "\n"
    + read("frontend/offers.js") + "\n"
    + read("frontend/tables.js") + "\n" + read("frontend/service.js") + "\n"
    + read("frontend/app.js")
    + "</script></html>"
)
if "--web" in sys.argv:
    html=html.replace("connect-src 'none'", "connect-src 'self'; worker-src 'self'; manifest-src 'self'")
    html=html.replace("<header>",read("frontend/head.html")+"<header>").replace("</script></html>",read("frontend/install.js")+"</script></html>")
Path(sys.argv[1]).write_text(html, encoding="utf8")
