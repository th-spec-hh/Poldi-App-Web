// Dienstübergabe über den Briefkasten auf Cloudflare (Android: Handover.kt, gleiche Formate).
// Ohne Oberfläche: Team-Code, Fahrer, Verschlüsselung, Merkliste und Abgleich.
//
// Der Briefkasten sieht nur Kennungen und verschlüsselte Texte. Der Schlüssel entsteht aus dem
// Team-Code, der nie gesendet wird und auch nicht in diesem öffentlichen Repo steht.

export const HANDOVER_URL = 'https://poldi-briefkasten.poldi-briefkasten.workers.dev/';

// ---------- Team-Code ----------

/**
 * 11 zufällige Zeichen und 1 Prüfzeichen, angezeigt als „ABCD-EFGH-JKMN“. Ohne 0/O, 1/I/L.
 * Das Prüfzeichen erkennt jeden einzelnen Tippfehler und Zeichendreher.
 */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 12;

export const TeamCode = {
  create() {
    let body = '';
    while (body.length < CODE_LENGTH - 1) {
      const [byte] = crypto.getRandomValues(new Uint8Array(1));
      // Werte ab 248 verwerfen, damit alle 31 Zeichen gleich wahrscheinlich sind.
      if (byte < ALPHABET.length * 8) body += ALPHABET[byte % ALPHABET.length];
    }
    return body + TeamCode.checkChar(body);
  },
  /** Eingabe bereinigen; null, wenn der Code nicht stimmt. */
  parse(input) {
    const code = String(input).toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (code.length !== CODE_LENGTH || [...code].some((c) => !ALPHABET.includes(c))) return null;
    return TeamCode.checkChar(code.slice(0, -1)) === code.slice(-1) ? code : null;
  },
  format: (code) => code.match(/.{1,4}/g).join('-'),
  checkChar(body) {
    const sum = [...body].reduce((total, c, i) => total + (i + 1) * ALPHABET.indexOf(c), 0);
    return ALPHABET[sum % ALPHABET.length];
  },
};

// ---------- Fahrer ----------

/** Schreibweisen vereinheitlichen: „Max Müller“ = „MÜLLER, Max“ = „max mueller“. */
export function normalizeDriverName(name) {
  return String(name ?? '').normalize('NFC').toLowerCase()
    .replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue').replaceAll('ß', 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/).filter(Boolean).sort().join(' ');
}

/** Vor- und Nachname sind nötig, ein Vorname allein wäre im Team nicht eindeutig. */
export const isFullName = (name) => normalizeDriverName(name).includes(' ');

// ---------- Verschlüsselung ----------

const encoder = new TextEncoder();
const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => Uint8Array.from(hex.match(/../g) || [], (h) => parseInt(h, 16));
const randomHex = () => toHex(crypto.getRandomValues(new Uint8Array(16)));

export class HandoverKeys {
  /** @param text Hex: Schlüssel (32 Byte) + Nummer des Briefkastens (16 Byte) */
  constructor(text) {
    this.text = text;
    this.keyBytes = fromHex(text.slice(0, 64));
    this.box = text.slice(64);
  }

  static async derive(code) {
    const password = await crypto.subtle.importKey('raw', encoder.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode('poldi-uebergabe-v1'), iterations: 100000 }, password, 384,
    );
    return new HandoverKeys(toHex(new Uint8Array(bits)));
  }

  aes() {
    this.aesKey ??= crypto.subtle.importKey('raw', this.keyBytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
    return this.aesKey;
  }

  /** Kennung eines Fahrers; ohne Team-Code lässt sich der Name daraus nicht zurückrechnen. */
  async driverId(name) {
    const key = await crypto.subtle.importKey('raw', this.keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = await crypto.subtle.sign('HMAC', key, encoder.encode(`fahrer:${normalizeDriverName(name)}`));
    return toHex(new Uint8Array(mac)).slice(0, 32);
  }

  /** Hex von Zufallswert (12 Byte) + AES-256-GCM. Die Id (Auftrag oder Fahrer) ist mit abgesichert. */
  async encrypt(id, text) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const params = { name: 'AES-GCM', iv, additionalData: encoder.encode(id) };
    const data = await crypto.subtle.encrypt(params, await this.aes(), encoder.encode(text));
    return toHex(iv) + toHex(new Uint8Array(data));
  }

  async decrypt(id, data) {
    const bytes = fromHex(data);
    const params = { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: encoder.encode(id) };
    return new TextDecoder().decode(await crypto.subtle.decrypt(params, await this.aes(), bytes.slice(12)));
  }
}

// ---------- Aufträge ----------

/** Übergeben werden nur Ort, Auftraggeber, Merkmale und Erfassungszeit, kein km-Stand. */
export function orderToJson(task) {
  const order = { title: task.title, addedAt: task.addedAt };
  if ((task.assignedBy || '').trim()) order.assignedBy = task.assignedBy;
  for (const key of ['hasBtm', 'hasAlk', 'hasVf']) if (task[key]) order[key] = true;
  return order;
}

function orderFromJson(json) {
  const title = String(json.title ?? '').trim();
  if (!title) return null;
  return {
    title,
    addedAt: String(json.addedAt ?? ''),
    assignedBy: String(json.assignedBy ?? '').trim() || null,
    hasBtm: json.hasBtm === true,
    hasAlk: json.hasAlk === true,
    hasVf: json.hasVf === true,
  };
}

// ---------- Merkliste und Abgleich ----------

/** Wie im Briefkasten: nach 24 Stunden wird gelöscht. */
export const HANDOVER_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ITEMS = 30;

const chunks = (list) => Array.from({ length: Math.ceil(list.length / MAX_ITEMS) }, (_, i) => list.slice(i * MAX_ITEMS, (i + 1) * MAX_ITEMS));

/** Der Briefkasten gehört zu einem anderen Team-Code. */
export class UnknownTeamError extends Error {}

/** Anfrage an den Briefkasten. Ohne eigenen Content-Type spart sich der Browser die CORS-Vorabfrage. */
export async function postToMailbox(body, url = HANDOVER_URL) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 10000);
  try {
    const response = await fetch(url, { method: 'POST', body: JSON.stringify(body), signal: abort.signal, credentials: 'omit' });
    if (response.status === 403 && (await response.text()).includes('"team"')) throw new UnknownTeamError('Unbekannter Team-Code');
    if (!response.ok) throw new Error(`Briefkasten: ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Merkliste der übergebenen und angefragten Aufträge samt Abgleich mit dem Briefkasten.
 * Jeder Schritt wird vor dem Senden gespeichert und lässt sich gefahrlos wiederholen, auch wenn
 * die App zwischendurch geschlossen wird oder eine Antwort verloren geht.
 *
 * Übergebener Auftrag: { id, task, to: {id, name}, state: QUEUED | SENT | TAKEN, createdAt, tried }
 */
export class HandoverSync {
  constructor({ get, set, driverName, send = postToMailbox, now = Date.now }) {
    Object.assign(this, { get, set, driverName, send, now });
    this.network = Promise.resolve();
  }

  get code() { return this.get('handover_code') || null; }

  get hasDriverName() { return isFullName(this.driverName()); }

  get canSync() { return this.code !== null && this.hasDriverName; }

  get isReady() { return this.canSync && !this.isCodeRejected; }

  /** Der Briefkasten kennt den gespeicherten Code nicht (mehr); nur dann ist eine neue Eingabe möglich. */
  get isCodeRejected() { return Boolean(this.get('handover_code_rejected')); }

  /** Eingegebenen Code prüfen und dauerhaft speichern. false = das Team hat einen anderen. */
  async join(code) {
    const keys = await HandoverKeys.derive(code);
    if (!(await this.requestWith(keys, 'join')).ok) return false;
    for (const key of ['handover_pending_code', 'handover_code_rejected', 'handover_drivers', 'handover_registered']) this.set(key, null);
    this.set('handover_keys', keys.text);
    this.set('handover_code', code);
    return true;
  }

  /**
   * Ersten Team-Code anlegen. false = das Team hat schon einen.
   * Der Code wird vor dem Senden gemerkt: Geht nur die Antwort verloren, gilt beim nächsten
   * Versuch derselbe Code, sonst wäre das Team mit einem unbekannten Code gesperrt.
   */
  async createTeam() {
    const code = this.get('handover_pending_code') || TeamCode.create();
    this.set('handover_pending_code', code);
    const created = await this.join(code);
    if (!created) this.set('handover_pending_code', null);
    return created;
  }

  /** Andere Fahrer des Teams, Stand des letzten Abgleichs. */
  drivers() {
    const own = this.get('handover_registered');
    return this.readList('handover_drivers').filter((d) => d.id !== own).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }

  // ----- Übergeben -----

  outgoing() { return this.readList('handover_out'); }

  handOver(tasks, to) {
    this.writeList('handover_out', [...this.outgoing(), ...tasks.map((task) => ({
      id: randomHex(), task: orderToJson(task), to, state: 'QUEUED', createdAt: this.now(), tried: false,
    }))]);
  }

  /** Auftrag aus der Merkliste nehmen; null, wenn er dort nicht mehr steht. */
  release(id) {
    const out = this.outgoing();
    const item = out.find((i) => i.id === id);
    if (!item) return null;
    this.writeList('handover_out', out.filter((i) => i !== item));
    return orderFromJson(item.task);
  }

  /** Vor der Übernahme zurückholen. false = inzwischen übernommen. Danach release() aufrufen. */
  back(id) {
    return this.exclusive(async () => {
      const item = this.outgoing().find((i) => i.id === id);
      if (!item || item.state === 'TAKEN') return false;
      if (!item.tried) return true;
      const done = (await this.request('back', { ids: [id] })).ids.includes(id);
      if (!done) this.updateOut([id], { state: 'TAKEN' });
      return done;
    });
  }

  /** Noch nicht gesendete Aufträge ablegen. */
  flush() { return this.exclusive(() => this.sendQueued()); }

  async sendQueued() {
    const queued = this.outgoing().filter((i) => i.state === 'QUEUED' && !this.isExpired(i));
    for (const part of chunks(queued)) {
      const ids = part.map((i) => i.id);
      const keys = await this.keys();
      const items = await Promise.all(part.map(async (i) => (
        { id: i.id, to: i.to.id, data: await keys.encrypt(i.id, JSON.stringify(i.task)) })));
      this.updateOut(ids, { tried: true });
      await this.request('put', { items });
      this.updateOut(ids, { state: 'SENT' });
    }
  }

  // ----- Übernehmen -----

  claims() { return this.readList('handover_claims'); }

  /** Übernahme vormerken; der nächste sync() fragt sie an. */
  claim(offers) {
    const claims = this.claims();
    this.writeList('handover_claims', [...claims, ...offers.filter((o) => !claims.some((c) => c.id === o.id))]);
  }

  /** Vormerkungen auflösen; liefert jeden Auftrag genau einmal. */
  finishClaims(ids) {
    const claims = this.claims();
    const done = claims.filter((c) => ids.includes(c.id));
    if (done.length) this.writeList('handover_claims', claims.filter((c) => !done.includes(c)));
    return done.map((c) => orderFromJson(c.task)).filter(Boolean);
  }

  /** Dienstende: Übernommenes und offene Vormerkungen vergessen, Wartendes bleibt zurückholbar. */
  endShift() {
    const out = this.outgoing();
    const waiting = out.filter((i) => i.state !== 'TAKEN');
    if (waiting.length !== out.length) this.writeList('handover_out', waiting);
    if (this.get('handover_claims')) this.set('handover_claims', null);
  }

  // ----- Abgleich -----

  /** @returns {Promise<{offers, granted: string[], lost: string[], expired: string[], newlyTaken}>} */
  sync() {
    return this.exclusive(async () => {
      await this.sendQueued();

      const keys = await this.keys();
      const name = String(this.driverName() ?? '').trim();
      if (!isFullName(name)) throw new Error('Kein Fahrername');
      const user = await keys.driverId(name);
      // Name geändert: den alten Eintrag aus der Fahrerliste nehmen.
      const registered = this.get('handover_registered');
      if (registered && registered !== user) await this.request('leave', { user: registered });

      const claimed = this.claims().map((c) => c.id);
      const granted = [];
      for (const ids of chunks(claimed)) granted.push(...(await this.request('take', { user, ids })).ids);

      const before = this.outgoing();
      const answer = await this.request('list', { user, name: await keys.encrypt(user, name) });
      const states = new Map(answer.mine.map((i) => [i.id, i.state]));
      const newlyTaken = before.filter((i) => i.state === 'SENT' && states.get(i.id) === 'taken');
      this.updateOut(newlyTaken.map((i) => i.id), { state: 'TAKEN' });
      const expired = before.filter((i) => (i.state === 'SENT' && !states.has(i.id))
        || (i.state === 'QUEUED' && this.isExpired(i)));

      // Unlesbares überspringen, z. B. von einer neueren App-Version.
      const readable = async (list, read) => (await Promise.all(list.map((e) => read(e).catch(() => null)))).filter(Boolean);
      this.writeList('handover_drivers', await readable(answer.drivers, async (d) => (
        { id: d.id, name: await keys.decrypt(d.id, d.name) })));
      this.set('handover_registered', user);
      const offers = await readable(answer.offers, async (o) => {
        const task = orderFromJson(JSON.parse(await keys.decrypt(o.id, o.data)));
        return task && { id: o.id, task };
      });

      return {
        offers: offers.filter((o) => !claimed.includes(o.id)),
        granted,
        lost: claimed.filter((id) => !granted.includes(id)),
        expired: expired.map((i) => i.id),
        newlyTaken,
      };
    });
  }

  isExpired(item) { return this.now() - item.createdAt > HANDOVER_TTL_MS; }

  /** Anfragen laufen nacheinander, damit z. B. Zurückholen nicht das Senden überholt. */
  exclusive(work) {
    const result = this.network.then(work);
    this.network = result.catch(() => {});
    return result;
  }

  async request(op, fields) {
    try {
      const answer = await this.requestWith(await this.keys(), op, fields);
      if (this.isCodeRejected) this.set('handover_code_rejected', null);
      return answer;
    } catch (error) {
      if (error instanceof UnknownTeamError) this.set('handover_code_rejected', '1');
      throw error;
    }
  }

  async requestWith(keys, op, fields) {
    const answer = await this.send({ op, box: keys.box, me: this.deviceId(), ...fields });
    const expected = { put: 'ok', leave: 'ok', join: 'ok', list: 'offers' }[op] || 'ids';
    if (!answer || !(expected in answer)) throw new Error('Unerwartete Antwort');
    return answer;
  }

  async keys() {
    const { code } = this;
    if (!code) throw new Error('Kein Team-Code');
    const saved = this.get('handover_keys');
    if (saved && saved.length === 96) {
      if (this.cachedKeys?.text !== saved) this.cachedKeys = new HandoverKeys(saved);
      return this.cachedKeys;
    }
    const keys = await HandoverKeys.derive(code);
    // Der Code kann während der Berechnung geändert worden sein.
    if (this.code === code) this.set('handover_keys', keys.text);
    return keys;
  }

  /** Zufällige Gerätenummer, nur damit eigene Übergaben nicht einem selbst angeboten werden. */
  deviceId() {
    let id = this.get('handover_device');
    if (!id) {
      id = randomHex();
      this.set('handover_device', id);
    }
    return id;
  }

  updateOut(ids, change) {
    if (!ids.length) return;
    this.writeList('handover_out', this.outgoing().map((i) => (ids.includes(i.id) ? { ...i, ...change } : i)));
  }

  readList(key) {
    try {
      const list = JSON.parse(this.get(key) || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  writeList(key, list) { this.set(key, JSON.stringify(list)); }
}
