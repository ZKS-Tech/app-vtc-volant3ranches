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
@font-face{font-family:"Archivo Narrow";font-weight:700;font-display:swap;src:url(/assets/ArchivoNarrow_700Bold.ttf) format("truetype")}
:root{--cuve:#101B45;--indigo:#1E3277;--sol:#F3F5F9;--surface:#fff;--encre:#121A33;--fort:#101B45;--pierre:#5B6273;
--trait:#DCE1EA;--accent:#1E3277;--bain:#EAF0FA;--surCuve:#B9C7EA;--feuille:#C9D45C}
@media (prefers-color-scheme:dark){:root{--cuve:#16245F;--sol:#0A1029;--surface:#131B3A;--encre:#E6EAF5;--fort:#F1F4FF;
--pierre:#A1A9BF;--trait:#283157;--accent:#A8BCF7;--bain:#1C2754;--surCuve:#C3CFF2}}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:16px}
body{margin:0;background:var(--sol);color:var(--encre);font:17px/1.65 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--accent);text-underline-offset:3px}
.bandeau{position:relative;overflow:hidden;color:#fff;padding:28px 16px 72px;
background:radial-gradient(120% 90% at 85% -10%,#3954B5 0%,transparent 55%),radial-gradient(90% 80% at 0% 110%,#1E3277 0%,transparent 60%),var(--cuve)}
.bandeau::after{content:"";position:absolute;inset:auto -10% -60px -10%;height:120px;background:var(--sol);border-radius:50% 50% 0 0/100% 100% 0 0}
.bandeau .int{position:relative;z-index:1;max-width:820px;margin:0 auto}
.marque{display:flex;align-items:center;gap:12px;color:#fff;text-decoration:none}
.marque img{width:52px;height:52px}
.marque b{font:700 26px/1 "Archivo Narrow",system-ui,sans-serif;letter-spacing:.2px}
.marque small{display:block;font-size:14px;color:var(--surCuve);margin-top:4px}
nav{display:flex;flex-wrap:wrap;gap:8px;margin-top:24px}
nav a{color:#fff;text-decoration:none;font-size:15px;padding:7px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.06)}
nav a:hover{background:rgba(255,255,255,.14)}
nav a[aria-current]{background:#fff;color:#101B45;border-color:#fff;font-weight:600}
main{position:relative;z-index:2;max-width:820px;margin:-48px auto 0;padding:0 16px 48px}
.carte{background:var(--surface);border-radius:22px;padding:36px 40px;box-shadow:0 1px 2px rgba(16,27,69,.06),0 12px 32px rgba(16,27,69,.08)}
h1,h2,h3{font-family:"Archivo Narrow",system-ui,sans-serif;font-weight:700;color:var(--fort);line-height:1.2}
h1{font-size:2.4em;margin:0 0 .3em;letter-spacing:-.3px}
h1+p em{display:inline-block;font-style:normal;font-size:14px;color:var(--pierre);background:var(--bain);padding:4px 12px;border-radius:999px}
h2{font-size:1.45em;margin:2.2em 0 .6em;padding-top:1.4em;border-top:1px solid var(--trait)}
h3{font-size:1.15em;margin:1.6em 0 .4em}
li{margin:.25em 0}li::marker{color:var(--accent)}
hr{border:0;border-top:1px solid var(--trait);margin:3em 0}
blockquote{margin:1.5em 0;padding:14px 18px;background:var(--bain);border-radius:14px;border-left:4px solid var(--accent)}
.sommaire{background:var(--bain);border-radius:16px;padding:6px 20px;margin:24px 0 8px}
.sommaire summary{cursor:pointer;font-weight:600;padding:10px 0;color:var(--fort)}
.sommaire ul{list-style:none;margin:0 0 14px;padding-left:0;columns:2;column-gap:28px;font-size:15px}
.sommaire li{break-inside:avoid}.sommaire a{text-decoration:none}.sommaire a:hover{text-decoration:underline}
.liste{list-style:none;padding:0;display:grid;gap:12px}
.liste a{display:block;padding:18px 20px;border-radius:16px;background:var(--bain);text-decoration:none;font-weight:600;color:var(--fort)}
.liste a span{display:block;font-weight:400;font-size:15px;color:var(--pierre)}
.haut{display:inline-block;margin-top:32px;font-size:15px}
footer{background:var(--cuve);color:var(--surCuve);font-size:15px;padding:32px 16px 40px}
footer .int{max-width:820px;margin:0 auto;display:flex;flex-wrap:wrap;gap:16px 32px;align-items:center;justify-content:space-between}
footer a{color:#fff}footer img{width:36px;height:36px;vertical-align:middle;margin-right:10px}
@media (max-width:640px){.carte{padding:24px 18px;border-radius:18px}h1{font-size:2em}.sommaire ul{columns:1}.marque b{font-size:22px}}
@media print{.bandeau,nav,footer,.sommaire,.haut{display:none}.carte{box-shadow:none;padding:0}main{margin:0}}
"""
PAGES = [
    ('conditions-generales-de-vente', 'Conditions générales de vente', 'Réservation, acompte, annulation, tarifs', lambda: fragment('conditions-generales-de-vente.html')),
    ('politique-de-confidentialite', 'Politique de confidentialité', 'Les données utilisées par l’application et vos droits', lambda: fragment('politique-confidentialite.html')),
    ('suppression-compte', 'Supprimer son compte', 'Depuis l’application ou par email', lambda: fragment('suppression-compte.html')),
    ('mentions-legales', 'Mentions légales', 'Éditeur et hébergement', lambda: depuis_md('mentions-legales.md')),
]

def sommaire(corps):
    titres = re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', corps)
    if len(titres) < 5: return corps
    liens = ''.join(f'<li><a href="#{i}">{re.sub("<[^>]+>", "", t)}</a></li>' for i, t in titres)
    bloc = f'<details class="sommaire" open><summary>Sommaire</summary><ul>{liens}</ul></details>'
    m = re.search(r'</h1>\s*(<p><em>.*?</em></p>)?', corps, re.S)
    return corps[:m.end()] + bloc + corps[m.end():] if m else bloc + corps

def page(chemin, titre, corps):
    nav = ''.join(f'<a href="/{c}/"{" aria-current=page" if c == chemin else ""}>{t}</a>' for c, t, _, _ in PAGES)
    return f"""<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{titre} · Volant3ranches VTC</title><meta name="description" content="{titre} de Volant3ranches VTC, chauffeur privé dans le Tarn.">
<meta name="theme-color" content="#101B45"><link rel="icon" href="/assets/favicon.png">
<link rel="preload" href="/assets/ArchivoNarrow_700Bold.ttf" as="font" type="font/ttf" crossorigin><style>{STYLE}</style></head>
<body id="haut"><header class="bandeau"><div class="int">
<a class="marque" href="https://volant3ranches-vtc.fr"><img src="/assets/logo-blanc.png" alt="" width="52" height="52"><span><b>Volant3ranches VTC</b><small>Chauffeur privé dans le Tarn, 24h/24</small></span></a>
<nav aria-label="Informations légales">{nav}</nav></div></header>
<main><article class="carte">{sommaire(corps)}<a class="haut" href="#haut">↑ Haut de page</a></article></main>
<footer><div class="int"><div><img src="/assets/logo-blanc.png" alt="">Volant3ranches · SASU · SIREN 932 513 443</div>
<div><a href="tel:+33616531491">06 16 53 14 91</a> · <a href="mailto:contact@volant3ranches-vtc.fr">contact@volant3ranches-vtc.fr</a></div></div></footer>
</body></html>
"""

import shutil
shutil.rmtree(sortie, ignore_errors=True)
shutil.copytree(racine / 'docs' / 'pages-legales-ressources', sortie / 'assets')
for chemin, titre, _, corps in PAGES:
    d = sortie / chemin
    d.mkdir(parents=True, exist_ok=True)
    (d / 'index.html').write_text(page(chemin, titre, corps()))
liste = ''.join(f'<li><a href="/{c}/">{t}<span>{st}</span></a></li>' for c, t, st, _ in PAGES)
(sortie / 'index.html').write_text(page('', 'Informations légales', f'<h1>Informations légales</h1><p>Les conditions et engagements de Volant3ranches VTC.</p><ul class="liste">{liste}</ul>'))
print('pages-legales/ prêt :', ', '.join(c for c, _, _, _ in PAGES))
