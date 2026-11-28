/* ============================================================
 *  brix • brix-recycler.js — СЕРВЕРНЫЙ СИМ ПЕРЕРАБОТЧИКА (v0.9.2)
 *  Подключается ТОЛЬКО в реалмах выживания (server.js:
 *  REALM === 'brixland' || REALM === 'brixwipe') — как brix-vines.js.
 *
 *  ♻️ ПЕРЕРАБОТЧИК (стационарная машина в городе, модель владельца):
 *  • ПОЗИЦИЯ фиксированная относительно площадки города: сервер знает
 *    центр города (brixCityPad, «копия 1:1» с terrain.js), поворот
 *    города сервер не считает — поэтому дистанция до машины
 *    проверяется по центру площадки с запасом (RADIUS 80 м). Дальше
 *    инвентарь клиента клиентский (как у печки/лоз): сервер —
 *    АВТОРИТЕТ СОСТОЯНИЯ МАШИНЫ.
 *  • ТАБЛИЦА ПЕРЕРАБОТКИ — 1:1 С js/game/recycler.js. НЕ РАЗЪЕЗЖАТЬ!
 *    выход за 1 ШТУКУ = половина ингредиентов крафта; одиночные
 *    редкие детали (труба/пружина/корпус в оружии) — целиком.
 *    НЕ принимает сырьё (дерево/скрап/метал/сера/плавленая сера/
 *    порох/руда) — только скрафченные предметы из таблицы.
 *    ТРУБЫ и ПРУЖИНЫ — по 2 ШТУКИ за цикл (time за 1 штуку).
 *  • ТИК 1 ГЦ (server.js setInterval): каждый слот ввода плавит
 *    ПАРАЛЛЕЛЬНО (прогресс на слот); догон до 10 с — как у печки.
 *    Всё переработано → машина сама гаснет ('recst' on:0 — у всех
 *    играет recycler_stop).
 *  • СИНХРОНИЗАЦИЯ: любое изменение → ВСЕМ 'recst' {st:{on,in,out,prog}}
 *    (клиент играет start/stop по переходу on, гул — по st.on с
 *    затуханием по дистанции; зашедший позже получает состояние в
 *    welcome.recycler). Отказы выдачи — 'recdeny' {tid, kind, item,
 *    amt, slot} — клиент откатывает оптимистичный инвентарь.
 *  • СОХРАНЕНИЕ: worldObjs.recycler пишется в world-objs.json
 *    (v8, поле recycler) — переживает рестарт, как печки/лозы/грибы.
 *
 *  Протокол: всем 'recst' {st}; клиенту 'recdeny' {tid, kind, item,
 *  amt, slot?}. От клиента: 'recput' {item, amt},
 *  'rectakein' {slot, amt, tid}, 'rectakeout' {item, amt, tid},
 *  'rectog' {}.
 * ============================================================ */
'use strict';

const SLOTS = 6;
const CITY_R2 = 80 * 80;        // дистанция до центра площадки города

/* ---------- ТАБЛИЦА — 1:1 С js/game/recycler.js. НЕ РАЗЪЕЗЖАТЬ! ---------- */
const RECYCLE = {
  pipe:         { time: 5,  batch: 2 },
  spring:       { time: 5,  batch: 2 },
  syringe:      { time: 6,  batch: 1 },
  buildingPlan: { time: 2,  batch: 1 },
  stoneAxe:     { time: 4,  batch: 1 },
  stonePickaxe: { time: 4,  batch: 1 },
  ironAxe:      { time: 5,  batch: 1 },
  ironPickaxe:  { time: 5,  batch: 1 },
  revolver:     { time: 8,  batch: 1 },
  shotgun:      { time: 10, batch: 1 },
  thompson:     { time: 12, batch: 1 },
  rifleAk:      { time: 15, batch: 1 },
  rev3x:        { time: 12, batch: 1 },
  mace:         { time: 8,  batch: 1 },
  c4:           { time: 12, batch: 1 },
  /* ✅ v0.9.3 КОРПУСА: берданка и АК — по 8 метал фрагментов */
  berdanaBody:  { time: 6,  batch: 1 },
  rifleBody:    { time: 6,  batch: 1 }
};
const REC_OUT = {
  pipe:         { metal: 6, scrap: 12 },
  spring:       { metal: 6, scrap: 13 },
  syringe:      { scrap: 10, metal: 5 },
  buildingPlan: { wood: 2 },
  stoneAxe:     { wood: 5 },
  stonePickaxe: { stone: 7, wood: 5 },
  ironAxe:      { wood: 10, metal: 2 },
  ironPickaxe:  { wood: 10, metal: 2 },
  revolver:     { scrap: 7, metal: 15 },
  shotgun:      { pipe: 1, metal: 20, spring: 1 },
  thompson:     { pipe: 1, scrap: 15, metal: 12, spring: 1 },
  rifleAk:      { pipe: 1, rifleBody: 1, scrap: 20, spring: 1 },
  rev3x:        { revolver: 1, pipe: 1, spring: 1, metal: 10 },
  mace:         { wood: 15, metal: 12, scrap: 5 },
  c4:           { gunpowder: 50, scrap: 12, metal: 7 },
  /* ✅ v0.9.3: корпуса — по 8 метал фрагментов за штуку */
  berdanaBody:  { metal: 8 },
  rifleBody:    { metal: 8 }
};

let api = null;               // { broadcast, worldObjs, cityPad, markDirty }
let st = { on: 0, in: [], out: {}, prog: [], lastTick: 0 };

function log(s) { console.log('[rec] ' + s); }

function normState() {
  st.on = st.on ? 1 : 0;
  st.in = Array.isArray(st.in) ? st.in.slice(0, SLOTS) : [];
  while (st.in.length < SLOTS) st.in.push(null);
  for (let i = 0; i < SLOTS; i++) {
    const s = st.in[i];
    if (s && s.item && RECYCLE[s.item] && (s.n | 0) > 0) {
      st.in[i] = { item: s.item, n: Math.min(9999, s.n | 0) };
    } else st.in[i] = null;
  }
  st.out = (st.out && typeof st.out === 'object' && !Array.isArray(st.out)) ? st.out : {};
  for (const k of Object.keys(st.out)) {
    const v = st.out[k] | 0;
    if (v > 0) st.out[k] = Math.min(999999, v); else delete st.out[k];
  }
  st.prog = Array.isArray(st.prog) ? st.prog.slice(0, SLOTS) : [];
  while (st.prog.length < SLOTS) st.prog.push(0);
  for (let p = 0; p < SLOTS; p++) {
    st.prog[p] = isFinite(st.prog[p]) ? Math.max(0, Number(st.prog[p]) || 0) : 0;
  }
  st.lastTick = st.lastTick || 0;
}

function sendStateToAll() {
  const out = { on: st.on, in: st.in, out: st.out, prog: st.prog.map((v) => Math.round(v * 10) / 10) };
  api.broadcast({ t: 'recst', st: out }, null);
}

function nearCity(p) {
  if (!p || !p.state || !api.cityPad) return false;
  const cp = api.cityPad();
  if (!cp) return true;             // площадка не посчитана — не душим (клиент проверил прицел)
  const dx = p.state.x - cp.x, dz = p.state.z - cp.z;
  return dx * dx + dz * dz <= CITY_R2;
}

/* отказ с АВТОРИТЕТНЫМ состоянием внутри: клиент после отката сразу
   покажет машину как есть (без устаревшего вида до следующего recst) */
function denyTo(p, extra) {
  const m = Object.assign({ t: 'recdeny' }, extra || {});
  m.st = { on: st.on, in: st.in, out: st.out,
    prog: st.prog.map((v) => Math.round(v * 10) / 10) };
  p.send(m);
}

/* ---------- ИНИЦИАЛИЗАЦИЯ (server.js, после загрузки worldObjs) ---------- */
module.exports.init = function (deps) {
  api = deps;
  const wo = api.worldObjs;
  if (!wo.recycler || typeof wo.recycler !== 'object' || Array.isArray(wo.recycler)) {
    wo.recycler = { on: 0, in: [], out: {}, prog: [], lastTick: 0 };
  }
  st = wo.recycler;
  normState();
  st.lastTick = Date.now();
  log('переработчик в городе: ' + (st.on ? 'РАБОТАЕТ' : 'стоит') +
    ', слотов занято ' + st.in.filter(Boolean).length +
    ', в выводе ' + Object.keys(st.out).length + ' видов');
};

/* ---------- ТИК 1 ГЦ (server.js setInterval 1000 мс) ---------- */
module.exports.tick = function () {
  if (!api) return;
  const now = Date.now();
  let dtS = Math.min(10, Math.max(0, (now - (st.lastTick || now)) / 1000));
  st.lastTick = now;
  if (!st.on || dtS <= 0) return;
  let changed = false;
  let guard = 0;
  /* догоняем накопленное время шагами ≤1 с (рестарт/лаг не ломает циклы) */
  while (dtS > 0.0001 && guard++ < 40) {
    const step = Math.min(dtS, 1);
    dtS -= step;
    for (let i = 0; i < SLOTS; i++) {
      const s = st.in[i];
      if (!s) { st.prog[i] = 0; continue; }
      const def = RECYCLE[s.item];
      const k = Math.min(def.batch, s.n);
      const need = def.time * k;
      st.prog[i] += step;
      if (st.prog[i] >= need) {
        const outm = REC_OUT[s.item];
        for (const om of Object.keys(outm)) {
          st.out[om] = (st.out[om] | 0) + outm[om] * k;
        }
        s.n -= k;
        st.prog[i] = 0;
        if (s.n <= 0) { st.in[i] = null; st.prog[i] = 0; }
        changed = true;
      }
    }
  }
  /* всё переработано — машина сама гаснет (у всех recStop) */
  let any = false;
  for (let i = 0; i < SLOTS; i++) if (st.in[i]) { any = true; break; }
  if (!any && st.on) { st.on = 0; changed = true; log('переработчик закончил работу — выключился'); }
  /* ✅ рассылаем КАЖДЫЙ ТИК, пока машина работает: прогресс-бары и
     содержимое обновляются у ВСЕХ игроков в живую (1 сообщение/с) */
  sendStateToAll();
  if (changed) api.markDirty();   // на диск — только реальные изменения
};

/* ---------- КЛИЕНТ ПОЛОЖИЛ ПРЕДМЕТ ('recput' {item, amt}) ---------- */
module.exports.handlePut = function (p, msg) {
  if (!api) return;
  const item = String(msg && msg.item || '');
  let amt = Math.max(1, Math.min(999, Math.floor(Number(msg && msg.amt) || 1)));
  /* сырьё и неизвестные предметы — отказ (только таблица переработки) */
  if (!RECYCLE[item] || !nearCity(p)) {
    denyTo(p, { tid: '', kind: 'put', item: item, amt: amt });
    return;
  }
  /* слот: тот же предмет → долить (до стека), иначе первый пустой;
     РОВНО ТА ЖЕ логика, что у клиента (findSlotFor) — иначе разъедется */
  let slot = -1;
  for (let i = 0; i < SLOTS; i++) {
    if (st.in[i] && st.in[i].item === item) { slot = i; break; }
  }
  if (slot < 0) for (let j = 0; j < SLOTS; j++) if (!st.in[j]) { slot = j; break; }
  if (slot < 0) { denyTo(p, { tid: '', kind: 'put', item: item, amt: amt }); return; }
  const cap = 999;
  const cur = st.in[slot] ? st.in[slot].n : 0;
  amt = Math.min(amt, Math.max(0, cap - cur));
  if (amt <= 0) { denyTo(p, { tid: '', kind: 'put', item: item, amt: amt }); return; }
  st.in[slot] = { item: item, n: cur + amt };
  if (st.on) st.lastTick = st.lastTick || Date.now();
  sendStateToAll();
  api.markDirty();
  log((p && p.name ? p.name : 'игрок') + ' положил ' + item + ' ×' + amt +
    ' (слот ' + slot + ')');
};

/* ---------- КЛИЕНТ ЗАБРАЛ ИЗ СЛОТА ВВОДА ('rectakein') ---------- */
module.exports.handleTakeIn = function (p, msg) {
  if (!api) return;
  const slot = (msg && msg.slot) | 0;
  const amt = Math.max(1, Math.floor(Number(msg && msg.amt) || 1));
  const tid = String((msg && msg.tid) || '');
  const s = (slot >= 0 && slot < SLOTS) ? st.in[slot] : null;
  if (!s || s.n < amt || !nearCity(p)) {
    denyTo(p, { tid: tid, kind: 'in', slot: slot,
      item: s ? s.item : '', amt: amt });
    return;
  }
  s.n -= amt;
  if (s.n <= 0) { st.in[slot] = null; st.prog[slot] = 0; }
  sendStateToAll();
  api.markDirty();
  log((p && p.name ? p.name : 'игрок') + ' забрал ' + s.item + ' ×' + amt +
    ' из ввода (слот ' + slot + ')');
};

/* ---------- КЛИЕНТ ЗАБРАЛ ИЗ ВЫВОДА ('rectakeout') ---------- */
module.exports.handleTakeOut = function (p, msg) {
  if (!api) return;
  const item = String(msg && msg.item || '');
  const amt = Math.max(1, Math.floor(Number(msg && msg.amt) || 1));
  const tid = String((msg && msg.tid) || '');
  const have = st.out[item] | 0;
  if (!have || have < amt || !nearCity(p)) {
    denyTo(p, { tid: tid, kind: 'out', item: item, amt: amt });
    return;
  }
  st.out[item] = have - amt;
  if (st.out[item] <= 0) delete st.out[item];
  sendStateToAll();
  api.markDirty();
  log((p && p.name ? p.name : 'игрок') + ' забрал из вывода ' + item + ' ×' + amt);
};

/* ---------- КЛИЕНТ НАЖАЛ ПУСК/СТОП ('rectog') ---------- */
module.exports.handleTog = function (p) {
  if (!api) return;
  if (!nearCity(p)) return;
  const prev = st.on;
  st.on = st.on ? 0 : 1;
  st.lastTick = Date.now();
  if (st.on) {
    let any = false;
    for (let i = 0; i < SLOTS; i++) if (st.in[i]) { any = true; break; }
    if (!any) { st.on = 0; }                 // пустая машина не стартует
  }
  if (prev !== st.on) {
    log((p && p.name ? p.name : 'игрок') + ' → переработчик ' +
      (st.on ? 'ЗАПУЩЕН' : 'ОСТАНОВЛЕН'));
  }
  sendStateToAll();
  api.markDirty();
  api.writeWorldNow();     // состояние вкл/выкл — сразу на диск
};

/* ---------- ДАННЫЕ ДЛЯ WELCOME (зашёл позже — видит/слышит как все) ---------- */
module.exports.snapshot = function () {
  if (!api) return { on: 0, in: [], out: {}, prog: [] };
  normState();
  return { on: st.on, in: st.in, out: st.out,
    prog: st.prog.map((v) => Math.round(v * 10) / 10) };
};
