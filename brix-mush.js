/* ============================================================
 *  brix • brix-mush.js — СЕРВЕРНЫЙ СИМ ГРИБОВ (v0.9.1)
 *  Подключается ТОЛЬКО в реалмах выживания (server.js:
 *  REALM === 'brixland' || REALM === 'brixwipe') — как brix-vines.js.
 *
 *  🍄 ГРИБЫ (обычный + мухомор):
 *  • РАССТАНОВКА ДЕТЕРМИНИРОВАННАЯ на КЛИЕНТЕ (js/game/world.js,
 *    свой rng с сидом 31337 + сид террейна): у всех игроков ОДНИ И ТЕ ЖЕ
 *    индексы грибов. Сервер координат НЕ считает (позиции зависят от
 *    дорог/города/сарая — это клиентские модули) и хранит ТОЛЬКО
 *    СОСТОЯНИЕ: индекс → когда вырастет (epoch мс). Это тот же уровень
 *    доверия, что у лоз/инвентаря: предмет выдаёт клиент (оптимистично),
 *    сервер — АВТОРИТЕТ СОСТОЯНИЯ (гонка «двое сорвали один гриб»
 *    решается 'mushDeny' — у проигравшего предмет откатывается).
 *  • РЕГЕНЕРАЦИЯ 5 МИНУТ (MUSH_REGROW_MS): тик 1 ГЦ, состояние
 *    переживает рестарт сервера (world-objs.json, поле mush).
 *  • СИНХРОНИЗАЦИЯ: сорвал игрок → сервер ставит t=now+5мин и ВСЕМ
 *    'mushUpd' {u:[{i, on:0, t}]} — гриб исчезает у всех; вырос →
 *    'mushUpd' {u:[{i, on:1}]}. Зашёл позже — сорванные приезжают
 *    в welcome.world.mush (список [i, t], только сорванные — экономно).
 *  • Клиент: js/game/world.js mushNet (применение) + gameworld.js
 *    (F-ветка гриба шлёт 'mushTake', обработчики 'mushUpd'/'mushDeny').
 *
 *  Протокол: всем 'mushUpd' {u: [{i, on, t}]}; клиенту 'mushDeny' {i, t}.
 *  От клиента: 'mushTake' {i}.
 * ============================================================ */
'use strict';

const MUSH_REGROW_MS = 5 * 60 * 1000;  // 🍄 гриб вырастает за 5 МИНУТ
const MUSH_MAX_INDEX = 65535;          // защита от мусорных индексов

let api = null;          // { broadcast, worldObjs, markDirty, writeWorldNow }
let state = {};          // { [i]: respawnEpochMs } — ТОЛЬКО сорванные

function log(s) { console.log('[mush] ' + s); }

/* ---------- ИНИЦИАЛИЗАЦИЯ (server.js, после загрузки worldObjs) ---------- */
module.exports.init = function (deps) {
  api = deps;
  const wo = api.worldObjs;
  /* сейв — простой объект {i: t}; битый/чужой формат → начинаем с пустого */
  if (!wo.mush || typeof wo.mush !== 'object' || Array.isArray(wo.mush)) {
    wo.mush = {};
  }
  state = wo.mush;
  /* чистка мусора при старте: ключи-числа, времена конечные */
  let before = Object.keys(state).length;
  for (const k of Object.keys(state)) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || i > MUSH_MAX_INDEX ||
        typeof state[k] !== 'number' || !isFinite(state[k])) {
      delete state[k];
    }
  }
  if (Object.keys(state).length !== before) api.markDirty();
  log('синхронизация грибов включена: сорвано сейчас ' +
    Object.keys(state).length + ', регенерация ' +
    (MUSH_REGROW_MS / 60000) + ' мин');
};

/* ---------- ТИК 1 ГЦ (server.js setInterval 1000 мс): регенерация ---------- */
module.exports.tick = function () {
  if (!api) return;
  const now = Date.now();
  const ups = [];
  for (const k of Object.keys(state)) {
    if (now >= state[k]) {
      const i = Number(k);
      delete state[k];
      ups.push({ i: i, on: 1 });
    }
  }
  if (ups.length) {
    api.broadcast({ t: 'mushUpd', u: ups }, null);
    api.markDirty();
    log('выросло грибов: ' + ups.length);
  }
};

/* ---------- КЛИЕНТ СОРВАЛ ГРИБ ('mushTake' {i}) ---------- */
module.exports.handleTake = function (p, msg) {
  if (!api) return;
  const i = (msg && msg.i) | 0;
  /* индекс вне диапазона — отказ без изменения состояния.
     rt — авторитетное время регенерации (epoch мс) */
  if (!Number.isInteger(i) || i < 0 || i > MUSH_MAX_INDEX) {
    p.send({ t: 'mushDeny', i: i, rt: Date.now() + MUSH_REGROW_MS });
    return;
  }
  /* гонка: этот гриб уже сорвал другой — отказ (клиент откатит выдачу).
     rt — авторитетное время регенерации: у проигравшего гриб не мигнёт */
  if (state[i] !== undefined) {
    p.send({ t: 'mushDeny', i: i, rt: state[i] });
    return;
  }
  state[i] = Date.now() + MUSH_REGROW_MS;
  /* ВСЕМ (и взявшему — он слушается mushUpd, не дублируя выдачу):
     гриб исчезает у всех, таймер 5 мин тикает на сервере */
  api.broadcast({ t: 'mushUpd', u: [{ i: i, on: 0, t: state[i] }] }, null);
  api.markDirty();
  api.writeWorldNow();       // переживает kill -9 сразу после сбора
  log((p && p.name ? p.name : 'игрок') + ' сорвал гриб #' + i +
    ' (осталось сорванных: ' + Object.keys(state).length + ')');
};

/* ---------- ДАННЫЕ ДЛЯ WELCOME (зашёл позже — видит как все) ----------
   список [i, t] ТОЛЬКО сорванных: выросшие не передаются (экономно) */
module.exports.snapshot = function () {
  if (!api) return [];
  return Object.keys(state).map((k) => [Number(k), state[k]]);
};
