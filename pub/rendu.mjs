// Rendu de la pub : node pub/rendu.mjs <sortie.mp4> [debut] [fin] [fin=nouvelle|play]
// ou, pour des images fixes : node pub/rendu.mjs --images <dossier> t1 t2 ...
// Il faut servir la racine du dépôt : python3 -m http.server 4190
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const images = args[0] === '--images';
const option = (nom, defaut) => (args.find((a) => a.startsWith(nom + '=')) || `${nom}=${defaut}`).slice(nom.length + 1);
const variante = option('fin', 'nouvelle');
const format = option('format', 'story');
const etirement = option('etirement', '1');
const [L, H] = format === 'paysage' ? [1920, 1080] : [1080, 1920];
const reste = args.filter((a) => !/^(fin|format|etirement)=/.test(a));
const FPS = 30;

const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await nav.newPage({ viewport: { width: L, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('[page]', e.message));
await page.goto(`http://localhost:4190/pub/pub.html?rendu&fin=${variante}&format=${format}&etirement=${etirement}`, { waitUntil: 'load' });
await page.evaluate(() => window.pret);

if (images) {
  const [, dossier, ...temps] = reste;
  for (const t of temps) {
    await page.evaluate((t) => window.seek(t), +t);
    await page.screenshot({ path: `${dossier}/t-${t}.png`, timeout: 120000 });
    console.log('image', t);
  }
} else {
  const [sortie, debut = '0', fin = String(29 * +etirement)] = reste;
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', sortie], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n0 = Math.round(+debut * FPS), n1 = Math.round(+fin * FPS);
  for (let n = n0; n < n1; n++) {
    await page.evaluate((t) => window.seek(t), n / FPS);
    const img = await page.screenshot({ type: 'jpeg', quality: 96, timeout: 120000 });
    if (!ff.stdin.write(img)) await new Promise((r) => ff.stdin.once('drain', r));
    if (n % 30 === 0) console.log('image', n, '/', n1);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
}
await nav.close();
