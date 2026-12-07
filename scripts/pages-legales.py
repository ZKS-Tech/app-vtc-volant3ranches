#!/usr/bin/env python3
"""Construit pages-legales/ : CGV, confidentialité, suppression de compte et mentions légales,
en pages web autonomes à déposer sur Cloudflare Pages (gratuit, sans toucher au site vitrine).

Usage : python3 scripts/pages-legales.py "7 décembre 2026"
"""
import pathlib, re, subprocess, sys

date = sys.argv[1] if len(sys.argv) > 1 else '[date de publication]'
racine = pathlib.Path(__file__).resolve().parent.parent
sortie = racine / 'pages-legales'

def fragment(nom):
    s = (racine / 'docs' / nom).read_text()
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S)
    return s.replace('⚠️', '').replace('[date de publication]', date).strip()

def depuis_md(nom):
    html = subprocess.run(['pandoc', '-f', 'markdown', '-t', 'html', '--wrap=none', str(racine / 'docs' / nom)],
                          check=True, capture_output=True, text=True).stdout
    return html

STYLE = """
:root{--fond:#f7f6f2;--texte:#1d2330;--doux:#5b6170;--accent:#2b3a8c;--trait:#e2e0d8}
@media (prefers-color-scheme:dark){:root{--fond:#12151c;--texte:#e9e8e3;--doux:#a3a7b2;--accent:#9fb0ff;--trait:#2a2f3a}}
*{box-sizing:border-box}body{margin:0;background:var(--fond);color:var(--texte);font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:760px;margin:0 auto;padding:24px 16px 64px}
header{border-bottom:1px solid var(--trait);padding:16px;text-align:center}header a{color:var(--texte);font-weight:700;text-decoration:none}
nav{display:flex;flex-wrap:wrap;gap:8px 18px;justify-content:center;margin-top:8px;font-size:15px}
a{color:var(--accent)}h1{font-size:1.8em;line-height:1.2}h2{margin-top:2em;font-size:1.3em}h3{font-size:1.1em}
footer{text-align:center;color:var(--doux);font-size:14px;padding:24px 16px;border-top:1px solid var(--trait)}
"""
PAGES = [
    ('conditions-generales-de-vente', 'Conditions générales de vente', lambda: fragment('conditions-generales-de-vente.html')),
    ('politique-de-confidentialite', 'Politique de confidentialité', lambda: fragment('politique-confidentialite.html')),
    ('suppression-compte', 'Supprimer son compte', lambda: fragment('suppression-compte.html')),
    ('mentions-legales', 'Mentions légales', lambda: depuis_md('mentions-legales.md')),
]
nav = ''.join(f'<a href="/{c}/">{t}</a>' for c, t, _ in PAGES)

def page(titre, corps):
    return f"""<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{titre} · Volant3ranches VTC</title><style>{STYLE}</style></head>
<body><header><a href="https://volant3ranches-vtc.fr">Volant3ranches VTC</a><nav>{nav}</nav></header>
<main>{corps}</main>
<footer>Volant3ranches · SASU · SIREN 932 513 443 · <a href="mailto:contact@volant3ranches-vtc.fr">contact@volant3ranches-vtc.fr</a> · 06 16 53 14 91</footer>
</body></html>
"""

for chemin, titre, corps in PAGES:
    d = sortie / chemin
    d.mkdir(parents=True, exist_ok=True)
    (d / 'index.html').write_text(page(titre, corps()))
liste = ''.join(f'<li><a href="/{c}/">{t}</a></li>' for c, t, _ in PAGES)
(sortie / 'index.html').write_text(page('Informations légales', f'<h1>Informations légales</h1><ul>{liste}</ul>'))
print('pages-legales/ prêt :', ', '.join(c for c, _, _ in PAGES))
