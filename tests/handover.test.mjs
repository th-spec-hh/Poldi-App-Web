// Dienstübergabe (entspricht HandoverTest.kt der Android-App).
import test from 'node:test';
import assert from 'node:assert/strict';
import { TeamCode, HandoverKeys, HandoverSync, UnknownTeamError, HANDOVER_TTL_MS, normalizeDriverName, isFullName } from '../js/handover.js';

// Dieselben Vergleichswerte wie in HandoverTest.kt: Beide Apps müssen gleich rechnen.
const KEYS = '339ca6c8e7212ea8672f7cc8e3528e3841c71b45a23847d2d56bd169eba9798867e37e8ddc38de2db0a5e02356178e3d';
const MAX_ID = 'c34353dc95c9a47b91d44a8218a03195';

/** Briefkasten im Speicher, gleiches Verhalten wie der echte. */
function fakeBox() {
  const box = { team: null, items: [], drivers: new Map(), offline: false, loseAnswer: false };
  const answer = ({ op, box: number, me, user, name, items = [], ids = [] }) => {
    const find = (id) => box.items.find((i) => i.id === id);
    if (op === 'join') {
      box.team ??= number;
      return { ok: box.team === number };
    }
    if (box.team !== number) throw new UnknownTeamError();
    switch (op) {
      case 'put':
        items.filter((i) => !find(i.id)).forEach((i) => box.items.push({ ...i, sender: me, state: 'open' }));
        return { ok: true };
      case 'leave':
        box.drivers.delete(user);
        return { ok: true };
      case 'list':
        box.drivers.set(user, name);
        return {
          offers: box.items.filter((i) => i.state === 'open' && i.to === user && i.sender !== me).map(({ id, data }) => ({ id, data })),
          mine: box.items.filter((i) => i.sender === me).map(({ id, state }) => ({ id, state })),
          drivers: [...box.drivers].map(([id, n]) => ({ id, name: n })),
        };
      case 'take':
        return { ids: ids.filter((id) => {
          const i = find(id);
          if (!i || i.to !== user || i.sender === me) return false;
          if (i.state === 'open') Object.assign(i, { state: 'taken', taker: me, data: null });
          return i.state === 'taken' && i.taker === me;
        }) };
      default:
        return { ids: ids.filter((id) => {
          const i = find(id);
          if (!i) box.items.push({ id, sender: me, state: 'back' });
          else if (i.state === 'open') i.state = 'back';
          return !i || i.state === 'back';
        }) };
    }
  };
  box.send = async (body) => {
    if (box.offline) throw new Error('offline');
    const result = answer(JSON.parse(JSON.stringify(body)));
    if (box.loseAnswer) throw new Error('Antwort verloren');
    return result;
  };
  return box;
}

const pk15 = { title: 'PK 15', addedAt: '19:33, 26.12.2026', assignedBy: null, hasBtm: true, hasAlk: false, hasVf: false };
const uke = { title: 'UKE', addedAt: '20:05, 26.12.2026', assignedBy: 'PK 21', hasBtm: false, hasAlk: true, hasVf: true };

async function setup() {
  const code = TeamCode.create();
  const box = fakeBox();
  const clock = { now: 1_000_000 };
  const newDevice = (name, store = new Map()) => {
    return new HandoverSync({
      get: (k) => store.get(k) ?? null,
      set: (k, v) => (v === null ? store.delete(k) : store.set(k, v)),
      driverName: typeof name === 'function' ? name : () => name,
      send: box.send,
      now: () => clock.now,
    });
  };
  const device = async (name) => {
    const sync = newDevice(name);
    assert.ok(await sync.join(code));
    return sync;
  };
  const max = { id: await (await HandoverKeys.derive(code)).driverId('Max Mustermann'), name: 'Max Mustermann' };
  return { code, box, clock, device, newDevice, max };
}

test('Team-Code erkennt Tippfehler und Zeichendreher', () => {
  const code = TeamCode.create();
  assert.equal(TeamCode.parse(` ${TeamCode.format(code).toLowerCase()} `), code);
  for (let i = 0; i < code.length; i++) {
    for (const c of '23456789ABCDEFGHJKMNPQRSTUVWXYZ') {
      if (c !== code[i]) assert.equal(TeamCode.parse(code.slice(0, i) + c + code.slice(i + 1)), null);
    }
    if (i && code[i] !== code[i - 1]) {
      assert.equal(TeamCode.parse(code.slice(0, i - 1) + code[i] + code[i - 1] + code.slice(i + 1)), null);
    }
  }
  assert.equal(TeamCode.parse(''), null);
});

test('Schlüssel und Fahrer-Kennung wie auf Android', async () => {
  const keys = await HandoverKeys.derive('222222222222');
  assert.equal(keys.text, KEYS);
  assert.equal(await keys.driverId('Max Mustermann'), MAX_ID);
  assert.equal(await keys.driverId('MUSTERMANN, max'), MAX_ID);
  for (const name of ['MUSTERMÄNN,  Max', 'max mustermaenn', 'Max Musterma\u0308nn ']) {
    assert.equal(normalizeDriverName(name), 'max mustermaenn');
  }
  assert.equal(normalizeDriverName('José Muller'), 'jose muller');
  assert.ok(!isFullName(' Max '));
});

test('Verschlüsselung nur mit richtigem Schlüssel und richtiger Id', async () => {
  const keys = await HandoverKeys.derive(TeamCode.create());
  const data = await keys.encrypt('a', 'Größe');
  assert.equal(await new HandoverKeys(keys.text).decrypt('a', data), 'Größe');
  await assert.rejects(keys.decrypt('b', data));
  await assert.rejects(new HandoverKeys(KEYS).decrypt('a', data));
});

test('Übergabe: nur der Empfänger bekommt die Aufträge', async () => {
  const { box, device, max } = await setup();
  const [a, b, c] = [await device('Tobias Test'), await device('Max Mustermann'), await device('Theresa Beispiel')];
  a.handOver([pk15, uke], max);
  await a.sync();
  assert.ok(box.items.every((i) => !i.data.includes('PK')));
  assert.deepEqual((await c.sync()).offers, []);
  const { offers } = await b.sync();
  assert.deepEqual(offers.map((o) => o.task), [pk15, uke]);
  b.claim(offers);
  const update = await b.sync();
  assert.deepEqual(b.finishClaims(update.granted), [pk15, uke]);
  assert.deepEqual(b.finishClaims(update.granted), []);
  assert.equal((await a.sync()).newlyTaken.length, 2);
  assert.equal((await a.sync()).newlyTaken.length, 0);
  assert.equal(await a.back(a.outgoing()[0].id), false);
  a.endShift();
  assert.deepEqual(a.outgoing(), []);
});

test('Verlorene Antworten: nichts doppelt, nichts verloren', async () => {
  const { box, device, max } = await setup();
  const [a, b] = [await device('Tobias Test'), await device('Max Mustermann')];
  a.handOver([pk15], max);
  box.offline = true;
  await assert.rejects(a.flush());
  assert.equal(a.outgoing()[0].state, 'QUEUED');
  box.offline = false;
  box.loseAnswer = true;
  await assert.rejects(a.flush());
  box.loseAnswer = false;
  await a.flush();
  const { offers } = await b.sync();
  assert.equal(offers.length, 1);
  b.claim(offers);
  box.loseAnswer = true;
  await assert.rejects(b.sync());
  box.loseAnswer = false;
  assert.deepEqual(b.finishClaims((await b.sync()).granted), [pk15]);
});

test('Zurückholen vor dem Senden offline, danach über den Briefkasten', async () => {
  const { box, device, max } = await setup();
  const a = await device('Tobias Test');
  a.handOver([pk15, uke], max);
  box.offline = true;
  const [first] = a.outgoing();
  assert.ok(await a.back(first.id));
  assert.deepEqual(a.release(first.id), pk15);
  assert.equal(a.release(first.id), null);
  box.offline = false;
  await a.flush();
  const [second] = a.outgoing();
  box.offline = true;
  await assert.rejects(a.back(second.id));
  box.offline = false;
  assert.ok(await a.back(second.id));
  assert.deepEqual((await (await device('Max Mustermann')).sync()).offers, []);
});

test('Zwei Geräte desselben Fahrers: nur eines bekommt den Auftrag', async () => {
  const { device, max } = await setup();
  const [a, b, c] = [await device('Tobias Test'), await device('Max Mustermann'), await device('Max Mustermann')];
  a.handOver([pk15], max);
  await a.flush();
  b.claim((await b.sync()).offers);
  c.claim((await c.sync()).offers);
  assert.equal((await b.sync()).granted.length, 1);
  assert.equal((await c.sync()).lost.length, 1);
});

test('Abgelaufene Aufträge werden gemeldet und nicht mehr gesendet', async () => {
  const { box, clock, device, max } = await setup();
  const a = await device('Tobias Test');
  a.handOver([pk15], max);
  await a.flush();
  a.handOver([uke], max);
  box.items = [];
  clock.now += HANDOVER_TTL_MS + 1;
  assert.equal((await a.sync()).expired.length, 2);
  assert.equal(box.items.length, 0);
});

test('Fahrerliste füllt sich selbst und folgt Namensänderungen', async () => {
  const { box, device } = await setup();
  let name = 'Tobias Test';
  const [a, b] = [await device(() => name), await device('Max Mustermann')];
  await a.sync();
  await b.sync();
  await a.sync();
  assert.deepEqual(a.drivers().map((d) => d.name), ['Max Mustermann']);
  assert.ok([...box.drivers.values()].every((n) => !n.includes('Max')));
  name = 'Tobias Neu';
  await a.sync();
  await b.sync();
  assert.deepEqual(b.drivers().map((d) => d.name), ['Tobias Neu']);
  name = 'Tobias';
  assert.equal(a.isReady, false);
  await assert.rejects(a.sync());
});

test('Nur der erste Team-Code gilt und wird nicht ersetzt', async () => {
  const { code, device, newDevice } = await setup();
  await device('Tobias Test');
  const b = newDevice('Max Mustermann');
  assert.equal(await b.createTeam(), false);
  assert.equal(await b.join(TeamCode.create()), false);
  assert.equal(b.code, null);
  assert.ok(await b.join(code));
  assert.equal(b.code, code);
});

test('Verlorene Antwort beim Erstellen sperrt niemanden aus', async () => {
  const { box, newDevice } = await setup();
  const store = new Map();
  box.loseAnswer = true;
  await assert.rejects(newDevice('Tobias Test', store).createTeam());
  assert.equal(newDevice('Tobias Test', store).code, null);
  box.loseAnswer = false;
  const a = newDevice('Tobias Test', store);
  assert.ok(await a.createTeam());
  assert.equal((await HandoverKeys.derive(a.code)).box, box.team);
});

test('Ersetzter Team-Code: neue Eingabe möglich', async () => {
  const { box, device } = await setup();
  const a = await device('Tobias Test');
  const code = TeamCode.create();
  box.team = (await HandoverKeys.derive(code)).box;
  await assert.rejects(a.sync(), UnknownTeamError);
  assert.ok(a.isCodeRejected && !a.isReady);
  assert.ok(await a.join(code));
  assert.ok(a.isReady);
  await a.sync();
});
