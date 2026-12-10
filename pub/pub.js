// Pub de l'appli Volant3ranches : une vidéo 1080 × 1920 entièrement pilotée par le temps.
// window.seek(t) dessine l'image exacte de l'instant t (en secondes) : le script rendu.mjs
// appelle seek pour chaque image puis la capture. Ouverte telle quelle, la page se joue en boucle.


const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const borne = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const k = (t, a, b) => borne((t - a) / (b - a));
const sortie = (x) => 1 - Math.pow(1 - x, 4);
const doux = (x) => x * x * (3 - 2 * x);
const mix = (a, b, x) => a + (b - a) * x;
export const DUREE = 31.7;

const params = new URLSearchParams(location.search);
const FIN = params.get('fin') || 'nouvelle';
// Format : « story » (1080 × 1920, réseaux sociaux) ou « paysage » (1920 × 1080, vidéo de la fiche Google Play).
const PAYSAGE = params.get('format') === 'paysage';
if (PAYSAGE) document.documentElement.classList.add('paysage');
// Durée étirée pour caler les changements de scène sur la musique : 1 = 29 s, 1.1 = 31,9 s…
const ETIREMENT = +(params.get('etirement') || 1);
export const DUREE_TOTALE = DUREE * ETIREMENT;

// Appel à l'action de la dernière image : « play » (badge officiel Google Play) une fois l'appli
// publiée, « nouvelle » avant.
const icone = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6.5" y="2.5" width="11" height="19" rx="2.6"/><path d="M10.5 18.5h3"/></svg>';
if (FIN === 'play') {
  $('#cta').classList.add('badge');
  $('#cta').innerHTML = '<img src="badges/google-play-fr.svg" alt="Disponible sur Google Play"><small>Bientôt sur iPhone</small>';
  document.body.style.setProperty('--infos', '1400px');
} else if (FIN === 'store') {
  // Sur la fiche Google Play, le bouton « Installer » est déjà à côté de la vidéo : pas de badge.
  $('#cta').style.display = 'none';
} else $('#cta').innerHTML = `${icone}Nouvelle appli · Android`;

// Découpe des textes en mots qui montent derrière un masque.
for (const el of $$('[data-mots]')) {
  const html = el.innerHTML.trim();
  el.innerHTML = html.split(/ (?![^<]*>)/).map((m) => `<span class="m"><span>${m}</span></span>`).join(' ');
}
function mots(el, t, debut, fin = Infinity, pas = 0.055) {
  const ms = el.querySelectorAll('.m > span');
  ms.forEach((m, i) => {
    const entree = sortie(k(t, debut + i * pas, debut + i * pas + 0.75));
    const depart = doux(k(t, fin + i * 0.03, fin + i * 0.03 + 0.45));
    m.style.transform = `translateY(${((1 - entree) * 108 - depart * 108).toFixed(2)}%)`;
  });
}
const vis = (el, o) => { el.style.opacity = o.toFixed(3); el.style.visibility = o < 0.002 ? 'hidden' : 'visible'; };

/* ------------------------------------------------------------------ */
/* Le bain d'indigo (shader de l'appli)                                */
/* ------------------------------------------------------------------ */
const FRAG = `
precision highp float;
uniform vec2 u_res; uniform float u_t; uniform float u_niveau; uniform float u_lumiere;
uniform vec3 u_eau; uniform vec3 u_voile; uniform vec3 u_indigo; uniform vec3 u_cuve; uniform vec3 u_bain4;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float v = 0.0; float a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = m * p; a *= 0.5; } return v; }
void main(){
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  float t = u_t * 0.07;
  vec2 q = vec2(fbm(p * 1.3 + vec2(0.0, t)), fbm(p * 1.3 + vec2(5.2, 1.3) - t));
  vec2 r = vec2(fbm(p * 1.3 + 2.8 * q + vec2(1.7, 9.2) + 0.7 * t), fbm(p * 1.3 + 2.8 * q + vec2(8.3, 2.8) - 0.6 * t));
  float f = fbm(p * 1.3 + 3.0 * r);
  vec3 dense = mix(u_cuve, u_indigo, smoothstep(0.2, 0.85, f));
  dense = mix(dense, u_bain4, (0.22 + 0.2 * u_lumiere) * smoothstep(0.42, 0.95, r.x * f * 1.6));
  dense += (1.0 - smoothstep(0.0, 0.04, abs(f - 0.52))) * 0.06;
  dense *= 0.82 + 0.18 * u_lumiere;
  vec3 eau = mix(u_eau, u_voile, 0.55 * smoothstep(0.36, 0.8, f));
  eau = mix(eau, u_bain4, 0.12 * smoothstep(0.52, 0.9, r.y));
  float front = u_niveau * 2.3 - 0.65;
  float m = 1.0 - smoothstep(front - 0.25, front + 0.1, uv.y + (f - 0.5) * 0.8);
  vec3 col = mix(eau, dense, m);
  col *= 1.0 - 0.18 * dot(p, p) * m;
  gl_FragColor = vec4(col, 1.0);
}`;
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const bainGl = $('#bain').getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
const bain = (() => {
  const gl = bainGl, c = $('#bain');
  const [W, H] = PAYSAGE ? [960, 540] : [540, 960];
  c.width = W; c.height = H;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }'));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.bindAttribLocation(prog, 0, 'a');
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, W, H);
  const u = (n) => gl.getUniformLocation(prog, n);
  gl.uniform2f(u('u_res'), W, H);
  gl.uniform3fv(u('u_eau'), hex('#EAF0FA')); gl.uniform3fv(u('u_voile'), hex('#C6D5F0'));
  gl.uniform3fv(u('u_indigo'), hex('#1E3277')); gl.uniform3fv(u('u_cuve'), hex('#101B45')); gl.uniform3fv(u('u_bain4'), hex('#5F7FC0'));
  const lt = u('u_t'), ln = u('u_niveau'), ll = u('u_lumiere');
  return (t, niveau, lumiere) => { gl.uniform1f(lt, t); gl.uniform1f(ln, niveau); gl.uniform1f(ll, lumiere); gl.drawArrays(gl.TRIANGLES, 0, 3); };
})();

/* ------------------------------------------------------------------ */
/* La chronologie                                                      */
/* ------------------------------------------------------------------ */
const S = { accroche: $('#s-accroche'), fabrice: $('#s-fabrice'), tesla: $('#s-tesla'), appli: $('#s-appli'), faits: $('#s-faits'), fin: $('#s-fin') };
const ecrans = $$('#ecran img'), legendes = $$('.legende > [data-e]'), tel = $('#tel'), tap = $('#tap');
const ETAPES = [10.9, 13.6, 16.3, 19.0, 21.7, 24.4]; // début de chaque écran, puis fin de la section
// Touchers sur l'écran (coordonnées dans la capture 728 × 1456).
const TAPS = [[12.7, 364, 748], [15.4, 364, 1335], [18.1, 364, 1335]];
const ECHELLE = 484 / 728;
const faits = $$('.faits li');

// tBain : temps réel, pour que le bain continue de bouger quand une scène est ralentie ou figée.
window.seek = (tReel, tBain) => {
  const t = tReel / ETIREMENT;
  // Le bain : cuve sombre tout du long, l'encre se retire pour la fin (eau claire).
  const retrait = doux(k(t, 26.9, 28.3));
  bain(tBain ?? t, mix(1, -0.15, retrait), mix(0.6, 1, k(t, 10, 12)) * (1 - 0.4 * k(t, 6.6, 7.2)) + 0.4 * k(t, 10, 11));

  // 1. Accroche
  const oA = 1 - k(t, 4.25, 4.6);
  vis(S.accroche, oA);
  if (oA > 0) {
    mots($('.heure'), t, 0.15, 4.0);
    mots($('.lieu'), t, 0.75, 4.0, 0.06);
    mots($('.question'), t, 1.8, 4.05, 0.09);
    $('.heure').style.transform = `scale(${mix(1.06, 1, sortie(k(t, 0, 3)))})`;
  }

  // 2. Fabrice
  const oF = k(t, 4.2, 4.4) * (1 - k(t, 6.9, 7.25));
  vis(S.fabrice, oF);
  if (oF > 0) {
    mots($('.fab-nom'), t, 4.35, 6.75);
    mots($('.fab-sous'), t, 4.9, 6.75, 0.05);
    const p = $('.portrait'), e = sortie(k(t, 4.2, 5.3));
    p.style.clipPath = `inset(${((1 - e) * 100).toFixed(2)}% 0 0 0 round 36px)`;
    p.style.transform = `translateY(${((1 - e) * 120).toFixed(1)}px) scale(${mix(1.0, 1.04, k(t, 4.2, 7.2)).toFixed(4)})`;
    p.querySelector('img').style.transform = `scale(${mix(1.18, 1.02, sortie(k(t, 4.2, 7.2))).toFixed(4)})`;
  }

  // 3. La Tesla
  const oT = k(t, 6.75, 7.2) * (1 - k(t, 10.35, 10.8));
  vis(S.tesla, oT);
  if (oT > 0) {
    const [a, b] = $$('.tesla-texte > *');
    mots(a, t, 7.1, 10.15); mots(b, t, 8.4, 10.2);
    // La Tesla arrive par la gauche, le Van glisse par-dessus depuis la droite.
    const pt = $('.p-tesla'), pv = $('.p-van');
    const et = sortie(k(t, 6.85, 7.9)), ev = sortie(k(t, 8.25, 9.3)), s = doux(k(t, 10.0, 10.7));
    pt.style.transform = `translateX(${((1 - et) * -1100).toFixed(1)}px) rotate(${mix(-6, -2.5, et).toFixed(2)}deg) scale(${mix(1, 0.97, ev).toFixed(4)})`;
    pt.style.filter = `brightness(${mix(1, 0.85, ev).toFixed(3)})`;
    pt.querySelector('img').style.transform = `scale(${mix(1.15, 1.03, k(t, 6.85, 10.6)).toFixed(4)})`;
    pv.style.transform = `translateX(${((1 - ev) * 1100).toFixed(1)}px) translateY(${(s * 60).toFixed(1)}px) rotate(${mix(6, 2, ev).toFixed(2)}deg)`;
    pv.querySelector('img').style.transform = `scale(${mix(1.15, 1.03, k(t, 8.25, 10.6)).toFixed(4)})`;
  }

  // 4. L'appli
  const oP = k(t, 10.4, 10.7) * (1 - k(t, 24.3, 24.65));
  vis(S.appli, oP);
  if (oP > 0) {
    const arrivee = sortie(k(t, 10.35, 11.5)), depart = doux(k(t, 24, 24.65));
    const ry = mix(-26, 14, doux(k(t, 10.4, 24.4))) + Math.sin(t * 0.9) * 2;
    tel.style.transform = `translateY(${((1 - arrivee) * 900 + depart * -120).toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) rotateX(${(mix(18, 5, arrivee)).toFixed(2)}deg) rotateZ(${((1 - arrivee) * -10).toFixed(2)}deg) scale(${(1 - depart * 0.1).toFixed(3)})`;
    let i = 0;
    while (i < ecrans.length - 1 && t >= ETAPES[i + 1]) i++;
    ecrans.forEach((img, j) => {
      if (j < i) { img.style.visibility = 'visible'; img.style.clipPath = 'none'; img.style.transform = 'none'; return; }
      if (j > i) { img.style.visibility = 'hidden'; return; }
      img.style.visibility = 'visible';
      const e = j === 0 ? 1 : sortie(k(t, ETAPES[j], ETAPES[j] + 0.75));
      if (j === 3) { img.style.clipPath = `inset(${((1 - e) * 100).toFixed(2)}% 0 0 0)`; img.style.transform = 'none'; } // l'encre monte
      else if (j === 4) { img.style.clipPath = `circle(${(e * 120).toFixed(2)}% at 50% 42%)`; img.style.transform = 'none'; }
      else { img.style.clipPath = 'none'; img.style.transform = `translateY(${((1 - e) * 100).toFixed(2)}%)`; }
    });
    legendes.forEach((l, j) => {
      const actif = t >= ETAPES[j] - 0.3 && t < ETAPES[j + 1] + 0.3;
      l.style.visibility = actif ? 'visible' : 'hidden';
      if (!actif) return;
      const [titre, sous] = l.children;
      mots(titre, t, ETAPES[j] - 0.05, ETAPES[j + 1] - 0.4, 0.05);
      mots(sous, t, ETAPES[j] + 0.35, ETAPES[j + 1] - 0.35, 0.03);
    });
    let o = 0;
    for (const [tt, x, y] of TAPS) {
      const q = k(t, tt - 0.35, tt + 0.35);
      if (q > 0 && q < 1) { o = Math.sin(q * Math.PI); tap.style.left = `${x * ECHELLE}px`; tap.style.top = `${y * ECHELLE}px`; tap.style.transform = `scale(${mix(1.25, 0.8, q)})`; }
    }
    tap.style.opacity = o.toFixed(3);
  }

  // 5. Les engagements
  const oE = k(t, 24.4, 24.6) * (1 - k(t, 26.85, 27.2));
  vis(S.faits, oE);
  if (oE > 0) {
    mots($('.faits-titre'), t, 24.45, 26.7);
    faits.forEach((li, i) => {
      const e = sortie(k(t, 24.7 + i * 0.28, 25.4 + i * 0.28)), s = doux(k(t, 26.6 + i * 0.05, 27.05 + i * 0.05));
      li.style.opacity = (e * (1 - s)).toFixed(3);
      li.style.transform = `translateX(${((1 - e) * 80 - s * 60).toFixed(1)}px)`;
      li.style.clipPath = `inset(0 ${((1 - e) * 100).toFixed(1)}% 0 0)`;
    });
  }

  // 6. Fin : eau claire, la marque et l'appel à l'action
  const oZ = k(t, 27.3, 27.6);
  vis(S.fin, oZ);
  if (oZ > 0) {
    const l = sortie(k(t, 27.4, 28.3));
    $('.fin-logo').style.transform = `translateY(${((1 - l) * 60).toFixed(1)}px) rotate(${((1 - l) * -40).toFixed(2)}deg) scale(${mix(0.6, 1, l).toFixed(3)})`;
    $('.fin-logo').style.opacity = l.toFixed(3);
    mots($('.fin-nom'), t, 27.65);
    mots($('.fin-accroche'), t, 28.15, Infinity, 0.04);
    const c = sortie(k(t, 28.7, 29.5));
    const pouls = 1 + 0.035 * Math.max(0, Math.sin((t - 29.9) * 3.2)) * k(t, 29.9, 30.1);
    $('#cta').style.transform = `translateY(${((1 - c) * 50).toFixed(1)}px) scale(${(mix(0.9, 1, c) * pouls).toFixed(4)})`;
    $('#cta').style.opacity = c.toFixed(3);
    const i = sortie(k(t, 29.1, 29.9));
    $('.fin-infos').style.opacity = i.toFixed(3);
    $('.fin-infos').style.transform = `translateY(${((1 - i) * 40).toFixed(1)}px)`;
    $('.fin-mention').style.opacity = k(t, 29.5, 30.1).toFixed(3);
  }
};

// Prêt quand les polices, les images et la voiture sont chargées.
window.pret = Promise.all([
  document.fonts.ready,
  ...$$('img').map((i) => (i.complete ? Promise.resolve() : new Promise((r) => { i.onload = i.onerror = r; }))),
]).then(() => { window.seek(0); return true; });

// Lecture en boucle quand la page est ouverte dans un navigateur (pas pendant le rendu).
if (!params.has('rendu')) {
  window.pret.then(() => {
    const t0 = performance.now();
    const boucle = () => { window.seek(((performance.now() - t0) / 1000) % DUREE_TOTALE); requestAnimationFrame(boucle); };
    requestAnimationFrame(boucle);
  });
}
