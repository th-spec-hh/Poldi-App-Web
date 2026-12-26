// Füllt das leere Fahrtenbuch-Formular (normale PDF mit Formularfeldern) aus – Port von
// AbrechnungForm.kt und AbrechnungPdf.kt der Android-App.
//
// Die sichtbare Darstellung jedes Felds wird selbst gezeichnet (Schrift aus dem Formular, Lage aus
// den Schlüsseln PldBase/PldPad), damit sie in jedem Programm gleich aussieht. Summen trägt die
// App fertig ein, weil viele Handy-Programme die Formeln des Formulars nicht ausführen.
//
// pdf-lib wird übergeben (Browser: window.PDFLib, Tests: Node-Paket).

import { AbrechnungRows, KmRate } from './logic.js';

const WRONG_FORM = 'Das ist nicht das neue leere Fahrtenbuch-Formular.';
const REQUIRED = ['Name', 'Datum_01', 'KmEnde_26', 'Gesamterstattung', 'Kilometersatz'];

/** „123456“ → „123.456“ */
const grouped = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
const text = (raw = '', shown = raw) => ({ raw: String(raw), shown: String(shown) });
const number = (n) => text(n, grouped(n));

/** Ordnet die Abrechnung den Formularfeldern zu: { texts: {Feld: {raw, shown}}, checks: [Feld] }. */
export function formValues(rows, header, rate) {
  if (rows.length > AbrechnungRows.maxRows) throw new Error(`Das Formular hat nur ${AbrechnungRows.maxRows} Zeilen`);
  const texts = {
    Name: text(header.name),
    Personalnummer: text(header.personalnummer),
    Kennzeichen: text(header.kennzeichen),
    Kostenstelle: text(header.kostenstelle),
  };
  const checks = [];
  rows.forEach((row, index) => {
    const nr = String(index + 1).padStart(2, '0');
    if (row.date) texts[`Datum_${nr}`] = text(row.date);
    if (row.abUke) checks.push(`abUKE_${nr}`);
    if (row.abWohnung) checks.push(`abWohnung_${nr}`);
    if (row.bisUke) checks.push(`bisUKE_${nr}`);
    if (row.bisWohnung) checks.push(`bisWohnung_${nr}`);
    texts[`Fahrtziel_${nr}`] = text(row.fahrtziel || '');
    texts[`Kunde_${nr}`] = text(row.kunde || '');
    texts[`KmBeginn_${nr}`] = number(row.kmStart);
    texts[`KmEnde_${nr}`] = number(row.kmEnd);
    texts[`Strecke_${nr}`] = number(row.kmEnd - row.kmStart);
  });
  const km = rows.reduce((sum, r) => sum + (r.kmEnd - r.kmStart), 0);
  const [whole, cents] = KmRate.amount(km, rate).split(',');
  texts.Gesamtkilometer = number(km);
  texts.Gesamterstattung = text(`${whole}.${cents}`, `${grouped(whole)},${cents} €`);
  texts.Kilometersatz = text(KmRate.format(rate).replace(',', '.'));
  return { texts, checks };
}

// Windows-1252, die Kodierung der Formularschriften.
const CP1252 = new Map();
new TextDecoder('windows-1252').decode(Uint8Array.from({ length: 224 }, (_, i) => i + 32))
  .split('').forEach((ch, i) => { if (ch >= ' ') CP1252.set(ch, i + 32); });
/** Zeichen, die die Schriften nicht kennen (z. B. Emojis), werden zu „?“. */
const encode = (s) => [...s.normalize('NFC')].map((ch) => CP1252.get(ch) ?? 63);

async function openForm(bytes, PDFLib) {
  const { PDFName, PDFDict, PDFArray, PDFString, PDFHexString } = PDFLib;
  let doc;
  try {
    doc = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false });
  } catch {
    throw new Error(WRONG_FORM);
  }
  const form = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  if (form && form.has(PDFName.of('XFA'))) {
    throw new Error('Das ist das alte Adobe-Formular. Bitte das neue leere Fahrtenbuch-Formular wählen.');
  }
  const list = form && form.lookupMaybe(PDFName.of('Fields'), PDFArray);
  if (!list) throw new Error(WRONG_FORM);
  const fields = new Map();
  for (let i = 0; i < list.size(); i++) {
    const field = list.lookup(i);
    const name = field instanceof PDFDict && field.lookup(PDFName.of('T'));
    if (name instanceof PDFString || name instanceof PDFHexString) fields.set(name.decodeText(), field);
  }
  if (REQUIRED.some((name) => !fields.has(name))) throw new Error(WRONG_FORM);
  const fonts = form.lookup(PDFName.of('DR'), PDFDict).lookup(PDFName.of('Font'), PDFDict);
  return { doc, fields, fonts };
}

/** Prüft, ob ein PDF das passende leere Formular ist (beim Auswählen in der App). */
export async function checkBlankForm(bytes, { PDFLib }) {
  const { fields } = await openForm(bytes, PDFLib);
  const { PDFName } = PDFLib;
  if (fields.get('Name').has(PDFName.of('V')) || fields.get('Datum_01').has(PDFName.of('V'))) {
    throw new Error('Dieses Formular ist schon ausgefüllt. Bitte das leere wählen.');
  }
  return true;
}

function setText(doc, field, fonts, value, PDFLib) {
  const { PDFName, PDFDict, PDFArray, PDFNumber, PDFHexString } = PDFLib;
  const num = (key, fallback = 0) => field.lookupMaybe(PDFName.of(key), PDFNumber)?.asNumber() ?? fallback;
  if (value.raw) field.set(PDFName.of('V'), PDFHexString.fromText(value.raw));
  else field.delete(PDFName.of('V'));

  const rect = field.lookup(PDFName.of('Rect'), PDFArray);
  const at = (i) => rect.lookup(i, PDFNumber).asNumber();
  const width = at(2) - at(0);
  const height = at(3) - at(1);
  // z. B. „/Verdana 8 Tf 0 g“
  const da = field.lookup(PDFName.of('DA')).decodeText().trim().split(/\s+/);
  const fontName = PDFName.of(da[0].slice(1));
  const font = fonts.lookup(fontName, PDFDict);
  const widths = font.lookup(PDFName.of('Widths'), PDFArray);
  const first = font.lookup(PDFName.of('FirstChar'), PDFNumber).asNumber();
  const codes = encode(value.shown);
  const unit = codes.reduce((sum, c) => sum + widths.lookup(c - first, PDFNumber).asNumber(), 0) / 1000;
  const pad = num('PldPad', 1.5);
  // Zu lange Texte (z. B. sehr lange Namen) verkleinern statt abschneiden.
  const size = unit ? Math.min(Number(da[1]), (width - 2 * pad) / unit) : Number(da[1]);
  const align = num('Q');
  const x = align === 2 ? width - pad - unit * size : align === 1 ? (width - unit * size) / 2 : pad;
  const n = (v) => v.toFixed(3);
  const hex = codes.map((c) => c.toString(16).padStart(2, '0')).join('');
  const content = codes.length
    ? `/Tx BMC q 0 0 ${n(width)} ${n(height)} re W n BT ${da.slice(3).join(' ')} ${da[0]} ${n(size)} Tf ${n(x)} ${n(height - num('PldBase'))} Td <${hex}> Tj ET Q EMC`
    : '/Tx BMC EMC';
  const stream = doc.context.flateStream(content, {
    Type: 'XObject', Subtype: 'Form', BBox: [0, 0, width, height],
    Resources: { Font: { [da[0].slice(1)]: fonts.get(fontName) } },
  });
  field.set(PDFName.of('AP'), doc.context.obj({ N: doc.context.register(stream) }));
}

/** Schreibt die Abrechnungszeilen in das leere Formular und gibt das neue PDF zurück. */
export async function makePdf(blankBytes, rows, header, rate, { PDFLib }) {
  const { PDFName } = PDFLib;
  const { doc, fields, fonts } = await openForm(blankBytes, PDFLib);
  const { texts, checks } = formValues(rows, header, rate);
  const get = (name) => {
    const field = fields.get(name);
    if (!field) throw new Error(`Formularfeld „${name}“ fehlt`);
    return field;
  };
  for (const [name, value] of Object.entries(texts)) setText(doc, get(name), fonts, value, PDFLib);
  for (const name of checks) {
    get(name).set(PDFName.of('V'), PDFName.of('Ja'));
    get(name).set(PDFName.of('AS'), PDFName.of('Ja'));
  }
  return doc.save({ useObjectStreams: false, updateFieldAppearances: false });
}
