// Fabrique une série de visuels pour annoncer un événement : un carrousel Instagram
// (1080 × 1350), les mêmes images en story (1080 × 1920), et une couverture
// d'événement Facebook (1920 × 1005). Tout le texte vient d'un fichier JSON.
//
//   node scripts/visuel-serie.mjs communication/la-salve-23-janvier/serie.json
//
// Chaque page est une petite page HTML photographiée par Chrome sans fenêtre :
// le navigateur coupe les lignes tout seul et lit toutes les polices installées
// sur le Mac (~/Library/Fonts), y compris celles qu'on vient d'ajouter.
//
// Les photos se cherchent à côté du JSON (dossier `photos/`), puis dans public/img.
// Une page peut superposer deux photos : `fond` (un paysage) en dessous, `photo`
// (une danse) par-dessus, fondue en `fusion` (screen par défaut) à `opacite`.
// Avec `couleur`, le paysage devient une transparence (`opaciteFond`) sur cette couleur.
// Les polices et les couleurs se règlent dans `style` du JSON ; sinon, celles-ci.

import sharp from 'sharp';
import path from 'node:path';
import os from 'node:os';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const fichier = process.argv[2];
if (!fichier) { console.error('Donne le fichier JSON de la série.'); process.exit(1); }
const serie = JSON.parse(readFileSync(fichier, 'utf8'));
const sortie = path.dirname(fichier);
mkdirSync(sortie, { recursive: true });
const tmp = mkdtempSync(path.join(os.tmpdir(), 'serie-'));

const S = {
  fond: '#0B0705', creme: '#ECE7DE', accent: '#F0A35E', pale: '#B9B3C9',
  titre: 'Fashion Norsa', tailleTitre: 160, intertitre: "500 54px Futura", espaceIntertitre: '.14em', serif: 'Cormorant Garamond', sans: 'Futura',
  petit: "italic 96px 'Cormorant Garamond'", phrase: "400 40px Futura", sous: "italic 58px 'Cormorant Garamond'",
  ...serie.style,
};

// Échappe le texte, et colle les guillemets à leur mot pour qu'aucun ne reste seul en bout de ligne.
const esc = (t = '') => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»').replace(/ ([?!:;])/g, '\u00a0$1');

function photo(nom) {
  for (const p of [path.join(sortie, 'photos', nom), path.join('public/img', nom)]) {
    if (existsSync(p)) return `data:image/jpeg;base64,${readFileSync(p).toString('base64')}`;
  }
  throw new Error(`Photo introuvable : ${nom}`);
}

// Le titre de l'événement : un petit mot en italique, puis le nom en capitales.
// "la SALVE" → « la » en italique, « SALVE » dans la police du titre.
function titre(t) {
  const [petit, ...reste] = t.split(' ');
  return reste.length && petit === petit.toLowerCase()
    ? `<span class="petit">${esc(petit)}</span>${esc(reste.join(' '))}`
    : esc(t);
}

function corps(p) {
  if (p.type === 'annonce') return `
    <h1 class="titre">${titre(serie.titre)}</h1>
    <p class="sous">${esc(p.sousTitre)}</p>
    <p class="jour">${esc(p.jour)}</p>
    <p class="date">${esc(p.date)}</p>
    <p class="heure">${esc(p.heure)}</p>
    <p class="lieu">${esc(serie.lieu)}</p>`;
  if (p.type === 'texte') return `
    <h2>${esc(p.surtitre)}</h2>
    ${p.paragraphes.map((x) => `<p class="phrase">${esc(x)}</p>`).join('')}
    ${p.conclusion ? `<p class="phrase fin">${esc(p.conclusion)}</p>` : ''}`;
  if (p.type === 'liste') return `
    <h2>${esc(p.surtitre)}</h2>
    <ul>${p.lignes.map((l) => `<li><b>${esc(l[0])}</b>${esc(l.slice(1))}</li>`).join('')}</ul>`;
  if (p.type === 'citation' && p.citations) return `
    <h2>${esc(p.surtitre)}</h2>
    ${p.mention ? `<p class="mention">${esc(p.mention)}</p>` : ''}
    ${p.citations.map((c) => `<p class="phrase">«&nbsp;${esc(c.texte)}&nbsp;»</p><p class="auteur">${esc(c.auteur)}</p>`).join('')}`;
  if (p.type === 'citation') return `
    <p class="guillemet">“</p>
    <p class="phrase">${esc(p.texte)}</p>
    <p class="auteur">${esc(p.auteur)}</p>`;
  if (p.type === 'infos') return `
    <h2>${esc(p.surtitre)}</h2>
    <dl>${p.lignes.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${p.conclusion ? `<p class="phrase fin">${esc(p.conclusion)}</p>` : ''}`;
  throw new Error(`Type de page inconnu : ${p.type}`);
}

// Le voile monte plus haut quand la page porte beaucoup de texte.
const charge = (p) => (p.type === 'annonce' ? 0 : ['liste', 'infos'].includes(p.type) ? 2 : 1);

function html(p, W, H, { large = false } = {}) {
  const story = H > 1500;
  const c = charge(p);
  // Le voile prend la couleur de la page, assombrie : le texte reste lisible, la teinte reste.
  const [r, g, b] = p.couleur ? p.couleur.match(/\w\w/g).map((x) => Math.round(parseInt(x, 16) * .45)) : [11, 7, 5];
  const voile = large
    ? `linear-gradient(90deg, rgba(${r},${g},${b},.05) 28%, rgba(${r},${g},${b},.85) 50%, rgba(${r},${g},${b},.96) 70%)`
    : `linear-gradient(180deg, rgba(${r},${g},${b},${c ? .15 : 0}) ${[26, 14, 6][c]}%, rgba(${r},${g},${b},.55) ${[44, 34, 26][c]}%, rgba(${r},${g},${b},.93) ${[62, 52, 44][c]}%)`;
  return `<!doctype html><meta charset="utf-8"><style>
  html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:${p.couleur ?? S.fond}}
  .fond{position:absolute;inset:0;background:url("${p.fond ? photo(p.fond) : ''}") ${p.cadrageFond ?? 'center'}/cover no-repeat;filter:${p.filtreFond ?? 'none'};opacity:${p.opaciteFond ?? 1}}
  .f{position:absolute;inset:0;background:url("${photo(p.photo ?? serie.photo)}") ${p.cadrage ?? 'center'}/cover no-repeat;
     ${p.fond ? `mix-blend-mode:${p.fusion ?? 'screen'};opacity:${p.opacite ?? 1};filter:${p.filtre ?? 'brightness(1.35) contrast(1.2)'}` : ''};${p.miroir ? 'transform:scaleX(-1)' : ''}}
  .v{position:absolute;inset:0;background:${voile}}
  .t{position:absolute;text-align:center;color:${S.creme};
     ${large ? `left:${W / 2}px;right:0;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;transform:scale(.86)` : `left:70px;right:70px;bottom:${story ? 340 : 170}px`}}
  p,h1,h2,ul,dl{margin:0}
  .titre{font:normal ${S.tailleTitre}px '${S.titre}';letter-spacing:.03em;line-height:.8}
  .petit{font:${S.petit};margin-right:.12em}
  .sous{font:${S.sous};color:${S.accent};margin-top:24px;line-height:1.1}
  .jour{font:500 30px ${S.sans};letter-spacing:.3em;color:${S.pale};margin-top:56px}
  .date{font:500 76px ${S.sans};letter-spacing:.08em;margin-top:8px}
  .heure{font:500 52px ${S.sans};margin-top:6px}
  .lieu{font:500 22px ${S.sans};letter-spacing:.28em;color:${S.pale};margin-top:44px}
  h2{font:${S.intertitre};letter-spacing:${S.espaceIntertitre};line-height:1.2;color:${S.creme};margin-bottom:44px}
  .phrase{font:${S.phrase};line-height:1.35;margin-top:26px;text-wrap:balance}
  .mention{font:500 26px ${S.sans};letter-spacing:.16em;text-transform:uppercase;color:${S.accent};margin:-22px 0 48px}
  .phrase.fin{color:${S.accent};margin-top:40px}
  ul{list-style:none;padding:0}
  li{font:${S.phrase};line-height:1.6}
  li b{font:500 54px ${S.sans};color:${S.accent};margin-right:.08em}
  dl{display:grid;gap:30px}
  dt{font:500 24px ${S.sans};letter-spacing:.28em;color:${S.accent}}
  dd{margin:6px 0 0;font:500 44px ${S.sans};line-height:1.2}
  .guillemet{font:normal 180px '${S.serif}';color:${S.accent};line-height:.6;margin-bottom:10px}
  .auteur{font:500 26px ${S.sans};letter-spacing:.3em;color:${S.pale};margin-top:40px}
  .pied{position:absolute;left:0;right:0;bottom:${story ? 220 : 48}px;text-align:center;font:500 22px ${S.sans};letter-spacing:.3em;color:#fff;opacity:.55}
  </style>${p.fond ? '<div class="fond"></div>' : ''}<div class="f"></div><div class="v"></div><div class="t">${corps(p)}</div>${large ? '' : `<div class="pied">${esc(serie.pied)}</div>`}`;
}

async function rendre(code, W, H, nom) {
  const h = path.join(tmp, nom + '.html'), png = path.join(tmp, nom + '.png');
  writeFileSync(h, code);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--virtual-time-budget=3000',
    `--window-size=${W},${H}`, `--screenshot=${png}`, 'file://' + h], { stdio: 'ignore' });
  const f = path.join(sortie, nom);
  await sharp(png).jpeg({ quality: 92 }).toFile(f);
  console.log(f);
}

for (const [i, p] of serie.pages.entries()) {
  const num = String(i + 1).padStart(2, '0');
  await rendre(html(p, 1080, 1350), 1080, 1350, `${serie.nom}-${num}-post.jpg`);
  await rendre(html(p, 1080, 1920), 1080, 1920, `${serie.nom}-${num}-story.jpg`);
}
const annonce = serie.pages.find((x) => x.type === 'annonce');
await rendre(html({ ...annonce, ...serie.facebook }, 1920, 1005, { large: true }),
  1920, 1005, `${serie.nom}-facebook.jpg`);
rmSync(tmp, { recursive: true, force: true });
console.log(`${serie.pages.length} pages, en post et en story, et la couverture Facebook.`);
