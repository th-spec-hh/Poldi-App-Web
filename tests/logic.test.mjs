// Logik-Tests (node --test). Entsprechen AbrechnungRowsTest.kt der Android-App.
// Der PDF-Probelauf braucht das leere Formular, das nicht im Repo liegt:
//   POLDI_BLANK_PDF=/pfad/leeres_formular.pdf node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { AbrechnungRows, KmRate, Fmt, normalizeShift, normalizeTask, applyReasons, autoEndTime, shiftDate } from '../js/logic.js';
import { makePdf, checkBlankForm, formValues } from '../js/pdfform.js';

function shift(date, label, start, kmStart, kmEnd, ...stops) {
  return normalizeShift({
    id: `${date}-${label}`, label, date, kmStart, kmEnd, isActive: false, startPoint: start,
    visited: stops.map((title) => ({ title, timestamp: '' })),
  });
}

const s1 = () => shift('10.10.2026', '7-13', 'Wohnung', '123456', '123500',
  'PK 21', 'PK 11', 'Wohnung', 'AK Altona', 'Wohnung');
const s2 = () => shift('11.10.2026', '13-18', 'Arbeit', '123500', '123611',
  'PK 11', 'PK 16', 'PK 23', 'UKE', 'PK 27', 'PK 31', 'BP Altona', 'PK 38', 'Wohnung', 'PK 24', 'Arbeit');

test('einfacher Dienst wird eine Zeile wie im Beispiel', () => {
  const rows = AbrechnungRows.build([s1()]);
  assert.equal(rows.length, 1);
  const r = rows[0];
  assert.equal(r.date, '10.10.2026');
  assert.ok(r.abWohnung && !r.abUke);
  assert.ok(r.bisWohnung && !r.bisUke);
  assert.equal(r.fahrtziel, '21, 11, Whg, AK Alt.');
  assert.equal(r.kunde, 'Poldi');
  assert.equal(r.kmStart, 123456);
  assert.equal(r.kmEnd, 123500);
});

test('langer Dienst läuft in der nächsten Zeile weiter', () => {
  const rows = AbrechnungRows.build([s2()]);
  assert.equal(rows.length, 2);
  const [a, b] = rows;
  assert.equal(a.date, '11.10.2026');
  assert.ok(a.abUke && !a.bisUke && !a.bisWohnung);
  assert.ok(a.fahrtziel.startsWith('11, 16, 23, UKE, 27'), a.fahrtziel);
  assert.ok(a.fahrtziel.endsWith(','), a.fahrtziel);
  assert.equal(`${a.fahrtziel} ${b.fahrtziel}`, '11, 16, 23, UKE, 27, 31, BP Alt., 38, Whg, 24');
  assert.equal(a.kunde, 'Poldi');
  assert.equal(b.date, null);
  assert.ok(!b.abUke && !b.abWohnung && b.bisUke);
  assert.ok(b.fahrtziel.endsWith('38, Whg, 24'), b.fahrtziel);
  assert.equal(b.kunde, '');
  assert.equal(a.kmStart, 123500);
  assert.equal(a.kmEnd, b.kmStart);
  assert.equal(b.kmEnd, 123611);
  assert.ok(a.kmEnd > 123500 && a.kmEnd < 123611, 'km anteilig');
});

test('Dienste werden nach Datum und Uhrzeit sortiert', () => {
  const late = shift('02.10.2026', '18-0', 'Arbeit', '200', '300', 'PK 11', 'Arbeit');
  const early = shift('02.10.2026', '4-7', 'Arbeit', '100', '200', 'PK 14', 'Arbeit');
  const first = shift('01.10.2026', '13-18', 'Arbeit', '50', '100', 'PK 15', 'Arbeit');
  assert.deepEqual(AbrechnungRows.build([late, early, first]).map((r) => r.fahrtziel), ['15', '14', '11']);
});

test('fehlende Angaben werden gemeldet', () => {
  const s = shift('03.10.2026', '7-13', null, '100', null, 'PK 11');
  const problems = AbrechnungRows.problems(s);
  assert.ok(problems.includes('Startpunkt fehlt'));
  assert.ok(problems.includes('Endpunkt fehlt'));
  assert.ok(problems.includes('End-km fehlt'));
  assert.equal(AbrechnungRows.problemSummary(s), 'Fehlt: Startpunkt, Endpunkt, End-km');
  const ok = shift('03.10.2026', '7-13', 'Arbeit', '100', '150', 'PK 11', 'Wohnung');
  assert.deepEqual(AbrechnungRows.problems(ok), []);
  const reversed = shift('03.10.2026', '7-13', 'Arbeit', '150', '100', 'PK 11', 'Wohnung');
  assert.equal(AbrechnungRows.problemSummary(reversed), 'End-km kleiner als Start-km');
});

test('Kürzel', () => {
  assert.equal(AbrechnungRows.abbreviate('PK 21'), '21');
  assert.equal(AbrechnungRows.abbreviate('WSPK 2'), 'WSPK 2');
  assert.equal(AbrechnungRows.abbreviate('AK Wandsbek'), 'AK W.');
  assert.equal(AbrechnungRows.abbreviate('BP Harburg'), 'BP Har');
  assert.equal(AbrechnungRows.abbreviate('AK St. Georg'), 'AK StG');
  assert.equal(AbrechnungRows.abbreviate('AK Westklinikum'), 'AK West');
  assert.equal(AbrechnungRows.abbreviate('BG Klinikum'), 'BG');
  assert.equal(AbrechnungRows.abbreviate('PK 16 Domwache'), '16 Dom');
  assert.equal(AbrechnungRows.abbreviate('Kinder UKE'), 'KiUKE');
  assert.equal(AbrechnungRows.abbreviate('Schön Klinik Eilbek'), 'Eilb. KH');
  assert.equal(AbrechnungRows.abbreviate('Freitext'), 'Freitext');
});

test('Formatierung', () => {
  assert.equal(Fmt.recorded('14:05, 13.12.2026'), 'Erfasst 14:05 Uhr, 13.12.2026');
  assert.equal(Fmt.recorded('14:05'), 'Erfasst 14:05 Uhr');
  assert.equal(Fmt.km(123456), '123 456');
  assert.equal(Fmt.km('1500'), '1 500');
  assert.equal(Fmt.km(999), '999');
  assert.equal(Fmt.monthTitleSlash('10/2026'), 'Oktober 2026');
  assert.equal(Fmt.monthTitleDash('2026-03'), 'März 2026');
  assert.equal(Fmt.dashMonthKey('05.10.2026'), '2026-10');
  assert.equal(Fmt.timestamp(new Date(2026, 9, 3, 7, 5)), '07:05, 03.10.2026');
  assert.equal(Fmt.euro(33.3), '33,30');
});

test('Altdaten von Android lesen', () => {
  const json = '[{"id":"a","label":"7-13","date":"11.10.2026","kmStart":"100","visited":[{"title":"PK 11","timestamp":"08:00, 11.10.2026"}]}]';
  const shifts = JSON.parse(json).map(normalizeShift);
  assert.equal(shifts.length, 1);
  assert.ok(shifts[0].isActive, 'ohne isActive und ohne kmEnd gilt der Dienst als offen');
  assert.equal(shifts[0].visited[0].assignedBy, null);
});

test('automatisches Dienstende 3 h nach Schichtende', () => {
  const now = new Date(2026, 9, 13, 8, 0);
  assert.equal(new Date(autoEndTime('7-13', now)).getHours(), 16);
  const night = new Date(autoEndTime('18-0', new Date(2026, 9, 13, 18, 30)));
  assert.equal(night.getDate(), 14);
  assert.equal(night.getHours(), 3);
  assert.equal(shiftDate('0-4', new Date(2026, 9, 13, 23, 10)), '14.10.2026');
  assert.equal(shiftDate('7-13', new Date(2026, 9, 13, 23, 10)), '13.10.2026');
});

const blank = process.env.POLDI_BLANK_PDF;
test('PDF-Probelauf', { skip: !blank || !existsSync(blank) ? 'POLDI_BLANK_PDF nicht gesetzt' : false }, async () => {
  const require = createRequire(import.meta.url);
  const PDFLib = require('pdf-lib');
  const deps = { PDFLib };
  const bytes = readFileSync(blank);
  assert.equal(await checkBlankForm(bytes, deps), true);
  const rows = AbrechnungRows.build([s1(), s2()]);
  const out = await makePdf(bytes, rows, {
    name: 'Test Fahrer', personalnummer: '123456', kennzeichen: 'HH-AB 123', kostenstelle: '12345678',
  }, 350, deps);
  const form = (await PDFLib.PDFDocument.load(out)).getForm();
  assert.equal(form.getTextField('Gesamterstattung').getText(), '54.25');
  assert.equal(form.getTextField('Kilometersatz').getText(), '0.35');
  assert.ok(form.getCheckBox('abWohnung_01').isChecked());
  // Ein ausgefülltes Formular taugt nicht als Vorlage, eine fremde PDF auch nicht.
  await assert.rejects(checkBlankForm(out, deps), /schon ausgefüllt/);
  await assert.rejects(checkBlankForm(await (await PDFLib.PDFDocument.create()).save(), deps), /nicht das neue/);
  await assert.rejects(checkBlankForm(new Uint8Array([1, 2, 3]), deps), /nicht das neue/);
  if (process.env.POLDI_OUT_PDF) writeFileSync(process.env.POLDI_OUT_PDF, out);
});

test('Fahrtenbuch-Details: Eintrags- und Erledigt-Zeit', () => {
  const times = (timestamp, addedAt) => Fmt.orderTimes({ timestamp, addedAt })?.replaceAll('\u00a0', ' ') ?? null;
  assert.equal(times('08:05, 20.10.2026', '07:20, 20.10.2026'), 'Eingetragen 07:20 · Erledigt 08:05 · 45 min');
  assert.equal(times('10:47, 20.10.2026', '09:42, 20.10.2026'), 'Eingetragen 09:42 · Erledigt 10:47 · 1 h 05 min');
  assert.equal(times('00:15, 21.10.2026', '23:40, 20.10.2026'), 'Eingetragen 20.10. 23:40 · Erledigt 21.10. 00:15 · 35 min');
  assert.equal(times('09:00, 20.10.2026', '09:42, 20.10.2026'), 'Eingetragen 09:42 · Erledigt 09:00');
  assert.equal(times('10:47, 20.10.2026', null), 'Erledigt 10:47');
  assert.equal(times('', null), null);
  assert.equal(Fmt.dateWithWeekday('22.12.2026'), 'Dienstag, 22.12.2026');
  const s = normalizeShift({ visited: [{ title: 'PK 11', timestamp: '10:47, 20.10.2026', addedAt: '09:12, 20.10.2026' }] });
  assert.equal(s.visited[0].addedAt, '09:12, 20.10.2026');
});

test('Gründe werden beim Dienstende so übernommen, wie sie in der Liste stehen', () => {
  const visit = (title, timestamp, addedAt, extra = {}) => ({ title, timestamp, addedAt, assignedBy: null, ...extra });
  const s = normalizeShift({
    isActive: true,
    visited: [
      visit('PK 11', '10:00, 20.10.2026', '09:00, 20.10.2026', { hasBtm: true }),
      visit('PK 11', '10:00, 20.10.2026', '09:30, 20.10.2026'),
      visit('UKE', '11:00, 20.10.2026', '10:30, 20.10.2026', { assignedBy: 'PK 21' }),
    ],
  });
  const done = (o) => normalizeTask({ isDone: true, ...o });
  applyReasons(s, [
    // Gleicher Ort, gleiche Minute, andere Reihenfolge: über die Eintragszeit zugeordnet.
    done({ title: 'PK 11', completedAt: '10:00, 20.10.2026', addedAt: '09:30, 20.10.2026', hasVf: true }),
    done({ title: 'PK 11', completedAt: '10:00, 20.10.2026', addedAt: '09:00, 20.10.2026', hasAlk: true }),
    // Anderer Auftraggeber und offener Einsatz: kein Treffer.
    done({ title: 'UKE', completedAt: '11:00, 20.10.2026', assignedBy: 'PK 22', hasBtm: true }),
    normalizeTask({ title: 'UKE', assignedBy: 'PK 21', hasBtm: true }),
  ]);
  const flags = s.visited.map((v) => [v.hasBtm, v.hasAlk, v.hasVf]);
  assert.deepEqual(flags, [[false, true, false], [false, false, true], [false, false, false]]);
});

test('Gründe überstehen Speichern und Laden, Altdaten haben keine', () => {
  const s = normalizeShift({ visited: [{ title: 'PK 11', timestamp: '', hasBtm: true }, { title: 'PK 14', timestamp: '' }] });
  const again = normalizeShift(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(again, s);
  assert.equal(again.visited[0].hasBtm, true);
  assert.equal(again.visited[1].hasBtm, false);
});

test('Gründe ändern die Abrechnung nicht', () => {
  const plain = s2();
  const flagged = s2();
  flagged.visited.forEach((v) => Object.assign(v, { hasBtm: true, hasAlk: true, hasVf: true }));
  assert.deepEqual(AbrechnungRows.build([flagged]), AbrechnungRows.build([plain]));
});

test('Kilometersatz gilt ab Stichmonat, frühere Monate bleiben', () => {
  const changes = KmRate.with(KmRate.with([], { from: '2028-01', rate: 385 }), { from: '2027-07', rate: 350 });
  const at = (m) => KmRate.format(KmRate.forMonth(changes, m));
  assert.deepEqual(['2027-06', '2027-07', '2027-12', '2028-01'].map(at), ['0,30', '0,35', '0,35', '0,385']);
  assert.equal(KmRate.forMonth(KmRate.parse('kaputt'), '2026-12'), 300);
  assert.equal(KmRate.forMonth(KmRate.parse(null), '2026-12'), 300);
  const replaced = KmRate.with(changes, { from: '2027-07', rate: 360 });
  assert.equal(replaced.length, 2);
  assert.deepEqual(KmRate.parse(KmRate.toJson(replaced)), replaced);
});

test('Kilometersatz: Eingaben, Vorschlag und Rundung', () => {
  assert.equal(KmRate.parseInput('0,35'), 350);
  assert.equal(KmRate.parseInput(' 0.4 '), 400);
  assert.equal(KmRate.parseInput('1,00'), 1000);
  for (const bad of ['', '35', '0', '0,00', '-0,3', '0,3555', 'abc', '1,01', ',', '1.2.3']) assert.equal(KmRate.parseInput(bad), null, bad);
  assert.equal(KmRate.parseMonth('7.2027'), '2027-07');
  for (const bad of ['13.2027', '00.2027', '2027', '07.27', '']) assert.equal(KmRate.parseMonth(bad), null, bad);
  assert.equal(KmRate.nextMonth(new Date(2026, 11, 31)), '01.2027');
  assert.equal(KmRate.nextMonth(new Date(2027, 0, 31)), '02.2027');
  assert.equal(KmRate.amount(244, 300), '73,20');
  assert.equal(KmRate.amount(1, 385), '0,39');
});

test('Formularwerte wie in der Android-App', () => {
  const rows = [
    { date: '10.10.2026', abWohnung: true, fahrtziel: '21,', kunde: 'Poldi', kmStart: 999990, kmEnd: 1000034 },
    { date: null, bisUke: true, fahrtziel: 'AK Alt.', kunde: '', kmStart: 1000034, kmEnd: 1004000 },
  ];
  const { texts, checks } = formValues(rows, { name: 'Test' }, 350);
  assert.deepEqual(checks, ['abWohnung_01', 'bisUKE_02']);
  assert.deepEqual(texts.KmBeginn_01, { raw: '999990', shown: '999.990' });
  assert.deepEqual(texts.Gesamterstattung, { raw: '1403.50', shown: '1.403,50 €' });
  assert.equal(texts.Datum_02, undefined);
  assert.throws(() => formValues(Array(27).fill(rows[0]), {}, 300), /26 Zeilen/);
});
