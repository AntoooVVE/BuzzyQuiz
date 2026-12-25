// Extraits musicaux et photos : téléchargés au démarrage, servis sous un nom opaque.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { ROOT, songId } from './content.js';

const UA = { 'user-agent': 'quiz-client/1.0 (node)' };
const PHOTOS = path.join(ROOT, 'data', 'photos');
const token = () => randomBytes(12).toString('hex');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(25000) });
      if (res.ok) return res;
      if (i >= tries || (res.status < 500 && res.status !== 429 && res.status !== 403)) throw new Error(`HTTP ${res.status}`);
      await wait(Math.min(20, Number(res.headers.get('retry-after')) || i * 2) * 1000);
    } catch (e) {
      if (i >= tries || /^HTTP/.test(e.message)) throw e;
      await wait(i * 1000);
    }
  }
}
const json = async (url, tries) => (await request(url, tries)).json();

async function download(url) {
  const res = await request(url);
  const data = Buffer.from(await res.arrayBuffer());
  if (!data.length || data.length > 15 * 1024 * 1024) throw new Error('fichier vide ou trop lourd');
  return { data, mime: res.headers.get('content-type')?.split(';')[0] ?? '' };
}

const plain = (html = '') => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#0?39;|&quot;/g, "'").replace(/\s+/g, ' ').trim();

export class Media {
  constructor(content, { dir = path.join(ROOT, '.cache'), onChange = () => {} } = {}) {
    this.dir = dir;
    this.onChange = onChange;
    this.results = new Map(); // résultats de recherche proposés à l'admin
    fs.mkdirSync(dir, { recursive: true });
    const item = (kind) => (q) => ({ ...q, kind, token: token(), status: 'pending', original: q });
    // Les chansons du karaoké : sans remplaçant possible, le texte est calé sur cet enregistrement précis.
    this.songs = [...new Map((content.paroles ?? []).map((q) => [songId(q), q])).entries()]
      .map(([id, { titre, artiste, itunesId, deezerId }]) => ({ id, titre, artiste, itunesId, deezerId, kind: 'audio', exact: true, token: token(), status: 'pending' }));
    this.items = [...content.musiques.map(item('audio')), ...[...content.celebrites, ...content.zooms].map(item('image'))];
  }

  ready(kind, theme = '') {
    return this.items.filter((m) => m.kind === kind && m.status === 'ready' && m.id.startsWith(theme));
  }

  byToken(t) {
    for (const m of [...this.items, ...this.songs]) {
      if (m.token === t && m.status === 'ready') return m;
      if (m.clip?.token === t) return m.clip;
      if (m.cover?.token === t) return m.cover;
    }
    return undefined;
  }

  /** Jeton de l'enregistrement d'une question de karaoké, ou rien s'il manque. */
  songOf(q) {
    const m = this.songs.find((x) => x.id === songId(q));
    return m?.status === 'ready' ? m.token : undefined;
  }

  /** Clip et pochette à montrer avec la réponse, s'ils correspondent toujours au morceau. */
  extras(m) {
    if (m.replaced) return {};
    return { ...(m.clip && { clip: m.clip.token }), ...(m.cover && { cover: m.cover.token }) };
  }

  list() {
    return this.items.map((m) => ({
      id: m.id, kind: m.kind, titre: m.titre, artiste: m.artiste, nom: m.nom, categorie: m.categorie, credit: m.credit,
      theme: m.id.split('-')[0], clip: m.replaced ? undefined : m.clip?.token, status: m.status, error: m.error, token: m.status === 'ready' ? m.token : null, replaced: !!m.replaced, source: m.source,
    }));
  }

  update(m, patch) {
    Object.assign(m, patch);
    this.onChange();
  }

  // ---------- Démarrage ----------

  async init() {
    this.loadOverrides();
    const todo = [...this.items, ...this.songs].filter((m) => m.status !== 'ready');
    const music = this.items.filter((m) => m.kind === 'audio');
    // Une seule requête pour tous les morceaux : le service limite leur nombre par minute.
    this.itunes = new Map();
    this.covers = new Map();
    const lookup = async (ids, country) => {
      if (!ids.length) return;
      try {
        const r = await json(`https://itunes.apple.com/lookup?id=${ids.join(',')}&country=${country}`, 2);
        for (const t of r.results) {
          if (t.previewUrl) this.itunes.set(t.trackId, t.previewUrl);
          if (t.artworkUrl100) this.covers.set(t.trackId, t.artworkUrl100.replace('100x100', '600x600'));
        }
      } catch (e) {
        console.warn(`Première source musicale indisponible (${e.message}), passage à la seconde.`);
      }
    };
    const clips = (country) => music.filter((m) => m.clipId && (m.clipPays ?? 'FR') === country).map((m) => m.clipId);
    await lookup([...[...music, ...this.songs].map((m) => m.itunesId).filter(Boolean), ...clips('FR')], 'FR');
    await lookup(clips('US'), 'US');
    const queue = [...todo];
    await Promise.all(Array.from({ length: 5 }, async () => {
      while (queue.length) await this.load(queue.shift());
    }));
    await this.loadExtras(music);
    const all = [...this.items, ...this.songs];
    const bad = all.filter((m) => m.status === 'error');
    console.log(`Médias prêts : ${all.length - bad.length}/${all.length}`);
    bad.forEach((m) => console.warn(`  indisponible : ${m.titre ?? m.nom} (${m.error})`));
  }

  /** Clips et pochettes : un bonus, dont l'absence n'empêche jamais de jouer.
   *  Les clips restent sur leur serveur d'origine : ensemble, ils pèsent plus de 500 Mo. */
  async loadExtras(music) {
    for (const m of music) {
      const url = this.itunes.get(m.clipId);
      if (url) this.update(m, { clip: { url, token: token() } });
    }
    const jobs = [...music];
    await Promise.all(Array.from({ length: 5 }, async () => {
      while (jobs.length) {
        const m = jobs.shift();
        const file = path.join(this.dir, `pochette-${m.itunesId ?? m.clipId}`);
        try {
          if (!fs.existsSync(file)) {
            const url = this.covers.get(m.itunesId) ?? this.covers.get(m.clipId);
            if (!url) continue;
            fs.writeFileSync(file, (await download(url)).data);
          }
          this.update(m, { cover: { file, mime: 'image/jpeg', token: token() } });
        } catch (e) {
          console.warn(`  pochette indisponible : ${m.titre} (${e.message})`);
        }
      }
    }));
    console.log(`Clips prêts : ${music.filter((m) => m.clip).length}/${music.length}`);
  }

  async load(m) {
    try {
      const got = m.kind === 'audio' ? await this.loadAudio(m) : await this.loadImage(m);
      if (!m.replaced) this.update(m, { ...got, status: 'ready', error: undefined });
    } catch (e) {
      if (!m.replaced) this.update(m, { status: 'error', error: e.message });
    }
  }

  cached(m) {
    const file = path.join(this.dir, `extrait-${m.itunesId ?? 'x'}-${m.deezerId ?? 'x'}`);
    return fs.existsSync(`${file}.json`) && fs.existsSync(file) ? file : null;
  }

  async loadAudio(m) {
    const hit = m.itunesId || m.deezerId ? this.cached(m) : null;
    if (hit) return JSON.parse(fs.readFileSync(`${hit}.json`, 'utf8'));
    const sources = [
      async () => this.itunes?.get(m.itunesId),
      async () => m.deezerId && (await json(`https://api.deezer.com/track/${m.deezerId}`)).preview,
      async () => !m.exact && (await this.searchDeezer(`${m.titre} ${m.artiste}`))[0]?.url,
    ];
    let last = new Error('aucun extrait trouvé');
    for (const find of sources) {
      try {
        const url = await find();
        if (!url) continue;
        const { data, mime } = await download(url);
        const file = path.join(this.dir, `extrait-${m.itunesId ?? 'x'}-${m.deezerId ?? 'x'}`);
        const type = mime.startsWith('audio/') ? mime.replace('audio/x-m4a', 'audio/mp4') : url.includes('.mp3') ? 'audio/mpeg' : 'audio/mp4';
        const meta = { file, mime: type, source: new URL(url).hostname.includes('apple') ? 'iTunes' : 'Deezer' };
        fs.writeFileSync(file, data);
        fs.writeFileSync(`${file}.json`, JSON.stringify(meta));
        return meta;
      } catch (e) {
        last = e;
      }
    }
    throw last;
  }

  async loadImage(m) {
    if (m.photo) {
      const file = path.join(PHOTOS, path.basename(m.photo));
      if (fs.existsSync(file)) return { file, mime: 'image/jpeg', source: 'Wikipédia' };
    }
    const [hit] = await this.wikiPhotos({ titles: m.page ?? m.nom });
    if (!hit) throw new Error('aucune photo libre trouvée');
    const { data, mime } = await download(hit.url);
    const file = path.join(this.dir, `photo-${token()}`);
    fs.writeFileSync(file, data);
    return { file, mime, credit: hit.credit, source: 'Wikipédia' };
  }

  // ---------- Recherche ----------

  async search(kind, query) {
    const q = String(query ?? '').trim().slice(0, 100);
    if (!q) return [];
    const list = kind === 'image' ? await this.wikiPhotos({ generator: 'search', gsrsearch: q, gsrlimit: '8' }) : await this.searchMusic(q);
    if (this.results.size > 300) this.results.clear();
    return list.map((r) => {
      const id = token();
      this.results.set(id, { ...r, kind });
      return { id, titre: r.titre, artiste: r.artiste, nom: r.nom, preview: r.url, credit: r.credit };
    });
  }

  async searchMusic(q) {
    try {
      const r = await json(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&country=FR&media=music&entity=song&limit=10`, 1);
      const list = r.results.filter((t) => t.previewUrl).map((t) => ({ titre: t.trackName, artiste: t.artistName, url: t.previewUrl }));
      if (list.length) return list;
    } catch { /* on essaie l'autre source */ }
    return this.searchDeezer(q);
  }

  async searchDeezer(q) {
    const r = await json(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=10`, 2);
    return (r.data ?? []).filter((t) => t.preview).map((t) => ({ titre: t.title, artiste: t.artist.name, url: t.preview }));
  }

  /** Photos principales des articles, avec auteur et licence. */
  async wikiPhotos(params) {
    const api = (host, p) => json(`https://${host}/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', redirects: '1', ...p })}`);
    const pages = Object.values((await api('fr.wikipedia.org', { prop: 'pageimages', piprop: 'name', pilimit: '50', ...params })).query?.pages ?? {})
      .filter((p) => p.pageimage).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    if (!pages.length) return [];
    const files = await api('commons.wikimedia.org', {
      prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960', titles: pages.map((p) => `File:${p.pageimage}`).join('|'),
    });
    const infos = Object.values(files.query?.pages ?? {});
    return pages.flatMap((p) => {
      const info = infos.find((i) => i.title.replace(/^[^:]+:/, '') === p.pageimage.replace(/_/g, ' '))?.imageinfo?.[0];
      if (!info) return [];
      const meta = info.extmetadata ?? {};
      const author = plain(meta.Artist?.value).slice(0, 80) || 'auteur inconnu';
      return [{ nom: p.title, url: info.thumburl ?? info.url, credit: `Photo : ${author}, ${plain(meta.LicenseShortName?.value) || 'licence libre'}, via Wikimedia Commons` }];
    });
  }

  // ---------- Remplacement ----------

  async replaceFromSearch(id, resultId) {
    const m = this.items.find((x) => x.id === id);
    const r = this.results.get(resultId);
    if (!m || !r || r.kind !== m.kind) throw new Error('Résultat expiré, relancez la recherche.');
    const { data, mime } = await download(r.url);
    const type = mime.startsWith(`${m.kind}/`) ? mime.replace('audio/x-m4a', 'audio/mp4') : m.kind === 'audio' ? 'audio/mp4' : 'image/jpeg';
    this.override(m, data, type, m.kind === 'audio' ? { titre: r.titre, artiste: r.artiste } : { nom: r.nom, credit: r.credit });
  }

  replaceFromFile(id, data, mime, labels) {
    const m = this.items.find((x) => x.id === id);
    if (!m) throw new Error('Élément introuvable.');
    if (!Buffer.isBuffer(data) || !data.length) throw new Error('Fichier vide.');
    if (!new RegExp(`^${m.kind}/[\\w.+-]+$`).test(mime) || mime.includes('svg')) {
      throw new Error(m.kind === 'audio' ? 'Choisissez un fichier audio (MP3, M4A, WAV…).' : 'Choisissez une image (JPG, PNG, WebP…).');
    }
    const label = (v, old) => String(v ?? '').trim().slice(0, 80) || old;
    this.override(m, data, mime, m.kind === 'audio'
      ? { titre: label(labels.titre, m.titre), artiste: label(labels.artiste, m.artiste) }
      : { nom: label(labels.nom, m.nom), credit: 'Photo personnelle' });
  }

  override(m, data, mime, labels) {
    const file = path.join(this.dir, `perso-${token()}`);
    fs.writeFileSync(file, data);
    this.update(m, { ...labels, file, mime, token: token(), status: 'ready', error: undefined, replaced: true, source: 'Remplacé' });
    this.saveOverrides();
  }

  async reset(id) {
    const m = this.items.find((x) => x.id === id);
    if (!m?.replaced) return;
    this.update(m, { titre: undefined, artiste: undefined, nom: undefined, credit: undefined, ...m.original, token: token(), replaced: false, status: 'pending' });
    this.saveOverrides();
    await this.load(m);
  }

  saveOverrides() {
    const kept = this.items.filter((m) => m.replaced).map(({ id, titre, artiste, nom, credit, file, mime, original }) => (
      { id, was: original.titre ?? original.nom, titre, artiste, nom, credit, file, mime }));
    fs.writeFileSync(path.join(this.dir, 'remplacements.json'), JSON.stringify(kept));
  }

  loadOverrides() {
    try {
      for (const { id, was, ...o } of JSON.parse(fs.readFileSync(path.join(this.dir, 'remplacements.json'), 'utf8'))) {
        const m = this.items.find((x) => x.id === id && (x.titre ?? x.nom) === was);
        if (m && fs.existsSync(o.file)) Object.assign(m, o, { status: 'ready', replaced: true, source: 'Remplacé' });
      }
    } catch { /* aucun remplacement enregistré */ }
  }

  /** Médias factices pour les tests, sans réseau. */
  fake() {
    const file = path.join(this.dir, 'test');
    fs.writeFileSync(file, 'test');
    for (const m of [...this.items, ...this.songs]) Object.assign(m, { file, mime: m.kind === 'audio' ? 'audio/mp4' : 'image/jpeg', status: 'ready' });
  }
}
