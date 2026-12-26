// Ablauf der Dienstübergabe auf dem Hauptscreen (Android: HandoverController.kt). Übergeben wird
// nur, wenn der Fahrer es selbst antippt; die App fragt nie von sich aus danach.
import {
  S, activeShift, addTasks, removeTasks, getString, setString, present, dismissType, showSnackbar, notify, hooks,
} from './store.js';
import { HandoverSync, TeamCode, UnknownTeamError, isFullName } from './handover.js';

const sync = new HandoverSync({
  get: (key) => getString(key) || null,
  set: setString,
  driverName: () => getString('pdf_name'),
});

let offers = [];
/** Mit „Später“ weggelegt: nicht noch einmal von selbst fragen, die Zeile in der Liste bleibt. */
const postponed = new Set();

export const waitingOrders = () => (activeShift() ? sync.outgoing() : []);
export const offerCount = () => offers.length;

/** „1 Auftrag“, „2 Aufträge“ */
export const orderCount = (count) => (count === 1 ? '1 Auftrag' : `${count} Aufträge`);

// ---------- Übergeben ----------

export function handOverTapped() {
  if (!sync.isReady) {
    showSetup(handOverTapped);
    return;
  }
  const tasks = S.tasks.filter((t) => !t.isDone);
  if (tasks.length) present({ type: 'handoverSelect', tasks, onSelect: chooseDriver });
}

async function chooseDriver(selected) {
  let failed = false;
  if (!sync.drivers().length) {
    try {
      apply(await sync.sync(), false);
    } catch {
      failed = true;
    }
  }
  const drivers = sync.drivers();
  if (drivers.length) {
    present({ type: 'handoverDriver', title: `${orderCount(selected.length)} an wen?`, drivers, onSelect: (to) => handOver(selected, to) });
  } else if (failed) {
    showSnackbar('Keine Verbindung. Die Fahrerliste konnte nicht geladen werden.');
  } else {
    present({
      type: 'message', title: 'Noch keine anderen Fahrer',
      text: 'Auswählen kannst du jeden, der die App mit demselben Team-Code und seinem Namen eingerichtet und einmal mit Internet geöffnet hat.',
    });
  }
}

async function handOver(selected, to) {
  // Während der Dialog offen war, kann sich die Liste geändert haben (z. B. Auto-Ende).
  const ids = new Set(selected.map((t) => t.id));
  const tasks = S.tasks.filter((t) => ids.has(t.id) && !t.isDone);
  if (!activeShift() || !tasks.length) return;
  sync.handOver(tasks, to);
  removeTasks(tasks.map((t) => t.id));
  try {
    await sync.flush();
    showSnackbar(`${orderCount(tasks.length)} an ${to.name} übergeben`);
  } catch {
    showSnackbar('Keine Verbindung. Wird gesendet, sobald die App mit Internet geöffnet ist.');
  }
}

export async function takeBack(item) {
  try {
    if (await sync.back(item.id)) {
      const task = sync.release(item.id);
      if (task && activeShift()) {
        addTasks([task]);
        showSnackbar(`${task.title} ist wieder in deiner Liste`);
      }
    } else {
      showSnackbar(`${item.task.title} wurde schon übernommen`);
    }
  } catch {
    showSnackbar('Keine Verbindung. Zum Zurückholen brauchst du Internet.');
  }
  notify();
}

// ---------- Übernehmen ----------

export function showOffers() {
  if (!offers.length || S.dialogs.some((d) => d.type === 'handoverOffers')) return;
  const shown = offers;
  present({
    type: 'handoverOffers', title: `${orderCount(shown.length)} vom Vordienst übernehmen?`, tasks: shown.map((o) => o.task),
    onTake: () => take(shown),
    onLater: () => shown.forEach((o) => postponed.add(o.id)),
  });
}

function take(accepted) {
  if (!activeShift()) return;
  sync.claim(accepted);
  offers = offers.filter((o) => !accepted.includes(o));
  notify();
  refresh({ onOffline: 'Keine Verbindung. Die Übernahme wird automatisch nachgeholt.' });
}

// ---------- Abgleich ----------

export async function refresh({ ask = false, onOffline = null } = {}) {
  if (!sync.canSync) return;
  let update;
  try {
    update = await sync.sync();
  } catch (error) {
    if (error instanceof UnknownTeamError) {
      if (ask) showSnackbar('Dieser Team-Code gilt nicht. Bitte im Menü unter „Team-Code“ prüfen.');
    } else if (onOffline) showSnackbar(onOffline);
    return;
  }
  apply(update, ask);
}

function apply(update, ask) {
  const messages = [];
  const claimed = sync.finishClaims(update.granted);
  if (claimed.length) messages.push(`${orderCount(claimed.length)} übernommen`);
  sync.finishClaims(update.lost).forEach((t) => messages.push(`${t.title} ist nicht mehr verfügbar`));
  const expired = update.expired.map((id) => sync.release(id)).filter(Boolean);
  const titles = (tasks) => tasks.map((t) => t.title).join(', ');

  if (activeShift()) {
    if (expired.length) messages.push(`Nicht übernommen, wieder in deiner Liste: ${titles(expired)}`);
    if (update.newlyTaken.length) messages.push(`Übernommen: ${titles(update.newlyTaken.map((i) => i.task))}`);
    if (claimed.length || expired.length) addTasks([...claimed, ...expired]);
    const claims = new Set(sync.claims().map((c) => c.id));
    offers = update.offers.filter((o) => !claims.has(o.id));
    if (messages.length) showSnackbar(messages.join('\n'));
    if (ask && offers.some((o) => !postponed.has(o.id))) showOffers();
  }
  notify();
}

/** Beim Öffnen und Zurückkehren in die App; ohne Dienst nur, damit die Fahrerliste aktuell bleibt. */
export const onOpened = () => refresh({ ask: true });

/** Regelmäßig im Vordergrund. */
export function poll() {
  if (activeShift() && document.visibilityState === 'visible') refresh();
}

hooks.onShiftStarted = () => refresh({ ask: true });
hooks.onPersonalDataSaved = () => refresh();
hooks.onShiftEnded = () => {
  sync.endShift();
  offers = [];
  dismissType('handoverOffers');
};

// ---------- Einrichten ----------

/** Einmalig: Wer „Später“ wählt, wird erst beim Übergeben wieder gefragt. */
export function askOnFirstStart() {
  if (sync.isReady || getString('handover_setup_asked')) return;
  setString('handover_setup_asked', '1');
  showSetup(() => {});
}

function showSetup(onDone) {
  if (isFullName(getString('pdf_name'))) {
    showTeamCode(onDone);
    return;
  }
  present({
    type: 'personalData', title: 'Deine Daten', cancelLabel: 'Später', fullNameRequired: true,
    hint: 'Einmalig für Abrechnung und Dienstübergabe. Mit deinem Namen erscheinst du in der Fahrerliste des Teams. Alle anderen Angaben bleiben auf diesem Gerät.',
    onSaved: () => (sync.code && !sync.isCodeRejected ? onDone() : enterTeamCode(onDone)),
  });
}

export function showTeamCode(onDone = () => {}) {
  const { code } = sync;
  if (code && !sync.isCodeRejected) {
    present({ type: 'teamCodeShow', code: TeamCode.format(code), onClosed: onDone });
  } else if (sync.hasDriverName) {
    enterTeamCode(onDone);
  } else {
    showSetup(onDone);
  }
}

/** Beides geht nur mit Internet: Der Briefkasten kennt genau einen Code je Team. */
function enterTeamCode(onDone) {
  present({
    type: 'teamCodeEnter',
    initial: sync.code ? TeamCode.format(sync.code) : '',
    save: (code) => sync.join(code),
    create: () => sync.createTeam(),
    onSaved: () => {
      onTeamCodeSaved();
      showSnackbar('Team-Code gespeichert');
      onDone();
    },
    onCreated: () => {
      onTeamCodeSaved();
      showTeamCode(onDone);
    },
  });
}

function onTeamCodeSaved() {
  offers = [];
  // Code erst im laufenden Dienst eingegeben: die Frage vom Dienststart nachholen.
  refresh({ ask: true });
}
