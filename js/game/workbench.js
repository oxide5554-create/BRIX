// ============================================================
//  brix • js/game/workbench.js
//  ✅ v0.9.9 ВЕРСТАК — дерево технологий ПЕРЕПИСАНО ПО РЕФЕРЕНСУ
//  ИГРОКА (Qwen_html_20261128.html, «Rust Workbench — Tech Tree»):
//  · плитки 116×116 на общем полотне 2100×1150, СТАТУСЫ как в
//    референсе: изучено — ЗЕЛЁНАЯ плитка, не изучено — тёмная с
//    ЗАМКОМ и серой иконкой, выбранная — белая рамка с подсветкой;
//  · ПРОВОДА-ЛИНИИ SVG от родителя к предмету (серые → зелёные,
//    когда оба конца изучены) — в старой версии веток почти не было
//    и линии не рисовались;
//  · МЕХАНИКА ИЗУЧЕНИЯ ЦЕПОЧКОЙ как в референсе: «ИЗУЧИТЬ» покупает
//    ВЕСЬ путь от корня (Предмет + Ветка = ИТОГО), родительский
//    гейт «сначала изучи предыдущий» убран — как в референсе;
//  · ВЕСЬ ТЕКСТ НА РУССКОМ (панель, кнопки, подсказки, тосты) —
//    переключение lang больше не ломает окно;
//  · валюта — НАША ИКОНКА assets/icons/scrap.png вместо смайла ⚙️;
//  · hover-подпись под плиткой: «Название · цена» (как в референсе);
//  · зум-кнопки +/− и строка подсказки снизу (как в референсе);
//  · ✅ ФИКС КРАША «Cannot read properties of undefined (reading
//    'id')» (workbench.js:390): select() считал chain[0].id у УЖЕ
//    изученного предмета (цепочка пуста → undefined). Из-за краша
//    после каждого изучения панель/плитки не перерисовывались и
//    выглядело так, будто предметы «снова закрылись». Теперь пустая
//    цепочка обрабатывается: ИТОГО = цена предмета, кнопка «ИЗУЧЕНО»;
//  · ✅ wbresok больше не выкидывает исключение и аккуратно
//    перерисовывает панель; welcome МЕРЖИТ локальные изучения с
//    серверными (сервер — авторитет, но пустой локальный список не
//    затирает то, что сервер ещё не видел);
//  · ✅ слушаем и 'wbresden', и 'wbresdeny' (сервер отвечал
//    'wbresdeny' — отказ не показывался игроку);
//  · изучения хранятся: сервер (players.json по BRIX-ID) + локально.
//  Гейт крафта прежний: НЕ изученный предмет КРАФТИТЬ НЕЛЬЗЯ
//  (canCraft проверяется в craft.js). API модуля не менялось.
//  ============================================================
window.BrixWorkbench = (function () {
  'use strict';

  /* ================= ДАННЫЕ ДЕРЕВА =================
     id — id РЕЦЕПТА из craft.js (гейт крафта) и сервера
     (WB_RESEARCH_IDS в server.js — списки должны совпадать!)
     p — родитель в дереве (провод рисуется от него), x/y — плитка
     на полотне (координаты как в референсе: ряды 40/225/410/595/780/965)
     cost — цена изучения в металлоломе */
  var TREE = [
    // --- ВЕТКА 1: ИНСТРУМЕНТЫ И МЕДИЦИНА (кирка → топор → шприц) ---
    { id: 'ironPickaxe', name: 'Железная кирка', cat: 'tool',
      icon: 'assets/icons/pickaxe.png', cost: 25, p: null, x: 110, y: 40,
      desc: 'Быстро крошит камень, железо и серу. Каменная кирка отдыхает.' },
    /* ✅ v0.6.1 БУР — вершина ветки инструментов: ломает камень/железо/
       серу ЗА СЕКУНДЫ (зажми ЛКМ — 20 единиц в секунду, жила камня за ~3 с).
       ✅ v0.6.2: бур ломает ВСЁ — бочки, дома и УБИВАЕТ ИГРОКОВ, и работает
       даже по воздуху (мотор и тряска при зажатой ЛКМ без цели) */
    { id: 'drill', name: 'Бур', cat: 'tool',
      icon: 'assets/icons/drill.png', cost: 40, p: 'ironPickaxe', x: 110, y: 225,
      desc: 'Пневматический отбойник: зажми ЛКМ — крошит камень, железо, серу, бочки и ДОМА, убивает игроков. Работает даже в воздухе. В разы быстрее железной кирки.' },
    { id: 'ironAxe', name: 'Железный топор', cat: 'tool',
      icon: 'assets/icons/iron_axe.png', cost: 25, p: 'ironPickaxe', x: 260, y: 225,
      desc: 'В два раза больше древесины с каждого удара по дереву.' },
    { id: 'syringe', name: 'Шприц', cat: 'tool',
      icon: 'assets/icons/syringe.png', cost: 20, p: 'ironAxe', x: 410, y: 410,
      desc: '+40 ХП за укол. Игла и корпус из металлолома и метал фрагментов.' },

    // --- ВЕТКА 2: КОМПОНЕНТЫ И БЛИЖНИЙ БОЙ (труба → пружина) ---
    { id: 'pipe', name: 'Труба', cat: 'comp',
      icon: 'assets/icons/pipe.png', cost: 10, p: null, x: 110, y: 595,
      desc: 'Основа любого ствола: калаш, томпсон и дробовик без неё никак.' },
    { id: 'spring', name: 'Пружина', cat: 'comp',
      icon: 'assets/icons/spring.png', cost: 10, p: 'pipe', x: 260, y: 780,
      desc: 'УСМ и затвор: нужна калашу, томпсону и дробовику.' },

    // --- ВЕТКА 3: ОРУЖИЕ (револьвер → дробовик → томпсон → калаш) ---
    { id: 'revolver', name: 'Револьвер', cat: 'weapon',
      icon: 'assets/icons/revolver.png', cost: 30, p: null, x: 880, y: 40,
      desc: 'Шесть патронов, надёжный спутник новичка.' },
    { id: 'shotgun', name: 'Дробовик', cat: 'weapon',
      icon: 'assets/icons/shotgun.png', cost: 50, p: 'revolver', x: 1180, y: 410,
      desc: 'Дробь в упор решает. Две трубы, пружина и метал.' },
    { id: 'thompson', name: 'Томпсон', cat: 'weapon',
      icon: 'assets/icons/thompson.png', cost: 75, p: 'shotgun', x: 1330, y: 595,
      desc: 'Скорострельный пистолет-пулемёт. Патроны — винтовочные.' },
    { id: 'rifleAk', name: 'Калаш', cat: 'weapon',
      icon: 'assets/icons/rifle_ak.png', cost: 100, p: 'thompson', x: 1480, y: 780,
      desc: 'Главная винтовка: труба, корпус АК, пружины и много металлолома.' },

    // --- ВЕТКА 4: БОЕПРИПАСЫ И ВЗРЫВЧАТКА (от своих стволов) ---
    { id: 'ammoPistol', name: 'Патроны (пистолетные)', cat: 'ammo',
      icon: 'assets/icons/ammo_pistol.png', cost: 15, p: 'revolver', x: 1780, y: 225,
      desc: '12 пороха + 4 фрагмента → 24 патрона. Для револьвера.' },
    { id: 'shotgunShell', name: 'Патрон дробовика', cat: 'ammo',
      icon: 'assets/icons/shotgun_shell.png', cost: 15, p: 'shotgun', x: 1780, y: 410,
      desc: '4 пороха + 6 метал фрагментов → 2 патрона. Без изучения дробовик беззащитен.' },
    { id: 'rifleBullet', name: 'Патрон калаша', cat: 'ammo',
      icon: 'assets/icons/rifle_bullet.png', cost: 20, p: 'thompson', x: 1780, y: 595,
      desc: '10 пороха + 8 фрагментов → 12 патронов. Для калаша и томпсона.' },
    { id: 'c4', name: 'С4', cat: 'ammo',
      icon: 'assets/icons/c4.png', cost: 125, p: 'rifleAk', x: 1930, y: 780,
      desc: 'Заряд для чужих стен: 100 пороха, скрап и метал. Взрыв — 400 хп постройкам.' }
  ];

  var T = 116;                       // размер плитки (как в референсе)
  var WORLD_W = 2100, WORLD_H = 1150;

  /* ---------- состояние изучений ---------- */
  function researched() {
    try {
      return (window.BrixState && BrixState.data && BrixState.data.wbres) || [];
    } catch (e) { return []; }
  }
  function isResearched(id) {
    return researched().indexOf(id) !== -1;
  }
  /** гейт крафта: рецепт вне дерева — крафтить можно; в дереве —
      только если изучен (даже при всех ресурсах!) */
  function canCraft(recipeId) {
    var inTree = false;
    for (var i = 0; i < TREE.length; i++) if (TREE[i].id === recipeId) { inTree = true; break; }
    return !inTree || isResearched(recipeId);
  }
  function byId(id) {
    for (var i = 0; i < TREE.length; i++) if (TREE[i].id === id) return TREE[i];
    return null;
  }
  function markResearched(id) {
    if (!window.BrixState) return;
    var arr = BrixState.data.wbres || (BrixState.data.wbres = []);
    if (arr.indexOf(id) === -1) arr.push(id);
    BrixState.save();
  }

  /* ---------- сервисные ---------- */
  function assetURL(u) {
    return window.BrixAsset ? BrixAsset(u) : u;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function scrapCount() {
    /* countItem живёт на ЭКЗЕМПЛЯРЕ инвентаря (BrixInventory.get()), не на модуле */
    var iv = (window.BrixInventory && BrixInventory.get && BrixInventory.get()) || null;
    return (iv && iv.countItem) ? iv.countItem('scrap') : 0;
  }
  function sfx(kind) {
    try { if (window.menuAudio) menuAudio[kind](); } catch (e) {}
  }
  function toast(msg, secs) {
    try { if (window.BrixHud) BrixHud.toast(msg, secs || 4); } catch (e) {}
  }
  var LOCK = '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 1 1 6 0v3H9zm3 4a1.7 1.7 0 0 1 1 3.1V19a1 1 0 1 1-2 0v-1.9a1.7 1.7 0 0 1 1-3.1z"/></svg>';
  /* ✅ НАША иконка металлолома (вместо смайла ⚙️) */
  var SCRAP_ICON = assetURL('assets/icons/scrap.png');
  function scrapImg(size) {
    return '<img src="' + esc(SCRAP_ICON) + '" alt="" draggable="false" style="width:' +
      size + 'px;height:' + size + 'px;object-fit:contain;vertical-align:-3px;margin:0 3px;">';
  }

  /* ---------- стили окна (один раз; палитра из референса) ---------- */
  var CSS =
    '#brixWorkbench{font-family:Oswald,\'Roboto Condensed\',Arial,sans-serif;}' +
    '#bwbViewport{position:absolute;inset:0;overflow:hidden;cursor:grab;touch-action:none;}' +
    '#bwbViewport.drag{cursor:grabbing;}' +
    '#bwbWorld{position:absolute;left:0;top:0;transform-origin:0 0;}' +
    '.bwb-wire{fill:none;stroke:#7d7d7d;stroke-width:3;opacity:.85;transition:stroke .35s;}' +
    '.bwb-wire.on{stroke:#97a64c;opacity:1;}' +
    '.bwb-node{position:absolute;width:' + T + 'px;height:' + T + 'px;border:2px solid #2f2f2f;' +
      'background:#101010;cursor:pointer;transition:filter .12s,border-color .12s;box-sizing:border-box;}' +
    '.bwb-node:hover{filter:brightness(1.15);}' +
    '.bwb-node.st-unlocked{background:#5b6136;border-color:#87905a;}' +
    '.bwb-node.st-locked{background:#494d2d;border-color:#565b33;}' +
    '.bwb-node.st-locked .bwb-ic{filter:grayscale(.55) brightness(.55);}' +
    '.bwb-node.sel{border-color:#f0f0dc!important;box-shadow:0 0 12px rgba(240,240,200,.3);}' +
    '.bwb-ic{width:100%;height:100%;display:flex;align-items:center;justify-content:center;pointer-events:none;}' +
    '.bwb-ic img{width:86px;height:86px;object-fit:contain;' +
      'filter:drop-shadow(0 5px 6px rgba(0,0,0,.55));pointer-events:none;}' +
    '.bwb-lockmask{position:absolute;inset:0;display:none;align-items:center;justify-content:center;' +
      'background:rgba(12,12,9,.42);pointer-events:none;}' +
    '.bwb-node.st-locked .bwb-lockmask{display:flex;}' +
    '.bwb-lockmask svg{width:34px;height:34px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.8));opacity:.95;}' +
    '.bwb-tag{position:absolute;top:calc(100% + 7px);left:50%;transform:translateX(-50%);' +
      'display:none;background:rgba(0,0,0,.88);color:#eee;font-size:12px;padding:3px 9px;' +
      'white-space:nowrap;z-index:9;border:1px solid #333;pointer-events:none;}' +
    '.bwb-node:hover .bwb-tag{display:block;}' +
    '@keyframes bwbPop{0%{box-shadow:0 0 0 0 rgba(200,225,130,.9);}' +
      '100%{box-shadow:0 0 0 16px rgba(200,225,130,0);}}' +
    '.bwb-node.just{animation:bwbPop .6s ease-out;}' +
    '.bwb-zoomers{position:absolute;right:14px;bottom:14px;z-index:5;display:flex;' +
      'flex-direction:column;gap:6px;}' +
    '.bwb-zoomers button{width:36px;height:36px;background:rgba(15,15,15,.85);color:#ddd;' +
      'border:1px solid #3a3a3a;font-size:18px;cursor:pointer;font-family:inherit;}' +
    '.bwb-zoomers button:hover{background:#2a2a2a;}';

  /* ---------- DOM окна ---------- */
  var root = null, world = null, svg = null, sel = null;
  var view = { x: 20, y: 30, z: 1 };
  var justTimers = {};

  function ensure() {
    if (root) return root;
    var st = document.createElement('style');
    st.id = 'bwbStyle';
    st.textContent = CSS;
    document.head.appendChild(st);

    root = document.createElement('div');
    root.id = 'brixWorkbench';
    root.className = 'hidden';
    root.style.cssText =
      'position:fixed;inset:0;z-index:66;background:rgba(8,8,7,0.9);' +
      'color:#d8d5c8;user-select:none;-webkit-user-select:none;';
    root.innerHTML =
      '<div style="position:absolute;top:14px;left:18px;display:flex;gap:10px;align-items:center;z-index:5;">' +
        '<span class="font-h" style="font-size:18px;letter-spacing:.14em;color:#e2572b;">ВЕРСТАК</span>' +
        '<span style="opacity:.6;font-size:12px;">ДЕРЕВО ТЕХНОЛОГИЙ · ESC — закрыть</span>' +
      '</div>' +
      '<div style="position:absolute;top:14px;right:64px;display:flex;gap:8px;align-items:center;' +
        'background:rgba(10,10,10,.82);border:1px solid #3a352c;padding:6px 12px;z-index:5;">' +
        '<img src="' + esc(SCRAP_ICON) + '" alt="" draggable="false" style="width:22px;height:22px;object-fit:contain;">' +
        '<span id="bwbScrap" style="font-size:17px;font-weight:700;color:#e8e4c9;min-width:40px;">0</span>' +
        '<span style="font-size:11px;opacity:.65;letter-spacing:.1em;">МЕТАЛЛОЛОМ</span>' +
      '</div>' +
      '<button id="bwbClose" class="font-h" style="position:absolute;top:12px;right:14px;' +
        'width:30px;height:30px;background:#3c3f3a;border:1px solid #565040;color:#fff;' +
        'font-size:13px;cursor:pointer;z-index:7;">✕</button>' +
      '<div id="bwbViewport"><div id="bwbWorld" style="width:' + WORLD_W + 'px;height:' +
        WORLD_H + 'px;"></div></div>' +
      '<div id="bwbHint" style="position:absolute;bottom:12px;left:50%;transform:translateX(-50%);' +
        'z-index:5;background:rgba(0,0,0,.6);color:#bbb;font-size:12px;padding:6px 14px;' +
        'border:1px solid #2b2b2b;">ЛКМ по предмету — инфо · тяни фон — прокрутка · колесо — масштаб</div>' +
      '<div class="bwb-zoomers"><button id="bwbZin" title="Приблизить">+</button>' +
        '<button id="bwbZout" title="Отдалить">−</button></div>' +
      '<div id="bwbPanel" style="position:absolute;top:0;right:-360px;width:340px;height:100%;' +
        'background:rgba(19,20,21,.96);border-left:1px solid #000;box-shadow:-12px 0 30px rgba(0,0,0,.5);' +
        'display:flex;flex-direction:column;padding:16px 18px 18px;transition:right .22s ease;z-index:6;color:#d8d8d8;">' +
        '<button id="bwbPClose" class="font-h" style="align-self:flex-end;background:none;border:none;' +
          'color:#cfcfcf;font-family:inherit;font-weight:700;font-size:14px;letter-spacing:1px;' +
          'cursor:pointer;display:flex;gap:7px;align-items:center;">' +
          '<span style="display:inline-flex;width:18px;height:18px;align-items:center;justify-content:center;' +
          'background:#3c3f3a;color:#fff;font-size:12px;">✕</span> ЗАКРЫТЬ</button>' +
        '<div style="display:flex;gap:12px;align-items:center;margin-top:22px;">' +
          '<div id="bwbPIcon" style="width:62px;height:62px;flex:none;display:flex;' +
          'align-items:center;justify-content:center;"></div>' +
          '<div id="bwbPName" class="font-h" style="font-size:19px;font-weight:700;color:#f2f2ea;"></div>' +
        '</div>' +
        '<div id="bwbPDesc" style="margin-top:16px;font-size:13.5px;color:#b3b3b3;line-height:1.45;"></div>' +
        '<div id="bwbPCraft" style="margin-top:12px;font-size:12.5px;color:#96968c;"></div>' +
        '<div style="margin-top:16px;background:#0e0f10;border:1px solid #26272a;padding:12px 14px;">' +
          '<div style="font-size:11px;letter-spacing:1.5px;color:#8a8a8a;font-weight:700;margin-bottom:9px;' +
            'display:flex;align-items:center;gap:6px;">ЦЕНА ИЗУЧЕНИЯ · ' + scrapImg(15) + 'МЕТАЛЛОЛОМ</div>' +
          '<div style="display:flex;justify-content:space-between;font-size:13.5px;padding:3px 0;color:#bdbdbd;">' +
            '<span>Предмет</span><b id="bwbCItem" style="color:#d3e06b;">0</b></div>' +
          '<div style="display:flex;justify-content:space-between;font-size:13.5px;padding:3px 0;color:#bdbdbd;">' +
            '<span>Ветка</span><b id="bwbCBranch" style="color:#d3e06b;">0</b></div>' +
          '<div style="display:flex;justify-content:space-between;font-size:13.5px;padding:3px 0;' +
            'border-top:1px solid #26272a;margin-top:6px;padding-top:8px;color:#bdbdbd;">' +
            '<span>Итого</span><b id="bwbCTotal" style="color:#d3e06b;">0</b></div>' +
        '</div>' +
        '<button id="bwbBtn" class="font-h" style="margin-top:auto;width:100%;padding:13px 0;border:none;' +
          'cursor:pointer;font-family:inherit;font-size:15px;font-weight:700;letter-spacing:1.5px;' +
          'background:#6a9a3d;color:#f0f7dd;">ИЗУЧИТЬ</button>' +
      '</div>';
    document.body.appendChild(root);

    world = root.querySelector('#bwbWorld');
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', WORLD_W); svg.setAttribute('height', WORLD_H);
    svg.style.cssText = 'position:absolute;left:0;top:0;';
    world.appendChild(svg);
    buildNodes();

    root.querySelector('#bwbClose').onclick = function () { close(); };
    root.querySelector('#bwbPClose').onclick = function () { deselect(); };
    root.querySelector('#bwbZin').onclick = function () {
      zoomAt(root.clientWidth / 2, root.clientHeight / 2, 1.2);
    };
    root.querySelector('#bwbZout').onclick = function () {
      zoomAt(root.clientWidth / 2, root.clientHeight / 2, 1 / 1.2);
    };

    /* перетаскивание полотна + колесо-масштаб (как в референсе) */
    var vp = root.querySelector('#bwbViewport');
    var drag = null;
    vp.addEventListener('mousedown', function (e) {
      if (e.target.closest('.bwb-node,#bwbPanel,.bwb-zoomers')) return;
      drag = { sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y };
      vp.classList.add('drag');
    });
    window.addEventListener('mousemove', wbMouseMove);
    window.addEventListener('mouseup', wbMouseUp);
    function wbMouseMove(e) {
      if (!drag) return;
      view.x = drag.ox + (e.clientX - drag.sx);
      view.y = drag.oy + (e.clientY - drag.sy);
      applyView();
    }
    function wbMouseUp() { drag = null; if (vp) vp.classList.remove('drag'); }
    vp.addEventListener('wheel', function (e) {
      e.preventDefault();
      zoomAt(e.clientX - vp.getBoundingClientRect().left,
             e.clientY - vp.getBoundingClientRect().top,
             e.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });

    root.querySelector('#bwbBtn').onclick = unlockSelected;

    /* ESC — закрыть (когда курсор свободен и окно открыто) */
    document.addEventListener('keydown', wbKeydown);
    return root;
  }
  function wbKeydown(e) {
    if (!isOpen()) return;
    if (e.code === 'Escape') {
      e.preventDefault(); e.stopImmediatePropagation();
      close();
    }
  }
  function applyView() {
    if (!world) return;
    world.style.transform =
      'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.z + ')';
  }
  function zoomAt(mx, my, f) {
    var s2 = Math.min(2, Math.max(0.4, view.z * f));
    var k = s2 / view.z;
    view.x = mx - (mx - view.x) * k;
    view.y = my - (my - view.y) * k;
    view.z = s2;
    applyView();
  }

  /* ---------- плитки и ПРОВОДА (как в референсе: SVG-линии от родителя) ---------- */
  function buildNodes() {
    if (!world) return;
    TREE.forEach(function (n) {
      /* провод от родителя: вниз, по «шине» на 34px выше ряда, к ребёнку */
      var p = n.p ? byId(n.p) : null;
      if (p) {
        var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        var x1 = p.x + T / 2, y1 = p.y + T, x2 = n.x + T / 2, y2 = n.y;
        var bus = y2 - 34;
        path.setAttribute('d', x1 === x2
          ? 'M ' + x1 + ' ' + y1 + ' L ' + x2 + ' ' + y2
          : 'M ' + x1 + ' ' + y1 + ' L ' + x1 + ' ' + bus + ' L ' + x2 + ' ' + bus +
            ' L ' + x2 + ' ' + y2);
        path.setAttribute('class', 'bwb-wire');
        svg.appendChild(path);
        n._wire = path;
      }
      var el = document.createElement('div');
      el.className = 'bwb-node';
      el.style.left = n.x + 'px';
      el.style.top = n.y + 'px';
      var ic = document.createElement('div');
      ic.className = 'bwb-ic';
      var img = document.createElement('img');
      img.src = assetURL(n.icon); img.alt = ''; img.draggable = false;
      ic.appendChild(img);
      el.appendChild(ic);
      var lm = document.createElement('div');
      lm.className = 'bwb-lockmask';
      lm.innerHTML = LOCK;
      el.appendChild(lm);
      var tag = document.createElement('div');
      tag.className = 'bwb-tag';
      tag.innerHTML = esc(n.name) + ' · ' + n.cost + scrapImg(13);
      el.appendChild(tag);
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        sfx('hover');
        select(n);
      });
      world.appendChild(el);
      n._el = el;
    });
    refresh();
  }

  function refresh() {
    TREE.forEach(function (n) {
      var done = isResearched(n.id);
      var el = n._el;
      if (!el) return;
      el.className = 'bwb-node ' + (done ? 'st-unlocked' : 'st-locked') +
        (sel === n ? ' sel' : '') + (justTimers[n.id] ? ' just' : '');
      if (n._wire) {
        n._wire.setAttribute('class',
          'bwb-wire' + ((done || isResearched(n.p)) ? ' on' : ''));
      }
    });
    var sEl = root && root.querySelector('#bwbScrap');
    if (sEl) sEl.textContent = scrapCount();
  }

  /* ---------- панель справа (как в референсе) ---------- */
  /** непройденная цепочка до предмета: сам предмет + неоткрытые предки */
  function chainOf(n) {
    var c = [];
    var cur = n;
    while (cur && !isResearched(cur.id)) {
      c.push(cur);
      cur = cur.p ? byId(cur.p) : null;
    }
    return c;
  }
  function fillPanel() {
    if (!sel || !root) return;
    root.querySelector('#bwbPIcon').innerHTML =
      '<img src="' + esc(assetURL(sel.icon)) + '" alt="" draggable="false" style="width:62px;height:62px;' +
      'object-fit:contain;filter:drop-shadow(0 4px 5px rgba(0,0,0,.6));">';
    root.querySelector('#bwbPName').textContent = sel.name;
    root.querySelector('#bwbPDesc').textContent = sel.desc;
    /* требования крафта — из craft.js (один источник цифр) */
    var reqTxt = '';
    try {
      if (window.BrixCraft && BrixCraft.recipeInfo) {
        var ri = BrixCraft.recipeInfo(sel.id);
        if (ri) reqTxt = ri.req.map(function (r) { return r[1] + ' ' + r[2]; }).join(' · ');
      }
    } catch (e) {}
    root.querySelector('#bwbPCraft').innerHTML = reqTxt
      ? 'Крафт: ' + esc(reqTxt)
      : '';
    var chain = chainOf(sel);
    var done = isResearched(sel.id);
    /* ✅ ФИКС краша :390 — раньше тут было chain[0].id без проверки:
       у изученного предмета цепочка ПУСТАЯ и select падал с
       «Cannot read properties of undefined (reading 'id')»,
       из-за чего панель не обновлялась и предметы выглядели
       «снова закрытыми». Теперь у изученного: ветка 0, итого = цена.
       Ветка считается как в референсе: ИТОГО минус цена самого
       предмета (цепочка всегда начинается с самого предмета). */
    var total = chain.reduce(function (s, i2) { return s + i2.cost; }, 0);
    var branch = !done ? total - sel.cost : 0;
    var showTotal = done ? sel.cost : total;
    root.querySelector('#bwbCItem').textContent = sel.cost;
    root.querySelector('#bwbCBranch').textContent = branch;
    root.querySelector('#bwbCTotal').textContent = showTotal;
    var btn = root.querySelector('#bwbBtn');
    btn.className = 'font-h';
    btn.style.background = '#6a9a3d';
    btn.style.color = '#f0f7dd';
    btn.style.cursor = 'pointer';
    if (done) {
      btn.textContent = '✔ ИЗУЧЕНО';
      btn.style.background = '#5d8a37';
      btn.style.cursor = 'default';
    } else if (scrapCount() < total) {
      btn.textContent = 'НЕ ХВАТАЕТ МЕТАЛЛОЛОМА';
      btn.style.background = '#33362c';
      btn.style.color = '#8b9077';
      btn.style.cursor = 'not-allowed';
    } else {
      /* innerHTML — кнопка с НАШЕЙ иконкой металлолома, как в шапке */
      btn.innerHTML = 'ИЗУЧИТЬ — ' + total + scrapImg(15);
    }
  }
  function select(n) {
    sel = n;
    if (root) root.querySelector('#bwbPanel').style.right = '0';
    fillPanel();
    refresh();
  }
  function deselect() {
    sel = null;
    if (root) root.querySelector('#bwbPanel').style.right = '-360px';
    refresh();
  }
  function unlockSelected() {
    if (!sel) return;
    if (isResearched(sel.id)) return;
    var chain = chainOf(sel);
    var total = chain.reduce(function (s, i2) { return s + i2.cost; }, 0);
    var iv = window.BrixInventory && BrixInventory.get();
    if (!iv || iv.countItem('scrap') < total) {
      toast('Не хватает металлолома: нужно ' + total, 4);
      sfx('back');
      return;
    }
    /* списываем лом (вся цепочка разом — как в референсе:
       «Предмет + Ветка = Итого») */
    iv.removeCountByItem('scrap', total);
    /* локально сразу; сервер подтвердит wbresok (список — авторитет) */
    chain.forEach(function (c2) {
      markResearched(c2.id);
      /* «поп»-анимация плитки, как в референсе */
      justTimers[c2.id] = true;
      (function (id) {
        setTimeout(function () {
          delete justTimers[id];
          refresh();
        }, 650);
      })(c2.id);
    });
    if (window.BrixNet && BrixNet.mode === 'server') {
      chain.forEach(function (c2) { BrixNet.send({ t: 'wbres', id: c2.id }); });
    }
    sfx('click');
    toast('Изучено: ' + sel.name + ' (−' + total + ' металлолома)', 4);
    select(sel);   // перерисовать панель + плитки + провода
  }

  /* ---------- открытие/закрытие ---------- */
  function open() {
    ensure();
    root.classList.remove('hidden');
    sel = null;
    root.querySelector('#bwbPanel').style.right = '-360px';
    /* стартовый вид как в референсе: вписать полотно по ширине окна */
    view = {
      x: 20, y: 30,
      z: Math.min(1, Math.max(0.4, (window.innerWidth - 60) / WORLD_W))
    };
    applyView();
    refresh();
    /* курсор свободен — как в лут-меню */
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
    /* меню паузы ПОД окном гасим — иначе «ПРОДОЛЖИТЬ»
       просвечивает сквозь полупрозрачный фон дерева */
    try {
      var pp = document.getElementById('pauseOverlay');
      if (pp) pp.classList.add('hidden');
    } catch (e2) {}
    sfx('click');
  }
  function close() {
    if (!root) return;
    root.classList.add('hidden');
    sel = null;
    sfx('back');
  }
  function isOpen() {
    return !!(root && !root.classList.contains('hidden'));
  }

  /* ---------- сеть: welcome + подтверждение ---------- */
  function onWelcome(msg) {
    if (!(msg && Array.isArray(msg.wbres)) || !window.BrixState) return;
    /* ✅ v0.9.2: СЕРВЕР — ПОЛНЫЙ АВТОРИТЕТ: берём его список как есть.
       Раньше сюда подмешивались локальные изучения — из-за этого вайп
       не очищал прогресс (клиент «воскрешал» свои старые изучения),
       а после фикса серверного psave (wbres больше не теряется)
       подмешивание вообще не нужно: между сессиями список на сервере
       полный. После вайпа сервер шлёт пустой список — клиент честно
       очищается («после вайпа всё с нуля»). */
    BrixState.data.wbres = msg.wbres.slice();
    BrixState.save();
    refresh();
  }
  function bindNet() {
    if (!window.BrixNet || !BrixNet.on) return;
    BrixNet.on('wbresok', function (msg) {
      if (msg && Array.isArray(msg.list) && window.BrixState) {
        BrixState.data.wbres = msg.list.slice();
        BrixState.save();
        refresh();
        if (isOpen() && sel) fillPanel();   // ✅ без краша: select не нужен
      }
    });
    /* сервер отвечал 'wbresdeny', клиент слушал 'wbresden' — отказ
       игрок не видел. Слушаем ОБА имени. */
    var refused = function () {
      toast('Сервер не записал изучение — попробуй ещё раз', 4);
    };
    BrixNet.on('wbresden', refused);
    BrixNet.on('wbresdeny', refused);
  }

  /* первый клиентский вызов bindNet — лениво при загрузке страницы */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindNet);
  } else {
    bindNet();
  }

  return {
    open: open, close: close, isOpen: isOpen,
    isResearched: isResearched, canCraft: canCraft,
    onWelcome: onWelcome, byId: byId, TREE: TREE
  };
})();
