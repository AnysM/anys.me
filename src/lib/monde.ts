// Relie les pièces du monde : fiches du Codex, propositions (offres + agenda) et récit.
import { getCollection, getEntry } from 'astro:content';
import { seuilDe } from './univers.mjs';
import { evoques } from './lore.mjs';
import { estPasse } from './passe.mjs';

/**
 * Le prix qu'une offre affiche quand elle n'a pas de prix à elle, seulement
 * une grille de tarifs : le plus bas de la grille.
 *
 * « dès » annonce qu'il existe moins cher ailleurs dans la grille. Tant qu'il
 * n'y a qu'un seul palier, le mot promet un tarif qui n'existe pas : on écrit
 * le prix nu. Le jour où un deuxième palier arrive, « dès » revient tout seul.
 */
export const prixPlancher = (tarifs: { prix: string }[] = []) => {
  if (!tarifs.length) return undefined;
  const bas = [...tarifs].sort((a, b) => parseInt(a.prix) - parseInt(b.prix))[0].prix;
  return tarifs.length > 1 ? `dès ${bas}` : bas;
};

export type Proposition = {
  cle: string; // "offres/x" ou "agenda/x"
  id: string;
  titre: string;
  href: string;
  externe: boolean;
  seuil: string;
  categorie: string;
  resume?: string;
  prix?: string;
  quand?: string;
  image?: string;
  ordre: number;
  date?: Date;
  accueil: boolean;
};

const fmtCourt = (d: Date) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(d).replace('.', '');

const aujourdhuiMinuit = () => new Date(new Date().toDateString());
const fmtSeance = (x: Date) => `${new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(x).replace('.', '')} ${x.getDate() === 1 ? '1er' : x.getDate()} ${new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(x).replace('.', '')}`;
/** Une séance isolée, telle qu'elle s'écrit dans le calendrier. */
export const texteSeance = (s: any) =>
  fmtSeance(s.date) + (s.heure ? ` · ${s.heure}` : '') + (s.note ? ` · ${s.note}` : '');

/** Les séances à venir d'un rendez-vous régulier, dans l'ordre. */
export const seancesAVenir = (d: any) => (d.seances ?? []).filter((s: any) => s.date >= aujourdhuiMinuit()).sort((a: any, b: any) => a.date.getTime() - b.date.getTime());

export function ligneDate(d: any): string {
  const prochaine = !d.date && seancesAVenir(d)[0];
  if (prochaine) return `Prochaine : ${fmtSeance(prochaine.date)}` + (prochaine.heure ? ` · ${prochaine.heure}` : '');
  if (!d.date) return d.rythme ?? 'Sur inscription';
  if (d.date_fin) {
    const j = d.jours ?? Math.round((d.date_fin.getTime() - d.date.getTime()) / 86400000) + 1;
    const meme = d.date.getMonth() === d.date_fin.getMonth() && d.date.getFullYear() === d.date_fin.getFullYear();
    const mo = (x: Date) => new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(x).replace('.', '');
    const moy = (x: Date) => new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' }).format(x).replace('.', '');
    const r = meme ? `Du ${d.date.getDate()} au ${d.date_fin.getDate()} ${moy(d.date_fin)}` : `Du ${d.date.getDate()} ${mo(d.date)} au ${d.date_fin.getDate()} ${moy(d.date_fin)}`;
    return `${r} · ${j} jours`;
  }
  return fmtCourt(d.date) + (d.heure ? ` · ${d.heure}` : '');
}

export const hrefAgenda = (e: any) => e.data.site ?? `/agenda/${e.id}`;
export const estExterne = (href?: string) => !!href && /^https?:/.test(href);

export async function codex() {
  return (await getCollection('codex')).filter((c) => c.data.publie).sort((a, b) => a.data.ordre - b.data.ordre);
}

export async function propositions(): Promise<Proposition[]> {
  const offres = (await getCollection('offres')).filter((o) => o.data.publie);
  // Un rendez-vous dont la dernière date est derrière nous sort de partout :
  // l'accueil, les fiches du Codex, les pages d'offre. Le calendrier se tient
  // à jour tout seul, sans qu'on ait à dépublier quoi que ce soit à la main.
  const agenda = (await getCollection('agenda')).filter((e) => e.data.publie && !estPasse(e.data));
  return [
    ...offres.map((o) => ({
      cle: `offres/${o.id}`, id: o.id, titre: o.data.titre, href: o.data.page ?? `/offre/${o.id}`, externe: false,
      seuil: seuilDe(o.data), categorie: o.data.categorie, resume: o.data.resume, image: o.data.image, ordre: o.data.ordre,
      // « dès » promet un palier moins cher : il ne s'écrit que s'il en existe un.
      accueil: o.data.accueil, prix: o.data.prix ?? (o.data.tarifs?.length ? prixPlancher(o.data.tarifs) : undefined),
      quand: o.data.duree ?? o.data.format,
    })),
    ...agenda.map((e) => ({
      cle: `agenda/${e.id}`, id: e.id, titre: e.data.titre, href: hrefAgenda(e), externe: estExterne(hrefAgenda(e)),
      seuil: seuilDe(e.data), categorie: e.data.categorie, resume: e.data.resume, image: e.data.image, ordre: e.data.ordre,
      prix: e.data.prix, quand: ligneDate(e.data), date: e.data.date, accueil: e.data.accueil,
    })),
  ];
}

/** Fiches du Codex qui mènent à cette proposition ("offres/x" ou "agenda/x"). */
export async function codexDe(cle: string) {
  const [col, id] = cle.split('/');
  return (await codex()).filter((c) => (c.data as any)[col]?.includes(id));
}

/** Les propositions vers lesquelles mène une fiche. */
export async function propositionsDe(fiche: any) {
  const toutes = await propositions();
  const cles = new Set([...fiche.data.offres.map((x: string) => `offres/${x}`), ...fiche.data.agenda.map((x: string) => `agenda/${x}`)]);
  return toutes.filter((p) => cles.has(p.cle));
}

/**
 * Le contenu d'une page. En développement, on relit le fichier à chaque appel :
 * l'atelier y écrit en continu, et le serveur ne surveille pas ces fichiers —
 * sans ça, la page servirait une version périmée de ce qu'on vient d'écrire.
 */
export async function pageContenu(page: string) {
  if (import.meta.env.DEV) {
    const [{ readFile }, { fileURLToPath }, matter] = await Promise.all([
      import('node:fs/promises'), import('node:url'), import('gray-matter'),
    ]);
    const f = fileURLToPath(new URL(`../content/pages/${page}.md`, import.meta.url));
    return matter.default(await readFile(f, 'utf8')).data as any;
  }
  return (await getEntry('pages', page as 'a-propos'))!.data as any;
}

/** Chapitres du récit, avec pour chacun les fiches du Codex qu'il évoque. */
export async function recit(page = 'a-propos') {
  const ap = await pageContenu(page);
  return (ap.chapitres ?? []).map((c: any, i: number) => ({
    ...c,
    ancre: `chapitre-${i + 1}`,
    echos: [...new Set([...(c.echos ?? []), ...evoques(c.texte)])],
  }));
}

/** Les chapitres du récit où apparaît une fiche. */
export async function chapitresDe(id: string) {
  return (await recit()).filter((c) => c.echos.includes(id));
}
