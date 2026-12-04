// ============================================================
//  brix • js/game/recycler.js — ПЕРЕРАБОТЧИК (v0.9.2)
//  Стационарная машина в городе (модель владельца recycler.glb,
//  стоит на плинтусе у павильона «АВТОМАТЫ·24Ч» — city.js).
//
//  КАК РАБОТАЕТ (как просил владелец):
//  • кладёшь КОМПОНЕНТЫ в слоты ВВОДА (до 6 стеков), жмёшь ЗАПУСТИТЬ;
//  • переработчик возвращает ПОЛОВИНУ ингредиентов крафта (труба
//    стоит 12 лома + 24 фрагмента → вернёт 6 лома + 12 фрагментов);
//  • НЕ принимает сырьё: дерево, скрап, метал, сера, плавленая сера,
//    порох и т.п. — только скрафченные предметы;
//  • у каждого предмета своё ВРЕМЯ за 1 штуку (труба 5 с);
//  • ТРУБЫ и ПРУЖИНЫ перерабатываются по 2 ШТУКИ за цикл,
//    остальные — по 1;
//  • каждый слот ввода перерабатывается ПАРАЛЛЕЛЬНО (как в Rust).
//
//  СИНХРОНИЗАЦИЯ (главное по ТЗ): состояние живёт НА СЕРВЕРЕ
//  (brix-recycler.js): сервер раз в секунду тикает циклы и рассылает
//  'recst' ВСЕМ — все видят содержимое/прогресс, гул слышат с
//  затуханием по дистанции (start/loop/stop — звуки владельца), и
//  игрок, зашедший ПОСЛЕ запуска, сразу видит и слышит работающий
//  переработчик (состояние приезжает в welcome.recycler). Всё
//  состояние переживает рестарт сервера (world-objs.json).
//  Клиент шлёт recput/rectakein/rectakeout/rectog оптимистично;
//  серверный recst/recdeny всё корректирует. Соло/вкладки — локальный
//  тик с той же математикой + localStorage.
//
//  UI: компактное окно КАК У ПЕЧКИ (без фона-вуали!), тема из макета
//  владельца (зелёно-графитовый), справа инвентарь — клик переносит
//  стек. Таблица RECYCLE/REC_OUT — 1:1 С brix-recycler.js. НЕ РАЗЪЕЗЖАТЬ!
// ============================================================
window.BrixRecycler = (function () {
  'use strict';

  /* ---------- ЗВУКИ (файлы владельца) ---------- */
  if (window.BrixSfx) {
    var ru_ = function (u) { return window.BrixAsset ? window.BrixAsset(u) : u; };
    BrixSfx.load('recStart', ru_('assets/sfx/recycler/recycler_start_0.ogg'));
    BrixSfx.load('recLoop', ru_('assets/sfx/recycler/recycler_loop.ogg'));   // 16 с, луп
    BrixSfx.load('recStop', ru_('assets/sfx/recycler/recycler_stop_0.ogg'));
  }

  /* ---------- ТАБЛИЦА ПЕРЕРАБОТКИ — 1:1 С brix-recycler.js ---------- */
  /* time — секунд за 1 ШТУКУ; batch — штук за цикл (труба/пружина — 2) */
  var RECYCLE = {
    pipe:         { time: 5,  batch: 2 },
    spring:       { time: 5,  batch: 2 },
    syringe:      { time: 6,  batch: 1 },
    buildingPlan: { time: 2,  batch: 1 },
    stoneAxe:     { time: 4,  batch: 1 },
    stonePickaxe: { time: 4,  batch: 1 },
    ironAxe:      { time: 5,  batch: 1 },
    ironPickaxe:  { time: 5,  batch: 1 },
    /* ✅ v0.6.1 БУР: переработка — дорогая машина, ломаешь и получаешь
       часть металла/скрапа назад (не всё: трубы/пружины «теряются») */
    drill:        { time: 8,  batch: 1 },
    revolver:     { time: 8,  batch: 1 },
    shotgun:      { time: 10, batch: 1 },
    thompson:     { time: 12, batch: 1 },
    rifleAk:      { time: 15, batch: 1 },
    c4:           { time: 12, batch: 1 },
    /* ✅ v0.9.3 КОРПУСА: берданка и АК (лут военных ящиков) — по
       8 метал фрагментов за штуку (как попросил владелец) */
    berdanaBody:  { time: 6,  batch: 1 },
    rifleBody:    { time: 6,  batch: 1 }
  };
  /* выход за 1 ШТУКУ = половина ингредиентов крафта (craft.js RECIPES).
     Одиночные редкие детали (труба/пружина/корпус внутри оружия)
     возвращаются ЦЕЛИКОМ — терять находку из военного ящика обидно */
  var REC_OUT = {
    pipe:         { metal: 6, scrap: 12 },
    spring:       { metal: 6, scrap: 13 },
    syringe:      { scrap: 10, metal: 5 },
    buildingPlan: { wood: 2 },
    stoneAxe:     { wood: 5 },
    stonePickaxe: { stone: 7, wood: 5 },
    ironAxe:      { wood: 10, metal: 2 },
    ironPickaxe:  { wood: 10, metal: 2 },
    /* ✅ v0.6.1 БУР: 12 фрагментов + 15 металлолома (труба/пружины «теряются») */
    drill:        { metal: 12, scrap: 15 },
    revolver:     { scrap: 7, metal: 15 },
    shotgun:      { pipe: 1, metal: 20, spring: 1 },
    thompson:     { pipe: 1, scrap: 15, metal: 12, spring: 1 },
    rifleAk:      { pipe: 1, rifleBody: 1, scrap: 20, spring: 1 },
    c4:           { gunpowder: 50, scrap: 12, metal: 7 },
    /* ✅ v0.9.3: корпуса — по 8 метал фрагментов за штуку */
    berdanaBody:  { metal: 8 },
    rifleBody:    { metal: 8 }
  };
  var SLOTS = 6;
  var SND_RADIUS = 70;      // гул слышен до ~70 м (квадратное затухание)
  var LOOP_VOL = 0.5;       // базовая громкость гула вплотную

  /* ---------- СОСТОЯНИЕ (зеркало сервера) ---------- */
  var st = { on: 0, in: [], out: {}, prog: [] };
  normSt();
  function normSt(s) {
    s = s || st;
    s.on = s.on ? 1 : 0;
    s.in = (s.in && s.in.length) ? s.in.slice(0, SLOTS) : [];
    while (s.in.length < SLOTS) s.in.push(null);
    for (var i = 0; i < SLOTS; i++) {
      if (s.in[i] && s.in[i].item && RECYCLE[s.in[i].item] && (s.in[i].n | 0) > 0) {
        s.in[i] = { item: s.in[i].item, n: s.in[i].n | 0 };
      } else s.in[i] = null;
    }
    s.out = s.out || {};
    for (var k in s.out) {
      var v = s.out[k] | 0;
      if (v > 0) s.out[k] = v; else delete s.out[k];
    }
    s.prog = (s.prog && s.prog.length) ? s.prog.slice(0, SLOTS) : [];
    while (s.prog.length < SLOTS) s.prog.push(0);
    for (var p = 0; p < SLOTS; p++) {
      s.prog[p] = isFinite(s.prog[p]) ? Math.max(0, Number(s.prog[p]) || 0) : 0;
    }
    return s;
  }

  var root = null;
  var pendingTake = {};        // tid -> {kind:'in'|'out', slot, item, amt}
  var lastPlayerPos = null;    // из tickAudio — для громкости start/stop
  var loopSrc = null, loopGain = null, loopTarget = 0;
  var lastOpen = 0;
  var LS_KEY = 'brixRecycler1';

  function t(k, o) { return window.BrixState ? BrixState.t(k, o) : k; }
  function lang() { return window.BrixState ? BrixState.data.lang : 'ru'; }
  function inv() { return (window.BrixInventory && BrixInventory.get()) || null; }
  function itemName(id) {
    var d = (window.BrixItems && BrixItems[id]) || { id: id, name: id, nameEn: id };
    return lang() === 'en' ? (d.nameEn || d.name) : d.name;
  }
  function itemIcon(id) {
    var d = (window.BrixItems && BrixItems[id]) || {};
    return d.icon || '';
  }
  function toast(msg) {
    if (window.BrixHud && window.BrixGame && BrixGame.state.phase === 'playing') {
      BrixHud.toast(msg, 4);
    }
  }
  function mode() { return (window.BrixNet && BrixNet.mode) || 'off'; }

  /* ---------- DOM: КОМПАКТНОЕ ОКНО В СТИЛЕ ИГРЫ (как у печки) ----------
     ✅ v0.9.3: палитра/шрифты ОДИН В ОДИН из furnace.js (тёмно-оливковая
     панель, Oswald-капс, слоты #211f1a с рамкой #4a453c). БЕЗ вуали-фона.
     Фикс растущей ширины: инфострока — обычный блок с min-width:0
     (текст ПЕРЕНОСИТСЯ), панелям задан точный width (flex:none) */
  function ensure() {
    if (root) return root;
    root = document.createElement('div');
    root.id = 'brixRec';
    root.className = 'hidden';
    root.style.cssText = 'position:fixed;inset:0;z-index:75;display:flex;' +
      'align-items:center;justify-content:center;';
    var SLOT = 50;
    var capCss = 'font:700 11px Oswald,sans-serif;letter-spacing:.18em;' +
      'color:#9a948a;text-transform:uppercase;margin:0 0 6px 2px;';
    var panelCss = 'background:linear-gradient(180deg,#2a2723,#1c1a16);' +
      'border:1px solid #5c564b;border-radius:10px;padding:16px 18px 14px;' +
      'box-shadow:0 18px 60px rgba(0,0,0,.7);flex:none;';
    root.innerHTML =
      '<div style="display:flex;gap:16px;align-items:flex-start;min-width:0;">' +
        /* ЛЕВАЯ ПАНЕЛЬ — ПЕРЕРАБОТЧИК (стиль furnace.js) */
        '<div style="' + panelCss + 'width:' + (SLOT * 6 + 5 * 5 + 36) + 'px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">' +
            '<div class="font-h" style="font-size:15px;letter-spacing:.2em;color:#e8dfc8;">' +
              t('rec.title') + '</div>' +
            '<button id="bxRecClose" style="background:none;border:none;color:#9a948a;' +
              'font:700 15px Oswald,sans-serif;cursor:pointer;line-height:1;">X</button>' +
          '</div>' +
          '<div style="' + capCss + '">' + t('rec.input') + '</div>' +
          '<div id="bxRecIn" style="display:grid;grid-template-columns:repeat(6,' + SLOT + 'px);gap:5px;"></div>' +
          '<div style="text-align:center;color:#6a6357;font-size:15px;line-height:1;margin:6px 0;">↓</div>' +
          '<div style="' + capCss + '">' + t('rec.output') + '</div>' +
          '<div id="bxRecOut" style="display:grid;grid-template-columns:repeat(6,' + SLOT + 'px);gap:5px;"></div>' +
          '<div style="' + capCss + 'margin-top:12px;">' + t('rec.control') + '</div>' +
          '<div style="display:flex;gap:10px;align-items:stretch;background:#211f1a;' +
            'border:1px solid #4a453c;border-radius:5px;padding:8px;">' +
            '<button id="bxRecTog" class="font-h" style="width:120px;flex:none;border:none;' +
              'border-radius:3px;cursor:pointer;font-size:12px;letter-spacing:.08em;' +
              'color:#fff;text-transform:uppercase;"></button>' +
            '<div id="bxRecInfo" style="flex:1;min-width:0;overflow:hidden;' +
              'color:#b8b8b8;font:11px/1.45 Consolas,monospace;"></div>' +
          '</div>' +
        '</div>' +
        /* ПРАВАЯ ПАНЕЛЬ — ИНВЕНТАРЬ (клик переносит стек в машину) */
        '<div style="' + panelCss + 'width:' + (SLOT * 5 + 4 * 5 + 36) + 'px;">' +
          '<div class="font-h" style="font-size:15px;letter-spacing:.2em;color:#e8dfc8;margin-bottom:10px;">' +
            t('rec.inv') + '</div>' +
          '<div id="bxRecInv" style="display:grid;grid-template-columns:repeat(5,' + SLOT + 'px);gap:5px;"></div>' +
          '<div style="' + capCss + 'margin-top:10px;">' + t('rec.hotbar') + '</div>' +
          '<div id="bxRecHot" style="display:grid;grid-template-columns:repeat(6,' + SLOT + 'px);gap:5px;"></div>' +
          '<div style="color:#9a948a;font:10px/1.5 Consolas,monospace;margin-top:10px;">' +
            t('rec.putHint') + '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(root);
    root.querySelector('#bxRecClose').onclick = function () { close(); };
    root.addEventListener('mousedown', function (e) {
      if (e.target === root) close();      // клик мимо панелей (фона прозрачная)
    });
    root.querySelector('#bxRecTog').onclick = function () { tog(); };
    document.addEventListener('keydown', _onKey);
    return root;
  }

  function _onKey(e) {
    if (!isOpen()) return;
    if (e.code === 'Escape' || e.code === 'KeyF') {
      if (e.code === 'KeyF' && performance.now() - lastOpen < 300) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    }
  }

  /* ---------- ОТРИСОВКА ---------- */

  function slotBase(el) {
    /* ✅ v0.9.3: слоты в стиле игры (как у печки: #211f1a / #4a453c) */
    el.style.cssText = 'position:relative;width:50px;height:50px;background:#211f1a;' +
      'border:1px solid #4a453c;border-radius:5px;display:flex;align-items:center;' +
      'justify-content:center;';
    return el;
  }
  function slotFill(el, item, count, clickable) {
    if (count > 0 && item) {
      var img = document.createElement('img');
      img.src = itemIcon(item);
      img.style.cssText = 'width:34px;height:34px;object-fit:contain;pointer-events:none;';
      img.draggable = false;
      el.appendChild(img);
      if (count > 1) {
        var c = document.createElement('b');
        c.textContent = count;
        c.style.cssText = 'position:absolute;right:3px;bottom:1px;color:#e8e8e8;' +
          'font:700 12px Consolas,monospace;text-shadow:0 1px 2px #000;';
        el.appendChild(c);
      }
      el.title = itemName(item);
    }
    if (clickable) el.style.cursor = 'pointer';
  }
  function progBar(host, k) {
    if (k <= 0) return;
    var bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;left:2px;right:2px;bottom:2px;height:4px;' +
      'background:#1e2420;border-radius:2px;overflow:hidden;';
    var fill = document.createElement('div');
    fill.style.cssText = 'height:100%;width:' + Math.min(100, Math.round(k * 100)) + '%;' +
      'background:#6b8e3a;';
    bar.appendChild(fill);
    host.appendChild(bar);
  }

  function refresh() {
    if (!root || !isOpen()) return;
    /* слоты ВВОДА: стек + зелёный прогресс цикла */
    var inG = root.querySelector('#bxRecIn');
    inG.innerHTML = '';
    for (var i = 0; i < SLOTS; i++) {
      var el = document.createElement('div');
      slotBase(el);
      var s = st.in[i];
      if (s) {
        slotFill(el, s.item, s.n, true);
        var def = RECYCLE[s.item];
        var k = Math.min(def.batch, s.n);
        progBar(el, st.prog[i] / (def.time * k));
        el.title = itemName(s.item) + ' · ' + def.time + ' ' + t('rec.sec') +
          (def.batch > 1 ? ' · ' + t('rec.perCycle2') : '');
        (function (idx) {
          el.onclick = function () { takeIn(idx); };
        })(i);
      } else {
        el.title = t('rec.emptyIn');
      }
      inG.appendChild(el);
    }
    /* слоты ВЫВОДА: накопленные материалы */
    var outG = root.querySelector('#bxRecOut');
    outG.innerHTML = '';
    var keys = Object.keys(st.out);
    for (var oi = 0; oi < SLOTS; oi++) {
      var oe = document.createElement('div');
      slotBase(oe);
      if (oi < keys.length) {
        var item = keys[oi], n = st.out[item] | 0;
        slotFill(oe, item, n, true);
        (function (it) {
          oe.onclick = function () { takeOut(it); };
        })(item);
      } else {
        oe.title = t('rec.emptyOut');
      }
      outG.appendChild(oe);
    }
    /* кнопка ПУСК/СТОП + инфострока */
    var tog = root.querySelector('#bxRecTog');
    var on = st.on ? 1 : 0;
    tog.textContent = on ? t('rec.stop') : t('rec.run');
    tog.style.background = on ? 'linear-gradient(180deg,#a8430e,#7c2c08)'
      : 'linear-gradient(180deg,#6b8e3a,#55702e)';
    var info = root.querySelector('#bxRecInfo');
    if (!on) {
      info.textContent = t('rec.hintIdle');
    } else {
      var act = [];
      for (var ai = 0; ai < SLOTS; ai++) {
        if (st.in[ai]) {
          var d = RECYCLE[st.in[ai].item];
          act.push(itemName(st.in[ai].item) + ' ×' + st.in[ai].n +
            ' (' + d.time + t('rec.secShort') + (d.batch > 1 ? '×2' : '') + ')');
        }
      }
      info.textContent = act.length ? act.join('; ') : t('rec.hintOnEmpty');
    }
    /* инвентарь игрока: клик по перерабатываемому — положить стек */
    var I = inv();
    var invG = root.querySelector('#bxRecInv');
    var hotG = root.querySelector('#bxRecHot');
    invG.innerHTML = ''; hotG.innerHTML = '';
    if (!I) return;
    for (var b = 6; b < I.slots.length; b++) renderOwn(invG, I.slots[b], b);
    for (var h = 0; h < 6; h++) renderOwn(hotG, I.slots[h], h);
  }

  function renderOwn(host, s, idx) {
    var el = document.createElement('div');
    slotBase(el);
    if (s && s.item) {
      slotFill(el, s.item.id, s.count, !!RECYCLE[s.item.id]);
      if (RECYCLE[s.item.id]) {
        (function (i2) {
          el.onclick = function () { put(i2); };
        })(idx);
        el.title = itemName(s.item.id) + ' — ' + t('rec.clickPut');
      } else {
        el.title = itemName(s.item.id) + ' — ' + t('rec.notAccept');
      }
    }
    host.appendChild(el);
  }

  /* ---------- ПОЛОЖИТЬ / ЗАБРАТЬ (оптимистично, сервер корректирует) ---------- */

  /** слот для нового стека: тот же предмет → долить, иначе первый пустой */
  function findSlotFor(item) {
    for (var i = 0; i < SLOTS; i++) {
      if (st.in[i] && st.in[i].item === item) return i;
    }
    for (var j = 0; j < SLOTS; j++) if (!st.in[j]) return j;
    return -1;
  }

  function put(idx) {
    var I = inv();
    if (!I) return;
    var s = I.slots[idx];
    if (!s || !s.item) return;
    var item = s.item.id;
    if (!RECYCLE[item]) { toast(itemName(item) + ' — ' + t('rec.notAccept')); return; }
    var amt = s.count;
    var slot = findSlotFor(item);
    if (slot < 0) { toast(t('rec.slotFull')); return; }
    var def = RECYCLE[item];
    var cap = ((window.BrixItems && BrixItems[item] && BrixItems[item].stack) || 999);
    var cur = st.in[slot] ? st.in[slot].n : 0;
    amt = Math.min(amt, Math.max(0, cap - cur));
    if (amt <= 0) { toast(t('rec.slotFull')); return; }
    I.removeCountByItem(item, amt);
    st.in[slot] = { item: item, n: cur + amt };
    st.prog[slot] = st.prog[slot] || 0;
    refresh();
    if (window.BrixSfx) BrixSfx.play('uiClick', { volume: 0.3, jitter: 0 });
    if (mode() === 'server') BrixNet.send({ t: 'recput', item: item, amt: amt });
    else if (mode() === 'tabs') sendLocal();   // вкладки: relay стейта
    else persistLocal();
  }

  /** забрать стек ИЗ СЛОТА ВВОДА (вернуть в инвентарь; прогресс слота сбросится) */
  function takeIn(slot) {
    var I = inv();
    if (!I) return;
    var s = st.in[slot];
    if (!s) return;
    var amt = s.n;
    if (I.freeSpaceFor) {
      var fits = I.freeSpaceFor(s.item);
      if (fits <= 0) { toast(t('rec.noSpace')); return; }
      amt = Math.min(amt, fits);
    }
    var tid = '';
    if (mode() === 'server') {
      tid = 'T' + Math.random().toString(36).slice(2, 9);
      pendingTake[tid] = { kind: 'in', slot: slot, item: s.item, amt: amt };
    }
    I.addItem(s.item, amt);
    if (I.showPickup) I.showPickup(s.item, amt);
    s.n -= amt;
    if (s.n <= 0) { st.in[slot] = null; st.prog[slot] = 0; }
    refresh();
    if (window.BrixSfx) BrixSfx.play('uiClick', { volume: 0.3, jitter: 0 });
    if (mode() === 'server') BrixNet.send({ t: 'rectakein', slot: slot, amt: amt, tid: tid });
    else if (mode() === 'tabs') sendLocal();
    else persistLocal();
  }

  /** забрать из ВЫВОДА (материалы) */
  function takeOut(item) {
    var I = inv();
    if (!I) return;
    var have = st.out[item] | 0;
    if (have <= 0) return;
    var amt = have;
    if (I.freeSpaceFor) {
      var fits = I.freeSpaceFor(item);
      if (fits <= 0) { toast(t('rec.noSpace')); return; }
      amt = Math.min(amt, fits);
    }
    var tid = '';
    if (mode() === 'server') {
      tid = 'T' + Math.random().toString(36).slice(2, 9);
      pendingTake[tid] = { kind: 'out', item: item, amt: amt };
    }
    I.addItem(item, amt);
    if (I.showPickup) I.showPickup(item, amt);
    st.out[item] = have - amt;
    if (st.out[item] <= 0) delete st.out[item];
    refresh();
    if (window.BrixSfx) BrixSfx.play('uiClick', { volume: 0.3, jitter: 0 });
    if (mode() === 'server') BrixNet.send({ t: 'rectakeout', item: item, amt: amt, tid: tid });
    else if (mode() === 'tabs') sendLocal();
    else persistLocal();
  }

  function tog() {
    if (mode() === 'server') {
      BrixNet.send({ t: 'rectog' });
    } else {
      applyOn(st.on ? 0 : 1);          // соло/вкладки: сами (звук/глоу внутри)
      if (mode() === 'tabs') sendLocal();
      else persistLocal();
    }
    if (window.BrixSfx) BrixSfx.play('uiClick', { volume: 0.3, jitter: 0 });
    refresh();
  }

  /* ---------- СЕРВЕР: 'recst' (авторитет) + 'recdeny' (откат) ---------- */

  /** применить авторитетное состояние; переход on 0↔1 — звуки и лампочка */
  function onRecst(msg) {
    if (!msg || !msg.st) return;
    var prevOn = st.on ? 1 : 0;
    st = normSt(msg.st);
    if (isOpen()) refresh();
    syncRunFx(prevOn, st.on);
  }

  /** снапшот из welcome (зашёл позже — сразу видит/слышит как все).
      БЕЗ звука запуска: машина запустилась давно — гул догонит тихо
      в tickAudio (start-звук играет только живой переход on в recst) */
  function applySnapshot(snap) {
    if (!snap) return;
    st = normSt(snap);
    if (window.BrixCity && BrixCity.setRecyclerGlow) {
      BrixCity.setRecyclerGlow(!!st.on);
    }
    if (isOpen()) refresh();
  }

  /** сервер отказал во взятии — откат оптимистичной выдачи; в отказе
      лежит авторитетное состояние (st) — машина сразу как есть */
  function deny(msg) {
    if (!msg || !msg.tid) return;
    var p = pendingTake[msg.tid];
    if (!p) return;
    delete pendingTake[msg.tid];
    var I = inv();
    if (I) I.removeCountByItem(p.item, p.amt);
    if (msg.st) {
      st = normSt(msg.st);              // авторитет сервера — без догадок
    } else {
      if (p.kind === 'out') {
        st.out[p.item] = (st.out[p.item] | 0) + p.amt;
      } else if (p.kind === 'in' && st.in[p.slot] && st.in[p.slot].item === p.item) {
        st.in[p.slot].n += p.amt;
      }
    }
    toast(t('rec.deny'));
    if (isOpen()) refresh();
  }

  /** общий переход вкл/выкл для локальных режимов + лампочка города */
  function applyOn(v) {
    var prevOn = st.on ? 1 : 0;
    st.on = v ? 1 : 0;
    syncRunFx(prevOn, st.on);
  }

  /* ---------- ЗВУК + ИНДИКАЦИЯ: start/loop/stop с затуханием ---------- */

  function syncRunFx(prevOn, newOn) {
    if (window.BrixCity && BrixCity.setRecyclerGlow) {
      BrixCity.setRecyclerGlow(!!newOn);
    }
    if (prevOn === newOn) return;
    var vol = oneShotVol();
    if (window.BrixSfx) {
      if (newOn) {
        BrixSfx.play('recStart', { volume: Math.max(0.05, vol), jitter: 0 });
        startLoop();
      } else {
        BrixSfx.play('recStop', { volume: Math.max(0.05, vol), jitter: 0 });
        stopLoop();
      }
    }
  }
  function oneShotVol() {
    var C = window.BrixCity && BrixCity.recyclerPoint ? BrixCity.recyclerPoint() : null;
    if (!C || !lastPlayerPos) return 0.6;
    var dx = C.x - lastPlayerPos.x, dz = C.z - lastPlayerPos.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    var v = Math.max(0, 1 - d / SND_RADIUS);
    return v * v;
  }
  /** 16-секундный гул работы: свой луп + свой GainNode (дистанция по кадру) */
  function startLoop() {
    stopLoop();
    var C = window.BrixSfx && BrixSfx.context ? BrixSfx.context() : null;
    var buf = window.BrixSfx && BrixSfx.buffer ? BrixSfx.buffer('recLoop') : null;
    if (!C || !buf || !C.ctx) return;
    try {
      loopSrc = C.ctx.createBufferSource();
      loopSrc.buffer = buf;
      loopSrc.loop = true;
      loopGain = C.ctx.createGain();
      var now = C.ctx.currentTime;
      loopGain.gain.setValueAtTime(0, now);
      loopGain.gain.linearRampToValueAtTime(loopTarget, now + 1.2);  // клик-free
      loopSrc.connect(loopGain);
      loopGain.connect(C.master);
      loopSrc.start(now);
    } catch (eL) { loopSrc = null; loopGain = null; }
  }
  function stopLoop() {
    try {
      if (loopGain) {
        var C = window.BrixSfx && BrixSfx.context ? BrixSfx.context() : null;
        if (C && C.ctx) {
          var now = C.ctx.currentTime;
          loopGain.gain.cancelScheduledValues(now);
          loopGain.gain.setValueAtTime(loopGain.gain.value, now);
          loopGain.gain.linearRampToValueAtTime(0, now + 0.8);
        }
      }
      if (loopSrc) {
        var s = loopSrc;
        setTimeout(function () { try { s.stop(); } catch (eS) {} }, 900);
      }
    } catch (eS2) {}
    loopSrc = null; loopGain = null; loopTarget = 0;
  }
  /** каждый кадр из gameworld: громкость гула по дистанции до машины */
  function tickAudio(dt, playerPos) {
    lastPlayerPos = lastPlayerPos || { x: 0, z: 0 };
    if (playerPos) { lastPlayerPos.x = playerPos.x; lastPlayerPos.z = playerPos.z; }
    if (!loopGain) {
      /* машина работает, а луп ещё не запущен (зашёл позже / вкладка) —
         тихо догоняем, чтобы услышать гул без start-звука */
      if (st.on && window.BrixSfx && BrixSfx.buffer && BrixSfx.buffer('recLoop')) {
        startLoop();
      }
      return;
    }
    var tgt = st.on ? oneShotVol() * LOOP_VOL : 0;
    loopTarget = tgt;
    try {
      var g = loopGain.gain;
      var nv = g.value + (tgt - g.value) * Math.min(1, (dt || 0.016) * 4);
      g.value = nv;
    } catch (eG) {}
    /* ушли далеко — источник можно отпустить */
    if (!st.on && loopGain && loopGain.gain.value < 0.005) stopLoop();
  }

  /* ---------- СОЛО/ВКЛАДКИ: локальный тик (та же математика, что у сервера) ---------- */

  function persistLocal() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ on: st.on, inn: st.in,
        out: st.out, prog: st.prog }));
    } catch (eLs) {}
  }
  function loadLocal() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      var j = JSON.parse(raw);
      if (!j) return;
      st.on = j.on ? 1 : 0;
      if (j.inn) st.in = j.inn;
      if (j.out) st.out = j.out;
      if (j.prog) st.prog = j.prog;
      normSt();
    } catch (eLs2) {}
  }
  function sendLocal() {
    /* вкладки: разослать состояние (как печка шлёт 'fust' напрямую);
       ключи те же, что у сервера — on/in/out/prog */
    try { BrixNet.send({ t: 'recst', st: { on: st.on, in: st.in, out: st.out,
      prog: st.prog } }); } catch (eS) {}
  }
  setInterval(function () {
    if (mode() === 'server') return;          // в сервер-режиме тикает server.js
    if (!st.on) return;
    var changed = false;
    var any = false;
    for (var i = 0; i < SLOTS; i++) {
      var s = st.in[i];
      if (!s) continue;
      any = true;
      var def = RECYCLE[s.item];
      var k = Math.min(def.batch, s.n);
      st.prog[i] = (st.prog[i] || 0) + 1;      // шаг 1 с
      var need = def.time * k;
      if (st.prog[i] >= need) {
        var outm = REC_OUT[s.item];
        for (var om in outm) {
          st.out[om] = (st.out[om] | 0) + outm[om] * k;
        }
        s.n -= k;
        st.prog[i] = 0;
        if (s.n <= 0) { st.in[i] = null; st.prog[i] = 0; }
        changed = true;
      }
    }
    if (!any) applyOn(0);                      // всё переработано — сама гаснет
    if (changed || !st.on) {
      if (mode() === 'tabs') sendLocal();
      persistLocal();
      if (isOpen()) refresh();
    }
  }, 1000);

  /* ---------- ОТКРЫТИЕ / ЗАКРЫТИЕ ---------- */

  function isOpen() { return !!(root && !root.classList.contains('hidden')); }

  function open() {
    ensure();
    lastOpen = performance.now();
    root.classList.remove('hidden');
    refresh();
    if (document.pointerLockElement) document.exitPointerLock();
    if (window.BrixSfx) BrixSfx.play('uiClick', { volume: 0.3, jitter: 0 });
  }

  function close() {
    if (!isOpen()) return;
    root.classList.add('hidden');
    /* ✅ v0.9.2: клик по выходу — звук интерфейса (ui_click владельца) */
    if (window.BrixSfx) BrixSfx.play('uiClick', { volume: 0.45, jitter: 0 });
    var canvas = document.querySelector('#gameMount canvas');
    if (canvas && window.BrixGame && BrixGame.state.phase === 'playing') {
      try {
        var p = canvas.requestPointerLock();
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }
  }

  function shutdown() {
    close();
    if (root) root.classList.add('hidden');
    stopLoop();
  }

  /* старт: локальное состояние из localStorage (соло/вкладки) */
  loadLocal();
  if (st.on) {
    if (window.BrixCity && BrixCity.setRecyclerGlow) BrixCity.setRecyclerGlow(true);
    /* луп догонит в tickAudio, когда контекст звука будет готов */
  }

  return {
    open: open,
    close: close,
    isOpen: isOpen,
    tog: tog,
    refresh: refresh,
    onRecst: onRecst,
    applySnapshot: applySnapshot,
    deny: deny,
    tickAudio: tickAudio,
    shutdown: shutdown
  };
})();
