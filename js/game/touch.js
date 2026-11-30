// ============================================================
//  brix • js/game/touch.js
//  ✅ v0.9.6 МОБИЛЬНОЕ УПРАВЛЕНИЕ 2.0 — ПОЛНАЯ ПЕРЕРАБОТКА:
//  1. ПЛАВАЮЩИЙ ДЖОЙСТИК: касание в ЛЕВОЙ ПОЛОВИНЕ экрана рождает
//     стик ПОД ПАЛЬЦЕМ (как в PUBG/Call of Duty Mobile) — не надо
//     целиться в маленький круг в углу. В покое виден полупрозрачный
//     «хвост»-подсказка на привычном месте.
//  2. ИСПРАВЛЕНА ИНВЕРСИЯ ВПЕРЁД/НАЗАД старого стика (пуш вверх
//     когда-то ехал назад — знак vec.y был перепутан с осями экрана).
//  3. АВТО-БЕГ: выжал стик почти до края вперёд — бег включился сам
//     (кнопка БЕГ по-прежнему есть: бег в любую сторону).
//  4. ПРИЦЕЛ — ТЮНИНГ-ТОГГЛ: одно касание включило, второе выключило
//     (держать палец на кнопке больше не нужно — палец нужен для камеры).
//  5. КАМЕРА МНОГОПАЛЬЦЕВАЯ: крутят ВСЕ пальцы на свободной части
//     экрана одновременно (палец на стике + два листают — ок), без
//     лагов (только transform, дельты по каждому пальцу).
//  6. КНОПКА F ПОДСКАЗЫВАЕТ: горит ЯНТАРНЫМ, когда прицел наведён на
//     дверь/замок/сундук/печку/верстак/труп/аирдроп/тыкву — видно,
//     ЧТО можно открыть, не тыкая вслепую.
//  7. ВИБРО-ОТКЛИК кнопок (Android), запрет контекстного меню и
//     системных жестов (pull-to-refresh) на экране игры.
//  8. ЧУВСТВИТЕЛЬНОСТЬ КАМЕРЫ хранится (localStorage brixTouchSens),
//     API BrixTouch.setSens(v)/getSens() — диапазон 0.4..2.2.
//  АДАПТАЦИЯ ПОД ЛЮБОЙ ЭКРАН: clamp() от vmin, safe-area вырезы,
//  портрет и альбом. Включается АВТОМАТИЧЕСКИ на тач-устройствах в
//  фазе playing (принудительно: localStorage.brixTouch = '1').
//  pointer lock на телефоне не нужен: гейворлд считает игру
//  «залоченной», пока BrixTouch.isActive() (управление включено).
// ============================================================
window.BrixTouch = (function () {
  'use strict';

  var isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  var forced = false;
  try { forced = localStorage.getItem('brixTouch') === '1'; } catch (e) {}

  var root = null, lookLayer = null, joyZone = null, base = null, knob = null;
  var built = false, visible = false;
  var tapped = false;   // первый «включающий» клик в текущей сессии игры

  /* ---------- ДЖОЙСТИК (плавающий) ---------- */
  var joyId = null, joyCX = 0, joyCY = 0, joyR = 62;
  var vec = { x: 0, y: 0 };
  /* ---------- КАМЕРА: ВСЕ пальцы вне кнопок/стика ---------- */
  var looks = {};       // touchId -> {x, y}
  /* ---------- тогглы ---------- */
  var runToggle = false;   // кнопка БЕГ (бег в любую сторону)
  var shiftSent = false;   // ShiftLeft реально зажат нами (единый менеджер)
  var aimOn = false;       // ПРИЦ — тоггл
  var fGlow = false;       // F доступно (подсветка)

  var SENS_DEF = 1;
  var sens = SENS_DEF;
  try {
    var s0 = parseFloat(localStorage.getItem('brixTouchSens'));
    if (s0 >= 0.4 && s0 <= 2.2) sens = s0;
  } catch (e) {}

  var btnEls = {};             // data-act -> элемент (подсветка тогглов)
  var fTimer = null;           // опрос «F доступно?» (6 Гц)

  var CSS = [
    '#brixTouch{position:fixed;inset:0;z-index:60;pointer-events:none;display:none;',
    'font-family:inherit;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}',
    '#brixTouch.btx-on{display:block}',
    /* слой камеры: ловит свайпы на всей свободной площади */
    '#btxLook{position:absolute;inset:0;pointer-events:auto;touch-action:none}',
    /* зона плавающего джойстика — левая половина, над слоем камеры */
    '#btxJoyZone{position:absolute;left:0;top:16%;bottom:0;width:46%;',
    'pointer-events:auto;touch-action:none}',
    /* сам стик: только ВИЗУАЛ, касания ловит зона */
    '#btxJoyBase{position:absolute;width:var(--btxJoyS);height:var(--btxJoyS);',
    'border-radius:50%;pointer-events:none;opacity:.32;',
    'background:rgba(20,23,22,.30);border:2px solid rgba(242,234,214,.30);',
    'transition:opacity .18s}',
    '#btxJoyBase.btx-live{opacity:.62;transition:none}',
    '#btxKnob{position:absolute;left:50%;top:50%;width:44%;height:44%;',
    'margin-left:-22%;margin-top:-22%;border-radius:50%;',
    'background:rgba(242,234,214,.68);box-shadow:0 2px 12px rgba(0,0,0,.5);',
    'transform:translate(0,0);will-change:transform}',
    /* ---------- КНОПКИ ---------- */
    '.btx-btn{pointer-events:auto;touch-action:none;box-sizing:border-box;',
    'display:flex;flex-direction:column;align-items:center;justify-content:center;',
    'width:var(--btxBtn);height:var(--btxBtn);border-radius:50%;',
    'background:rgba(20,23,22,.52);border:2px solid rgba(242,234,214,.36);',
    'color:#f2ead6;font-weight:700;font-size:calc(var(--btxBtn)*.26);',
    'text-align:center;line-height:1.08;letter-spacing:.02em;',
    'box-shadow:0 2px 12px rgba(0,0,0,.45);padding:0;',
    'transition:background .08s,border-color .08s}',
    '.btx-btn small{font-size:calc(var(--btxBtn)*.20);font-weight:600;opacity:.75;}',
    '.btx-btn:active,.btx-btn.btx-hot{background:rgba(242,234,214,.30)}',
    '.btx-btn.btx-on{border-color:#e0a33c;background:rgba(224,163,60,.34)}',
    /* F «прицелом что-то открыто» — янтарная пульсация */
    '.btx-btn.btx-avail{border-color:#ffcf70;background:rgba(255,196,64,.30);',
    'box-shadow:0 0 14px rgba(255,196,64,.55)}',
    '.btx-big{width:calc(var(--btxBtn)*1.55);height:calc(var(--btxBtn)*1.55);',
    'font-size:calc(var(--btxBtn)*.32)}',
    '.btx-sm{width:calc(var(--btxBtn)*.78);height:calc(var(--btxBtn)*.78);',
    'font-size:calc(var(--btxBtn)*.26)}',
    /* правая боевая группа */
    '#btxMain{position:absolute;right:calc(14px + env(safe-area-inset-right));',
    'bottom:calc(16px + env(safe-area-inset-bottom));',
    'display:grid;grid-template-columns:auto auto auto;gap:calc(var(--btxBtn)*.24);',
    'align-items:end;justify-items:end;pointer-events:none}',
    '#btxMain > *{pointer-events:auto}',
    /* УДАР — нижний ПРАВЫЙ угол (под большим пальцем), ПРЫЖ над ним */
    '#btxMain .btx-big{grid-column:3;grid-row:2}',
    /* левая служебная колонка (над подсказкой стика) */
    '#btxAux{position:absolute;left:calc(18px + env(safe-area-inset-left));',
    'bottom:calc(26px + env(safe-area-inset-bottom) + var(--btxJoyS));',
    'display:grid;grid-template-columns:repeat(3,auto);',
    'gap:calc(var(--btxBtn)*.24);pointer-events:none}',
    '#btxAux > *{pointer-events:auto}',
    /* пауза — правый верхний угол */
    '#btxPause{position:absolute;top:calc(12px + env(safe-area-inset-top));',
    'right:calc(12px + env(safe-area-inset-right));pointer-events:auto}',
    /* экран игры: никаких системных жестов и выделения */
    'body.brix-touch-ui{overscroll-behavior:none}',
    /* размеры под любой экран */
    '#brixTouch{--btxBtn:clamp(46px,9.5vmin,78px);',
    '--btxJoyS:clamp(120px,30vmin,215px)}',
    '@media (max-width:420px){#brixTouch{--btxBtn:clamp(44px,10.5vmin,64px)}}',
    '@media (max-height:420px){',
    '#btxMain{bottom:calc(10px + env(safe-area-inset-bottom))}',
    '#btxAux{bottom:calc(18px + env(safe-area-inset-bottom) + var(--btxJoyS))}}'
  ].join('\n');

  function anyUiOpen() {
    var inv = window.BrixInventory && BrixInventory.get();
    if (inv && inv.isOpen) return true;
    if (window.BrixLootMenu && BrixLootMenu.isOpen()) return true;
    if (window.BrixMiniMenu && BrixMiniMenu.isAnyOpen()) return true;
    if (window.BrixCraft && BrixCraft.isOpen()) return true;
    if (window.BrixAdmin && BrixAdmin.isOpen()) return true;
    if (window.BrixBuilding && BrixBuilding.isMenuOpen && BrixBuilding.isMenuOpen()) return true;
    if (window.BrixBuilding && BrixBuilding.isUiBlocked && BrixBuilding.isUiBlocked()) return true;
    return false;
  }

  /* вибро-отклик (Android; iOS тихо игнорирует) */
  function buzz(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }

  function build() {
    if (built) return;
    built = true;
    var st = document.createElement('style');
    st.id = 'btxStyle';
    st.textContent = CSS;
    document.head.appendChild(st);

    root = document.createElement('div');
    root.id = 'brixTouch';
    root.innerHTML =
      '<div id="btxLook"></div>' +
      '<div id="btxJoyZone"></div>' +
      '<div id="btxJoyBase"><div id="btxKnob"></div></div>' +
      '<div id="btxAux">' +
        '<button class="btx-btn" data-act="use">F</button>' +
        '<button class="btx-btn" data-act="craft">КРАФТ</button>' +
        '<button class="btx-btn" data-act="inv">СУМКА</button>' +
        '<button class="btx-btn" data-act="build">СТРОЙ</button>' +
        '<button class="btx-btn" data-act="reload">R</button>' +
        '<button class="btx-btn" data-act="crouch">СИД</button>' +
        '<button class="btx-btn" data-act="chat">ЧАТ</button>' +
      '</div>' +
      '<div id="btxMain">' +
        '<button class="btx-btn" data-act="run">БЕГ</button>' +
        '<button class="btx-btn" data-act="aim">ПРИЦ</button>' +
        '<button class="btx-btn" data-act="jump">ПРЫЖ</button>' +
        '<button class="btx-btn btx-big" data-act="attack">УДАР</button>' +
      '</div>' +
      '<button class="btx-btn btx-sm" id="btxPause" data-act="pause">II</button>';
    document.body.appendChild(root);
    knob = root.querySelector('#btxKnob');
    base = root.querySelector('#btxJoyBase');
    joyZone = root.querySelector('#btxJoyZone');
    lookLayer = root.querySelector('#btxLook');
    Array.prototype.forEach.call(root.querySelectorAll('.btx-btn'), function (b) {
      btnEls[b.dataset.act] = b;
    });
    parkBase();

    /* ---------- ПЛАВАЮЩИЙ ДЖОЙСТИК (левая зона) ---------- */
    joyZone.addEventListener('touchstart', function (e) {
      e.preventDefault();
      if (joyId !== null) {
        /* второй палец в левой зоне — отдадим его КАМЕРЕ (не «мёртвый») */
        for (var i2 = 0; i2 < e.changedTouches.length; i2++) {
          var t2 = e.changedTouches[i2];
          if (t2.identifier !== joyId) {
            looks[t2.identifier] = { x: t2.clientX, y: t2.clientY };
          }
        }
        return;
      }
      var t = e.changedTouches[0];
      joyId = t.identifier;
      var s = base.offsetWidth || 130;
      joyR = s / 2;
      /* стик рождается ПОД ПАЛЬЦЕМ (центр базы = точка касания) */
      joyCX = t.clientX;
      joyCY = t.clientY;
      base.classList.add('btx-live');
      placeBase(t.clientX, t.clientY);
      moveKnob(t.clientX, t.clientY);
      buzz(6);
    }, { passive: false });

    /* ---------- КАМЕРА: свайпы по всей свободной площади ---------- */
    lookLayer.addEventListener('touchstart', function (e) {
      e.preventDefault();
      /* первый тап по «пустому» экрану = клик по канвасу: на телефоне это
         включает игру (гейворлд считает её залоченной) и играет звук UI */
      var cv = canvasEl();
      if (cv && !tapped) {
        cv.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        tapped = true;
      }
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        looks[t.identifier] = { x: t.clientX, y: t.clientY };
      }
    }, { passive: false });

    /* движение всех пальцев обрабатывает root (не перегружаем слои) */
    root.addEventListener('touchmove', function (e) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (t.identifier === joyId) {
          e.preventDefault();
          moveKnob(t.clientX, t.clientY);
        } else if (looks[t.identifier]) {
          e.preventDefault();
          var p = looks[t.identifier];
          var dx = t.clientX - p.x, dy = t.clientY - p.y;
          p.x = t.clientX; p.y = t.clientY;
          var c = controlsRef();
          if (c && c.touchLook) c.touchLook(dx * sens, dy * sens);
        }
      }
    }, { passive: false });

    function endTouch(e) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (t.identifier === joyId) {
          joyId = null;
          vec.x = 0; vec.y = 0;
          knob.style.transform = 'translate(0,0)';
          base.classList.remove('btx-live');
          parkBase();
          if (!runToggle) shift(false);   // авто-бег гаснет со стиком
        }
        delete looks[t.identifier];
      }
    }
    root.addEventListener('touchend', endTouch);
    root.addEventListener('touchcancel', endTouch);

    /* длинный тап — никакого системного меню копирования */
    root.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    /* подсветка F: опрос 6 Гц (лучи дешёвые, раз в ~160 мс) */
    fTimer = setInterval(fPoll, 160);

    /* ---------- КНОПКИ ---------- */
    Array.prototype.forEach.call(root.querySelectorAll('.btx-btn'), function (b) {
      var act = b.dataset.act;
      b.addEventListener('touchstart', function (e) {
        e.preventDefault();
        e.stopPropagation();
        b.classList.add('btx-hot');
        press(act, true, b);
      }, { passive: false });
      b.addEventListener('touchend', function (e) {
        e.preventDefault();
        e.stopPropagation();
        b.classList.remove('btx-hot');
        press(act, false, b);
      }, { passive: false });
      b.addEventListener('touchcancel', function (e) {
        b.classList.remove('btx-hot');
        press(act, false, b);
      });
    });
    console.log('[BrixTouch] мобильное управление 2.0 готово (сенса ' +
      sens.toFixed(2) + ')');
  }

  /* база стика в «парковке» (подсказка на привычном месте) */
  function parkBase() {
    if (!base) return;
    base.style.left = '';
    base.style.top = '';
    base.style.right = '';
    base.style.bottom = '';
    base.style.left = 'calc(26px + env(safe-area-inset-left))';
    base.style.bottom = 'calc(30px + env(safe-area-inset-bottom))';
  }
  /* база под пальцем — ЦЕЛИКОМ на экране (clamp левого-верхнего угла) */
  function placeBase(x, y) {
    if (!base) return;
    var s = base.offsetWidth || 130;
    var half = s / 2;
    var x0 = Math.max(4, Math.min(window.innerWidth - s - 4, x - half));
    var y0 = Math.max(4, Math.min(window.innerHeight - s - 4, y - half));
    base.style.left = x0 + 'px';
    base.style.top = y0 + 'px';
    base.style.bottom = '';
  }

  function moveKnob(x, y) {
    var dx = x - joyCX, dy = y - joyCY;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > joyR) { dx = dx / d * joyR; dy = dy / d * joyR; }
    /* МЕРТВАЯ ЗОНА 8% в центре — стик не «дрожит» */
    vec.x = dx / joyR;
    vec.y = dy / joyR;   // ВНИЗ экрана = назад (как W/S: вперед = отрицательный)
    if (Math.abs(vec.x) < 0.08 && Math.abs(vec.y) < 0.08) { vec.x = 0; vec.y = 0; }
    knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    /* АВТО-БЕГ: стик почти до края вперёд и почти без вбок */
    if (!runToggle) {
      shift(vec.y < -0.92 && Math.abs(vec.x) < 0.35);
    }
  }

  function controlsRef() {
    return window.__brixControls || null;
  }

  /** синтетическое нажатие клавиши (E/Q/Z/F/R/M/C — все меню слушают keydown).
      Диспетчимся на DOCUMENT: часть слушателей висит на document (крафт),
      часть — на window (управление); событие всплывает document → window,
      поэтому получают его ВСЕ */
  function key(code, down) {
    var ev = new KeyboardEvent(down ? 'keydown' : 'keyup',
      { code: code, bubbles: true, cancelable: true });
    document.dispatchEvent(ev);
  }

  /* ЕДИНЫЙ менеджер Shift (бег): кнопка БЕГ и авто-бег стика не
     спорят за клавишу — кто-то один зажимает */
  function shift(v) {
    v = !!v;
    if (v === shiftSent) return;
    shiftSent = v;
    key('ShiftLeft', v);
  }

  function canvasEl() {
    return document.querySelector('#gameMount canvas');
  }

  function mouse(btn, down) {
    var cv = canvasEl();
    if (!cv) return;
    var w = window.innerWidth / 2, h = window.innerHeight / 2;
    cv.dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup',
      { button: btn, bubbles: true, clientX: w, clientY: h }));
  }

  /** нажатие/отпускание кнопки действия */
  function press(act, down, el) {
    switch (act) {
      case 'attack':
        if (down) buzz(9);
        mouse(0, down);                 // ЛКМ: удар/выстрел/бросок/постройка
        break;
      case 'aim':
        /* ✅ 2.0: ПРИЦ — ТЮНИНГ-ТОГГЛ: тап включил, тап выключил */
        if (down) {
          aimOn = !aimOn;
          if (el) el.classList.toggle('btx-on', aimOn);
          mouse(2, aimOn);
          buzz(aimOn ? 14 : 5);
        }
        break;
      case 'jump':
        if (down) {
          buzz(6);
          key('Space', true);
          setTimeout(function () { key('Space', false); }, 160);
        }
        break;
      case 'run':
        /* ✅ 2.0: БЕГ — тоггл через ЕДИНЫЙ менеджер Shift (не конфликтует
           с авто-бегом стика) */
        if (down) {
          runToggle = !runToggle;
          shift(runToggle);
          if (el) el.classList.toggle('btx-on', runToggle);
          buzz(runToggle ? 14 : 5);
        }
        break;
      case 'crouch':
        if (down) { buzz(6); key('KeyC', true); setTimeout(function () { key('KeyC', false); }, 60); }
        break;
      case 'use':      if (down) { buzz(6); key('KeyF', true); setTimeout(function () { key('KeyF', false); }, 60); } break;
      case 'craft':    if (down) { buzz(6); key('KeyQ', true); setTimeout(function () { key('KeyQ', false); }, 60); } break;
      case 'inv':      if (down) { buzz(6); key('KeyE', true); setTimeout(function () { key('KeyE', false); }, 60); } break;
      case 'build':    if (down) { buzz(6); key('KeyZ', true); setTimeout(function () { key('KeyZ', false); }, 60); } break;
      case 'reload':   if (down) { buzz(6); key('KeyR', true); setTimeout(function () { key('KeyR', false); }, 60); } break;
      case 'pause':    if (down) { buzz(6); key('KeyM', true); setTimeout(function () { key('KeyM', false); }, 60); } break;
      /* ЧАТ на тач-экране — открыть строку ввода */
      case 'chat':     if (down && window.BrixChat) BrixChat.show(true); break;
    }
  }

  /* ---------- ПОДСВЕТКА F: «прицелом что-то открыто» ---------- */
  function fTarget() {
    if (!isActive()) return false;
    var B = window.BrixBuilding;
    if (B) {
      /* дверь/замок — ПРОБА без действия (aimCheck-луч) */
      if (B.interactAvail && B.interactAvail()) return true;
      if (B.chestAim && B.chestAim()) return true;
      if (B.furnaceAim && B.furnaceAim()) return true;
      if (B.workbenchAim && B.workbenchAim()) return true;
    }
    var c = controlsRef();
    var pos = c && c.position;
    if (pos) {
      if (window.BrixAirdrop && BrixAirdrop.nearest &&
          BrixAirdrop.nearest(pos, 4.2)) return true;
      if (window.BrixVines && BrixVines.nearest &&
          BrixVines.nearest(pos, 4.2) >= 0) return true;
      if (window.BrixCorpses && BrixCorpses.nearest &&
          BrixCorpses.nearest(pos, 3.2)) return true;
    }
    return false;
  }
  function fPoll() {
    if (!built || !visible) return;
    var on = false;
    try { on = fTarget(); } catch (e) {}
    if (on !== fGlow) {
      fGlow = on;
      if (btnEls.use) btnEls.use.classList.toggle('btx-avail', on);
    }
  }

  /** аналоговый вектор джойстика {x: -1..1 (вбок), y: -1..1 (вперёд)}
      (вперёд = ОТРИЦАТЕЛЬНЫЙ y — как W в controls.update) */
  function moveVec() { return vec; }

  /** управление активно? (тач-устройство + играем + controls включён —
      controls.enabled уже ложный при смерти/открытых меню/замке) */
  function isActive() {
    if (!isTouch && !forced) return false;
    if (!visible) return false;
    if (anyUiOpen()) return false;
    if (!window.BrixGame || BrixGame.state.phase !== 'playing') return false;
    var c = window.__brixControls;
    if (!c || !c.enabled) return false;
    return true;
  }

  /** вызывается из цикла гейворлда каждый кадр — дёшево */
  function sync() {
    var want = isTouch || forced;
    var phaseOk = !!window.BrixGame && BrixGame.state.phase === 'playing';
    if (!phaseOk) tapped = false;   // новая сессия — снова нужен включающий тап
    var c = window.__brixControls;
    var show = want && phaseOk && !!(c && c.enabled) && !anyUiOpen();
    /* класс на body — наградная полка поднимается НАД боевыми кнопками */
    try {
      document.body.classList.toggle('brix-touch-ui', want && phaseOk);
    } catch (eB) {}
    if (show !== visible) {
      visible = show;
      if (!built && show) build();
      if (built) root.classList.toggle('btx-on', show);
      if (!show) {   // на всякий случай сбросить зажатое
        vec.x = 0; vec.y = 0; joyId = null;
        looks = {};
        base.classList.remove('btx-live');
        parkBase();
        if (aimOn) { aimOn = false; mouse(2, false);
          if (btnEls.aim) btnEls.aim.classList.remove('btx-on'); }
        if (runToggle) { runToggle = false; shift(false);
          if (btnEls.run) btnEls.run.classList.remove('btx-on'); }
        else shift(false);
        if (btnEls.use) btnEls.use.classList.remove('btx-avail');
        fGlow = false;
      }
    }
  }

  /* сенса камеры 0.4..2.2 (1 = базовая 0.0042 рад/пиксель) */
  function setSens(v) {
    v = Math.max(0.4, Math.min(2.2, Number(v) || SENS_DEF));
    sens = v;
    try { localStorage.setItem('brixTouchSens', String(v)); } catch (e) {}
    return sens;
  }

  return {
    sync: sync,
    isActive: isActive,
    moveVec: moveVec,
    isTouchDevice: function () { return isTouch || forced; },
    setSens: setSens,
    getSens: function () { return sens; }
  };
})();
