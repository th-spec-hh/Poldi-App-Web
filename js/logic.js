// Reine Logik ohne Oberfläche: Formatierung, Datenmodell und Abrechnungsregeln.
// AbrechnungRows ist 1:1 aus AbrechnungRows.kt der Android-App übernommen (siehe Ausfüllregeln.md).

// ---------- Formatierung ----------

const pad2 = (n) => String(n).padStart(2, '0');

/** Zerlegt "HH:mm, dd.MM.yyyy"; null bei Altdaten ohne Datum. */
function parseTimestamp(timestamp) {
  const m = /^(\d{1,2}):(\d{2}), (\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(timestamp ?? '').trim());
  if (!m) return null;
  const [time, date] = m[0].split(', ');
  return { time, date, ms: new Date(+m[5], +m[4] - 1, +m[3], +m[1], +m[2]).getTime() };
}

export const Fmt = {
  /** Zeitstempel wie auf Android: "HH:mm, dd.MM.yyyy". */
  timestamp(d = new Date()) {
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}, ${Fmt.date(d)}`;
  },

  /** Datum "dd.MM.yyyy". */
  date(d = new Date()) {
    return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
  },

  /** „Erfasst 14:05 Uhr, 13.12.2026“; Altdaten ohne Datum zeigen nur die Uhrzeit. */
  recorded(timestamp) {
    const [time, date] = String(timestamp ?? '').split(',').map((p) => p.trim());
    return date ? `Erfasst ${time} Uhr, ${date}` : `Erfasst ${time} Uhr`;
  },

  /** Aus "HH:mm, dd.MM.yyyy" nur die Uhrzeit. */
  timeOf(timestamp) {
    return (timestamp || '').split(',')[0].trim();
  },

  /**
   * Zeiten eines Auftrags auf der Detailseite: "Eingetragen 07:20 · Erledigt 08:05 · 45 min".
   * Altdaten ohne Eintragszeit zeigen nur "Erledigt …"; an verschiedenen Tagen steht das Datum dabei.
   */
  orderTimes(visit) {
    const done = parseTimestamp(visit.timestamp);
    if (!done) return null;
    const added = parseTimestamp(visit.addedAt);
    if (!added) return `Erledigt ${done.time}`;
    const day = (t) => (added.date === done.date ? '' : `${t.date.slice(0, 6)} `);
    const parts = [`Eingetragen ${day(added)}${added.time}`, `Erledigt ${day(done)}${done.time}`];
    const minutes = Math.round((done.ms - added.ms) / 60000);
    if (minutes >= 0 && minutes <= 1440) parts.push(Fmt.duration(minutes));
    return parts.join(' · ');
  },

  /** "45 min", ab einer Stunde "1 h 05 min". */
  duration(minutes) {
    // Geschützte Leerzeichen, damit die Dauer nicht mitten im Wort umbricht.
    const text = minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${pad2(minutes % 60)} min`;
    return text.replaceAll(' ', '\u00a0');
  },

  /** "22.12.2026" → "Dienstag, 22.12.2026" */
  dateWithWeekday(date) {
    const t = parseTimestamp(`00:00, ${date}`);
    if (!t) return date;
    const names = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
    return `${names[new Date(t.ms).getDay()]}, ${date}`;
  },

  /** Tausendertrennung mit schmalem geschütztem Leerzeichen (U+202F), z. B. „123 456“. */
  km(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') {
      const t = value.trim();
      return /^-?\d+$/.test(t) ? Fmt.km(Number(t)) : t;
    }
    const negative = value < 0;
    const digits = String(Math.abs(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (negative ? '-' : '') + digits;
  },

  monthNames: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
    'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],

  /** "MM/yyyy" → "Oktober 2026" */
  monthTitleSlash(key) {
    const p = key.split('/');
    const m = Number(p[0]);
    return p.length === 2 && m >= 1 && m <= 12 ? `${Fmt.monthNames[m - 1]} ${p[1]}` : key;
  },

  /** "yyyy-MM" → "Oktober 2026" */
  monthTitleDash(key) {
    const p = key.split('-');
    const m = Number(p[1]);
    return p.length === 2 && m >= 1 && m <= 12 ? `${Fmt.monthNames[m - 1]} ${p[0]}` : key;
  },

  /** "dd.MM.yyyy" → "MM/yyyy" (Fahrtenbuch-Gruppen) */
  slashMonthKey(date) {
    const p = date.split('.');
    return p.length === 3 ? `${p[1]}/${p[2]}` : date;
  },

  /** "dd.MM.yyyy" → "yyyy-MM" (Abrechnung) */
  dashMonthKey(date) {
    const p = (date || '').split('.');
    if (p.length !== 3) return null;
    return `${p[2]}-${p[1].length === 1 ? '0' + p[1] : p[1]}`;
  },

  euro(value) {
    return value.toFixed(2).replace('.', ',');
  },
};

// ---------- Datenmodell ----------

export const ShiftPoint = { arbeit: 'Arbeit', wohnung: 'Wohnung', all: ['Arbeit', 'Wohnung'] };

export const shiftOptions = [
  { label: '00:00 - 04:00 Uhr', short: '0-4' },
  { label: '04:00 - 07:00 Uhr', short: '4-7' },
  { label: '07:00 - 13:00 Uhr', short: '7-13' },
  { label: '13:00 - 18:00 Uhr', short: '13-18' },
  { label: '18:00 - 00:00 Uhr', short: '18-0' },
];

export function uuid() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Einsatzort der aktuellen Liste (Android: Task.kt); `id` nur in der App, nicht im JSON. */
export function normalizeTask(t) {
  return {
    id: uuid(),
    title: String(t.title ?? ''),
    addedAt: String(t.addedAt ?? ''),
    hasBtm: !!t.hasBtm,
    hasAlk: !!t.hasAlk,
    hasVf: !!t.hasVf,
    assignedBy: t.assignedBy ?? null,
    isDone: !!t.isDone,
    completedAt: t.completedAt ?? null,
  };
}

export function taskToJson(t) {
  const { id, ...rest } = t;
  return rest;
}

/**
 * Dienst (Android: Shift.kt). Das JSON-Format entspricht ShiftStorage.kt. `autoEndAt` gibt es nur
 * hier und auf iOS: Ohne Hintergrund-Worker prüft die App beim Öffnen selbst, ob der Dienst
 * automatisch endet.
 */
export function normalizeShift(s) {
  const kmEnd = s.kmEnd ?? null;
  return {
    id: s.id ? String(s.id) : uuid(),
    label: String(s.label ?? ''),
    date: String(s.date ?? ''),
    kmStart: s.kmStart ?? null,
    kmEnd,
    // Altdaten ohne "isActive": wie auf Android gilt ein Dienst ohne End-km als offen.
    isActive: typeof s.isActive === 'boolean' ? s.isActive : kmEnd === null,
    autoEndPending: !!s.autoEndPending,
    endPointPending: !!s.endPointPending,
    startPoint: s.startPoint ?? null,
    visited: Array.isArray(s.visited)
      ? s.visited.map((v) => ({
        title: String(v.title ?? ''),
        timestamp: String(v.timestamp ?? ''),
        assignedBy: v.assignedBy ?? null,
        // Zeitpunkt des Eintragens (fehlt bei Altdaten und Start-/Endpunkt).
        addedAt: v.addedAt ?? null,
        // Gründe, beim Dienstende aus der Einsatzliste übernommen (siehe applyReasons).
        hasBtm: !!v.hasBtm,
        hasAlk: !!v.hasAlk,
        hasVf: !!v.hasVf,
      }))
      : [],
    autoEndAt: typeof s.autoEndAt === 'number' ? s.autoEndAt : null,
  };
}

/**
 * Gründe (BtM/Alk/VF) der erledigten Einsätze in die Besuche des Dienstes übernehmen, so wie sie
 * beim Dienstende in der Liste stehen. Muss laufen, bevor die Einsatzliste geleert wird.
 */
export function applyReasons(shift, tasks) {
  const used = new Set();
  for (const task of tasks) {
    if (!task.isDone) continue;
    const matches = shift.visited
      .map((v, i) => i)
      .filter((i) => !used.has(i) && isVisitOf(shift.visited[i], task));
    // Derselbe Ort zweimal in derselben Minute erledigt: dann zählt auch der Zeitpunkt des Eintragens.
    const index = matches.find((i) => (shift.visited[i].addedAt || '') === (task.addedAt || '')) ?? matches[0];
    if (index === undefined) continue;
    used.add(index);
    Object.assign(shift.visited[index], { hasBtm: task.hasBtm, hasAlk: task.hasAlk, hasVf: task.hasVf });
  }
}

/** Gehört der Fahrtenbuch-Besuch zu diesem erledigten Einsatz? */
export const isVisitOf = (visit, task) => visit.title === task.title
  && (visit.assignedBy ?? null) === (task.assignedBy ?? null) && visit.timestamp === task.completedAt;

const number = (s) => {
  if (s === null || s === undefined) return null;
  const t = String(s).trim();
  return /^-?\d+$/.test(t) ? Number(t) : null;
};
export const parseKm = number;

/** Gefahrene km (Ende − Anfang), nur bei vollständigen und plausiblen Kilometerständen. */
export function drivenKm(shift) {
  const start = number(shift.kmStart);
  const end = number(shift.kmEnd);
  if (start === null || end === null || end < start) return null;
  return end - start;
}

// ---------- Orte ----------

export const LocationGroups = [
  { id: 'PK', label: 'PK' },
  { id: 'WSPK', label: 'WSPK' },
  { id: 'BP', label: 'BP' },
  { id: 'KLINIKEN', label: 'Kliniken' },
  { id: 'SONSTIGE', label: 'Sonstige' },
];

/** Kliniken, bei denen nach dem auftraggebenden Kommissariat gefragt wird. */
export const clinics = new Set([
  'UKE', 'AK Altona', 'AK Wandsbek', 'AK Nord', 'AK Barmbek', 'AK Harburg',
  'AK St. Georg', 'AK Westklinikum', 'BG Klinikum',
  'Marienkrankenhaus', 'Kinder UKE', 'AKK', 'Israelitisches KH', 'Agaplesion KH',
  'BWK', 'Albertinen KH', 'Schön Klinik Eilbek',
]);

export function groupOf(title) {
  if (title.startsWith('PK ')) return 'PK';
  if (title.startsWith('WSPK ')) return 'WSPK';
  if (title.startsWith('BP ')) return 'BP';
  if (clinics.has(title)) return 'KLINIKEN';
  return 'SONSTIGE';
}

export const isPoliceLocation = (t) => t.startsWith('PK ') || t.startsWith('WSPK ') || t.startsWith('BP ');

// ---------- Automatisches Dienstende ----------

/** Dienst 3 h nach dem regulären Schichtende automatisch schließen (ms seit 1970). */
export function autoEndTime(label, now = new Date()) {
  const endHours = { '0-4': 4, '4-7': 7, '7-13': 13, '13-18': 18, '18-0': 0 };
  if (!(label in endHours)) return now.getTime() + 3 * 3600 * 1000;
  const end = new Date(now);
  end.setHours(endHours[label], 0, 0, 0);
  if (end <= now) end.setDate(end.getDate() + 1);
  return end.getTime() + 3 * 3600 * 1000;
}

/** Datum des Dienstes: Nachtdienst 0-4, um 23 Uhr gestartet, gehört zum Folgetag. */
export function shiftDate(label, now = new Date()) {
  const d = new Date(now);
  if (label === '0-4' && d.getHours() === 23) d.setDate(d.getDate() + 1);
  return Fmt.date(d);
}

// ---------- Abrechnung ----------

const kmReversedText = 'End-km kleiner als Start-km';

export const AbrechnungRows = {
  /** Zeilen pro Formular (das Formular summiert Zeile1[0] bis Zeile1[25]). */
  maxRows: 26,
  kunde: 'Poldi',
  // Spalte „Fahrtziel“: 129 pt bei Verdana 8 pt → gut 16 Geviert, etwas Luft lassen.
  maxLineEm: 15.8,

  /** Was einem Dienst für die Abrechnung noch fehlt (leer = vollständig). */
  problems(shift) {
    const list = [];
    if (shift.isActive) list.push('Dienst läuft noch');
    AbrechnungRows.missing(shift).forEach((m) => list.push(`${m} fehlt`));
    if (kmReversed(shift)) list.push(kmReversedText);
    return list;
  },

  /** Fehlende Angaben als kurze Namen, z. B. „Startpunkt“, „End-km“. */
  missing(shift) {
    const list = [];
    if (!ShiftPoint.all.includes(shift.startPoint ?? '')) list.push('Startpunkt');
    if (AbrechnungRows.endPoint(shift) === null) list.push('Endpunkt');
    if (number(shift.kmStart) === null) list.push('Start-km');
    if (number(shift.kmEnd) === null) list.push('End-km');
    return list;
  },

  /** Anzeigetext, z. B. „Fehlt: Startpunkt, Endpunkt“ (leer = vollständig). */
  problemSummary(shift) {
    const parts = [];
    if (shift.isActive) parts.push('Dienst läuft noch');
    const m = AbrechnungRows.missing(shift);
    if (m.length) parts.push('Fehlt: ' + m.join(', '));
    if (kmReversed(shift)) parts.push(kmReversedText);
    return parts.join(' · ');
  },

  /** „Arbeit“/„Wohnung“, wenn der letzte Eintrag des Dienstes ein Endpunkt ist. */
  endPoint(shift) {
    const last = shift.visited.length ? shift.visited[shift.visited.length - 1].title.trim() : null;
    return last !== null && ShiftPoint.all.includes(last) ? last : null;
  },

  /** Dienste eines Monats in Formularzeilen umwandeln. Alle Dienste müssen vollständig sein. */
  build(shifts) {
    return AbrechnungRows.sortForForm(shifts).flatMap((s) => AbrechnungRows.rowsForShift(s));
  },

  sortForForm(shifts) {
    // Array.prototype.sort ist stabil, wie Kotlins sortedWith.
    return [...shifts].sort((a, b) => {
      const ka = dateSortKey(a.date);
      const kb = dateSortKey(b.date);
      if (ka !== kb) return ka < kb ? -1 : 1;
      return labelStartHour(a.label) - labelStartHour(b.label);
    });
  },

  rowsForShift(shift) {
    const kmStart = number(shift.kmStart) ?? 0;
    const kmEnd = number(shift.kmEnd) ?? 0;
    const start = shift.startPoint;
    const end = AbrechnungRows.endPoint(shift);

    // Endpunkt ist der letzte Eintrag und wird über das „bis“-Kreuz abgebildet.
    const stops = shift.visited.slice(0, -1).map((v) => AbrechnungRows.abbreviate(v.title)).filter((s) => s);
    const lines = AbrechnungRows.wrap(stops);

    const totalStops = Math.max(stops.length, 1);
    let stopsBefore = 0;
    let lineStartKm = kmStart;
    const rows = [];
    lines.forEach((line, index) => {
      const first = index === 0;
      const last = index === lines.length - 1;
      stopsBefore += line.length;
      // km anteilig nach Anzahl der Orte teilen, letzte Zeile endet exakt bei kmEnd.
      const lineEndKm = last ? kmEnd : kmStart + Math.round((kmEnd - kmStart) * stopsBefore / totalStops);
      rows.push({
        date: first ? shift.date : null,
        abUke: first && start === ShiftPoint.arbeit,
        abWohnung: first && start === ShiftPoint.wohnung,
        bisUke: last && end === ShiftPoint.arbeit,
        bisWohnung: last && end === ShiftPoint.wohnung,
        fahrtziel: line.join(', ') + (last ? '' : ','),
        kunde: first ? AbrechnungRows.kunde : '',
        kmStart: lineStartKm,
        kmEnd: lineEndKm,
      });
      lineStartKm = lineEndKm;
    });
    return rows;
  },

  /** Orte zeilenweise verteilen; getrennt wird nur zwischen zwei Orten. */
  wrap(stops) {
    if (!stops.length) return [[]];
    const lines = [];
    let current = [];
    for (const stop of stops) {
      const candidate = [...current, stop];
      // Eine Zeile, die weitergeht, endet mit Komma; das muss mit hineinpassen.
      if (current.length && AbrechnungRows.textWidthEm(candidate.join(', ') + ',') > AbrechnungRows.maxLineEm) {
        lines.push(current);
        current = [stop];
      } else {
        current.push(stop);
      }
    }
    lines.push(current);
    return lines;
  },

  /** Kürzel für die Spalte „Fahrtziel“ (von Tobias festgelegt, 11.10.2026). */
  abbreviate(title) {
    const t = title.trim();
    if (abbreviations[t]) return abbreviations[t];
    if (t.startsWith('PK ')) return t.slice(3).trim();
    return t;
  },

  /** Ungefähre Textbreite in Verdana (Geviert), reicht für die Umbruchentscheidung. */
  textWidthEm(text) {
    let sum = 0;
    for (const c of text) {
      let w;
      if (/\p{Nd}/u.test(c)) w = 0.636;
      else if (c === ' ') w = 0.352;
      else if (c === ',' || c === '.') w = 0.364;
      else if (c === '-') w = 0.431;
      else if (c === 'I') w = 0.421;
      else if (c === 'J') w = 0.455;
      else if (c === 'M' || c === 'W') w = 0.863;
      else if (c !== c.toLowerCase()) w = 0.70;
      else if (c === 'i' || c === 'l' || c === 'j') w = 0.274;
      else if (c === 'f' || c === 't' || c === 'r') w = 0.40;
      else if (c === 'm' || c === 'w') w = 0.85;
      else if (c !== c.toUpperCase()) w = 0.59;
      else w = 0.6;
      sum += w;
    }
    return sum;
  },
};

function kmReversed(shift) {
  const start = number(shift.kmStart);
  const end = number(shift.kmEnd);
  return start !== null && end !== null && end < start;
}

const abbreviations = {
  Arbeit: 'UKE',
  Wohnung: 'Whg',
  'BP Hauptbahnhof': 'BP Hbf',
  'BP Altona': 'BP Alt.',
  'BP Flughafen': 'BP Flgh.',
  'BP Harburg': 'BP Har',
  'Kinder UKE': 'KiUKE',
  'Agaplesion KH': 'Agap. KH',
  'Albertinen KH': 'Alb. KH',
  'AK Altona': 'AK Alt.',
  'AK Wandsbek': 'AK W.',
  'AK Nord': 'AK N.',
  'AK Barmbek': 'AK B.',
  'AK Harburg': 'AK H.',
  'AK St. Georg': 'AK StG',
  'AK Westklinikum': 'AK West',
  'BG Klinikum': 'BG',
  'PK 16 Domwache': '16 Dom',
  Marienkrankenhaus: 'Mar. KH',
  'Schön Klinik Eilbek': 'Eilb. KH',
  'Israelitisches KH': 'Isr. KH',
  'IfR - Butenfeld': 'IfR',
};

function dateSortKey(date) {
  const p = date.split('.');
  if (p.length !== 3) return date;
  return p[2] + p[1].padStart(2, '0') + p[0].padStart(2, '0');
}

function labelStartHour(label) {
  const t = label.split('-')[0].trim();
  return /^\d+$/.test(t) ? Number(t) : 0;
}

/**
 * Kilometersatz (KmRate.kt), in Zehntelcent je km gerechnet, damit nichts durch Kommazahlen
 * ungenau wird: 300 = 0,30 €. Änderungen gelten ab einem Monat („yyyy-MM“), frühere Monate
 * rechnen weiter mit dem Satz, der damals galt.
 */
export const KmRate = {
  default: 300,
  /** Obergrenze gegen Tippfehler wie „35“ statt „0,35“. */
  max: 1000,

  /** Gespeichert wie auf Android: [{"from":"2027-07","rate":"0.35"}] */
  parse(json) {
    try {
      return (JSON.parse(json) || [])
        .map((c) => ({ from: String(c.from), rate: KmRate.parseInput(String(c.rate)) }))
        .filter((c) => /^\d{4}-\d{2}$/.test(c.from) && c.rate !== null)
        .sort((a, b) => a.from.localeCompare(b.from));
    } catch {
      return [];
    }
  },
  toJson: (changes) => JSON.stringify(changes.map((c) => ({ from: c.from, rate: KmRate.format(c.rate).replace(',', '.') }))),
  /** Neue Änderung eintragen; eine vorhandene für denselben Monat wird ersetzt. */
  with: (changes, change) => [...changes.filter((c) => c.from !== change.from), change]
    .sort((a, b) => a.from.localeCompare(b.from)),
  /** Satz, der im Monat („yyyy-MM“) gilt. */
  forMonth: (changes, month) => changes.filter((c) => c.from <= month).pop()?.rate ?? KmRate.default,

  /** Betrag in Euro, kaufmännisch gerundet: „73,20“ */
  amount(km, rate) {
    const cents = Math.floor((km * rate + 5) / 10);
    return `${Math.floor(cents / 100)},${pad2(cents % 100)}`;
  },
  /** Eingabe wie „0,35“ oder „0.35“; null, wenn ungültig oder zu hoch. */
  parseInput(value) {
    const m = /^(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(value.trim().replace(/\s*€$/, ''));
    if (!m) return null;
    const rate = Number(m[1]) * 1000 + Number((m[2] || '').padEnd(3, '0'));
    return rate > 0 && rate <= KmRate.max ? rate : null;
  },
  /** Eingabe „MM.JJJJ“ → „yyyy-MM“; null, wenn ungültig. */
  parseMonth(value) {
    const m = /^(\d{1,2})[./](20\d{2})$/.exec(value.trim());
    return m && Number(m[1]) >= 1 && Number(m[1]) <= 12 ? `${m[2]}-${m[1].padStart(2, '0')}` : null;
  },
  /** Vorschlag für „gültig ab“: der Folgemonat als „MM.JJJJ“. */
  nextMonth(d = new Date()) {
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    return `${pad2(next.getMonth() + 1)}.${next.getFullYear()}`;
  },
  /** 300 → „0,30“, 385 → „0,385“ */
  format(rate) {
    return (rate / 1000).toFixed(rate % 10 ? 3 : 2).replace('.', ',');
  },
};
