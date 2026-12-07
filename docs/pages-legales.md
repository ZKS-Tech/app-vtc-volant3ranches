# Pages légales (Cloudflare Workers, gratuit)

CGV, politique de confidentialité, suppression de compte et mentions légales, hébergées à part
(le site vitrine ne peut pas être modifié) : https://volant3ranches-vtc.volant3ranches-99d.workers.dev

- Textes : `docs/conditions-generales-de-vente.html`, `docs/politique-confidentialite.html`,
  `docs/suppression-compte.html`, `docs/mentions-legales.md` ; logo et police : `docs/pages-legales-ressources/`.
- Générer : `python3 scripts/pages-legales.py "date du jour"` → dossier `pages-legales/`, puis le zipper.
- Mettre en ligne : Cloudflare › Workers & Pages › volant3ranches-vtc › New deployment › déposer le zip
  (ou le dossier décompressé).
