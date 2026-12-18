// Fabrique une série de visuels pour annoncer un événement : un carrousel Instagram
// (1080 × 1350), les mêmes images en story (1080 × 1920), et une couverture
// d'événement Facebook (1920 × 1005). Tout le texte vient d'un fichier JSON.
//
//   node scripts/visuel-serie.mjs communication/la-salve-23-janvier/serie.json
//
// Même grammaire que visuel-dates.mjs : Futura pour l'information, Cormorant
// Garamond italique pour les phrases, Biloxi Script pour le titre.

import sharp from 'sharp';
import path from 'node:path';
import { readFileSync, mkdirSync } from 'node:fs';

const NAVY = '#0A0F20', CREAM = '#ECE7DE', GOLD = '#E0AE5E', PALE = '#A6ADC4';
const SANS = 'Futura', SERIF = 'Cormorant Garamond', MAIN = 'Biloxi Script';

const fichier = process.argv[2];
if (!fichier) { console.error('Donne le fichier JSON de la série.'); process.exit(1); }
const serie = JSON.parse(readFileSync(fichier, 'utf8'));
const sortie = path.dirname(fichier);
mkdirSync(sortie, { recursive: true });

const esc = (t = '') => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Coupe une phrase en lignes d'au plus `max` caractères, sans couper les mots.
function couper(texte, max) {
  const lignes = [];
  let l = '';
  for (const mot of texte.split(' ')) {
    if ((l + ' ' + mot).trim().length > max && l) { lignes.push(l); l = mot; }
    else l = (l + ' ' + mot).trim();
  }
  if (l) lignes.push(l);
  return lignes;
}

const texte = (x, y, t, { taille, famille = SANS, couleur = CREAM, espace = 0, style = 'normal', ancre = 'middle' }) =>
  `<text x="${x}" y="${y}" text-anchor="${ancre}" font-family="${famille}" font-style="${style}" font-size="${taille}" letter-spacing="${espace}" fill="${couleur}">${esc(t)}</text>`;

// Le voile : la photo reste lisible en haut, le texte se pose sur un navy presque plein.
function voile(W, H, depart, plein = 0.93) {
  const h = (y) => Math.max(0, Math.min(1, y / H)).toFixed(3);
  return `<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${NAVY}" stop-opacity="0.10"/>
      <stop offset="${h(depart - 260)}" stop-color="${NAVY}" stop-opacity="0.22"/>
      <stop offset="${h(depart)}" stop-color="${NAVY}" stop-opacity="0.62"/>
      <stop offset="${h(depart + 200)}" stop-color="${NAVY}" stop-opacity="${plein}"/>
      <stop offset="1" stop-color="${NAVY}" stop-opacity="${plein}"/>
    </linearGradient></defs><rect width="${W}" height="${H}" fill="url(#f)"/>`;
}

// Une pile de lignes centrées, posée à partir de y. Rend le SVG et le y suivant.
function pile(mid, y, lignes, opts, pas) {
  let o = '';
  for (const l of lignes) { o += texte(mid, y, l, opts); y += pas; }
  return [o, y];
}

// ---------------------------------------------------------------- les pages

function page(p, W, H) {
  const mid = W / 2;
  const story = H > 1500;
  // Le texte commence plus bas en story : le haut de l'écran reste à la photo.
  // Les infos pratiques prennent plus de place : elles montent un peu.
  const haut = (story ? 860 : 560) - (p.type === 'infos' ? 90 : 0);
  let o = voile(W, H, haut - 60, p.type === 'annonce' ? 0.93 : 0.9);
  let y = haut;

  if (p.type === 'annonce') {
    o += texte(mid, y, serie.titre, { taille: 146, famille: MAIN });
    y += 80;
    o += texte(mid, y, p.sousTitre, { taille: 28, couleur: GOLD, espace: 4 });
    y += 90;
    let s; [s, y] = pile(mid, y, couper(p.phrase, 44), { taille: 44, famille: SERIF, style: 'italic' }, 54); o += s;
    y += story ? 110 : 70;
    o += texte(mid, y, p.jour, { taille: 34, couleur: PALE, espace: 11 });
    o += texte(mid, y + 82, p.date, { taille: 72, espace: 6 });
    o += texte(mid, y + 170, p.heure, { taille: 56, couleur: GOLD, espace: 2 });
  } else if (p.type === 'texte') {
    o += texte(mid, y, p.surtitre, { taille: 28, couleur: GOLD, espace: 6 });
    y += 110;
    for (const par of p.paragraphes) {
      let s; [s, y] = pile(mid, y, couper(par, 34), { taille: 58, famille: SERIF, style: 'italic' }, 70); o += s;
      y += 44;
    }
  } else if (p.type === 'liste') {
    o += texte(mid, y, p.surtitre, { taille: 28, couleur: GOLD, espace: 6 });
    y += 120;
    for (const l of p.lignes) {
      // L'initiale en or, le reste du mot en crème.
      o += `<text x="${mid}" y="${y}" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-size="54"><tspan fill="${GOLD}" font-family="${SANS}" font-style="normal" font-size="56">${esc(l[0])}</tspan><tspan fill="${CREAM}">${esc(l.slice(1))}</tspan></text>`;
      y += 86;
    }
  } else if (p.type === 'citation') {
    o += texte(mid, y - 20, '“', { taille: 140, famille: SERIF, couleur: GOLD });
    y += 70;
    let s; [s, y] = pile(mid, y, couper(p.texte, 32), { taille: 56, famille: SERIF, style: 'italic' }, 68); o += s;
    o += texte(mid, y + 40, p.auteur, { taille: 26, couleur: PALE, espace: 6 });
  } else if (p.type === 'infos') {
    o += texte(mid, y, p.surtitre, { taille: 28, couleur: GOLD, espace: 6 });
    y += 110;
    for (const [k, v] of p.lignes) {
      o += texte(mid, y, k, { taille: 24, couleur: PALE, espace: 6 });
      let s; [s, y] = pile(mid, y + 54, couper(v, 34), { taille: 42 }, 52); o += s;
      y += 44;
    }
  }

  o += texte(mid, H - (story ? 300 : 90), serie.pied, { taille: 24, couleur: GOLD, espace: 6 });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${o}</svg>`;
}

// La couverture Facebook : la photo à gauche, l'annonce sur un navy à droite.
function couverture(W, H) {
  const p = serie.pages.find((x) => x.type === 'annonce');
  const cx = 1440;
  let o = `<defs><linearGradient id="h" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0.30" stop-color="${NAVY}" stop-opacity="0.05"/>
      <stop offset="0.52" stop-color="${NAVY}" stop-opacity="0.85"/>
      <stop offset="1" stop-color="${NAVY}" stop-opacity="0.95"/>
    </linearGradient></defs><rect width="${W}" height="${H}" fill="url(#h)"/>`;
  let y = 250;
  o += texte(cx, y, serie.titre, { taille: 150, famille: MAIN });
  o += texte(cx, y + 80, p.sousTitre, { taille: 28, couleur: GOLD, espace: 4 });
  y += 170;
  let s; [s, y] = pile(cx, y, couper(p.phrase, 40), { taille: 42, famille: SERIF, style: 'italic' }, 52); o += s;
  y += 70;
  o += texte(cx, y, `${p.jour} ${p.date}`, { taille: 56, espace: 5 });
  o += texte(cx, y + 76, p.heure, { taille: 48, couleur: GOLD, espace: 2 });
  o += texte(cx, y + 170, serie.lieu, { taille: 24, couleur: PALE, espace: 4 });
  o += texte(cx, y + 220, serie.pied, { taille: 22, couleur: GOLD, espace: 6 });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${o}</svg>`;
}

async function rendre(svg, W, H, photo, cadrage, nom) {
  const image = await sharp(path.join('public/img', photo)).resize(W, H, { fit: 'cover', position: cadrage ?? 'centre' }).toBuffer();
  const f = path.join(sortie, nom);
  await sharp(image).composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).jpeg({ quality: 92 }).toFile(f);
  console.log(f);
}

const n = String(serie.pages.length);
for (const [i, p] of serie.pages.entries()) {
  const num = String(i + 1).padStart(2, '0');
  const photo = p.photo ?? serie.photo;
  await rendre(page(p, 1080, 1350), 1080, 1350, photo, p.cadrage, `${serie.nom}-${num}-post.jpg`);
  await rendre(page(p, 1080, 1920), 1080, 1920, photo, p.cadrage, `${serie.nom}-${num}-story.jpg`);
}
await rendre(couverture(1920, 1005), 1920, 1005, serie.photo, 'left', `${serie.nom}-facebook.jpg`);
console.log(`${n} pages, en post et en story, et la couverture Facebook.`);
