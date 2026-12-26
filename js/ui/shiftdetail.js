import { html, useEffect } from '../../vendor/preact-htm.js';
import { S, findShift, closeShiftDetail, openShiftMenu, createdDate, kmRates } from '../store.js';
import { Fmt, AbrechnungRows, KmRate, drivenKm } from '../logic.js';
import { TopBar } from './common.js';

/** Detailseite eines beendeten Dienstes, liegt über dem Fahrtenbuch (ShiftDetailActivity.kt). */
export function ShiftDetailPage() {
  const shift = S.shiftDetailID ? findShift(S.shiftDetailID) : null;
  useEffect(() => {
    if (!shift) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !S.dialogs.length) closeShiftDetail();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [!!shift]);
  if (!shift) return null;

  const driven = drivenKm(shift);
  // Der letzte Eintrag ist der Endpunkt, wenn er Arbeit/Wohnung ist; er zählt nicht als Auftrag.
  const endPoint = AbrechnungRows.endPoint(shift);
  const orders = endPoint === null ? shift.visited : shift.visited.slice(0, -1);

  return html`<div class="shift-page" role="dialog" aria-modal="true" aria-label=${`Dienst ${shift.label} vom ${shift.date}`}>
    <div class="screen">
      <${TopBar} title=${`Dienst ${shift.label}`} icon="back" label="Zurück" onAction=${closeShiftDetail}
        end=${{ icon: 'more', label: 'Optionen', onAction: () => openShiftMenu(shift.id) }} />
      <main class="content">
        <div class="shift-page-date">${Fmt.dateWithWeekday(shift.date)}</div>
        <div class="figures">
          <div class="card figure"><strong>${driven === null ? '–' : Fmt.km(driven)} km</strong><span>gefahren</span></div>
          <div class="card figure"><strong>${orders.length}</strong><span>${orders.length === 1 ? 'Auftrag' : 'Aufträge'}</span></div>
        </div>

        <div class="section mt24 mb10">Ablauf</div>
        <div class="card timeline">
          <${Point} name="Start" place=${shift.startPoint} km=${shift.kmStart} />
          ${orders.length
    ? orders.map((v) => html`<${Order} visit=${v} />`)
    : html`<div class="tl-row point">Keine Aufträge</div>`}
          <${Point} name="Ende" place=${endPoint} km=${shift.kmEnd} />
        </div>

        <div class="section mt24 mb10">Abrechnung</div>
        <${Billing} shift=${shift} driven=${driven} />
      </main>
    </div>
  </div>`;
}

/** Start- bzw. Endpunkt mit km-Stand; fehlende Angaben werden weggelassen. */
function Point({ name, place, km }) {
  const parts = [place, (km || '').trim() && `${Fmt.km(km)} km`].filter(Boolean);
  if (!parts.length) return null;
  return html`<div class="tl-row point">${name}: ${parts.join(' · ')}</div>`;
}

function Order({ visit }) {
  const times = Fmt.orderTimes(visit);
  const reasons = [
    visit.hasBtm && html`<span class="reason" style=${{ background: 'var(--btm)' }}>BtM</span>`,
    visit.hasAlk && html`<span class="reason" style=${{ background: 'var(--alk)' }}>Alk</span>`,
    visit.hasVf && html`<span class="reason" style=${{ background: 'var(--vf)', color: 'var(--on-vf)' }}>VF</span>`,
  ].filter(Boolean);
  return html`<div class="tl-row">
    <div class="tl-head"><strong>${visit.title}</strong>${reasons.length > 0 && html`<span class="reasons">${reasons}</span>`}</div>
    ${times && html`<div class="tl-sub">${times}</div>`}
    ${visit.assignedBy && html`<div class="tl-sub">Auftrag: ${visit.assignedBy}</div>`}
  </div>`;
}

function Billing({ shift, driven }) {
  const problems = AbrechnungRows.problemSummary(shift);
  const month = Fmt.dashMonthKey(shift.date);
  const created = month && createdDate(month);
  const rate = KmRate.forMonth(kmRates(), month || '');
  return html`<div class="card billing">
    <strong class=${problems ? 'missing' : 'complete'}>${problems || 'Vollständig'}</strong>
    ${driven !== null && html`<div>Erstattung: ${KmRate.amount(driven, rate)} € (${Fmt.km(driven)} km × ${KmRate.format(rate)} €)</div>`}
    <div class="muted">${created ? `Monats-PDF erstellt am ${created}` : 'Monats-PDF noch nicht erstellt'}</div>
  </div>`;
}
