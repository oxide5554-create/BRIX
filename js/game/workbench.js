// ============================================================
//  brix • js/game/workbench.js
//  ✅ v0.9.8 ВЕРСТАК — дерево технологий (по референсу игрока:
//  плитки с замками, провода-ветки, панель справа, валюта —
//  МЕТАЛЛОЛОМ). F по прицелу на верстак (building.workbenchAim)
//  открывает это окно. НЕ ИЗУЧЕННЫЙ предмет НЕЛЬЗЯ скрафтить,
//  даже если есть все ресурсы (проверка в craft.js canCraftCount).
//  Изучения хранятся: сервер (players.json по BRIX-ID) + локально.
//  У каждого предмета СВОЯ ВЕТКА и СВОЯ ЦЕНА:
//    кирка · топор · шприц · револьвер · револьвер-карабин ·
//    дробовик · томпсон · калаш · С4 · патрон дробовика ·
//    патрон калаша · пистолетные патроны · булава · труба · пружина
//  ============================================================
window.BrixWorkbench = (function () {
  'use strict';

  /* ================= ДАННЫЕ ДЕРЕВА =================
     id — id РЕЦЕПТА из craft.js (гейт крафта) и сервера
     (WB_RESEARCH_IDS в server.js — списки должны совпадать!)
     cost — цена изучения в металлоломе (⚙) */
  var TREE = [
    // --- ИНСТРУМЕНТЫ ---
    { id: 'ironPickaxe', name: 'Железная кирка', nameEn: 'Iron Pickaxe', cat: 'tool',
      icon: 'assets/icons/pickaxe.png', cost: 25, p: null, x: 40, y: 60,
      desc: 'Быстро крошит камень, железо и серу. Каменная кирка отдыхает.',
      descEn: 'Quickly mines stone, iron and sulfur.' },
    { id: 'ironAxe', name: 'Железный топор', nameEn: 'Iron Axe', cat: 'tool',
      icon: 'assets/icons/iron_axe.png', cost: 25, p: null, x: 40, y: 250,
      desc: 'В два раза больше древесины с каждого удара по дереву.',
      descEn: 'Twice the wood per chop.' },
    // --- МЕДИЦИНА ---
    { id: 'syringe', name: 'Шприц', nameEn: 'Medical Syringe', cat: 'tool',
      icon: 'assets/icons/syringe.png', cost: 20, p: null, x: 250, y: 60,
      desc: '+40 ХП за укол. Игла и корпус из металлолома и метал фрагментов.',
      descEn: '+40 HP per shot. Crafted from scrap and metal fragments.' },
    // --- ОРУЖИЕ ---
    { id: 'revolver', name: 'Револьвер', nameEn: 'Revolver', cat: 'weapon',
      icon: 'assets/icons/revolver.png', cost: 30, p: null, x: 460, y: 60,
      desc: 'Шесть патронов, надёжный спутник новичка. База для карабина.',
      descEn: 'Six shots, reliable starter gun. Base for the carbine.' },
    { id: 'rev3x', name: 'Револьвер-карабин 3×', nameEn: 'Scoped Revolver 3×', cat: 'weapon',
      icon: 'assets/icons/revolver3x.png', cost: 75, p: 'revolver', x: 460, y: 250,
      desc: 'Переделка револьвера: длинный ствол и оптика 3×. Сначала изучи револьвер.',
      descEn: 'Revolver with a long barrel and 3× scope. Research revolver first.' },
    { id: 'shotgun', name: 'Дробовик', nameEn: 'Shotgun', cat: 'weapon',
      icon: 'assets/icons/shotgun.png', cost: 50, p: null, x: 460, y: 440,
      desc: 'Дробь в упор решает. Две трубы, пружина и метал.',
      descEn: 'Buckshot up close wins fights. Pipes, a spring and metal.' },
    { id: 'thompson', name: 'Томпсон', nameEn: 'Thompson', cat: 'weapon',
      icon: 'assets/icons/thompson.png', cost: 75, p: null, x: 460, y: 630,
      desc: 'Скорострельный пистолет-пулемёт. Патроны — винтовочные.',
      descEn: 'Fast-firing SMG. Uses rifle bullets.' },
    { id: 'rifleAk', name: 'Калаш', nameEn: 'AK Rifle', cat: 'weapon',
      icon: 'assets/icons/rifle_ak.png', cost: 100, p: null, x: 460, y: 820,
      desc: 'Главная винтовка: труба, корпус АК, пружины и много металлолома.',
      descEn: 'The main rifle: pipe, rifle body, springs and lots of scrap.' },
    // --- ВЗРЫВЧАТКА И БОЕПРИПАСЫ ---
    { id: 'c4', name: 'С4', nameEn: 'C4', cat: 'ammo',
      icon: 'assets/icons/c4.png', cost: 125, p: null, x: 670, y: 60,
      desc: 'Заряд для чужих стен: 100 пороха, скрап и метал. Взрыв — 400 хп постройкам.',
      descEn: 'Wall charge: 100 gunpowder, scrap and metal. 400 building damage.' },
    { id: 'shotgunShell', name: 'Патрон дробовика', nameEn: 'Shotgun Shell', cat: 'ammo',
      icon: 'assets/icons/shotgun_shell.png', cost: 15, p: null, x: 670, y: 250,
      desc: '4 пороха + 6 метал фрагментов → 2 патрона. Без изучения дробовик беззащитен.',
      descEn: '4 gunpowder + 6 fragments → 2 shells.' },
    { id: 'rifleBullet', name: 'Патрон калаша', nameEn: 'Rifle Bullet', cat: 'ammo',
      icon: 'assets/icons/rifle_bullet.png', cost: 20, p: null, x: 670, y: 440,
      desc: '10 пороха + 8 фрагментов → 12 патронов. Для калаша и томпсона.',
      descEn: '10 gunpowder + 8 fragments → 12 bullets. AK and Thompson ammo.' },
    { id: 'ammoPistol', name: 'Патроны (пистолетные)', nameEn: 'Pistol Ammo', cat: 'ammo',
      icon: 'assets/icons/ammo_pistol.png', cost: 15, p: null, x: 670, y: 630,
      desc: '12 пороха + 4 фрагмента → 24 патрона. Для револьвера и карабина.',
      descEn: '12 gunpowder + 4 fragments → 24 rounds. Revolver and carbine ammo.' },
    // --- КОМПОНЕНТЫ / БЛИЖНИЙ БОЙ ---
    { id: 'pipe', name: 'Труба', nameEn: 'Pipe', cat: 'comp',
      icon: 'assets/icons/pipe.png', cost: 10, p: null, x: 880, y: 60,
      desc: 'Основа любого ствола: калаш, томпсон, дробовик и карабин без неё никак.',
      descEn: 'The base of every barrel: AK, Thompson, shotgun and carbine need it.' },
    { id: 'spring', name: 'Пружина', nameEn: 'Spring', cat: 'comp',
      icon: 'assets/icons/spring.png', cost: 10, p: null, x: 880, y: 250,
      desc: 'УСМ и затвор: нужна калашу, томпсону, дробовику и оптике карабина.',
      descEn: 'Trigger and bolt springs for AK, Thompson, shotgun and the scope.' },
    { id: 'mace', name: 'Булава', nameEn: 'Mace', cat: 'comp',
      icon: 'assets/icons/mace.png', cost: 25, p: null, x: 880, y: 440,
      desc: 'Тяжёлая, ОДНОУДАРНАЯ в голову (97). Ломает постройки по 30 хп.',
      descEn: 'Heavy ONE-SHOT head hit (97). Deals 30 to buildings.' }
  ];

  var CAT_TITLES = {
    tool: ['ИНСТРУМЕНТЫ И МЕДИЦИНА', 'TOOLS & MEDICAL'],
    weapon: ['ОРУЖИЕ', 'WEAPONS'],
    ammo: ['ВЗРЫВЧАТКА И БОЕПРИПАСЫ', 'EXPLOSIVES & AMMO'],
    comp: ['КОМПОНЕНТЫ', 'COMPONENTS']
  };
  var CAT_X = { tool: 40, weapon: 460, ammo: 670, comp: 880 };
  var T = 116;                       // размер плитки (как на референсе)
  var WORLD_W = 1080, WORLD_H = 1020;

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
  function lang() { return window.BrixState ? BrixState.data.lang : 'ru'; }
  function ru(en) { return lang() === 'en' ? en : arguments[1]; }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function itemDef(id) {
    return (window.BrixItems && BrixItems[id]) ||
      { id: id, name: id, nameEn: id, icon: '' };
  }
  /** иконка узла: у рецепта ammoPistol выход — предмет 'ammo' */
  function nodeIcon(n) {
    var d = itemDef(n.id === 'ammoPistol' ? 'ammo' : n.id);
    return d.icon || n.icon || '';
  }
  function nodeName(n) {
    var d = itemDef(n.id === 'ammoPistol' ? 'ammo' : n.id);
    return lang() === 'en' ? (d.nameEn || d.name) : d.name;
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

  /* ---------- DOM окна ---------- */
  var root = null, world = null, svg = null, sel = null;
  var view = { x: 0, y: 0, z: 1 };

  function ensure() {
    if (root) return root;
    root = document.createElement('div');
    root.id = 'brixWorkbench';
    root.className = 'hidden';
    root.style.cssText =
      'position:fixed;inset:0;z-index:66;background:rgba(8,8,7,0.9);' +
      'font-family:Oswald,sans-serif;color:#d8d5c8;user-select:none;';
    root.innerHTML =
      '<div style="position:absolute;top:14px;left:18px;display:flex;gap:10px;align-items:center;">' +
        '<span class="font-h" style="font-size:18px;letter-spacing:.14em;color:#e2572b;">' +
        ru('ВЕРСТАК', 'WORKBENCH') + '</span>' +
        '<span style="opacity:.6;font-size:12px;">' +
        ru('F в мире — открыть · ESC — закрыть', 'F in world — open · ESC — close') + '</span>' +
      '</div>' +
      '<div id="bwbHud" style="position:absolute;top:14px;right:64px;display:flex;gap:8px;align-items:center;' +
        'background:rgba(10,10,10,.82);border:1px solid #3a352c;padding:6px 12px;">' +
        '<span style="font-size:16px;">⚙️</span>' +
        '<span id="bwbScrap" style="font-size:16px;font-weight:700;color:#e8e4c9;">0</span>' +
        '<span style="font-size:11px;opacity:.65;letter-spacing:.1em;">' +
        ru('МЕТАЛЛОЛОМ', 'SCRAP') + '</span>' +
      '</div>' +
      '<button id="bwbClose" class="font-h" style="position:absolute;top:12px;right:14px;' +
        'width:30px;height:30px;background:#3c362c;border:1px solid #565040;color:#f2e8cf;' +
        'font-size:15px;cursor:pointer;">✕</button>' +
      '<div id="bwbViewport" style="position:absolute;inset:0;overflow:hidden;cursor:grab;">' +
        '<div id="bwbWorld" style="position:absolute;left:0;top:0;width:' + WORLD_W + 'px;height:' +
        WORLD_H + 'px;transform-origin:0 0;"></div>' +
      '</div>' +
      '<div id="bwbPanel" style="position:absolute;top:0;right:-380px;width:360px;height:100%;' +
        'background:rgba(19,18,16,.97);border-left:2px solid #000;box-shadow:-12px 0 30px rgba(0,0,0,.6);' +
        'display:flex;flex-direction:column;padding:18px 20px;transition:right .2s ease;z-index:2;">' +
        '<div style="display:flex;gap:12px;align-items:center;margin-top:26px;">' +
          '<div id="bwbPIcon" style="width:64px;height:64px;flex:none;display:flex;' +
          'align-items:center;justify-content:center;"></div>' +
          '<div id="bwbPName" class="font-h" style="font-size:19px;color:#f2ede0;"></div>' +
        '</div>' +
        '<div id="bwbPDesc" style="margin-top:14px;font-size:13.5px;color:#b5b2a5;line-height:1.5;"></div>' +
        '<div id="bwbPCraft" style="margin-top:10px;font-size:12px;color:#96928a;"></div>' +
        '<div style="margin-top:16px;background:#0f0e0c;border:1px solid #2c2a24;padding:12px 14px;">' +
          '<div style="font-size:11px;letter-spacing:1.5px;color:#8a867c;font-weight:700;margin-bottom:8px;">' +
          ru('ЦЕНА ИЗУЧЕНИЯ (⚙ МЕТАЛЛОЛОМ)', 'RESEARCH COST (⚙ SCRAP)') + '</div>' +
          '<div style="display:flex;justify-content:space-between;font-size:13.5px;padding:3px 0;color:#bdb9ac;">' +
            '<span>' + ru('Предмет', 'Item') + '</span><b id="bwbCItem" style="color:#d3e06b;">0</b></div>' +
          '<div style="display:flex;justify-content:space-between;font-size:13.5px;padding:3px 0;color:#bdb9ac;">' +
            '<span>' + ru('Цепочка', 'Branch') + '</span><b id="bwbCBranch" style="color:#d3e06b;">0</b></div>' +
          '<div style="display:flex;justify-content:space-between;font-size:13.5px;padding:3px 0;' +
            'border-top:1px solid #2c2a24;margin-top:6px;padding-top:8px;color:#bdb9ac;">' +
            '<span>' + ru('ИТОГО', 'TOTAL') + '</span><b id="bwbCTotal" style="color:#d3e06b;">0</b></div>' +
        '</div>' +
        '<button id="bwbBtn" class="font-h" style="margin-top:auto;width:100%;padding:13px 0;border:none;' +
          'cursor:pointer;font-size:15px;font-weight:700;letter-spacing:1.5px;' +
          'background:#6a9a3d;color:#f0f7dd;">' + ru('ИЗУЧИТЬ', 'RESEARCH') + '</button>' +
      '</div>';
    document.body.appendChild(root);

    world = root.querySelector('#bwbWorld');
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', WORLD_W); svg.setAttribute('height', WORLD_H);
    svg.style.cssText = 'position:absolute;left:0;top:0;';
    world.appendChild(svg);
    buildNodes();

    root.querySelector('#bwbClose').onclick = function () { close(); };
    var vp = root.querySelector('#bwbViewport');
    /* перетаскивание полотна + колесо-масштаб (как на референсе) */
    var drag = null;
    vp.addEventListener('mousedown', function (e) {
      if (e.target.closest('.bwb-node')) return;
      drag = { sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y };
      vp.style.cursor = 'grabbing';
    });
    window.addEventListener('mousemove', wbMouseMove);
    window.addEventListener('mouseup', wbMouseUp);
    function wbMouseMove(e) {
      if (!drag) return;
      view.x = drag.ox + (e.clientX - drag.sx);
      view.y = drag.oy + (e.clientY - drag.sy);
      applyView();
    }
    function wbMouseUp() { drag = null; if (vp) vp.style.cursor = 'grab'; }
    vp.addEventListener('wheel', function (e) {
      e.preventDefault();
      var old = view.z;
      view.z = Math.min(1.4, Math.max(0.55, view.z * (e.deltaY > 0 ? 0.92 : 1.08)));
      var k = view.z / old;
      var r = vp.getBoundingClientRect();
      var mx = e.clientX - r.left, my = e.clientY - r.top;
      view.x = mx - (mx - view.x) * k;
      view.y = my - (my - view.y) * k;
      applyView();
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

  /* ---------- плитки и провода ---------- */
  function buildNodes() {
    if (!world) return;
    /* заголовки категорий */
    Object.keys(CAT_X).forEach(function (cat) {
      var cap = document.createElement('div');
      cap.className = 'font-h';
      cap.style.cssText = 'position:absolute;left:' + (CAT_X[cat] + 4) + 'px;top:16px;' +
        'font-size:12px;letter-spacing:.16em;color:#8a867c;';
      cap.textContent = lang() === 'en' ? CAT_TITLES[cat][1] : CAT_TITLES[cat][0];
      world.appendChild(cap);
    });
    TREE.forEach(function (n) {
      /* провод от родителя */
      var p = n.p ? byId(n.p) : null;
      if (p) {
        var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        var x1 = p.x + T / 2, y1 = p.y + T, x2 = n.x + T / 2, y2 = n.y;
        var mid = y2 - 34;
        path.setAttribute('d', x1 === x2
          ? 'M ' + x1 + ' ' + y1 + ' L ' + x2 + ' ' + y2
          : 'M ' + x1 + ' ' + y1 + ' L ' + x1 + ' ' + mid + ' L ' + x2 + ' ' + mid +
            ' L ' + x2 + ' ' + y2);
        path.setAttribute('class', 'bwb-wire');
        svg.appendChild(path);
        n._wire = path;
      }
      var el = document.createElement('div');
      el.className = 'bwb-node';
      el.style.cssText = 'position:absolute;width:' + T + 'px;height:' + T + 'px;' +
        'left:' + n.x + 'px;top:' + n.y + 'px;border:2px solid #2f2b24;background:#14120f;' +
        'cursor:pointer;display:flex;align-items:center;justify-content:center;transition:filter .12s;';
      el.innerHTML =
        '<img src="' + esc(nodeIcon(n)) + '" alt="" draggable="false" style="width:84px;height:84px;' +
        'object-fit:contain;filter:drop-shadow(0 5px 6px rgba(0,0,0,.55));pointer-events:none;">' +
        '<div class="bwb-lock" style="position:absolute;inset:0;display:none;align-items:center;' +
        'justify-content:center;background:rgba(12,10,8,.45);">' + LOCK + '</div>' +
        '<div class="bwb-tag" style="position:absolute;top:calc(100% + 6px);left:50%;' +
        'transform:translateX(-50%);display:none;background:rgba(0,0,0,.88);color:#eee;' +
        'font-size:12px;padding:3px 9px;white-space:nowrap;z-index:9;border:1px solid #3a352c;">' +
        esc(nodeName(n)) + ' · ' + n.cost + ' ⚙</div>';
      el.querySelector('.bwb-lock svg').style.cssText =
        'width:30px;height:30px;opacity:.92;filter:drop-shadow(0 2px 3px rgba(0,0,0,.8));';
      el.addEventListener('mouseenter', function () {
        el.querySelector('.bwb-tag').style.display = 'block';
      });
      el.addEventListener('mouseleave', function () {
        el.querySelector('.bwb-tag').style.display = 'none';
      });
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
      el.style.borderColor = done ? '#87905a' : (sel === n ? '#f0f0dc' : '#2f2b24');
      el.style.background = done ? '#4c522f' : '#14120f';
      el.style.outline = (sel === n) ? '2px solid rgba(240,240,200,.35)' : 'none';
      el.style.opacity = done ? '1' : (n.p && !isResearched(n.p) ? '0.75' : '1');
      el.style.filter = done ? 'none' : 'grayscale(.55) brightness(.8)';
      el.querySelector('.bwb-lock').style.display = done ? 'none' : 'flex';
      if (n._wire) {
        n._wire.setAttribute('stroke', (done || isResearched(n.p)) ? '#97a64c' : '#5c584e');
        n._wire.setAttribute('fill', 'none');
        n._wire.setAttribute('stroke-width', '3');
        n._wire.setAttribute('opacity', '0.85');
      }
    });
    var sEl = root && root.querySelector('#bwbScrap');
    if (sEl) sEl.textContent = scrapCount();
  }

  /* ---------- панель справа ---------- */
  function chainOf(n) {
    var c = [];
    var cur = n;
    while (cur && !isResearched(cur.id)) {
      c.push(cur);
      cur = cur.p ? byId(cur.p) : null;
    }
    return c;
  }
  function select(n) {
    sel = n;
    var panel = root.querySelector('#bwbPanel');
    panel.style.right = '0';
    root.querySelector('#bwbPIcon').innerHTML =
      '<img src="' + esc(nodeIcon(n)) + '" alt="" draggable="false" style="width:60px;height:60px;' +
      'object-fit:contain;filter:drop-shadow(0 4px 5px rgba(0,0,0,.6));">';
    root.querySelector('#bwbPName').textContent = nodeName(n);
    root.querySelector('#bwbPDesc').textContent = lang() === 'en' ? n.descEn : n.desc;
    /* требования крафта — из craft.js (один источник цифр) */
    var reqTxt = '';
    try {
      if (window.BrixCraft && BrixCraft.recipeInfo) {
        var ri = BrixCraft.recipeInfo(n.id);
        if (ri) reqTxt = ri.req.map(function (r) { return r[1] + ' ' + r[2]; }).join(' · ');
      }
    } catch (e) {}
    root.querySelector('#bwbPCraft').innerHTML = reqTxt
      ? '⬡ ' + esc(reqTxt) + (n.id === 'ammoPistol' ? ' → ×24' : '')
      : '';
    var chain = chainOf(n);
    var total = chain.reduce(function (s, i2) { return s + i2.cost; }, 0);
    var branch = (n.id !== chain[0].id) ? total - n.cost : 0;
    root.querySelector('#bwbCItem').textContent = n.cost;
    root.querySelector('#bwbCBranch').textContent = branch;
    root.querySelector('#bwbCTotal').textContent = total;
    var btn = root.querySelector('#bwbBtn');
    btn.className = 'font-h';
    btn.style.background = '#6a9a3d';
    btn.style.color = '#f0f7dd';
    btn.style.cursor = 'pointer';
    if (isResearched(n.id)) {
      btn.textContent = ru('✔ ИЗУЧЕНО', '✔ RESEARCHED');
      btn.style.background = '#5d8a37';
      btn.style.cursor = 'default';
    } else if (n.p && !isResearched(n.p)) {
      btn.textContent = ru('СНАЧАЛА ИЗУЧИ ЦЕПОЧКУ', 'RESEARCH THE BRANCH FIRST');
      btn.style.background = '#33362c';
      btn.style.color = '#8b9077';
      btn.style.cursor = 'not-allowed';
    } else if (scrapCount() < total) {
      btn.textContent = ru('НЕ ХВАТАЕТ МЕТАЛЛОЛОМА', 'NOT ENOUGH SCRAP');
      btn.style.background = '#33362c';
      btn.style.color = '#8b9077';
      btn.style.cursor = 'not-allowed';
    } else {
      btn.textContent = ru('ИЗУЧИТЬ — ' + total + ' ⚙', 'RESEARCH — ' + total + ' ⚙');
    }
    refresh();
  }
  function unlockSelected() {
    if (!sel) return;
    if (isResearched(sel.id)) return;
    var chain = chainOf(sel);
    var total = chain.reduce(function (s, i2) { return s + i2.cost; }, 0);
    if (sel.p && !isResearched(sel.p)) {
      toast(ru('Сначала изучи предыдущий предмет ветки', 'Research the previous item first'), 4);
      sfx('back');
      return;
    }
    var iv = window.BrixInventory && BrixInventory.get();
    if (!iv || iv.countItem('scrap') < total) {
      toast(ru('Не хватает металлолома: нужно ' + total + ' ⚙',
        'Not enough scrap: need ' + total + ' ⚙'), 4);
      sfx('back');
      return;
    }
    /* списываем лом (вся цепочка разом — родитель + предмет) */
    iv.removeCountByItem('scrap', total);
    /* локально сразу; сервер подтвердит wbresok (список — авторитет) */
    chain.forEach(function (c2) { markResearched(c2.id); });
    if (window.BrixNet && BrixNet.mode === 'server') {
      chain.forEach(function (c2) { BrixNet.send({ t: 'wbres', id: c2.id }); });
    }
    sfx('click');
    toast(ru('Изучено: ' + nodeName(sel) + ' (−' + total + ' ⚙ металлолома)',
      'Researched: ' + nodeName(sel) + ' (−' + total + ' ⚙ scrap)'), 4);
    select(sel);   // перерисовать панель + плитки
  }

  /* ---------- открытие/закрытие ---------- */
  function open() {
    ensure();
    root.classList.remove('hidden');
    sel = null;
    root.querySelector('#bwbPanel').style.right = '-380px';
    view = { x: 0, y: 0, z: 1 };
    applyView();
    refresh();
    /* курсор свободен — как в лут-меню */
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
    /* ✅ v0.9.8: меню паузы ПОД окном гасим — иначе «ПРОДОЛЖИТЬ»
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
    /* сервер — авторитет изучений: заменяем локальный список его */
    if (msg && Array.isArray(msg.wbres) && window.BrixState) {
      BrixState.data.wbres = msg.wbres.slice();
      BrixState.save();
      refresh();
    }
  }
  function bindNet() {
    if (!window.BrixNet || !BrixNet.on) return;
    BrixNet.on('wbresok', function (msg) {
      if (msg && Array.isArray(msg.list) && window.BrixState) {
        BrixState.data.wbres = msg.list.slice();
        BrixState.save();
        refresh();
        if (isOpen() && sel) select(sel);
      }
    });
    BrixNet.on('wbresden', function (msg) {
      toast(ru('Сервер не записал изучение — попробуй ещё раз',
        'Server refused the research — try again'), 4);
    });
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
