import { html, useState, useEffect } from '../../vendor/preact-htm.js';
import {
  S, dismiss, present, findShift, updateShift, setKm, changeEndPoint, header, setString, showSnackbar, kmRates, hooks,
} from '../store.js';
import { Fmt, ShiftPoint, shiftOptions, AbrechnungRows, KmRate, parseKm } from '../logic.js';
import { TeamCode, isFullName } from '../handover.js';
import { CloseButton, TextField, FilterChip } from './common.js';
import { Icon } from './icons.js';

/** Wie setCancelable() auf Android: Tipp neben den Dialog schließt ihn. */
const cancelable = new Set(['confirm', 'kmEdit', 'startKmEdit', 'startPointEdit', 'endpointEdit', 'menu',
  'completeShift', 'personalData', 'kmRate', 'message',
  'handoverSelect', 'handoverDriver', 'teamCodeShow', 'teamCodeEnter']);

/** Zeigt den obersten Dialog über allen Screens (Android: MaterialAlertDialog). */
export function DialogHost() {
  const item = S.dialogs[S.dialogs.length - 1];
  useEffect(() => {
    if (!item) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && cancelable.has(item.type)) close(item);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [item && item.key]);
  if (!item) return null;
  return html`<div class="scrim" onClick=${(e) => { if (e.target === e.currentTarget && cancelable.has(item.type)) close(item); }}>
    <${DialogContent} key=${item.key} item=${item} close=${() => close(item)} />
  </div>`;
}

function close(item) {
  if (item.type === 'km' && item.onDismiss) item.onDismiss();
  dismiss(item);
  if (item.type === 'teamCodeShow') item.onClosed();
}

/** Rahmen eines Dialogs: Titel (26 px bold) mit optionalem ✕, Inhalt, Textbuttons. */
function DialogCard({ title, onClose, buttons = [], flush = false, children }) {
  return html`<div class="dialog" role="dialog" aria-modal="true" aria-label=${title}>
    <div class="dialog-head">
      <h2>${title}</h2>
      ${onClose && html`<${CloseButton} onClick=${onClose} />`}
    </div>
    <div class=${'dialog-body' + (flush ? ' flush' : '')}>${children}</div>
    ${buttons.length
    ? html`<div class="dialog-buttons">${buttons.map(([label, fn, disabled]) => html`<button class="pressable" disabled=${!!disabled} onClick=${fn}>${label}</button>`)}</div>`
    : html`<div class=${'dialog-end' + (flush ? ' flush' : '')}></div>`}
  </div>`;
}

function ListRow({ onClick, children, label, danger }) {
  return html`<button class=${'list-row pressable' + (danger ? ' danger' : '')} onClick=${onClick} aria-label=${label}><span>${children}</span></button>`;
}

// danger: Index des roten Eintrags (Löschen).
function OptionList({ options, onSelect, close, danger = -1 }) {
  return options.map((option, i) => html`<${ListRow} danger=${i === danger} onClick=${() => { close(); onSelect(i); }}>${option}<//>`);
}

function DialogContent({ item, close }) {
  switch (item.type) {
    case 'shiftSelection':
      return html`<${DialogCard} title="Wähle den Dienst" onClose=${close} flush>
        ${shiftOptions.map((o) => {
          const [from, to] = o.label.replace(' Uhr', '').split(' - ');
          return html`<${ListRow} label=${o.label} onClick=${() => { close(); item.onSelect(o.short); }}>
            <span class="shift-option"><b>${from}</b><span>–</span><b>${to}</b><span>Uhr</span></span>
          <//>`;
        })}
      <//>`;
    case 'point':
      return html`<${DialogCard} title=${item.title} onClose=${item.closable ? close : null} flush>
        <${OptionList} options=${ShiftPoint.all} close=${close} onSelect=${(i) => item.onSelect(ShiftPoint.all[i])} />
      <//>`;
    case 'menu':
      return html`<${DialogCard} title=${item.title} onClose=${close} flush>
        <${OptionList} options=${item.options} danger=${item.danger} close=${close} onSelect=${item.onSelect} />
      <//>`;
    case 'km':
      return html`<${KmDialog} item=${item} close=${close} />`;
    case 'confirm':
      return html`<${DialogCard} title=${item.title} buttons=${[['Abbrechen', close], [item.confirmLabel, () => { close(); item.onConfirm(); }]]}>
        <p>${item.message}</p>
      <//>`;
    case 'message':
      return html`<${DialogCard} title=${item.title} buttons=${[...(item.buttons || []).map(([l, fn]) => [l, () => { close(); fn(); }]), ['OK', close]]}>
        <p>${item.text}</p>
      <//>`;
    case 'kmEdit':
      return html`<${KmEditDialog} id=${item.shiftID} close=${close} onSaved=${item.onSaved} />`;
    case 'startKmEdit':
      return html`<${KmEditDialog} id=${item.shiftID} startOnly close=${close} onSaved=${item.onSaved} />`;
    case 'startPointEdit': {
      const current = findShift(item.shiftID)?.startPoint;
      return html`<${DialogCard} title=${current ? `Startpunkt (bisher: ${current})` : 'Startpunkt nachtragen'} onClose=${close} flush>
        <${OptionList} options=${ShiftPoint.all} close=${close} onSelect=${(i) => {
          updateShift(item.shiftID, (s) => { s.startPoint = ShiftPoint.all[i]; });
          item.onSaved();
        }} />
      <//>`;
    }
    case 'endpointEdit':
      return html`<${EndpointDialog} id=${item.shiftID} close=${close} onSaved=${item.onSaved} />`;
    case 'completeShift':
      return html`<${CompleteShiftDialog} id=${item.shiftID} close=${close} onChanged=${item.onChanged} />`;
    case 'personalData':
      return html`<${PersonalDataDialog} item=${item} close=${close} />`;
    case 'kmRate':
      return html`<${KmRateDialog} close=${close} onConfirm=${item.onConfirm} />`;
    case 'handoverSelect':
      return html`<${HandoverSelectDialog} item=${item} close=${close} />`;
    case 'handoverDriver':
      return html`<${HandoverDriverDialog} item=${item} close=${close} />`;
    case 'handoverOffers':
      return html`<${DialogCard} title=${item.title} buttons=${[
        ['Später', () => { close(); item.onLater(); }], ['Übernehmen', () => { close(); item.onTake(); }]]}>
        <div class="stack">${item.tasks.map((t) => html`<p><${OrderText} task=${t} /></p>`)}</div>
      <//>`;
    case 'teamCodeShow':
      return html`<${DialogCard} title="Team-Code" onClose=${close} buttons=${[
        ['Teilen', () => shareCode(item.code)]]}>
        <div class="stack">
          <div class="team-code">${item.code}</div>
          <p>Diesen Code geben alle Fahrer einmal in ihrer App ein. Nur so lassen sich Aufträge übergeben und übernehmen.</p>
        </div>
      <//>`;
    case 'teamCodeEnter':
      return html`<${TeamCodeDialog} item=${item} close=${close} />`;
    default:
      return null;
  }
}

// ---------- Kilometerstand ----------

function KmDialog({ item, close }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState(null);
  const confirm = () => {
    const v = value.trim();
    if (!v) {
      setError('Bitte Kilometerstand eingeben');
      return;
    }
    close();
    item.onConfirm(v);
  };
  const buttons = [];
  if (item.onSkip) buttons.push(['Nachtragen', () => { close(); item.onSkip(); }]);
  buttons.push(['Bestätigen', confirm]);
  return html`<${DialogCard} title=${item.title} onClose=${item.closable === false ? null : close} buttons=${buttons}>
    <div class="stack">
      ${item.message && html`<p>${item.message}</p>`}
      <${TextField} label="Kilometerstand" value=${value} placeholder="z. B. 123456" error=${error} autoFocus
        onInput=${(v) => { setValue(v); setError(null); }} onEnter=${confirm} />
    </div>
  <//>`;
}

// startOnly: laufender Dienst, nur Start-km (End-km würde den Dienst beenden).
function KmEditDialog({ id, close, onSaved, startOnly = false }) {
  const shift = findShift(id);
  const [start, setStart] = useState(shift?.kmStart || '');
  const [end, setEnd] = useState(shift?.kmEnd || '');
  const save = () => {
    if (startOnly) updateShift(id, (s) => { s.kmStart = start.trim() || null; });
    else setKm(id, start.trim(), end.trim());
    close();
    onSaved();
  };
  return html`<${DialogCard} title=${startOnly ? 'Start-km nachtragen' : 'Kilometerstand nachtragen'} onClose=${close} buttons=${[['Abbrechen', close], ['Speichern', save]]}>
    <div class="stack">
      <${TextField} label="Kilometerstand Anfang" value=${start} placeholder="z. B. 123456" onInput=${setStart}
        onEnter=${startOnly ? save : undefined} />
      ${!startOnly && html`<${TextField} label="Kilometerstand Ende" value=${end} placeholder="z. B. 123999" onInput=${setEnd} onEnter=${save} />`}
    </div>
  <//>`;
}

// ---------- Endpunkt nachtragen ----------

function EndpointDialog({ id, close, onSaved }) {
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const save = () => {
    const value = text.trim();
    if (!value) {
      setError('Bitte einen Text eingeben');
      return;
    }
    changeEndPoint(id, value);
    close();
    onSaved();
  };
  return html`<${DialogCard} title="Endpunkt nachtragen" onClose=${close} buttons=${[['Abbrechen', close], ['Speichern', save]]}>
    <div class="stack">
      <div class="chips">
        ${ShiftPoint.all.map((option) => html`<${FilterChip} title=${option} selected=${text.trim() === option}
          onClick=${() => { setText(text.trim() === option ? '' : option); setError(null); }} />`)}
      </div>
      <${TextField} label="Endpunkt" value=${text} placeholder="z. B. Wohnung" numeric=${false} maxLength=${null}
        error=${error} capitalize="sentences" onInput=${(v) => { setText(v); setError(null); }} onEnter=${save} />
    </div>
  <//>`;
}

// ---------- Abrechnung: Dienst vervollständigen ----------

function CompleteShiftDialog({ id, close, onChanged }) {
  const shift = findShift(id);
  if (!shift) return null;
  const start = shift.startPoint && ShiftPoint.all.includes(shift.startPoint) ? shift.startPoint : null;
  const end = AbrechnungRows.endPoint(shift);
  const kmStart = parseKm(shift.kmStart);
  const kmEnd = parseKm(shift.kmEnd);
  const kmOk = kmStart !== null && kmEnd !== null && kmEnd >= kmStart;
  let kmText;
  if (kmOk) kmText = `Kilometer: ${Fmt.km(kmStart)} – ${Fmt.km(kmEnd)}`;
  else if (kmStart !== null && kmEnd !== null) kmText = 'Kilometerstand prüfen (Ende kleiner als Anfang)';
  else if (kmStart === null && kmEnd === null) kmText = 'Kilometerstände nachtragen';
  else if (kmStart === null) kmText = 'Start-km nachtragen';
  else kmText = 'End-km nachtragen';

  const afterEdit = () => {
    onChanged && onChanged();
    const s = findShift(id);
    if (s && AbrechnungRows.problems(s).length === 0) {
      close();
      showSnackbar(`Dienst vom ${s.date} vollständig`);
    }
  };
  const row = (done, text, action) => html`<button class=${'status-row pressable' + (done ? ' ok' : '')} onClick=${action}
      aria-description=${done ? 'Erledigt. Zum Ändern tippen.' : 'Fehlt. Zum Nachtragen tippen.'}>
    <span>${text}</span><${Icon} name=${done ? 'check' : 'chevronRight'} size=${22} stroke=${2.8} />
  </button>`;
  return html`<${DialogCard} title=${`Dienst ${shift.label} vom ${shift.date}`} onClose=${close}>
    <div class="stack" style=${{ gap: '10px' }}>
      ${row(start !== null, start ? `Startpunkt: ${start}` : 'Startpunkt nachtragen',
    () => present({ type: 'startPointEdit', shiftID: id, onSaved: afterEdit }))}
      ${row(end !== null, end ? `Endpunkt: ${end}` : 'Endpunkt nachtragen',
      () => present({ type: 'endpointEdit', shiftID: id, onSaved: afterEdit }))}
      ${row(kmOk, kmText, () => present({ type: 'kmEdit', shiftID: id, onSaved: afterEdit }))}
    </div>
  <//>`;
}

// ---------- Persönliche Daten ----------

/** item: title, hint, cancelLabel und fullNameRequired nur beim Einrichten der Dienstübergabe. */
function PersonalDataDialog({ item, close }) {
  const h = header();
  const [name, setName] = useState(h.name);
  const [pnr, setPnr] = useState(h.personalnummer);
  const [kfz, setKfz] = useState(h.kennzeichen);
  const [kst, setKst] = useState(h.kostenstelle);
  const [pnrError, setPnrError] = useState(null);
  const [nameError, setNameError] = useState(null);
  const save = () => {
    const pnrValue = pnr.trim();
    // Das Formular löscht Personalnummern unter 10000 beim Bearbeiten in Adobe.
    const pnrOk = !pnrValue || Number(pnrValue) > 9999;
    const nameOk = !item.fullNameRequired || isFullName(name);
    setPnrError(pnrOk ? null : 'Mindestens 5 Ziffern');
    setNameError(nameOk ? null : 'Bitte Vor- und Nachname eingeben');
    if (!pnrOk || !nameOk) return;
    setString('pdf_name', name.trim());
    setString('pdf_personalnummer', pnrValue);
    setString('pdf_kennzeichen', kfz.trim());
    setString('pdf_kostenstelle', kst.trim());
    close();
    hooks.onPersonalDataSaved?.();
    item.onSaved?.();
  };
  return html`<${DialogCard} title=${item.title || 'Persönliche Daten'} onClose=${close} buttons=${[[item.cancelLabel || 'Abbrechen', close], ['Speichern', save]]}>
    <div class="stack">
      ${item.hint && html`<p>${item.hint}</p>`}
      <${TextField} label=${item.fullNameRequired ? 'Vor- und Nachname' : 'Name des Fahrers'} value=${name} numeric=${false} maxLength=${null}
        capitalize="words" error=${nameError} onInput=${(v) => { setName(v); setNameError(null); }} />
      <${TextField} label="Personalnummer" value=${pnr} maxLength=${null} error=${pnrError}
        onInput=${(v) => { setPnr(v); setPnrError(null); }} />
      <${TextField} label="Kfz-Kennzeichen" value=${kfz} numeric=${false} maxLength=${null} capitalize="characters" onInput=${setKfz} />
      <${TextField} label="Kostenstelle" value=${kst} maxLength=${null} onInput=${setKst} onEnter=${save} />
    </div>
  <//>`;
}

// ---------- Kilometersatz ----------

function KmRateDialog({ close, onConfirm }) {
  const [rate, setRate] = useState('');
  const [from, setFrom] = useState(() => KmRate.nextMonth());
  const [errors, setErrors] = useState({});
  const confirm = () => {
    const newRate = KmRate.parseInput(rate);
    const month = KmRate.parseMonth(from);
    const found = {};
    if (newRate === null) found.rate = `Betrag bis ${KmRate.format(KmRate.max)} €, z. B. 0,35`;
    if (month === null) found.from = 'Monat und Jahr, z. B. 07.2027';
    if (newRate !== null && month !== null && newRate === KmRate.forMonth(kmRates(), month)) found.rate = 'Dieser Satz gilt dort bereits';
    setErrors(found);
    if (found.rate || found.from) return;
    close();
    onConfirm({ from: month, rate: newRate });
  };
  return html`<${DialogCard} title="Neuer Kilometersatz" onClose=${close} buttons=${[['Abbrechen', close], ['Bestätigen', confirm]]}>
    <div class="stack">
      <${TextField} label="Neuer Satz in € je km" value=${rate} placeholder="z. B. 0,35" numeric=${false} decimal maxLength=${7}
        error=${errors.rate} autoFocus onInput=${(v) => { setRate(v); setErrors({}); }} />
      <${TextField} label="Gültig ab (MM.JJJJ)" value=${from} numeric=${false} maxLength=${7}
        error=${errors.from} onInput=${(v) => { setFrom(v); setErrors({}); }} onEnter=${confirm} />
    </div>
  <//>`;
}

// ---------- Dienstübergabe ----------

/** „PK 15 · BtM“, darunter der Auftraggeber. */
function OrderText({ task }) {
  const reasons = [task.hasBtm && 'BtM', task.hasAlk && 'Alk', task.hasVf && 'VF'].filter(Boolean);
  return html`<span class="order-text">${[task.title, ...reasons].join(' · ')}
    ${task.assignedBy && html`<small>Auftrag ${task.assignedBy}</small>`}</span>`;
}

function ChoiceRow({ role, checked, onClick, children }) {
  return html`<button class="list-row pressable" role=${role} aria-checked=${checked} onClick=${onClick}>
    <span class="choice"><span class="grow">${children}</span><i class=${`choice-mark ${role}`}>${checked && html`<${Icon} name="check" size=${20} stroke=${3.2} />`}</i></span>
  </button>`;
}

function HandoverSelectDialog({ item, close }) {
  const [selected, setSelected] = useState(() => (item.tasks.length === 1 ? [item.tasks[0]] : []));
  const toggle = (task) => setSelected(selected.includes(task) ? selected.filter((t) => t !== task) : [...selected, task]);
  const next = () => {
    close();
    item.onSelect(item.tasks.filter((t) => selected.includes(t)));
  };
  return html`<${DialogCard} title="Aufträge übergeben" onClose=${close} flush buttons=${[['Abbrechen', close], ['Weiter', next, !selected.length]]}>
    ${item.tasks.map((task) => html`<${ChoiceRow} role="checkbox" checked=${selected.includes(task)} onClick=${() => toggle(task)}><${OrderText} task=${task} /><//>`)}
  <//>`;
}

function HandoverDriverDialog({ item, close }) {
  const [driver, setDriver] = useState(null);
  const confirm = () => {
    close();
    item.onSelect(driver);
  };
  // Der Name steht vor dem Absenden noch einmal auf dem Knopf.
  return html`<${DialogCard} title=${item.title} onClose=${close} flush
      buttons=${[[driver ? `An ${driver.name} übergeben` : 'Fahrer wählen', confirm, !driver]]}>
    ${item.drivers.map((d) => html`<${ChoiceRow} role="radio" checked=${driver === d} onClick=${() => setDriver(d)}>${d.name}<//>`)}
  <//>`;
}

function TeamCodeDialog({ item, close }) {
  const [text, setText] = useState(item.initial);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const ask = async (work, rejected, done) => {
    setBusy(true);
    setError(null);
    try {
      if (await work()) {
        close();
        done();
        return;
      }
      setError(rejected);
    } catch {
      setError('Keine Verbindung. Zum Einrichten brauchst du einmal Internet.');
    }
    setBusy(false);
  };
  const save = () => {
    if (busy) return;
    const code = TeamCode.parse(text);
    if (code) ask(() => item.save(code), 'Dieser Code gehört nicht zu eurem Team.', item.onSaved);
    else setError('Der Code stimmt nicht. Bitte noch einmal prüfen.');
  };
  const create = () => ask(item.create,
    'Euer Team hat schon einen Code. Frag eine:n Kolleg:in danach, er steht im Menü unter „Team-Code“.', item.onCreated);
  return html`<${DialogCard} title="Team-Code" onClose=${close} buttons=${[['Code erstellen', create, busy], [busy ? 'Wird geprüft …' : 'Speichern', save, busy]]}>
    <div class="stack">
      <p>Euer Team hat genau einen Code. Gib ihn hier einmal ein, danach lässt er sich nicht mehr ändern. „Code erstellen“ geht nur beim allerersten Mal.</p>
      <${TextField} label="Team-Code" value=${text} placeholder="ABCD-EFGH-JKMN" numeric=${false} maxLength=${20} capitalize="characters"
        error=${error} onInput=${(v) => { setText(v); setError(null); }} onEnter=${save} />
    </div>
  <//>`;
}

/** Muss direkt aus dem Tipp heraus laufen, sonst blockiert Safari das Teilen. */
async function shareCode(code) {
  const text = `Team-Code für die Poldi-App: ${code}`;
  try {
    if (navigator.share) {
      await navigator.share({ text });
    } else {
      await navigator.clipboard.writeText(text);
      showSnackbar('Team-Code kopiert');
    }
  } catch { /* abgebrochen */ }
}
