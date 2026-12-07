// Pub de l'appli Volant3ranches : une vidéo 1080 × 1920 entièrement pilotée par le temps.
// window.seek(t) dessine l'image exacte de l'instant t (en secondes) : le script rendu.mjs
// appelle seek pour chaque image puis la capture. Ouverte telle quelle, la page se joue en boucle.

import * as THREE from 'three';
import { GLTFLoader } from '../web/vendor/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../web/vendor/libs/meshopt_decoder.module.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const borne = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const k = (t, a, b) => borne((t - a) / (b - a));
const sortie = (x) => 1 - Math.pow(1 - x, 4);
const doux = (x) => x * x * (3 - 2 * x);
const mix = (a, b, x) => a + (b - a) * x;
export const DUREE = 29;

const params = new URLSearchParams(location.search);
const FIN = params.get('fin') || 'nouvelle';

// Appel à l'action de la dernière image. « nouvelle » tant que l'appli n'est pas en ligne.
const icone = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6.5" y="2.5" width="11" height="19" rx="2.6"/><path d="M10.5 18.5h3"/></svg>';
$('#cta').innerHTML = FIN === 'play' ? `${icone}Disponible sur Google Play` : `${icone}Nouvelle appli · Android`;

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
  c.width = 540; c.height = 960;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }'));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.bindAttribLocation(prog, 0, 'a');
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, 540, 960);
  const u = (n) => gl.getUniformLocation(prog, n);
  gl.uniform2f(u('u_res'), 540, 960);
  gl.uniform3fv(u('u_eau'), hex('#EAF0FA')); gl.uniform3fv(u('u_voile'), hex('#C6D5F0'));
  gl.uniform3fv(u('u_indigo'), hex('#1E3277')); gl.uniform3fv(u('u_cuve'), hex('#101B45')); gl.uniform3fv(u('u_bain4'), hex('#5F7FC0'));
  const lt = u('u_t'), ln = u('u_niveau'), ll = u('u_lumiere');
  return (t, niveau, lumiere) => { gl.uniform1f(lt, t); gl.uniform1f(ln, niveau); gl.uniform1f(ll, lumiere); gl.drawArrays(gl.TRIANGLES, 0, 3); };
})();

/* ------------------------------------------------------------------ */
/* La Tesla 3D                                                         */
/* ------------------------------------------------------------------ */
const rendu = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true, preserveDrawingBuffer: true });
rendu.setPixelRatio(1);
rendu.setSize(1080, 1920, false);
rendu.toneMapping = THREE.ACESFilmicToneMapping;
rendu.setClearColor(0, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(26, 1080 / 1920, 0.1, 100);
{
  const studio = new THREE.Scene();
  studio.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 v; void main(){ vec3 haut = vec3(0.16,0.24,0.55), horizon = vec3(0.7,0.78,1.0), sol = vec3(0.03,0.05,0.14); vec3 c = v.y > 0.0 ? mix(horizon, haut, pow(v.y, 0.35)) : mix(horizon * 0.4, sol, pow(-v.y, 0.35)); gl_FragColor = vec4(c, 1.0); }',
  })));
  const rampe = (x, y, z, w, h, f) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(f), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0.6, 0); studio.add(m); };
  rampe(0, 9, 0, 14, 1.3, 4); rampe(-3, 4, 9, 10, 1.1, 3); rampe(4, 3.5, -9, 12, 1, 3.5);
  scene.environment = new THREE.PMREMGenerator(rendu).fromScene(studio, 0.03).texture;
  scene.environmentIntensity = 0.75;
}
const cle = new THREE.DirectionalLight(0xffffff, 0.5); cle.position.set(4, 7, 5);
const contre = new THREE.DirectionalLight(0x8fb0ff, 4.5); contre.position.set(-5, 3.5, -6);
const contre2 = new THREE.DirectionalLight(0xc9d6ff, 2.6); contre2.position.set(6, 2.5, -5);
scene.add(cle, contre, contre2);
const voiture = new THREE.Group();
scene.add(voiture);
const ombre = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(128, 64, 4, 128, 64, 126);
  g.addColorStop(0, 'rgba(4,7,22,.9)'); g.addColorStop(0.55, 'rgba(4,7,22,.45)'); g.addColorStop(1, 'rgba(4,7,22,0)');
  x.save(); x.scale(1, 0.5); x.translate(0, 64); x.fillStyle = g; x.fillRect(0, -64, 256, 256); x.restore();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 3.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.position.y = 0.004; scene.add(m); return m;
})();
const ondes = new THREE.Mesh(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, f: { value: 0.45 } },
  vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform float t; uniform float f; varying vec2 p; void main(){ float d = length(p / vec2(2.5, 1.25)); float o = sin(d * 11.0 - t * 1.4); float a = smoothstep(0.82, 1.0, o) * smoothstep(0.95, 1.25, d) * smoothstep(3.6, 1.3, d); gl_FragColor = vec4(0.62, 0.71, 0.93, a * f); }',
}));
ondes.renderOrder = -3; scene.add(ondes);
const halo = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(210,225,255,.45)'); g.addColorStop(1, 'rgba(160,190,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
})();
for (const cote of [1, -1]) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 }));
  s.position.set(1.98, 0.69, 0.74 * cote); s.scale.setScalar(1.15); voiture.add(s);
}
const voitureChargee = new Promise((ok) => {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
  l.load('../web/models/tesla-model-3.glb', (gltf) => {
    const m = gltf.scene;
    let b = new THREE.Box3().setFromObject(m); const t = b.getSize(new THREE.Vector3());
    m.scale.multiplyScalar(4.69 / Math.max(t.x, t.z));
    if (t.z > t.x) m.rotation.y = -Math.PI / 2;
    b = new THREE.Box3().setFromObject(m); const c = b.getCenter(new THREE.Vector3());
    m.position.set(-c.x, -b.min.y, -c.z);
    const laque = new THREE.MeshPhysicalMaterial({ color: 0x030407, metalness: 0.25, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 });
    m.traverse((o) => {
      if (!o.isMesh) return;
      const n = o.material.name;
      if (/^primary/.test(n)) o.material = laque;
      else if (/^glass/.test(n)) { o.material.color.set(0x0a0d14); o.material.opacity = 0.85; o.material.roughness = 0.04; o.material.metalness = 0; }
      else if (/^platnomor/.test(n)) o.material.color.set(0x6f7480);
      else if (/^wheels/.test(n)) o.material.color.set(0xb9bec9);
      else if (/^(Putih|Seat_Leather_white)/.test(n)) o.material.color.set(0x24262c);
      else if (/front_light|light_night|foglight/.test(n)) { o.material.emissive = new THREE.Color(0xdfe9ff); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = 3; }
      else if (/rear_light|breaklight/.test(n)) { o.material.emissive = new THREE.Color(0xff1a10); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = 2.2; }
    });
    voiture.add(m); ok();
  }, undefined, () => ok());
});
function dessinerTesla(t, o) {
  if (o < 0.002) { rendu.clear(); return; }
  const x = k(t, 6.7, 10.6);
  const az = THREE.MathUtils.degToRad(mix(-78, -28, doux(x))), el = THREE.MathUtils.degToRad(mix(5, 11, x));
  const d = mix(19, 16.8, sortie(x));
  camera.position.set(Math.cos(az) * Math.cos(el) * d, 0.6 + Math.sin(el) * d, Math.sin(az) * Math.cos(el) * d);
  camera.lookAt(0, 0.62, 0);
  camera.setViewOffset(1080, 1920, 0, -230, 1080, 1920);
  voiture.position.x = (1 - sortie(k(t, 6.6, 7.9))) * -6;
  ondes.material.uniforms.t.value = t;
  rendu.domElement.style.opacity = o.toFixed(3);
  rendu.render(scene, camera);
}

/* ------------------------------------------------------------------ */
/* La chronologie                                                      */
/* ------------------------------------------------------------------ */
const S = { accroche: $('#s-accroche'), fabrice: $('#s-fabrice'), tesla: $('#s-tesla'), appli: $('#s-appli'), faits: $('#s-faits'), fin: $('#s-fin') };
const ecrans = $$('#ecran img'), legendes = $$('.legende > [data-e]'), tel = $('#tel'), tap = $('#tap');
const ETAPES = [10.9, 13.6, 16.3, 19.0, 21.7]; // début de chaque écran, puis fin de la section
// Touchers sur l'écran (coordonnées dans la capture 728 × 1456).
const TAPS = [[12.7, 364, 748], [15.4, 364, 1300]];
const ECHELLE = 484 / 728;
const faits = $$('.faits li');

window.seek = (t) => {
  // Le bain : cuve sombre tout du long, l'encre se retire pour la fin (eau claire).
  const retrait = doux(k(t, 24.2, 25.6));
  bain(t, mix(1, -0.15, retrait), mix(0.6, 1, k(t, 10, 12)) * (1 - 0.4 * k(t, 6.6, 7.2)) + 0.4 * k(t, 10, 11));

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
  dessinerTesla(t, oT);
  if (oT > 0) {
    const [a, b, c] = $$('.tesla-texte > *');
    mots(a, t, 7.25, 10.15); mots(b, t, 7.85, 10.2); mots(c, t, 8.5, 10.25, 0.04);
  }

  // 4. L'appli
  const oP = k(t, 10.4, 10.7) * (1 - k(t, 21.6, 21.95));
  vis(S.appli, oP);
  if (oP > 0) {
    const arrivee = sortie(k(t, 10.35, 11.5)), depart = doux(k(t, 21.3, 21.95));
    const ry = mix(-26, 14, doux(k(t, 10.4, 21.7))) + Math.sin(t * 0.9) * 2;
    tel.style.transform = `translateY(${((1 - arrivee) * 900 + depart * -120).toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) rotateX(${(mix(18, 5, arrivee)).toFixed(2)}deg) rotateZ(${((1 - arrivee) * -10).toFixed(2)}deg) scale(${(1 - depart * 0.1).toFixed(3)})`;
    let i = 0;
    while (i < 3 && t >= ETAPES[i + 1]) i++;
    ecrans.forEach((img, j) => {
      if (j < i) { img.style.visibility = 'visible'; img.style.clipPath = 'none'; img.style.transform = 'none'; return; }
      if (j > i) { img.style.visibility = 'hidden'; return; }
      img.style.visibility = 'visible';
      const e = j === 0 ? 1 : sortie(k(t, ETAPES[j], ETAPES[j] + 0.75));
      if (j === 2) { img.style.clipPath = `inset(${((1 - e) * 100).toFixed(2)}% 0 0 0)`; img.style.transform = 'none'; } // l'encre monte
      else if (j === 3) { img.style.clipPath = `circle(${(e * 120).toFixed(2)}% at 50% 42%)`; img.style.transform = 'none'; }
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
  const oE = k(t, 21.7, 21.9) * (1 - k(t, 24.15, 24.5));
  vis(S.faits, oE);
  if (oE > 0) {
    mots($('.faits-titre'), t, 21.75, 24.0);
    faits.forEach((li, i) => {
      const e = sortie(k(t, 22.0 + i * 0.28, 22.7 + i * 0.28)), s = doux(k(t, 23.9 + i * 0.05, 24.35 + i * 0.05));
      li.style.opacity = (e * (1 - s)).toFixed(3);
      li.style.transform = `translateX(${((1 - e) * 80 - s * 60).toFixed(1)}px)`;
      li.style.clipPath = `inset(0 ${((1 - e) * 100).toFixed(1)}% 0 0)`;
    });
  }

  // 6. Fin : eau claire, la marque et l'appel à l'action
  const oZ = k(t, 24.6, 24.9);
  vis(S.fin, oZ);
  if (oZ > 0) {
    const l = sortie(k(t, 24.7, 25.6));
    $('.fin-logo').style.transform = `translateY(${((1 - l) * 60).toFixed(1)}px) rotate(${((1 - l) * -40).toFixed(2)}deg) scale(${mix(0.6, 1, l).toFixed(3)})`;
    $('.fin-logo').style.opacity = l.toFixed(3);
    mots($('.fin-nom'), t, 24.95);
    mots($('.fin-accroche'), t, 25.45, Infinity, 0.04);
    const c = sortie(k(t, 26.0, 26.8));
    const pouls = 1 + 0.035 * Math.max(0, Math.sin((t - 27.2) * 3.2)) * k(t, 27.2, 27.4);
    $('#cta').style.transform = `translateY(${((1 - c) * 50).toFixed(1)}px) scale(${(mix(0.9, 1, c) * pouls).toFixed(4)})`;
    $('#cta').style.opacity = c.toFixed(3);
    const i = sortie(k(t, 26.4, 27.2));
    $('.fin-infos').style.opacity = i.toFixed(3);
    $('.fin-infos').style.transform = `translateY(${((1 - i) * 40).toFixed(1)}px)`;
    $('.fin-mention').style.opacity = k(t, 26.8, 27.4).toFixed(3);
  }
};

// Prêt quand les polices, les images et la voiture sont chargées.
window.pret = Promise.all([
  document.fonts.ready,
  ...$$('img').map((i) => (i.complete ? Promise.resolve() : new Promise((r) => { i.onload = i.onerror = r; }))),
  voitureChargee,
]).then(() => { window.seek(0); return true; });

// Lecture en boucle quand la page est ouverte dans un navigateur (pas pendant le rendu).
if (!params.has('rendu')) {
  window.pret.then(() => {
    const t0 = performance.now();
    const boucle = () => { window.seek(((performance.now() - t0) / 1000) % DUREE); requestAnimationFrame(boucle); };
    requestAnimationFrame(boucle);
  });
}
