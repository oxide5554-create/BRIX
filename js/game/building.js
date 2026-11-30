// ============================================================
//  brix • js/game/building.js
//  ✅ v0.4.7 СТРОИТЕЛЬСТВО (как в Rust: план строителя)
//
//  ✅ v0.4.10 ДВЕРИ И ОКНА (6 деталей в меню Z):
//  - ОКНО (wi) — стена с проёмом: сквозь неё видно, пуля пролетает,
//    а игрок перелазит по ПРЫЖКУ В УПОР (скриптовая анимация);
//  - ДВЕРНОЙ ПРОЁМ (dw) — стена с проходом, отверстие под дверь;
//  - ДВЕРЬ (dr) — ставится ТОЛЬКО в дверной проём (наведи и ЛКМ).
//    Открывается/закрывается на F с анимацией; закрытая — не пускает.
//    Сразу с КОДОВЫМ ЗАМКОМ (как в Rust): зелёная лампа — кода нет,
//    красная — есть. Владелец (BRIX-ID) задаёт/меняет код на F,
//    чужой вводит его на F; кто ввёл верно — больше не спрашивается,
//    пока владелец не сменит код. Всё живёт на сервере: код, открыт/
//    закрыт, список «кто разгадал» — в world-objs.json, как у бочек;
//  - ПУЛЯ: стрельба теперь проверяет постройки (bulletBlock) — через
//    стену/дверь/потолок не летит, через проём окна/двери — летит.
//
//  - ПРЕДМЕТ «План строителя» теперь В ИНВЕНТАРЕ (не в хотбаре, хотбар 6
//    слотов): открой инвентарь (E), КЛИКНИ по плану — он в руках (см.
//    firstperson.js). Z открывает меню ТОЛЬКО с планом в руках.
//  - МЕНЮ — радиальное колесо как в референсе: 3 детали по кругу,
//    в центре — название и описание выбранной. Выбор движением мыши
//    (работает под pointer lock: направление от центра экрана),
//    ЛКМ — выбрать и закрыть, Z/Esc — закрыть.
//  - ДЕТАЛИ (3): ФУНДАМЕНТ — палуба 3×3 м на 4 ТОЛСТЫХ ногах; палуба
//    СЛЕДУЕТ РЕЛЬЕФУ (ноги разной длины, верх по самой высокой точке
//    клетки); рядом с фундаментом МАГНИТИТСЯ К НЕМУ ПО ВЫСОТЕ.
//    СТЕНА — ставится на ОДИН ИЗ 4 КРАЁВ фундамента (магнит к краю).
//    ПОТОЛОК — накрывает клетку, у которой ЕСТЬ СТЕНА. Стена без
//    фундамента и потолок без стены НЕ ставятся.
//  - ТЕКСТУРА дерева МНОГОСЛОЙНАЯ (canvas): базовый градиент →
//    волокна → планки с тёмными стыками → сучки → гвозди → грязь →
//    попиксельный шум. У палубы/стены/потолка/ног свои варианты.
//  - КОЛЛИЗИИ (✅ улучшены в v0.4.7): стены — AABB-коллайдеры со
//    подгонкой концов на 4 см (углы соседних стен больше не «липнут»);
//    ПОТОЛКИ — свои AABB (плита сплошная: сверху ходьба, снизу
//    прыжком не пролетаешь); ПАЛУБЫ — бок сплошной, сверху ходьба.
//    Движение игрока — раздельно по осям X и Z (см. controls.js):
//    между соседними фундаментами бег плавный, стены не «дёргают».
//  - СИНХРОНИЗАЦИЯ: постройки АВТОРИТЕТНЫ У СЕРВЕРА (server.js):
//    заявка bplace → сервер проверяет правила (фундамент под стеной,
//    стена под потолком, дедуп клетки/края) → bnew ВСЕМ. Снапшот
//    идёт в welcome (objs.bd) — новые игроки сразу видят дом.
//    Хранение — world-objs.json: дом ПЕРЕЖИВАЕТ перезапуск сервера
//    И живёт в памяти сервера, даже когда на сервере 0 игроков.
//    Без сервера (вкладки/соло): BroadcastChannel + localStorage.
// ============================================================
window.BrixBuilding = (function () {
  'use strict';

  /* ---------- размеры (м) ---------- */
  var CELL = 3;          // клетка сетки (фундамент 3×3)
  var DECK_T = 0.24;     // толщина палубы
  var DECK_LIFT = 1.0;   // верх палубы над самой высокой точкой рельефа клетки
  var POST_R = 0.17;     // «толстая палка»-нога: радиус 17 см
  var WALL_H = 3;        // высота стены
  var WALL_T = 0.26;     // толщина стены
  var CEIL_T = 0.24;     // толщина потолка
  var STEP_UP = 0.55;    // ступенька, на которую игрок забирается при ходьбе
  var MAX_PLACE_DIST = 9;// дальше — призрак скрыт
  var PLACE_CD = 0.25;   // между установками
  var WATER_LEVEL = 2.2;
  /* ✅ v0.4.10 размеры окон/дверей (относительно НИЗА стены, м) */
  var EYE = 1.7;         // глаза над ногами (как в controls.js)
  var WI_Y0 = 0.95;      // низ окна
  var WI_Y1 = 2.10;      // верх окна
  var WI_HALF = 0.45;    // половина ширины окна
  var DW_HALF = 0.57;    // половина ширины дверного проёма
  var DW_H = 2.2;        // высота проёма
  var DOOR_OPEN_ANGLE = -1.9; // угол открытой двери (рад)

  /* ---------- детали (✅ v0.4.10: 6 штук) ---------- */
  var PIECES = [
    { id: 'f', name: 'Фундамент', nameEn: 'Foundation',
      desc: 'Палуба на четырёх толстых ногах. Следует рельефу, магнитится к соседнему',
      descEn: 'A deck on four thick posts. Follows terrain, snaps to a neighbour' },
    { id: 'w', name: 'Стена', nameEn: 'Wall',
      desc: 'Ставится на один из четырёх краёв фундамента',
      descEn: 'Snaps to one of the four foundation edges' },
    { id: 'wi', name: 'Окно', nameEn: 'Window',
      desc: 'Стена с окном: видно и стрелять можно сквозь. Прыжок в упор — перелаз',
      descEn: 'Wall with a window: see through, shoot through, jump to vault' },
    { id: 'dw', name: 'Дверной проём', nameEn: 'Doorway',
      desc: 'Стена с проходом. В проём потом ставится дверь',
      descEn: 'Wall with a passage. A door goes here later' },
    { id: 'dr', name: 'Дверь', nameEn: 'Door',
      desc: 'Наведи на дверной проём и ставь. F — открыть/закрыть, замок с кодом',
      descEn: 'Aim at a doorway and place. F to open/close, coded lock' },
    { id: 'c', name: 'Потолок', nameEn: 'Ceiling',
      desc: 'Накрывает клетку, у которой есть стена',
      descEn: 'Covers a cell that has a wall' },
    /* ✅ v0.4.22 сундук-хранилище: содержимое живёт на сервере */
    { id: 'ch', name: 'Сундук', nameEn: 'Chest',
      desc: 'Хранилище: положи ресурсы — они сохранятся на сервере даже после выхода. Ставится на землю и на фундамент. F — открыть',
      descEn: 'Storage: put resources in — the server keeps them after you leave. Place on ground or foundation. F to open' },
    /* ✅ v0.4.44 ЛЕСТНИЦА на 2 этаж: клетка фундамента БЕЗ потолка
       (проём). 250 хп, по ней ЗАЛЕЗАЮТ (W в зоне лестницы) */
    { id: 'ld', name: 'Лестница', nameEn: 'Ladder',
      desc: 'Ступени с площадкой на клетку фундамента (как на фото): просто ИДИ наверх — на 2 этаж. Ставится в клетку БЕЗ потолка. 250 хп. Потолок в клетке лестницы ставить нельзя',
      descEn: 'Photo-style wooden stairs with a landing: just WALK up to the 2nd floor. Needs a cell without a ceiling. 250 hp. No ceiling allowed in that cell' },
    /* ✅ v0.4.44 ПЕЧКА: плавит серу (4 с/шт → плавленая сера) и железо
       (6 с/шт → метал фрагмент) за дерево. F — меню печки, состояние
       живёт на сервере */
    { id: 'fu', name: 'Печка', nameEn: 'Furnace',
      desc: 'Плавит серу (4 с за штуку → плавленая сера) и железо (6 с → метал фрагмент) ЗА ДЕРЕВО. F — меню печки. Ставится как сундук',
      descEn: 'Smelts sulfur (4 s per ore → molten sulfur) and iron (6 s → metal fragments) using WOOD. F opens it. Places like a chest' },
    /* ✅ v0.9.8 ВЕРСТАК: модель игрока (stylized weapons workshop) — F
       открывает ДЕРЕВО ТЕХНОЛОГИЙ: кирка/топор/шприц/револьвер/револьвер-
       карабин/дробовик/томпсон/калаш/С4/все патроны/булава/труба/пружина.
       Без изучения предмет НЕ скрафтится, даже если есть все ресурсы.
       Изучения хранятся на сервере по BRIX-ID — переживают выход */
    { id: 'wb', name: 'Верстак', nameEn: 'Workbench',
      desc: 'Стол оружейника. F — дерево технологий: изучай оружие и патроны за металлолом. НЕ ИЗУЧЕННЫЙ предмет нельзя скрафтить. Ставится на землю, фундамент и потолок',
      descEn: 'Gunsmith table. F opens the tech tree: research weapons and ammo for scrap. UNRESEARCHED items cannot be crafted. Places on ground, foundation and ceiling' },
    /* ✅ v0.10.0 СПАЛЬНЫЙ МЕШОК (11-я деталь) — точка возрождения:
       клик по значку на карте смерти. 30 ткани (дроп кактусов) */
    { id: 'sb', name: 'Спальный мешок', nameEn: 'Sleeping Bag',
      desc: 'Точка возрождения: клик по значку мешка на карте смерти. Ставится на землю, фундамент и даже на потолок (мешок висит на перекрытии). 30 ткани',
      descEn: 'Respawn point: click the bag icon on the death map. Place on ground, deck or even a ceiling (bag hangs under it). 30 cloth' }
  ];
  // углы деталей на колесе (экранные, 0° = вправо): ✅ v0.9.8b 10 сегментов
  // по 36° (верстак добавлен 10-й деталью — 9 углов давали NaN-позицию).
  // ✅ v0.10.0: мешок — 11-я деталь, 360/11 ≈ 32.73° (иначе 11-я кнопка
  // снова улетела бы в угол с NaN-позицией — та же история, что с 10-й)
  var PIECE_ANGLES = [0, 32.73, 65.45, 98.18, 130.91, 163.64, 196.36,
    229.09, 261.82, 294.55, 327.27];
  var EDGE_TY = { w: 1, wi: 1, dw: 1, dr: 1 };   // краевые детали (на край фундамента)

  function L(ru, en) {
    try { return (window.BrixState && BrixState.data.lang === 'en') ? en : ru; }
    catch (e) { return ru; }
  }
  function key(gx, gz) { return gx + ',' + gz; }
  /** канонизация края — СИМВОЛ В СИМВОЛ как в server.js (v0.4.6) */
  function canonicalEdge(gx, gz, e) {
    if (e === 2) return { gx: gx, gz: gz + 1, e: 0 };
    if (e === 1) return { gx: gx + 1, gz: gz, e: 3 };
    return { gx: gx, gz: gz, e: (e === 3 ? 3 : 0) };
  }

  /* ============================================================
     МНОГОСЛОЙНАЯ ДЕРЕВЯННАЯ ТЕКСТУРА (canvas, 512×512):
     1) база-градиент  2) планки с разной яркостью  3) волокна
     4) тёмные стыки + светлая кромка  5) сучки  6) гвозди
     7) грязь/потёртости  8) попиксельный шум
     ============================================================ */
  function rgb255(r, g, b, k) {
    k = k === undefined ? 1 : k;
    return 'rgb(' + Math.min(255, r * k | 0) + ',' + Math.min(255, g * k | 0) + ',' + Math.min(255, b * k | 0) + ')';
  }
  function woodCanvas(opts) {
    var S = 512;
    var c = document.createElement('canvas');
    c.width = c.height = S;
    var x = c.getContext('2d');
    var planks = opts.planks || 8;
    var vertical = !!opts.vertical;
    var base = opts.tone || [150, 108, 62];   // тёплое дерево Brixland
    var ph = S / planks;

    // 1) база: диагональный градиент (объём, не плоский цвет)
    var gr = x.createLinearGradient(0, 0, vertical ? S : S * 0.4, vertical ? S * 0.4 : S);
    gr.addColorStop(0, rgb255(base[0], base[1], base[2], 1.1));
    gr.addColorStop(0.55, rgb255(base[0], base[1], base[2], 1.0));
    gr.addColorStop(1, rgb255(base[0], base[1], base[2], 0.82));
    x.fillStyle = gr;
    x.fillRect(0, 0, S, S);

    // 2) планки: у каждой своя яркость
    for (var p = 0; p < planks; p++) {
      var k = 0.88 + Math.random() * 0.26;
      x.fillStyle = rgb255(base[0], base[1], base[2], k);
      if (vertical) x.fillRect(p * ph, 0, ph, S); else x.fillRect(0, p * ph, S, ph);
    }

    // 3) волокна: тёмные и светлые волнистые линии внутри планок
    for (var p2 = 0; p2 < planks; p2++) {
      var lines = 12 + (Math.random() * 9 | 0);
      for (var i = 0; i < lines; i++) {
        var dark = Math.random() < 0.72;
        x.strokeStyle = dark ? 'rgba(58,38,20,' + (0.05 + Math.random() * 0.13).toFixed(3) + ')'
                             : 'rgba(235,208,160,' + (0.04 + Math.random() * 0.09).toFixed(3) + ')';
        x.lineWidth = 0.8 + Math.random() * 1.7;
        x.beginPath();
        var off = (vertical ? p2 * ph : 0) + Math.random() * ph;
        if (vertical) {
          x.moveTo(off, 0);
          for (var s = 1; s <= 8; s++) x.lineTo(off + Math.sin(s * 1.15 + p2 * 2.4) * 2.4, s * S / 8);
        } else {
          x.moveTo(0, p2 * ph + Math.random() * ph);
          for (var s2 = 1; s2 <= 8; s2++) x.lineTo(s2 * S / 8, p2 * ph + Math.random() * ph * 0.9 + ph * 0.05 + Math.sin(s2 * 1.15 + p2 * 2.4) * 2.4);
        }
        x.stroke();
      }
    }

    // 4) стыки планок: тёмный зазор + светлая кромка снизу (рельеф планки)
    for (var p3 = 0; p3 <= planks; p3++) {
      var y3 = p3 * ph;
      x.fillStyle = 'rgba(28,18,9,0.8)';
      if (vertical) x.fillRect(y3 - 1, 0, 2.4, S); else x.fillRect(0, y3 - 1, S, 2.4);
      x.fillStyle = 'rgba(255,228,180,0.13)';
      if (vertical) x.fillRect(y3 + 1.6, 0, 1.2, S); else x.fillRect(0, y3 + 1.6, S, 1.2);
    }

    // 5) сучки: тёмные овалы с лучами
    var nKnots = 4 + (Math.random() * 5 | 0);
    for (var kk = 0; kk < nKnots; kk++) {
      var kx = Math.random() * S, ky = Math.random() * S, kr = 3 + Math.random() * 7;
      var rg = x.createRadialGradient(kx, ky, 0.5, kx, ky, kr);
      rg.addColorStop(0, 'rgba(50,32,16,0.85)');
      rg.addColorStop(0.55, 'rgba(72,48,24,0.45)');
      rg.addColorStop(1, 'rgba(72,48,24,0)');
      x.fillStyle = rg;
      x.beginPath(); x.ellipse(kx, ky, kr, kr * 0.62, Math.random() * Math.PI, 0, Math.PI * 2); x.fill();
    }

    // 6) гвозди: по краям планок, металл с бликом
    for (var p4 = 1; p4 < planks; p4++) {
      for (var nn = 0; nn < 3; nn++) {
        var nx = 40 + Math.random() * (S - 80), ny = p4 * ph + 6;
        var ng = x.createRadialGradient(nx - 1, ny - 1, 0.3, nx, ny, 3.2);
        ng.addColorStop(0, 'rgba(220,220,215,0.95)');
        ng.addColorStop(0.5, 'rgba(110,110,105,0.8)');
        ng.addColorStop(1, 'rgba(40,40,38,0.55)');
        x.fillStyle = ng;
        x.beginPath(); x.arc(nx, ny, 3, 0, Math.PI * 2); x.fill();
      }
    }

    // 7) грязь/потёртости: мягкие тёмные и светлые пятна
    for (var d = 0; d < 26; d++) {
      var dx2 = Math.random() * S, dy2 = Math.random() * S, dr = 8 + Math.random() * 36;
      var dg = x.createRadialGradient(dx2, dy2, 1, dx2, dy2, dr);
      var dark2 = Math.random() < 0.6;
      dg.addColorStop(0, dark2 ? 'rgba(40,28,14,' + (0.05 + Math.random() * 0.09).toFixed(3) + ')'
                               : 'rgba(240,220,180,' + (0.04 + Math.random() * 0.07).toFixed(3) + ')');
      dg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = dg;
      x.beginPath(); x.arc(dx2, dy2, dr, 0, Math.PI * 2); x.fill();
    }

    // 8) попиксельный шум — иначе краска выглядит «пластиковой»
    var img = x.getImageData(0, 0, S, S), dd = img.data;
    for (var ii = 0; ii < dd.length; ii += 4) {
      var n2 = (Math.random() * 2 - 1) * 9;
      dd[ii] += n2; dd[ii + 1] += n2; dd[ii + 2] += n2;
    }
    x.putImageData(img, 0, 0);
    return c;
  }

  function canvasTex(c) {
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace !== undefined) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  /* ============================================================
     ✅ v0.9.4 ТЕКСТУРЫ УРОВНЕЙ ПОСТРОЕК (canvas 512×512):
     · солома — жёлтые пучки-волокна с перевязками (thatch);
     · камень — кладка из неровных серых камней с тёмными швами;
     · металл — тёмные стальные листы с заклёпками и царапинами
     У каждого уровня СВОЯ геометрическая детализация (см. tierAccent),
     не только текстура — уровни различимы с первого взгляда
     ============================================================ */
  function strawCanvas() {
    var S = 512;
    var c = document.createElement('canvas');
    c.width = c.height = S;
    var x = c.getContext('2d');
    x.fillStyle = '#b9983e';
    x.fillRect(0, 0, S, S);
    /* пучки соломы: наклонные волокна тёплых оттенков */
    for (var i = 0; i < 460; i++) {
      var sx = Math.random() * S, sy = Math.random() * S;
      var len = 40 + Math.random() * 90, ang = -0.45 + Math.random() * 0.9;
      var tone = Math.random();
      x.strokeStyle = tone < 0.5
        ? 'rgba(' + (176 + Math.random() * 40 | 0) + ',' + (142 + Math.random() * 30 | 0) + ',52,0.85)'
        : 'rgba(' + (198 + Math.random() * 30 | 0) + ',' + (168 + Math.random() * 24 | 0) + ',88,0.8)';
      x.lineWidth = 1.6 + Math.random() * 2.6;
      x.beginPath();
      x.moveTo(sx, sy);
      x.lineTo(sx + Math.sin(ang) * len, sy + Math.cos(ang) * len * 0.4);
      x.stroke();
    }
    /* перевязки: тёмные горизонтальные ряды-обвязка */
    for (var r = 0; r < 5; r++) {
      var ry = 40 + r * 100 + Math.random() * 12;
      x.fillStyle = 'rgba(74,56,18,0.55)';
      x.fillRect(0, ry, S, 9 + Math.random() * 6);
      x.fillStyle = 'rgba(240,214,140,0.28)';
      x.fillRect(0, ry - 4, S, 3);
    }
    var img = x.getImageData(0, 0, S, S), dd = img.data;
    for (var ii = 0; ii < dd.length; ii += 4) {
      var n2 = (Math.random() * 2 - 1) * 10;
      dd[ii] += n2; dd[ii + 1] += n2; dd[ii + 2] += n2;
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  /* ============================================================
     ✅ v0.10.0 ТЕКСТУРА КАМНЯ — ПОЛНАЯ ЗАМЕНА («детская» кладка с
     круглыми кирпичиками и блесками убрана). Новая — реалистичная,
     шероховатая, детализированная:
     · неровные ВАЛУНЫ неправильной формы (полигоны с рваными краями),
       у каждого свой оттенок и затенение (свет сверху-слева);
     · тёмные швы-раствор с тенью по краям валунов;
     · трещины и сколы, крап зерна (многослойный value-noise);
     · ОТДЕЛЬНАЯ карта высот (bumpMap) — швы утоплены, поверхность
       камня бугристая: на свету виден настоящий рельеф, не наклейка
     ============================================================ */
  function stoneCanvas() {
    var S = 512;
    var c = document.createElement('canvas');
    c.width = c.height = S;
    var x = c.getContext('2d');
    var N = window.BrixNoise;
    var rnd = N ? null : null;
    /* детерминированный генератор (текстура одинакова у всех клиентов) */
    var seed = 20177;
    function sr() {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    }
    function fbm(px, py) {
      return N ? N.fbm(px * 5.3, py * 5.3, 4) : (sr() * 0.6 + 0.2);
    }
    /* 1) раствор: тёмно-серый с неровным тоном */
    x.fillStyle = '#3d3a36';
    x.fillRect(0, 0, S, S);
    (function () {   // шум по раствору
      var im = x.getImageData(0, 0, S, S), dd = im.data;
      for (var i = 0; i < dd.length; i += 4) {
        var v = (sr() - 0.5) * 26 + (fbm((i / 4) % S, Math.floor((i / 4) / S)) - 0.5) * 30;
        dd[i] += v; dd[i + 1] += v; dd[i + 2] += v * 0.9;
      }
      x.putImageData(im, 0, 0);
    })();
    /* 2) ВАЛУНЫ: неправильные многоугольники в шахматно-смещённых
          ячейках; соседние ячейки дают вариативность размера */
    var rows = 5, cols = 6;
    for (var r = 0; r < rows; r++) {
      for (var cc = 0; cc < cols; cc++) {
        var cw = S / cols, ch = S / rows;
        var cx = (cc + (r % 2 ? 0.5 : 0.18)) * cw + (sr() - 0.5) * cw * 0.2;
        var cy = (r + 0.5) * ch + (sr() - 0.5) * ch * 0.2;
        var rad = Math.min(cw, ch) * (0.40 + sr() * 0.22);
        var tone = 0.72 + fbm(r * 3.1 + cc * 7.7, cc * 4.3 + r * 9.1) * 0.55;
        var gR = Math.round(148 * tone), gG = Math.round(143 * tone), gB = Math.round(133 * tone);
        /* валун: 12 вершин, СИЛЬНО рваный контур (углы сохраним:
           сглаживание только точечное, без «яиц») */
        var pts = [];
        var K = 12;
        for (var k = 0; k < K; k++) {
          var ang = k / K * Math.PI * 2 + (sr() - 0.5) * 0.3;
          var rr = rad * (0.62 + sr() * 0.55);
          pts.push([cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr * 0.82]);
        }
        x.beginPath();
        x.moveTo(pts[0][0], pts[0][1]);
        for (var k2 = 1; k2 <= K; k2++) {
          var p0 = pts[k2 % K], pp = pts[k2 - 1];
          /* срезанный угол: чуть-чуть скругляем вершину, грань остаётся */
          x.lineTo(pp[0], pp[1]);
          x.lineTo((pp[0] + p0[0]) / 2 + (sr() - 0.5) * 3,
                   (pp[1] + p0[1]) / 2 + (sr() - 0.5) * 3);
        }
        x.closePath();
        /* тень-шов вокруг валуна (тоньше и мягче) */
        x.strokeStyle = 'rgba(18,15,12,0.8)';
        x.lineWidth = 5;
        x.stroke();
        x.fillStyle = 'rgb(' + gR + ',' + gG + ',' + gB + ')';
        x.fill();
        x.save();
        x.clip();
        /* объём: свет сверху-слева, тень снизу-справа */
        var sg = x.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
        sg.addColorStop(0, 'rgba(236,232,220,0.30)');
        sg.addColorStop(0.45, 'rgba(0,0,0,0)');
        sg.addColorStop(1, 'rgba(20,16,12,0.42)');
        x.fillStyle = sg;
        x.fillRect(cx - rad * 1.2, cy - rad * 1.2, rad * 2.4, rad * 2.4);
        /* крап и пятна (шероховатость) */
        for (var sp = 0; sp < 260; sp++) {
          var px = cx + (sr() - 0.5) * rad * 2.1;
          var py = cy + (sr() - 0.5) * rad * 1.9;
          var a = 0.05 + sr() * 0.14;
          x.fillStyle = sr() > 0.5 ? 'rgba(238,232,218,' + a.toFixed(3) + ')'
                                   : 'rgba(30,26,22,' + a.toFixed(3) + ')';
          var sz2 = 0.6 + sr() * 1.9;
          x.fillRect(px, py, sz2, sz2);
        }
        /* слоистость: 2–4 горизонтальные тёмные полосы-страты */
        var strata = 2 + Math.floor(sr() * 3);
        for (var st = 0; st < strata; st++) {
          var sy = cy - rad * 0.8 + (st + sr() * 0.6) * (rad * 1.6 / strata);
          x.fillStyle = 'rgba(28,24,20,' + (0.10 + sr() * 0.14).toFixed(3) + ')';
          x.fillRect(cx - rad * 1.2, sy, rad * 2.4, 2 + sr() * 4);
        }
        /* сколы на кромке: тёмные «зубцы» по краю валуна */
        for (var chp = 0; chp < 5; chp++) {
          var ca = sr() * Math.PI * 2;
          var exx = cx + Math.cos(ca) * rad * 0.72, eyy = cy + Math.sin(ca) * rad * 0.62;
          x.fillStyle = 'rgba(24,20,16,' + (0.16 + sr() * 0.2).toFixed(3) + ')';
          x.beginPath();
          x.ellipse(exx, eyy, 3 + sr() * 7, 2 + sr() * 5, ca, 0, Math.PI * 2);
          x.fill();
        }
        /* трещина на части валунов */
        if (sr() > 0.62) {
          x.strokeStyle = 'rgba(24,20,16,0.5)';
          x.lineWidth = 1.3;
          x.beginPath();
          var qx = cx + (sr() - 0.5) * rad, qy = cy - rad * 0.7;
          x.moveTo(qx, qy);
          for (var qk = 0; qk < 5; qk++) {
            qx += (sr() - 0.5) * rad * 0.5;
            qy += rad * 0.3 * (0.6 + sr() * 0.5);
            x.lineTo(qx, qy);
          }
          x.stroke();
        }
        x.restore();
      }
    }
    /* 3) общий тонкий шум-зерно поверх всего */
    (function () {
      var im3 = x.getImageData(0, 0, S, S), dd3 = im3.data;
      for (var j = 0; j < dd3.length; j += 4) {
        var v3 = (sr() - 0.5) * 14;
        dd3[j] += v3; dd3[j + 1] += v3; dd3[j + 2] += v3;
      }
      x.putImageData(im3, 0, 0);
    })();
    return c;
  }
  /** ✅ v0.10.0: КАРТА ВЫСОТ камня для bumpMap — швы утоплены (тёмное =
      низко), поверхность валунов бугристая. Рельеф виден на свету */
  function stoneBumpCanvas() {
    var S = 256;
    var c = document.createElement('canvas');
    c.width = c.height = S;
    var x = c.getContext('2d');
    var seed = 20177;   // ТОТ ЖЕ сид раскладки, что у цвета
    function sr() {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    }
    x.fillStyle = '#2a2a2a';   // раствор — низко
    x.fillRect(0, 0, S, S);
    var rows = 5, cols = 6;
    for (var r = 0; r < rows; r++) {
      for (var cc = 0; cc < cols; cc++) {
        var cw = S / cols, ch = S / rows;
        var cx = (cc + (r % 2 ? 0.5 : 0.18)) * cw + (sr() - 0.5) * cw * 0.2;
        var cy = (r + 0.5) * ch + (sr() - 0.5) * ch * 0.2;
        var rad = Math.min(cw, ch) * (0.40 + sr() * 0.22);
        var pts = [];
        var K = 9;
        for (var k = 0; k < K; k++) {
          var ang = k / K * Math.PI * 2 + (sr() - 0.5) * 0.22;
          var rr = rad * (0.78 + sr() * 0.4);
          pts.push([cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr * 0.86]);
        }
        x.beginPath();
        x.moveTo(pts[0][0], pts[0][1]);
        for (var k2 = 1; k2 <= K; k2++) {
          var p0 = pts[k2 % K], pp = pts[k2 - 1];
          x.quadraticCurveTo(pp[0], pp[1], (pp[0] + p0[0]) / 2, (pp[1] + p0[1]) / 2);
        }
        x.closePath();
        x.fillStyle = '#c8c8c8';   // камень — высоко
        x.fill();
        /* бугристость внутри: пятна светлее/темнее */
        for (var sp = 0; sp < 120; sp++) {
          var v = Math.round(150 + (sr() - 0.5) * 90);
          x.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
          var px = cx + (sr() - 0.5) * rad * 2, py = cy + (sr() - 0.5) * rad * 1.8;
          x.fillRect(px, py, 1 + sr() * 2.4, 1 + sr() * 2.4);
        }
      }
    }
    /* сгладить края швов — bump без «лесенки» */
    try { x.filter = 'blur(1.5px)'; x.drawImage(c, 0, 0); x.filter = 'none'; } catch (eF) {}
    return c;
  }
  function metalCanvas() {
    var S = 512;
    var c = document.createElement('canvas');
    c.width = c.height = S;
    var x = c.getContext('2d');
    var gr = x.createLinearGradient(0, 0, S, S);
    /* ✅ v0.9.5: металл СВЕТЛЕЕ (просьба игрока — «метал стенка очень тёмная») */
    gr.addColorStop(0, '#a7aeba');
    gr.addColorStop(0.5, '#949ba6');
    gr.addColorStop(1, '#868d99');
    x.fillStyle = gr;
    x.fillRect(0, 0, S, S);
    /* стыки листов */
    x.strokeStyle = 'rgba(45,50,56,0.9)';
    x.lineWidth = 5;
    for (var p = 1; p < 4; p++) {
      x.beginPath(); x.moveTo(p * S / 4, 0); x.lineTo(p * S / 4, S); x.stroke();
      x.beginPath(); x.moveTo(0, p * S / 4); x.lineTo(S, p * S / 4); x.stroke();
    }
    x.strokeStyle = 'rgba(200,210,220,0.12)';
    x.lineWidth = 2;
    for (var p2 = 1; p2 < 4; p2++) {
      x.beginPath(); x.moveTo(p2 * S / 4 + 4, 0); x.lineTo(p2 * S / 4 + 4, S); x.stroke();
    }
    /* царапины */
    for (var i = 0; i < 240; i++) {
      x.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.2)';
      x.lineWidth = 0.8 + Math.random() * 1.4;
      var xx = Math.random() * S, yy = Math.random() * S;
      x.beginPath(); x.moveTo(xx, yy);
      x.lineTo(xx + (Math.random() * 60 - 30), yy + (Math.random() * 8 - 4));
      x.stroke();
    }
    /* заклёпки по стыкам */
    for (var p3 = 0; p3 <= 4; p3++) {
      for (var q = 0; q <= 4; q++) {
        var rx2 = p3 * S / 4, ry2 = q * S / 4;
        for (var dx = -1; dx <= 1; dx += 2) {
          for (var dy = -1; dy <= 1; dy += 2) {
            var cx2 = rx2 + dx * 14, cy2 = ry2 + dy * 14;
            var rg = x.createRadialGradient(cx2 - 1, cy2 - 1, 0.4, cx2, cy2, 5);
            rg.addColorStop(0, 'rgba(215,220,228,0.95)');
            rg.addColorStop(0.6, 'rgba(90,96,104,0.9)');
            rg.addColorStop(1, 'rgba(20,22,24,0.6)');
            x.fillStyle = rg;
            x.beginPath(); x.arc(cx2, cy2, 4.4, 0, Math.PI * 2); x.fill();
          }
        }
      }
    }
    return c;
  }

  /* ---------- материалы/геометрии (общие, создаются в init) ---------- */
  var _mat = null, _geo = null, _disposables = [];

  function buildMaterials() {
    var deckTex = canvasTex(woodCanvas({ planks: 7, tone: [158, 114, 66] }));
    var wallTex = canvasTex(woodCanvas({ planks: 6, vertical: true, tone: [143, 102, 58] }));
    var ceilTex = canvasTex(woodCanvas({ planks: 8, tone: [128, 96, 58] }));
    var postTex = canvasTex(woodCanvas({ planks: 3, vertical: true, tone: [110, 78, 44] }));
    var leafTex = canvasTex(woodCanvas({ planks: 5, vertical: true, tone: [124, 89, 50] }));
    var chestTex = canvasTex(woodCanvas({ planks: 5, tone: [121, 86, 50] }));   // ✅ v0.4.22
    /* ✅ v0.9.4: текстуры уровней — солома/камень/металл */
    var strawTex = canvasTex(strawCanvas());
    var stoneTex = canvasTex(stoneCanvas());
    /* ✅ v0.10.0: bump-карта камня (не sRGB — данные высот) */
    var stoneBumpTex = new THREE.CanvasTexture(stoneBumpCanvas());
    stoneBumpTex.wrapS = stoneBumpTex.wrapT = THREE.RepeatWrapping;
    stoneBumpTex.anisotropy = 8;
    var metalTex = canvasTex(metalCanvas());
    _mat = {
      deck: new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.88, metalness: 0.02 }),
      wall: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0.02 }),
      ceil: new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.92, metalness: 0.02 }),
      post: new THREE.MeshStandardMaterial({ map: postTex, roughness: 0.95, metalness: 0.0 }),
      beam: new THREE.MeshStandardMaterial({ map: postTex, roughness: 0.95, metalness: 0.0,
        color: 0xb9a288 }),
      /* ✅ v0.4.10: дверь, металл замка и лампочки замка */
      leaf: new THREE.MeshStandardMaterial({ map: leafTex, roughness: 0.85, metalness: 0.02 }),
      lock: new THREE.MeshStandardMaterial({ color: 0x45464b, roughness: 0.45, metalness: 0.65 }),
      lampOn: new THREE.MeshBasicMaterial({ color: 0x46d95c }),   // зелёная — кода нет
      lampOff: new THREE.MeshBasicMaterial({ color: 0xe23c2a }),  // красная — код есть
      /* ✅ v0.4.22: сундук — доски, тёмные накладки, железо, латунь */
      chestWood: new THREE.MeshStandardMaterial({ map: chestTex, roughness: 0.85, metalness: 0.02 }),
      chestDark: new THREE.MeshStandardMaterial({ color: 0x392c1c, roughness: 0.92, metalness: 0.02 }),
      chestIron: new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.5, metalness: 0.6 }),
      chestBrass: new THREE.MeshStandardMaterial({ color: 0xb08d3f, roughness: 0.42, metalness: 0.65 }),
      /* ✅ v0.9.4 УРОВНИ ПОСТРОЕК: солома / камень / металл — свои материалы
         (основной + акцентный для деталей). Дерево — обычные материалы выше */
      straw: new THREE.MeshStandardMaterial({ map: strawTex, roughness: 0.96, metalness: 0.0 }),
      /* ✅ v0.10.0: реалистичный камень + bumpMap (швы утоплены,
         поверхность бугристая), шероховатость выше — матовый, не «пластик» */
      stone: new THREE.MeshStandardMaterial({ map: stoneTex,
        bumpMap: stoneBumpTex, bumpScale: 0.38,
        roughness: 0.97, metalness: 0.0 }),
      stoneDark: new THREE.MeshStandardMaterial({ color: 0x6e6961, roughness: 0.92, metalness: 0.02 }),
      metal: new THREE.MeshStandardMaterial({ map: metalTex, roughness: 0.5, metalness: 0.45 }),
      metalDark: new THREE.MeshStandardMaterial({ color: 0x5f676f, roughness: 0.5, metalness: 0.5 })
    };
    _disposables.push(deckTex, wallTex, ceilTex, postTex, leafTex, chestTex,
      strawTex, stoneTex, stoneBumpTex, metalTex);
    /* пара материалов уровня: [основной, акцент]; дерево (1) — дефолт детали */
    _mat.tierPair = function (tier, defMain, defAccent) {
      if (tier === 0) return [this.straw, this.beam];
      if (tier === 2) return [this.stone, this.stoneDark];
      if (tier === 3) return [this.metal, this.metalDark];
      return [defMain || this.wall, defAccent || this.beam];
    };
    _geo = {
      deck: new THREE.BoxGeometry(CELL, DECK_T, CELL),
      wall: new THREE.BoxGeometry(CELL, WALL_H, WALL_T),
      wbeam: new THREE.BoxGeometry(CELL + 0.05, 0.16, WALL_T + 0.06),
      ceil: new THREE.BoxGeometry(CELL, CEIL_T, CELL),
      joist: new THREE.BoxGeometry(CELL, 0.15, 0.2),
      dbeamX: new THREE.BoxGeometry(CELL + 0.1, 0.1, 0.16),
      dbeamZ: new THREE.BoxGeometry(0.16, 0.1, CELL + 0.1),
      post: new THREE.CylinderGeometry(POST_R, POST_R * 1.18, 1, 10),
      /* ✅ v0.4.10: окно (4 части стены + подоконник/перемычка) */
      wiBot: new THREE.BoxGeometry(CELL, WI_Y0, WALL_T),
      wiTop: new THREE.BoxGeometry(CELL, WALL_H - WI_Y1, WALL_T),
      wiSide: new THREE.BoxGeometry(CELL / 2 - WI_HALF, WI_Y1 - WI_Y0, WALL_T),
      wiSill: new THREE.BoxGeometry(WI_HALF * 2 + 0.16, 0.1, WALL_T + 0.10),
      wiLintel: new THREE.BoxGeometry(WI_HALF * 2 + 0.16, 0.1, WALL_T + 0.10),
      /* ✅ v0.4.10: дверной проём (2 столба + перемычка + наличники) */
      dwSide: new THREE.BoxGeometry(CELL / 2 - DW_HALF, WALL_H, WALL_T),
      dwTop: new THREE.BoxGeometry(DW_HALF * 2, WALL_H - DW_H, WALL_T),
      dwTrimV: new THREE.BoxGeometry(0.12, DW_H + 0.06, WALL_T + 0.09),
      dwTrimH: new THREE.BoxGeometry(DW_HALF * 2 + 0.20, 0.12, WALL_T + 0.09),
      /* ✅ v0.4.10: дверь + кодовый замок */
      doorLeaf: new THREE.BoxGeometry(DW_HALF * 2 - 0.04, DW_H - 0.04, 0.09),
      lockBox: new THREE.BoxGeometry(0.3, 0.4, 0.12),
      lockDot: new THREE.BoxGeometry(0.1, 0.1, 0.03),
    };
    for (var k in _geo) _disposables.push(_geo[k]);
  }

  /* ============================================================
     СОСТОЯНИЕ
     ============================================================ */
  var _scene = null, _camera = null, _terrainMesh = null, _groundY = null,
      _controls = null, _getPos = null, _quality = 'medium';
  var inited = false;

  var cellRecs = new Map();   // 'gx,gz' -> {f:{rec,group,deck}|null, c:{...}, c1:{...}, ld:{...}|null}
  var edgeRecs = new Map();   // 'gx,gz,e' (канонический) -> {rec, group}
  // ✅ v0.4.44: краевые ключи с уровнем — 'gx,gz,e' (этаж 0) и 'gx,gz,e,1' (2 этаж)
  var fTop = new Map();       // 'gx,gz' -> высота палубы (магнит + серверная проверка)
  var rayTargets = [];        // палубы и стены — для луча призрака
  var wallBoxes = [];         // AABB стен (мутируем на месте; ссылку держит controls)

  /* ============================================================
     ✅ v0.4.31 ЛОМАНИЕ ПОСТРОЕК: у каждой детали есть ХП.
       НОВЫЕ ХП: фундамент — 350, остальные постройки (стена/окно/
       проём/дверь/потолок) — 300, сундук — 25 (как был).
     Урон ТОЛЬКО топорами/кирками, «1 хп за N ударов» (дробный):
       каменный топор — 0.2 хп/удар (5 ударов = 1 хп)
       каменная кирка — 0.25 хп/удар (4 удара = 1 хп)
       железная кирка — 0.5 хп/удар (2 удара = 1 хп)
       железный топор — 1/3 хп/удар (3 удара = 1 хп)
     В серверном режиме авторитет — СЕРВЕР: он шлёт 'bhp' (остаток) и
     'brem' (сломал, удаляется у ВСЕХ). В соло/вкладках — localHit.
     hitGroups — группы для луча удара и луча ХП-бара, pieceById —
     id -> запись (ХП-бар прицела, звук, чистка), pieceHp — остаток хп
     ============================================================ */
  var hitGroups = [];         // THREE.Group каждой живой детали
  var pieceById = new Map();  // id -> entry { rec, group, ... }
  var pieceHp = new Map();    // id -> остаток хп (сервер шлёт 'bhp', соло — localHit)
  var BUILD_MAX_HP = { f: 350, w: 300, wi: 300, dw: 300, c: 300, dr: 300, ch: 25,
    /* ✅ v0.4.44: лестница 250 хп (просьба игрока), печка — как постройки.
       ✅ v0.9.8: верстак 250 хп (крепкий станок) */
    ld: 250, fu: 300, wb: 250 };
  /* ✅ v0.4.40 БУЛАВА по постройкам — тот же урон и на сервере
     (server.js BUILD_DMG.mace).
     ✅ v0.4.44: булава теперь ПО-НАСТОЯЩЕМУ ломает постройки (просьба
     игрока) — 30 хп за удар (стена/потолок 300 — 10 ударов, сундук — 1)
     ✅ v0.4.41 С4 по постройкам: 400 хп ЗА ВЗРЫВ (каждая постройка в
     радиусе). Только СОЛО/вкладки: в серверном режиме урон считает
     server.js в case 'c4boom' — туда BUILD_DMG.c4 НЕ добавляем, чтобы
     подделанный bhit не ломал стены одним ударом */
  var BUILD_DMG = { axe: 0.2, pickaxe: 0.25, ironPickaxe: 0.5, ironAxe: 1 / 3, mace: 30,
    c4: 400 };
  function buildMaxHp(ty) { return BUILD_MAX_HP[ty] || 300; }

  /* ============================================================
     ✅ v0.9.4 СИСТЕМА УЛУЧШЕНИЯ ПОСТРОЕК (киянка + Z):
     4 уровня — СОЛОМА (0) → ДЕРЕВО (1) → КАМЕНЬ (2) → МЕТАЛЛ (3).
     Улучшает КИЯНКА (предмет крафта): Z рядом с постройкой — колесо
     «Дерево / Камень / Металл». Можно ПРЫГАТЬ через уровни — тогда
     списываются ресурсы ВСЕХ промежуточных уровней (солома→металл
     стены = 20 дерева + 25 камня + 40 фрагментов).
     HP по уровням: 100 / 250 / 500 / 800. Лестница — только до дерева
     (камень/металл для неё НЕДОСТУПНЫ, как просил игрок).
     Отдельные предметы (печка/дверь/сундук/верстак) по ступеням
     НЕ улучшаются — у них своя стоимость установки.
     Синхронизация и сохранение: сервер (bupg → bupg всем + диск).
     ============================================================ */
  var TIER_HP = [100, 250, 500, 800];
  var TIER_NAME = [
    ['СОЛОМА', 'STRAW'], ['ДЕРЕВО', 'WOOD'], ['КАМЕНЬ', 'STONE'], ['МЕТАЛЛ', 'METAL']];
  /* что улучшается колесом киянки (сеточные детали) */
  var UPG_PIECES = { f: 1, w: 1, wi: 1, dw: 1, c: 1, ld: 1 };
  /* стоимость УРОВНЯ по деталям: [солома, дерево, камень, металл];
     null — уровень недоступен (лестница: камень/металл нельзя).
     Солома — стоимость УСТАНОВКИ, остальные — стоимость улучшения НА этот уровень */
  var UPG_COST = {
    f:  [{ wood: 25 }, { wood: 20 }, { stone: 25 }, { metal: 40 }],
    w:  [{ wood: 15 }, { wood: 20 }, { stone: 25 }, { metal: 40 }],
    wi: [{ wood: 15 }, { wood: 20 }, { stone: 25 }, { metal: 40 }],
    dw: [{ wood: 15 }, { wood: 20 }, { stone: 25 }, { metal: 30 }],
    c:  [{ wood: 10 }, { wood: 15 }, { stone: 25 }, { metal: 35 }],
    ld: [{ wood: 20 }, { wood: 25 }, null, null]
  };
  /* максимум хп детали с учётом уровня (level без тира — старая шкала) */
  function buildMaxHpTier(ty, tier) {
    if (UPG_PIECES[ty] && tier !== undefined && tier !== null) {
      return TIER_HP[Math.max(0, Math.min(3, tier | 0))];
    }
    return buildMaxHp(ty);
  }
  /* суммарная стоимость улучшения с tierFrom на tierTo (прыжок через
     уровни = сумма промежуточных). Возвращает { item: count } или null */
  function upgCostSum(ty, tierFrom, tierTo) {
    var table = UPG_COST[ty];
    if (!table) return null;
    var sum = {};
    for (var t = tierFrom + 1; t <= tierTo; t++) {
      if (!table[t]) return null;          // недоступный уровень в пути
      for (var k in table[t]) sum[k] = (sum[k] || 0) + table[t][k];
    }
    return sum;
  }
  /* ============================================================
     ✅ v0.9.6 СТОИМОСТЬ УСТАНОВКИ: раньше соломенная деталь ставилась
     БЕСПЛАТНО (дерево не списывалось — баг), а сундук/печка/верстак/
     дверь вообще не имели цены. Теперь ЛКМ с планом СПИСЫВАЕТ ресурсы:
     сеточные детали — ставка соломенного уровня из UPG_COST[ty][0]
     (фундамент 25 дерева, стена/окно/проём 15, потолок 10, лестница 20),
     разовые предметы — своя цена (как в Rust):
     сундук 25 дерева, печка 50 камня, дверь 15 дерева + 5 фрагментов,
     верстак 50 скрапа + 100 дерева. Не хватает — призрак красный,
     ЛКМ не ставит, тост «Не хватает ресурсов». При отказе сервера
     (bdeny) ресурсы ВОЗВРАЩАЮТСЯ (см. refundCost в onBdeny)
     ============================================================ */
  var INSTALL_COST = {
    ch: { wood: 25 },                    // сундук
    fu: { stone: 50 },                   // печка
    wb: { scrap: 50, wood: 100 },        // верстак
    dr: { wood: 15, metal: 5 },          // дверь (в дверной проём)
    /* ✅ v0.10.0: спальный мешок — из ТКАНИ (дроп сломанных кактусов) */
    sb: { cloth: 30 }                    // спальный мешок: 30 ткани
  };
  /* цена установки детали (сеточные — соломенная ставка, разовые — своя) */
  function installCost(ty) {
    if (UPG_PIECES[ty]) return UPG_COST[ty] && UPG_COST[ty][0];
    return INSTALL_COST[ty] || null;
  }
  /* хватает ли ресурсов и списать их (all-or-nothing). silent — без тостов
     (авто-повтор установки после badopt) */
  function payCost(cost, silent) {
    if (!cost) return true;
    var inv = window.BrixInventory && BrixInventory.get();
    if (!inv) return true;               // инвентаря нет (не должен быть) — не мешаем
    for (var k in cost) {
      if (inv.countItem(k) < cost[k]) {
        if (!silent && window.BrixHud) {
          BrixHud.toast(L('Не хватает ресурсов: ' + costText(cost),
            'Not enough resources: ' + costText(cost)), 4);
        }
        if (!silent && window.menuAudio) menuAudio.error();
        return false;
      }
    }
    for (var k2 in cost) inv.removeCountByItem(k2, cost[k2]);
    return true;
  }
  /* вернуть списанное (сервер отказал в установке) */
  function refundCost(cost) {
    if (!cost) return;
    var inv = window.BrixInventory && BrixInventory.get();
    if (!inv) return;
    for (var k in cost) inv.addItem(k, cost[k]);
  }
  /* установку можно оплатить? (для красного призрака) */
  function canAfford(ty) {
    var cost = installCost(ty);
    if (!cost) return true;
    var inv = window.BrixInventory && BrixInventory.get();
    if (!inv) return true;
    for (var k in cost) {
      if (inv.countItem(k) < cost[k]) return false;
    }
    return true;
  }
  function tierOf(rec) { return (rec && rec.tier !== undefined && rec.tier !== null) ? rec.tier : 1; }

  var current = 'f';          // выбранная деталь
  var placeCd = 0;
  var localSeq = 0;
  var pendingPlace = {};      // tid -> {rec, timer} (ожидание ответа сервера)
  var myName = 'Строитель';

  /* ---------- публичное: пол под ногами (фундамент/потолок) ---------- */
  /* ✅ v0.4.44: + потолок 2 ЭТАЖА (cell.c1) — ходьба по перекрытию
     2 этажа работает так же, как по потолку 1 этажа */
  function floorAt(x, z, feetY) {
    var best = null;
    cellRecs.forEach(function (cell) {
      if (cell.f) {
        var cx = cell.f.rec.gx * CELL, cz = cell.f.rec.gz * CELL;
        if (Math.abs(x - cx) <= CELL / 2 && Math.abs(z - cz) <= CELL / 2 &&
            cell.f.rec.top <= feetY + STEP_UP && (best === null || cell.f.rec.top > best)) {
          best = cell.f.rec.top;
        }
      }
      if (cell.c) {
        var cx2 = cell.c.rec.gx * CELL, cz2 = cell.c.rec.gz * CELL;
        var ct = cell.c.rec.top + CEIL_T;
        if (Math.abs(x - cx2) <= CELL / 2 && Math.abs(z - cz2) <= CELL / 2 &&
            ct <= feetY + STEP_UP && (best === null || ct > best)) {
          best = ct;
        }
      }
      if (cell.c1) {
        var cx3 = cell.c1.rec.gx * CELL, cz3 = cell.c1.rec.gz * CELL;
        var ct1 = cell.c1.rec.top + CEIL_T;
        if (Math.abs(x - cx3) <= CELL / 2 && Math.abs(z - cz3) <= CELL / 2 &&
            ct1 <= feetY + STEP_UP && (best === null || ct1 > best)) {
          best = ct1;
        }
      }
      /* ✅ v0.4.45 ЛЕСТНИЦА-СТУПЕНИ: ходьба ПО СТУПЕНЯМ — floorAt держит
         игрока на ступеньке/площадке (подъёмы 0.324/0.27 < STEP_UP 0.55,
         спуски < FALL_GRAB 0.55 — заходит и спускается БЕЗ прыжков).
         «Жать W на месте» больше не нужно — лестница как на фото */
      if (cell.ld) {
        var st = stairH(cell.ld.rec, x, z);
        if (st !== null && st <= feetY + STEP_UP && (best === null || st > best)) {
          best = st;
        }
      }
    });
    return best;
  }

  /* ============================================================
     СБОРКА МЕШЕЙ
     ============================================================ */
  function shadow(o) {
    o.castShadow = _quality !== 'low';
    o.receiveShadow = true;
    return o;
  }

  /* ✅ v0.9.5: декорации уровней УБРАНЫ (просьба игрока — «лишние
     квадраты/линии») — уровни различаются ТОЛЬКО материалом-текстурой */

  /** фундамент: палуба + рамка + 4 ТОЛСТЫЕ НОГИ (длина — по рельефу угла)
      ✅ v0.9.4: материалы по уровню (rec.tier) + деталировка уровня */
  function buildFoundationGroup(rec) {
    var tier = tierOf(rec);
    var pair = _mat.tierPair(tier, _mat.deck, _mat.beam);
    var g = new THREE.Group();
    var deck = shadow(new THREE.Mesh(_geo.deck, pair[0]));
    deck.position.y = -DECK_T / 2;
    deck.userData.bcell = key(rec.gx, rec.gz);
    g.add(deck);

    // рамка по периметру — палуба не «плоская доска»
    var b1 = shadow(new THREE.Mesh(_geo.dbeamX, pair[1])); b1.position.set(0, -0.06, CELL / 2 - 0.08); g.add(b1);
    var b2 = shadow(new THREE.Mesh(_geo.dbeamX, pair[1])); b2.position.set(0, -0.06, -(CELL / 2 - 0.08)); g.add(b2);
    var b3 = shadow(new THREE.Mesh(_geo.dbeamZ, pair[1])); b3.position.set(CELL / 2 - 0.08, -0.06, 0); g.add(b3);
    var b4 = shadow(new THREE.Mesh(_geo.dbeamZ, pair[1])); b4.position.set(-(CELL / 2 - 0.08), -0.06, 0); g.add(b4);

    // 4 толстые ноги: нижний конец зарыт в землю на 0.45 м ниже рельефа угла
    var offs = [[-1.26, -1.26], [1.26, -1.26], [1.26, 1.26], [-1.26, 1.26]];
    for (var i = 0; i < offs.length; i++) {
      var th = _groundY(rec.gx * CELL + offs[i][0], rec.gz * CELL + offs[i][1]);
      var len = Math.max(0.2, rec.top - (th - 0.45));
      var post = shadow(new THREE.Mesh(_geo.post, pair[1]));
      post.scale.y = len;
      post.position.set(offs[i][0], -len / 2 + 0.02, offs[i][1]);
      g.add(post);
    }
    g.position.set(rec.gx * CELL, rec.top, rec.gz * CELL);
    return { group: g, deck: deck };
  }

  /** общий низ стены/окна/проёма/двери: позиция и поворот группы по краю.
      Локальный ноль — НИЗ стены, центр по длине */
  function placeEdge(g, rec) {
    var e = rec.e;
    var X0 = rec.gx * CELL, Z0 = rec.gz * CELL, half = CELL / 2;
    if (e === 0) { g.position.set(X0, rec.top, Z0 - half); }
    else if (e === 2) { g.position.set(X0, rec.top, Z0 + half); }
    else if (e === 1) { g.position.set(X0 + half, rec.top, Z0); g.rotation.y = Math.PI / 2; }
    else { g.position.set(X0 - half, rec.top, Z0); g.rotation.y = Math.PI / 2; }
  }

  /** стена: плита + горизонтальная балка (✅ v0.9.4: материалы по уровню) */
  function buildWallGroup(rec) {
    var tier = tierOf(rec);
    var pair = _mat.tierPair(tier, _mat.wall, _mat.beam);
    var g = new THREE.Group();
    var slab = shadow(new THREE.Mesh(_geo.wall, pair[0]));
    slab.position.y = WALL_H / 2;
    g.add(slab);
    var beam = shadow(new THREE.Mesh(_geo.wbeam, pair[1]));
    beam.position.y = WALL_H * 0.48;
    g.add(beam);
    placeEdge(g, rec);
    return { group: g, slab: slab };
  }

  /** ✅ v0.4.10 ОКНО: стена с проёмом (низ/верх/бока) + подоконник и
      перемычка. Сквозь проём видно и летит пуля; игрок перелазит прыжком
      ✅ v0.9.4: материалы по уровню */
  function buildWindowGroup(rec) {
    var tier = tierOf(rec);
    var pair = _mat.tierPair(tier, _mat.wall, _mat.beam);
    var g = new THREE.Group();
    var parts = [];
    function part(geo, x, y, mat) {
      var m = shadow(new THREE.Mesh(geo, mat || pair[0]));
      m.position.set(x, y, 0);
      m.userData.bwin = rec.id;
      g.add(m); parts.push(m);
      return m;
    }
    part(_geo.wiBot, 0, WI_Y0 / 2);                       // под окном
    part(_geo.wiTop, 0, WI_Y1 + (WALL_H - WI_Y1) / 2);    // над окном
    part(_geo.wiSide, -(CELL / 2 + WI_HALF) / 2, (WI_Y0 + WI_Y1) / 2);   // слева
    part(_geo.wiSide, (CELL / 2 + WI_HALF) / 2, (WI_Y0 + WI_Y1) / 2);    // справа
    part(_geo.wiSill, 0, WI_Y0, pair[1]);                 // подоконник
    part(_geo.wiLintel, 0, WI_Y1, pair[1]);               // перемычка
    placeEdge(g, rec);
    return { group: g, slab: parts[0], solids: parts.slice(1) };
  }

  /** ✅ v0.4.10 ДВЕРНОЙ ПРОЁМ: 2 столба + перемычка + наличники.
      Проём 1.14×2.2 м — свободно проходит игрок, позже — дверь
      ✅ v0.9.4: материалы по уровню */
  function buildDoorwayGroup(rec) {
    var tier = tierOf(rec);
    var pair = _mat.tierPair(tier, _mat.wall, _mat.beam);
    var g = new THREE.Group();
    var parts = [];
    function part(geo, x, y, mat) {
      var m = shadow(new THREE.Mesh(geo, mat || pair[0]));
      m.position.set(x, y, 0);
      g.add(m); parts.push(m);
      return m;
    }
    part(_geo.dwSide, -(CELL / 2 + DW_HALF) / 2, WALL_H / 2);   // столб слева
    part(_geo.dwSide, (CELL / 2 + DW_HALF) / 2, WALL_H / 2);    // столб справа
    part(_geo.dwTop, 0, DW_H + (WALL_H - DW_H) / 2);            // перемычка
    part(_geo.dwTrimV, -(DW_HALF + 0.06), DW_H / 2, pair[1]);   // наличник слева
    part(_geo.dwTrimV, DW_HALF + 0.06, DW_H / 2, pair[1]);      // наличник справа
    part(_geo.dwTrimH, 0, DW_H + 0.06, pair[1]);                // наличник сверху
    placeEdge(g, rec);
    return { group: g, slab: parts[0], solids: parts.slice(1) };
  }

  /** ✅ v0.4.12: НЕВИДИМЫЙ увеличенный хитбокс замка (кэшируется — один
      на все двери): попадание рядом с замком = «на замок». Размер —
      чуть больше самого замка, ЦЕНТР ПОЛОТНА НЕ ЗАХВАТЫВАЕТ:
      F у центра двери = открыть/закрыть, F у края (замок) = код */
  var _lockHitGeo = null, _lockHitMat = null;
  function lockHitMesh() {
    if (!_lockHitGeo) {
      _lockHitGeo = new THREE.BoxGeometry(0.34, 0.42, 0.3);
      _lockHitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0,
        depthWrite: false, depthTest: false });
      _disposables.push({ dispose: function () {
        if (_lockHitGeo) { _lockHitGeo.dispose(); _lockHitGeo = null; }
        if (_lockHitMat) { _lockHitMat.dispose(); _lockHitMat = null; }
      } });
    }
    return new THREE.Mesh(_lockHitGeo, _lockHitMat);
  }

  /** ✅ v0.4.10 ДВЕРЬ: рама (= проём) + полотно на петле + КОДОВЫЙ ЗАМК
      с лампочкой (зелёная — кода нет, красная — есть). Полотно вращается
      вокруг левой петли (leafPivot) — анимация открытия в tick() */
  function buildDoorGroup(rec) {
    var g = new THREE.Group();
    var parts = [];
    function part(geo, x, y, mat) {
      var m = shadow(new THREE.Mesh(geo, mat || _mat.wall));
      m.position.set(x, y, 0);
      m.userData.bid = rec.id;
      g.add(m); parts.push(m);
      return m;
    }
    part(_geo.dwSide, -(CELL / 2 + DW_HALF) / 2, WALL_H / 2);
    part(_geo.dwSide, (CELL / 2 + DW_HALF) / 2, WALL_H / 2);
    part(_geo.dwTop, 0, DW_H + (WALL_H - DW_H) / 2);
    part(_geo.dwTrimV, -(DW_HALF + 0.06), DW_H / 2, _mat.beam);
    part(_geo.dwTrimV, DW_HALF + 0.06, DW_H / 2, _mat.beam);
    part(_geo.dwTrimH, 0, DW_H + 0.06, _mat.beam);
    // полотно на петле (левый край проёма); вращается целиком при открытии
    var pivot = new THREE.Group();
    pivot.position.set(-DW_HALF + 0.02, 0, 0);
    var leaf = shadow(new THREE.Mesh(_geo.doorLeaf, _mat.leaf));
    leaf.position.set(DW_HALF - 0.02, DW_H / 2, 0);
    leaf.userData.bid = rec.id;
    pivot.add(leaf);
    // кодовый замок на полотне (у края открывания, торчит наружу)
    var lock = shadow(new THREE.Mesh(_geo.lockBox, _mat.lock));
    lock.position.set(DW_HALF - 0.16, 1.42, 0.1);
    lock.userData.bid = rec.id; lock.userData.block = 1;
    pivot.add(lock);
    /* ✅ fix 0.4.12 «НЕ ПОПАДАЮ ПО ЗАМКУ»: замок маленький — попасть лучом
       трудно. Добавляем НЕВИДИМЫЙ увеличенный хитбокс вокруг него:
       наведение рядом с замком = «на замок» (подсказка и F работают) */
    var lockHit = lockHitMesh();
    lockHit.position.set(DW_HALF - 0.22, 1.4, 0.14);
    lockHit.userData.bid = rec.id; lockHit.userData.block = 1;
    lockHit.renderOrder = -1;
    pivot.add(lockHit);
    var dot = new THREE.Mesh(_geo.lockDot, (rec.hc ? _mat.lampOff : _mat.lampOn));
    dot.position.set(DW_HALF - 0.16, 1.18, 0.17);
    dot.userData.bid = rec.id; dot.userData.bdot = 1;
    pivot.add(dot);
    /* ✅ v0.9.4 КОДОВЫЙ ЗАМОК С ДВУХ СТОРОН (просьба игрока): второй
       комплект замок+хитбокс+лампа на ОБРАТНОЙ стороне полотна (z<0) —
       ставится сразу, контролируется и открывается с обеих сторон двери.
       Лампы и хитбоксы делят состояние rec.hc (updateLight красит обе) */
    var lock2 = shadow(new THREE.Mesh(_geo.lockBox, _mat.lock));
    lock2.position.set(DW_HALF - 0.16, 1.42, -0.1);
    lock2.userData.bid = rec.id; lock2.userData.block = 1;
    pivot.add(lock2);
    var lockHit2 = lockHitMesh();
    lockHit2.position.set(DW_HALF - 0.22, 1.4, -0.14);
    lockHit2.userData.bid = rec.id; lockHit2.userData.block = 1;
    lockHit2.renderOrder = -1;
    pivot.add(lockHit2);
    var dot2 = new THREE.Mesh(_geo.lockDot, (rec.hc ? _mat.lampOff : _mat.lampOn));
    dot2.position.set(DW_HALF - 0.16, 1.18, -0.17);
    dot2.userData.bid = rec.id; dot2.userData.bdot = 1;
    pivot.add(dot2);
    pivot.rotation.y = rec.open ? DOOR_OPEN_ANGLE : 0;
    g.add(pivot);
    parts.push(leaf); parts.push(lock);
    placeEdge(g, rec);
    return { group: g, slab: parts[0], solids: parts.slice(1),
      leafPivot: pivot, leaf: leaf, lock: lock, dot: dot, lockHit: lockHit,
      lock2: lock2, dot2: dot2, lockHit2: lockHit2 };
  }

  /** потолок: плита + 2 лага снизу (видны из комнаты). Ноль — НИЗ плиты
      ✅ v0.9.4: материалы по уровню */
  function buildCeilingGroup(rec) {
    var tier = tierOf(rec);
    var pair = _mat.tierPair(tier, _mat.ceil, _mat.beam);
    var g = new THREE.Group();
    var slab = shadow(new THREE.Mesh(_geo.ceil, pair[0]));
    slab.position.y = CEIL_T / 2;
    g.add(slab);
    var j1 = shadow(new THREE.Mesh(_geo.joist, pair[1])); j1.position.set(0, -0.075, 0.75); g.add(j1);
    var j2 = shadow(new THREE.Mesh(_geo.joist, pair[1])); j2.position.set(0, -0.075, -0.75); g.add(j2);
    g.position.set(rec.gx * CELL, rec.top, rec.gz * CELL);
    return { group: g, slab: slab };
  }

  /* ============================================================
     ✅ v0.4.22 СУНДУК-ХРАНИЛИЩЕ — процедурная модель: корпус из
     досок с тёмными швами, угловые накладки, две железные полосы,
     петли, латунная щеколда. Крышка висит на ОСИ у ЗАДНЕЙ кромки
     (lidPivot) и откидывается назад при открытии (анимация в tick)
     ============================================================ */
  var _chestGeo = null;
  function chestGeo() {
    if (_chestGeo) return _chestGeo;
    _chestGeo = {
      base: new THREE.BoxGeometry(0.86, 0.42, 0.52),
      plinth: new THREE.BoxGeometry(0.92, 0.07, 0.58),
      trim: new THREE.BoxGeometry(0.06, 0.42, 0.56),
      gap: new THREE.BoxGeometry(0.015, 0.40, 0.012),
      band: new THREE.BoxGeometry(0.90, 0.07, 0.56),
      lid: new THREE.BoxGeometry(0.86, 0.10, 0.52),
      lidBand: new THREE.BoxGeometry(0.90, 0.10, 0.04),
      hinge: new THREE.BoxGeometry(0.10, 0.05, 0.06),
      latch: new THREE.BoxGeometry(0.09, 0.12, 0.05),
      hasp: new THREE.BoxGeometry(0.05, 0.09, 0.035)
    };
    _disposables.push({ dispose: function () {
      if (!_chestGeo) return;
      for (var k in _chestGeo) {
        if (_chestGeo[k] && _chestGeo[k].dispose) _chestGeo[k].dispose();
      }
      _chestGeo = null;
    } });
    return _chestGeo;
  }

  function buildChestGroup(rec) {
    var G = chestGeo();
    var g = new THREE.Group();
    var wood = _mat.chestWood, dark = _mat.chestDark,
        iron = _mat.chestIron, brass = _mat.chestBrass;
    function m(geo, mat, x, y, z, parent) {
      var mm = shadow(new THREE.Mesh(geo, mat));
      mm.position.set(x, y, z);
      mm.userData.bid = rec.id;
      (parent || g).add(mm);
      return mm;
    }
    /* корпус: поднижник + доски + тёмные швы + угловые накладки */
    m(G.plinth, dark, 0, 0.045, 0);
    m(G.base, wood, 0, 0.29, 0);
    m(G.gap, dark, -0.145, 0.29, 0.263);   // швы между досками (спереди)
    m(G.gap, dark, 0.145, 0.29, 0.263);
    m(G.gap, dark, -0.145, 0.29, -0.263);  // и сзади
    m(G.gap, dark, 0.145, 0.29, -0.263);
    m(G.trim, dark, -0.40, 0.29, 0);
    m(G.trim, dark, 0.40, 0.29, 0);
    /* железные полосы-обивки корпуса */
    m(G.band, iron, 0, 0.16, 0);
    m(G.band, iron, 0, 0.42, 0);
    /* петли на задней кромке */
    m(G.hinge, iron, -0.30, 0.50, -0.24);
    m(G.hinge, iron, 0.30, 0.50, -0.24);
    /* латунная щеколда на передней стенке */
    m(G.latch, brass, 0, 0.44, 0.272);
    /* крышка: группа с осью у задней верхней кромки корпуса */
    var lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.50, -0.26);
    var lid = m(G.lid, wood, 0, 0.05, 0.26, lidPivot);
    m(G.lidBand, iron, 0, 0.05, 0.09, lidPivot);
    m(G.lidBand, iron, 0, 0.05, 0.43, lidPivot);
    m(G.hasp, brass, 0, -0.03, 0.52, lidPivot);
    g.add(lidPivot);
    return { group: g, lidPivot: lidPivot, lid: lid };
  }

  /* ============================================================
     ✅ v0.4.45 ЛЕСТНИЦА КАК НА ФОТО (ty 'ld', 250 хп) — ДЕРЕВЯННЫЕ
     СТУПЕНИ С ПЛОЩАДКОЙ (как в Rust): в клетку фундамента 3×3 м,
     ПОДЪЁМ НА 2 ЭТАЖ (3.24 м = палуба + стена + плита потолка).
     ДВА МАРША С ПОВОРОТОМ на задней площадке: нижний марш слева
     (6 ступеней по 0.27 м), площадка сзади на 1.62 м,
     верхний марш справа (6 ступеней по 0.27 м).
     ✅ ПОДБОР ВЫСОТЫ СТУПЕНИ (тест v0.4.45-stairwalk): круг игрока
     (радиус 0.35) на подъёме достаёт до СЛЕДУЮЩЕЙ ступени, её верх
     должен быть в пределах шага STEP_UP 0.55 от ног: 2×0.27 = 0.54
     ≤ 0.55 — заходит; при 0.324 вторая ступень (0.65) УЖЕ «стена» —
     в лестницу нельзя было вступить. 0.27 — как настоящие ступени
     КОЛЛАЙДЕР: каждая ступень — бокс (ходьба по STEP_UP 0.55),
     площадка тонкая — ПОД ней и ПОД верхним маршем можно пройти.
     Просто ИДИ по ступеням — «жать W на месте» больше не нужно
     ============================================================ */
  var LDR = {
    LO_X0: -1.35, LO_X1: -0.05,     // нижний марш — левая половина клетки
    UP_X0: 0.05, UP_X1: 1.35,       // верхний марш — правая половина
    Z_F: 1.35, Z_B: -0.15,          // марши между передом и задом клетки
    LO_N: 6, LO_RISE: 0.27, LO_RUN: 0.25,   // нижний марш: 6×0.27 = 1.62
    UP_N: 6, UP_RISE: 0.27, UP_RUN: 0.25,   // верхний марш: 6×0.27 = 1.62
    MID: 1.62,                      // высота площадки (низ верхнего марша)
    TOP: 3.24,                      // верх лестницы = верх потолка соседей
    FL_W: 1.3                       // ширина марша
  };

  var _ladderGeo = null;
  function ladderGeo() {
    if (_ladderGeo) return _ladderGeo;
    _ladderGeo = {
      riserL: new THREE.BoxGeometry(LDR.FL_W, LDR.LO_RISE, LDR.LO_RUN),
      riserU: new THREE.BoxGeometry(LDR.FL_W, LDR.UP_RISE, LDR.UP_RUN),
      treadL: new THREE.BoxGeometry(LDR.FL_W + 0.08, 0.055, LDR.LO_RUN + 0.05),
      treadU: new THREE.BoxGeometry(LDR.FL_W + 0.08, 0.055, LDR.UP_RUN + 0.05),
      /* ✅ v0.9.6 ЗАДЕРЖКА ВЕРХА: последняя ступень ДОТЯГИВАЕТСЯ до края
         клетки — раньше между ней и потолком соседней клетки оставалась
         микрощель ~15 см, и игрок, шагнув вперёд с верхней ступени,
         ПАДАЛ СКВОЗЬ неё вниз (floorAt там не держал). Теперь площадка
         0.15×1.3 м закрывает щель и на вид, и по коллизии, и по ходьбе */
      capTread: new THREE.BoxGeometry(LDR.FL_W + 0.08, 0.055, CELL / 2 - LDR.Z_F + 0.05),
      capRiser: new THREE.BoxGeometry(LDR.FL_W, LDR.UP_RISE, CELL / 2 - LDR.Z_F),
      landing: new THREE.BoxGeometry(2.7, 0.12, 1.2),
      post: new THREE.BoxGeometry(0.14, 1.5, 0.14)
    };
    _disposables.push({ dispose: function () {
      if (!_ladderGeo) return;
      for (var k in _ladderGeo) {
        if (_ladderGeo[k] && _ladderGeo[k].dispose) _ladderGeo[k].dispose();
      }
      _ladderGeo = null;
    } });
    return _ladderGeo;
  }

  function buildLadderGroup(rec) {
    var G = ladderGeo();
    var tier = tierOf(rec);
    var pair = _mat.tierPair(tier, _mat.deck, _mat.beam);
    var g = new THREE.Group();
    var first = null;
    function box(geo, mat, x, y, z) {
      var m = shadow(new THREE.Mesh(geo, mat));
      m.position.set(x, y, z);
      m.userData.bid = rec.id;
      g.add(m);
      if (!first) first = m;
      return m;
    }
    var k, j, y, zc;
    // нижний марш: 6 сплошных ступеней (подъём слева, от переднего края вглубь)
    for (k = 0; k < LDR.LO_N; k++) {
      y = LDR.LO_RISE * (k + 1);
      zc = LDR.Z_F - LDR.LO_RUN * k - LDR.LO_RUN / 2;
      box(G.riserL, pair[1], -0.7, y - LDR.LO_RISE / 2, zc);
      box(G.treadL, pair[0], -0.7, y + 0.0275, zc);   // плашка с напуском
    }
    // задняя площадка на 1.62 м + 4 стойки к палубе
    box(G.landing, pair[0], 0, LDR.MID - 0.06, -0.75);
    var px = [-1.25, 1.25], pz = [-1.25, -0.25];
    for (k = 0; k < 2; k++) {
      for (j = 0; j < 2; j++) {
        box(G.post, pair[1], px[k], LDR.MID / 2 - 0.06, pz[j]);
      }
    }
    // верхний марш: 6 ступеней справа (от площадки вперёд, к переднему краю)
    for (j = 0; j < LDR.UP_N; j++) {
      y = LDR.MID + LDR.UP_RISE * (j + 1);
      zc = LDR.Z_B + LDR.UP_RUN * j + LDR.UP_RUN / 2;
      box(G.riserU, pair[1], 0.7, y - LDR.UP_RISE / 2, zc);
      box(G.treadU, pair[0], 0.7, y + 0.0275, zc);
    }
    /* ✅ v0.9.6: задержка верха — верхняя ступень дотягивается до края
       клетки (щель к потолку соседа закрыта — см. ladderGeo capTread) */
    box(G.capRiser, pair[1], 0.7,
      LDR.MID + LDR.UP_RISE * LDR.UP_N - LDR.UP_RISE / 2,
      (LDR.Z_F + CELL / 2) / 2);
    box(G.capTread, pair[0], 0.7,
      LDR.MID + LDR.UP_RISE * LDR.UP_N + 0.0275,
      (LDR.Z_F + CELL / 2) / 2);
    g.position.set(rec.gx * CELL, rec.top, rec.gz * CELL);
    return { group: g, slab: first };
  }

  /* ✅ v0.4.45 высота СТУПЕНЬКИ лестницы под точкой (x, z) — null мимо.
     Используется в floorAt (ходьба) и в rebuildAux (коллайдеры) */
  function stairH(rec, x, z) {
    var lx = x - rec.gx * CELL, lz = z - rec.gz * CELL;
    if (lx < -1.5 || lx > 1.5 || lz < -1.5 || lz > 1.5) return null;
    var k, j;
    if (lx >= LDR.LO_X0 && lx <= LDR.LO_X1 && lz >= LDR.Z_B && lz <= LDR.Z_F) {
      k = Math.floor((LDR.Z_F - lz) / LDR.LO_RUN);
      if (k < 0) k = 0; if (k > LDR.LO_N - 1) k = LDR.LO_N - 1;
      return rec.top + LDR.LO_RISE * (k + 1);
    }
    if (lz >= -1.35 && lz < LDR.Z_B) return rec.top + LDR.MID;   // площадка
    /* ✅ v0.9.6: верхний марш держит до САМОГО КРАЯ клетки (lz ≤ 1.5):
       полоса 1.35..1.5 перед последней ступенью раньше была дырой —
       floorAt возвращал null, игрок «проваливался» в микрощель между
       лестницей и потолком соседней клетки. Теперь высота верхней
       ступени (3.24 = верх потолка) продолжается до края — шаг с
       лестницы на потолок БЕЗ провала (j зажат на последней ступени) */
    if (lx >= LDR.UP_X0 && lx <= LDR.UP_X1 && lz >= LDR.Z_B && lz <= CELL / 2) {
      j = Math.floor((lz - LDR.Z_B) / LDR.UP_RUN);
      if (j < 0) j = 0; if (j > LDR.UP_N - 1) j = LDR.UP_N - 1;
      return rec.top + LDR.MID + LDR.UP_RISE * (j + 1);
    }
    return null;
  }

  /* ============================================================
     ✅ v0.9.4 ПЕЧКА — НОВАЯ ДЕТАЛИРОВАННАЯ МОДЕЛЬ (просьба игрока
     «полностью заменить модель на нормальную»). Было: один купол-
     LatheGeometry. Стало — ПРОЦЕДУРНАЯ СБОРКА (шаблон, как у верстака,
     один на призрак и постановку):
       · каменный фундамент-плита с кладкой;
       · каменный купол-топка (LatheGeometry, текстура кладки);
       · ЛИЦЕВАЯ ТОПОЧНАЯ ДВЕРЦА: железная рама, тёмный проём,
         РЕШЁТКА и раскалённое устье (emissive — пульсирует при горении);
       · боковые железные стяжки-обручи;
       · ДЫМОХОД: металлическая труба с колпаком на заднем скате;
       · зольный лоток снизу.
     «Перед» печки — +Z (поворот к игроку при установке не изменился)
     ============================================================ */
  var _furnaceTex = null, _furnGeoBody = null, _furnTemplate = null;
  function furnaceTex() {
    if (_furnaceTex) return _furnaceTex;
    var cv = document.createElement('canvas');
    cv.width = 512; cv.height = 512;
    var ctx = cv.getContext('2d');
    // база: тёмный камень с градиентом
    var gr = ctx.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, '#6e675e');
    gr.addColorStop(0.55, '#5d564d');
    gr.addColorStop(1, '#4a443c');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 512, 512);
    // попиксельный шум камня
    var N = window.BrixNoise;
    for (var y = 0; y < 512; y += 2) {
      for (var x = 0; x < 512; x += 2) {
        var v = N ? (N.fbm(x * 0.045, y * 0.045, 3) - 0.5) * 0.30 : (Math.random() - 0.5) * 0.18;
        ctx.fillStyle = 'rgba(' + (v > 0 ? '255,244,224' : '12,10,8') + ',' +
          Math.min(0.35, Math.abs(v)).toFixed(3) + ')';
        ctx.fillRect(x, y, 2, 2);
      }
    }
    // кладка: 5 рядов камней с тёмными швами и бликами
    var rows = 5;
    for (var r = 0; r < rows; r++) {
      var ry = 30 + r * 92;
      var cols = 6;
      for (var c = 0; c < cols; c++) {
        var rx = ((c + (r % 2) * 0.5) * 512 / cols) % 512;
        var rw = 512 / cols - 10;
        var rh = 78;
        // камень: слегка неровный эллипс-прямоугольник
        ctx.fillStyle = 'rgba(28,24,20,0.55)';          // шов
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(rx - 4, ry - 4, rw + 8, rh + 8, 16); else ctx.rect(rx - 4, ry - 4, rw + 8, rh + 8);
        ctx.fill();
        var tone = 0.9 + (N ? N.fbm(r * 3.1 + c * 7.7, r * 5.3, 2) - 0.5 : (Math.random() - 0.5)) * 0.5;
        ctx.fillStyle = 'rgba(' +
          Math.round(150 * tone) + ',' + Math.round(140 * tone) + ',' + Math.round(124 * tone) + ',0.9)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(rx, ry, rw, rh, 14); else ctx.rect(rx, ry, rw, rh);
        ctx.fill();
        // блик сверху камня
        ctx.fillStyle = 'rgba(255,240,214,0.16)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(rx + 6, ry + 6, rw - 12, 14, 8); else ctx.rect(rx + 6, ry + 6, rw - 12, 14);
        ctx.fill();
      }
    }
    // подпалины вокруг устья (устье — в нижней части текстуры по V)
    var sc = ctx.createRadialGradient(256, 430, 30, 256, 430, 190);
    sc.addColorStop(0, 'rgba(24,14,8,0.85)');
    sc.addColorStop(1, 'rgba(24,14,8,0)');
    ctx.fillStyle = sc;
    ctx.fillRect(0, 240, 512, 272);
    _furnaceTex = new THREE.CanvasTexture(cv);
    _furnaceTex.wrapS = _furnaceTex.wrapT = THREE.RepeatWrapping;
    _disposables.push({ dispose: function () {
      if (_furnaceTex) { _furnaceTex.dispose(); _furnaceTex = null; }
    } });
    return _furnaceTex;
  }

  /* каменный купол-топка (профиль: широкий низ, талия, купол; высота 1.35) */
  function furnBodyGeo() {
    if (_furnGeoBody) return _furnGeoBody;
    var pts = [
      new THREE.Vector2(0.001, 0.00),
      new THREE.Vector2(0.62, 0.00),
      new THREE.Vector2(0.66, 0.10),
      new THREE.Vector2(0.60, 0.22),
      new THREE.Vector2(0.50, 0.42),
      new THREE.Vector2(0.47, 0.62),
      new THREE.Vector2(0.50, 0.84),
      new THREE.Vector2(0.47, 1.04),
      new THREE.Vector2(0.34, 1.22),
      new THREE.Vector2(0.14, 1.32),
      new THREE.Vector2(0.001, 1.35)
    ];
    _furnGeoBody = new THREE.LatheGeometry(pts, 30);
    _furnGeoBody.computeVertexNormals();
    _disposables.push({ dispose: function () {
      if (_furnGeoBody) { _furnGeoBody.dispose(); _furnGeoBody = null; }
    } });
    return _furnGeoBody;
  }

  /* материал камня печки (с общий emissive устья — пульс при горении) */
  function furnStoneMat() {
    return new THREE.MeshStandardMaterial({
      map: furnaceTex(),
      roughness: 0.94,
      metalness: 0.04,
      emissive: new THREE.Color(0xd8541e),
      emissiveIntensity: 0        // включается, когда печка горит (tick)
    });
  }
  function furnMetalMat() {
    return new THREE.MeshStandardMaterial({
      color: 0x3c4046, roughness: 0.5, metalness: 0.75
    });
  }
  function furnFireMat() {
    return new THREE.MeshStandardMaterial({
      color: 0x1a0d06, roughness: 0.9, metalness: 0.0,
      emissive: new THREE.Color(0xff7a1e), emissiveIntensity: 0
    });
  }

  /* ============================================================
     ✅ v0.9.5 ПЕЧКА — ПОЛНОСТЬЮ НОВАЯ МОДЕЛЬ (просьба игрока: «полностью
     переделать, а не исправить»): каменная БАШНЯ-печь (было: гладкий
     купол-латник) — массивное основание, сужающаяся каменная башня с
     кладкой, каменный оголовок, ЖЕЛЕЗНЫЙ КУПОЛ-крышка с ручкой,
     труба с колпаком-крестом, большая топочная АРКА спереди с железной
     рамой, решёткой, ручкой-скобой и петлями, раскалённое устье
     (пульсирует при горении), боковые вентили, зольная полочка,
     два железных обруча. Один шаблон — призрак и постановка совпадают.
     «Перед» — +Z (поворот к игроку при установке не изменился)
     ============================================================ */
  function furnTemplateGet(cb) {
    if (!_furnTemplate) {
      var T = new THREE.Group();
      var stone = furnStoneMat(), metal = furnMetalMat(), fire = furnFireMat();
      function put(geo, mat, x, y, z, name) {
        var m = shadow(new THREE.Mesh(geo, mat));
        m.position.set(x, y, z);
        if (name) m.name = name;
        T.add(m);
        return m;
      }
      /* 1) массивное каменное основание-подиум (выступает за башню) */
      put(new THREE.BoxGeometry(1.42, 0.2, 1.24), stone, 0, 0.1, 0);
      put(new THREE.BoxGeometry(1.24, 0.14, 1.08), stone, 0, 0.26, 0);
      /* 2) каменная БАШНЯ: сужается вверх, 12-гранник (грани = кладка) */
      var tower = put(new THREE.CylinderGeometry(0.4, 0.56, 1.18, 12), stone,
        0, 0.92, 0, 'furnBody');
      /* 3) каменный оголовок-пояс под куполом */
      put(new THREE.CylinderGeometry(0.5, 0.44, 0.18, 12), stone, 0, 1.56, 0);
      /* 4) ЖЕЛЕЗНЫЙ КУПОЛ-крышка (приплюснутая полусфера) + ручка */
      var dome = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 10, 0,
        Math.PI * 2, 0, Math.PI / 2), metal);
      dome.scale.y = 0.58;
      dome.position.set(0, 1.63, 0);
      T.add(dome);
      put(new THREE.TorusGeometry(0.055, 0.012, 6, 14), metal, 0, 1.9, 0.3);
      /* 5) труба из купола + колпак-крест */
      put(new THREE.CylinderGeometry(0.07, 0.095, 0.4, 10), metal, 0, 2.0, -0.14);
      put(new THREE.BoxGeometry(0.26, 0.035, 0.035), metal, 0, 2.21, -0.14);
      put(new THREE.BoxGeometry(0.035, 0.035, 0.26), metal, 0, 2.21, -0.14);
      /* 6) топочная АРКА спереди: железная рама + раскалённое устье +
         решётка + ручка-скоба + петли */
      put(new THREE.BoxGeometry(0.62, 0.56, 0.14), metal, 0, 0.62, 0.5);
      put(new THREE.BoxGeometry(0.46, 0.4, 0.12), fire, 0, 0.6, 0.53, 'furnHole');
      put(new THREE.BoxGeometry(0.48, 0.05, 0.06), metal, 0, 0.5, 0.57);
      put(new THREE.BoxGeometry(0.48, 0.05, 0.06), metal, 0, 0.72, 0.57);
      put(new THREE.TorusGeometry(0.06, 0.014, 6, 14), metal, 0.17, 0.66, 0.6);
      put(new THREE.BoxGeometry(0.06, 0.06, 0.07), metal, -0.26, 0.78, 0.56);
      put(new THREE.BoxGeometry(0.06, 0.06, 0.07), metal, -0.26, 0.46, 0.56);
      /* 7) зольная полочка снизу перед аркой */
      put(new THREE.BoxGeometry(0.56, 0.07, 0.2), stone, 0, 0.22, 0.62);
      /* 8) боковые вентили (тёмные прорези) */
      put(new THREE.BoxGeometry(0.07, 0.18, 0.3), fire, 0.52, 1.05, 0);
      put(new THREE.BoxGeometry(0.07, 0.18, 0.3), fire, -0.52, 1.05, 0);
      /* 9) два железных обруча вокруг башни */
      var hoopG = new THREE.TorusGeometry(0.545, 0.026, 8, 24);
      hoopG.rotateX(Math.PI / 2);
      put(hoopG, metal, 0, 0.5, 0);
      var hoopG2 = new THREE.TorusGeometry(0.47, 0.026, 8, 24);
      hoopG2.rotateX(Math.PI / 2);
      put(hoopG2, metal, 0, 1.18, 0);
      _furnTemplate = T;
      _disposables.push({ dispose: function () {
        if (_furnTemplate) {
          _furnTemplate.traverse(function (o) {
            if (o.isMesh && o.geometry && o.geometry.dispose) o.geometry.dispose();
          });
          _furnTemplate = null;
        }
      } });
    }
    cb(_furnTemplate);
  }

  function buildFurnaceGroup(rec, cb) {
    furnTemplateGet(function (tpl) {
      var g = tpl.clone(true);
      /* материалы клонируются на инстанс: у каждой печки СВОЙ emissive
         (горит/не горит — состояние per-rec, тик пишет en.body) */
      var body = null, hole = null;
      g.traverse(function (o) {
        if (o.isMesh) {
          o.material = o.material.clone();
          if (o.name === 'furnBody') body = o;
          if (o.name === 'furnHole') hole = o;
          o.userData.bfu = rec.id;
          o.userData.bid = rec.id;
        }
      });
      g.position.set(rec.x, rec.y || 0, rec.z);
      if (rec.rot) g.rotation.y = rec.rot;
      // огонь-светлячок: точечный свет в устье (виден при горении)
      var fire = new THREE.PointLight(0xe08030, 0, 7, 2);
      fire.position.set(0, 0.5, 0.15);
      g.add(fire);
      cb({ group: g, slab: body, fire: fire, body: body, hole: hole });
    });
  }

  /* ---------- реестр: применение/удаление записи ---------- */
  var solidMeshes = [];       // ✅ v0.4.10: доп. меши окон/дверей — для пуль
  var doorEntries = new Map(); // ✅ v0.4.10: id двери -> entry (анимация/луч F)

  function pushSolids(entry) {
    if (!entry.solids) return;
    for (var i = 0; i < entry.solids.length; i++) solidMeshes.push(entry.solids[i]);
  }

  function destroyEntry(entry) {
    if (!entry) return;
    if (entry.group && _scene) _scene.remove(entry.group);
    var ri = rayTargets.indexOf(entry.deck || entry.slab);
    if (ri >= 0) rayTargets.splice(ri, 1);
    // ✅ v0.4.10: доп. меши уходят из списка «для пуль»
    if (entry.solids) {
      for (var i = 0; i < entry.solids.length; i++) {
        var si = solidMeshes.indexOf(entry.solids[i]);
        if (si >= 0) solidMeshes.splice(si, 1);
      }
    }
    if (entry.rec && entry.rec.ty === 'dr') doorEntries.delete(entry.rec.id);
    /* ✅ v0.4.28: деталь уходит из реестра ломания */
    var gi = hitGroups.indexOf(entry.group);
    if (gi >= 0) hitGroups.splice(gi, 1);
    if (entry.rec) { pieceById.delete(entry.rec.id); pieceHp.delete(entry.rec.id); }
  }

  function rebuildAux() {
    // полы/потолки читаются прямо из cellRecs (floorAt); здесь — коллайдеры:
    // ✅ v0.4.7: СТЕНЫ (полная высота, концы подогнаны на 4 см — соседние
    // стены больше не образуют «липкий» угол), ПОТОЛКИ (сплошная плита:
    // сверху ходьба, снизу не перепрыгнуть) и ПАЛУБЫ (бок: под палубой
    // не пройти насквозь, но сверху feet > maxY-0.1 — ходьба не блокируется)
    // ✅ v0.4.10: ОКНО — проём свободен (перелаз/пуля), ДВЕРНОЙ ПРОЁМ —
    // открыт сверху донизу, ДВЕРЬ — бокс активен только когда закрыта
    wallBoxes.length = 0;
    var END_INSET = 0.04;   // подгонка концов стены по длине (углы)
    function ebox(x0, x1, z0, z1, y0, y1, act) {
      wallBoxes.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1,
        minY: y0, maxY: y1, active: act !== false });
    }
    edgeRecs.forEach(function (entry) {
      var r = entry.rec;
      /* ✅ v0.4.44: стены 2 этажа (lv1) дают точно такие же боксы, только
         база — верх потолка 1 этажа (r.top уже считает от него) */
      var X0 = r.gx * CELL, Z0 = r.gz * CELL, half = CELL / 2, t2 = WALL_T / 2;
      if (r.e === 0 || r.e === 2) {
        // ✅ v0.4.7 ИСПРАВЛЕНИЕ v0.4.6: коллайдер был в ЦЕНТРЕ клетки,
        // а сама стена — на КРАЮ (отсюда «дёргает» между фундаментами
        // и проход сквозь видимую стену). Теперь бокс точно на краю
        var wz = r.e === 0 ? Z0 - half : Z0 + half;
        var xA = X0 - half + END_INSET, xB = X0 + half - END_INSET;
        if (r.ty === 'w') {
          ebox(xA, xB, wz - t2, wz + t2, r.top, r.top + WALL_H);
        } else if (r.ty === 'wi') {
          // окно: под/над проёмом и два простенка по бокам
          ebox(xA, xB, wz - t2, wz + t2, r.top, r.top + WI_Y0);
          ebox(xA, xB, wz - t2, wz + t2, r.top + WI_Y1, r.top + WALL_H);
          ebox(xA, X0 - WI_HALF, wz - t2, wz + t2, r.top + WI_Y0, r.top + WI_Y1);
          ebox(X0 + WI_HALF, xB, wz - t2, wz + t2, r.top + WI_Y0, r.top + WI_Y1);
        } else {
          // дверной проём и дверь: столбы + перемычка
          ebox(xA, X0 - DW_HALF, wz - t2, wz + t2, r.top, r.top + WALL_H);
          ebox(X0 + DW_HALF, xB, wz - t2, wz + t2, r.top, r.top + WALL_H);
          ebox(X0 - DW_HALF, X0 + DW_HALF, wz - t2, wz + t2, r.top + DW_H, r.top + WALL_H);
          if (r.ty === 'dr') {
            // полотно двери: не пускает только когда ЗАКРЫТА
            ebox(X0 - DW_HALF, X0 + DW_HALF, wz - t2, wz + t2,
              r.top, r.top + DW_H, !r.open);
          }
        }
      } else {
        var wx = r.e === 1 ? X0 + half : X0 - half;
        var zA = Z0 - half + END_INSET, zB = Z0 + half - END_INSET;
        if (r.ty === 'w') {
          ebox(wx - t2, wx + t2, zA, zB, r.top, r.top + WALL_H);
        } else if (r.ty === 'wi') {
          ebox(wx - t2, wx + t2, zA, zB, r.top, r.top + WI_Y0);
          ebox(wx - t2, wx + t2, zA, zB, r.top + WI_Y1, r.top + WALL_H);
          ebox(wx - t2, wx + t2, zA, Z0 - WI_HALF, r.top + WI_Y0, r.top + WI_Y1);
          ebox(wx - t2, wx + t2, Z0 + WI_HALF, zB, r.top + WI_Y0, r.top + WI_Y1);
        } else {
          ebox(wx - t2, wx + t2, zA, Z0 - DW_HALF, r.top, r.top + WALL_H);
          ebox(wx - t2, wx + t2, Z0 + DW_HALF, zB, r.top, r.top + WALL_H);
          ebox(wx - t2, wx + t2, Z0 - DW_HALF, Z0 + DW_HALF, r.top + DW_H, r.top + WALL_H);
          if (r.ty === 'dr') {
            ebox(wx - t2, wx + t2, Z0 - DW_HALF, Z0 + DW_HALF,
              r.top, r.top + DW_H, !r.open);
          }
        }
      }
    });
    /* ✅ v0.9.4 КОЛЛАЙДЕРЫ СВОБОДНЫХ ПОСТРОЕК: сундук, печка и ВЕРСТАК
       (просьба игрока «добавить коллайдер верстаку») теперь физические:
       сквозь них не пройти. Поворот учтён — AABB описанного прямоугольника */
    function rotBoxAcc(cx, cz, hx, hz, rot, y0, y1) {
      var c = Math.abs(Math.cos(rot || 0)), s = Math.abs(Math.sin(rot || 0));
      var ex = hx * c + hz * s, ez = hx * s + hz * c;
      wallBoxes.push({ minX: cx - ex, maxX: cx + ex,
        minZ: cz - ez, maxZ: cz + ez, minY: y0, maxY: y1, active: true });
    }
    chestRecs.forEach(function (en) {
      var r = en.rec;
      rotBoxAcc(r.x, r.z, 0.48, 0.32, r.rot, (r.y || 0), (r.y || 0) + 0.66);
    });
    furnaceRecs.forEach(function (en) {
      var r = en.rec;
      rotBoxAcc(r.x, r.z, 0.6, 0.6, r.rot, (r.y || 0), (r.y || 0) + 1.8);
    });
    benchRecs.forEach(function (en) {
      var r = en.rec;
      rotBoxAcc(r.x, r.z, 0.95, 0.42, r.rot, (r.y || 0), (r.y || 0) + 0.95);
    });
    cellRecs.forEach(function (cell) {
      if (cell.f) {
        var r2 = cell.f.rec, cx = r2.gx * CELL, cz = r2.gz * CELL, h2 = CELL / 2;
        wallBoxes.push({ minX: cx - h2, maxX: cx + h2,
          minZ: cz - h2, maxZ: cz + h2,
          minY: r2.top - 1.15, maxY: r2.top, active: true });
      }
      // ✅ v0.4.7 КОЛЛИЗИЯ ПОТОЛКА: сплошная плита 3×3 м и 24 см толщиной.
      // Внутри комнаты (feet + 0.25 < minY) — не мешает; сверху на плите
      // (feet + 0.55 >= maxY) — ходьба; сбоку/снизу в прыжке — сплошная
      if (cell.c) {
        var r3 = cell.c.rec, cx2 = r3.gx * CELL, cz2 = r3.gz * CELL, h3 = CELL / 2;
        wallBoxes.push({ minX: cx2 - h3, maxX: cx2 + h3,
          minZ: cz2 - h3, maxZ: cz2 + h3,
          minY: r3.top, maxY: r3.top + CEIL_T, active: true });
      }
      /* ✅ v0.4.44: потолок 2 этажа — та же сплошная плита выше */
      if (cell.c1) {
        var r4 = cell.c1.rec, cx4 = r4.gx * CELL, cz4 = r4.gz * CELL, h4 = CELL / 2;
        wallBoxes.push({ minX: cx4 - h4, maxX: cx4 + h4,
          minZ: cz4 - h4, maxZ: cz4 + h4,
          minY: r4.top, maxY: r4.top + CEIL_T, active: true });
      }
      /* ✅ v0.4.45 ЛЕСТНИЦА-СТУПЕНИ: коллайдеры ступеней и площадки.
         Нижний марш — СПЛОШНЫЙ от палубы (боками не пролезть), верхний
         марш — от площадки (ПОД ним свободно пройти), площадка — тонкая
         плита (ПОД ней стойки и проход). Каждый подъём 0.324/0.27 <
         STEP_UP — игрок заходит сверху, как на настоящую лестницу
         ✅ v0.4.46 «ПОД ЛЕСТНИЦЕЙ ПРОХОД ТОЛЬКО В ПРИСЕДЕ»: у площадки
         и верхнего марша низ на 1.5/1.62 м — стоя (голова 1.82 м) об
         них УДАРЯЕШЬСЯ ГОЛОВОЙ. Такие боксы помечены headBlock: стоя —
         стена, в приседе (голова 1.17 м) — проход (см. controls.js) */
      if (cell.ld) {
        var lr = cell.ld.rec, sx = lr.gx * CELL, sz = lr.gz * CELL, sy = lr.top;
        for (var lk = 0; lk < LDR.LO_N; lk++) {
          wallBoxes.push({ minX: sx + LDR.LO_X0, maxX: sx + LDR.LO_X1,
            minZ: sz + LDR.Z_F - LDR.LO_RUN * (lk + 1), maxZ: sz + LDR.Z_F - LDR.LO_RUN * lk,
            minY: sy, maxY: sy + LDR.LO_RISE * (lk + 1), active: true });
        }
        wallBoxes.push({ minX: sx - 1.35, maxX: sx + 1.35,
          minZ: sz - 1.35, maxZ: sz + LDR.Z_B,
          minY: sy + LDR.MID - 0.12, maxY: sy + LDR.MID, active: true,
          headBlock: true });   /* ✅ v0.4.46: под площадкой — только присед */
        var pxx = [-1.25, 1.25], pzz = [-1.25, -0.25];
        for (var lp = 0; lp < 2; lp++) {
          for (var lq = 0; lq < 2; lq++) {
            wallBoxes.push({ minX: sx + pxx[lp] - 0.07, maxX: sx + pxx[lp] + 0.07,
              minZ: sz + pzz[lq] - 0.07, maxZ: sz + pzz[lq] + 0.07,
              minY: sy, maxY: sy + LDR.MID - 0.12, active: true });
          }
        }
        for (var lj = 0; lj < LDR.UP_N; lj++) {
          wallBoxes.push({ minX: sx + LDR.UP_X0, maxX: sx + LDR.UP_X1,
            minZ: sz + LDR.Z_B + LDR.UP_RUN * lj, maxZ: sz + LDR.Z_B + LDR.UP_RUN * (lj + 1),
            minY: sy + LDR.MID, maxY: sy + LDR.MID + LDR.UP_RISE * (lj + 1), active: true,
            headBlock: true });  /* ✅ v0.4.46: под верхним маршем — присед */
        }
        /* ✅ v0.9.6: задержка верха лестницы — та же микрощель 1.35..1.5
           перед последней ступенью была и в КОЛЛИЗИЯХ: боксы закрывали
           только до Z_F. Дописываем бокс до края клетки (под ним присед,
           как у верхнего марша) — сбоку не пролезть, сверху ходьба */
        wallBoxes.push({ minX: sx + LDR.UP_X0, maxX: sx + LDR.UP_X1,
          minZ: sz + LDR.Z_F, maxZ: sz + CELL / 2,
          minY: sy + LDR.MID, maxY: sy + LDR.MID + LDR.UP_RISE * LDR.UP_N,
          active: true, headBlock: true });
      }
    });
  }

  /** поставить запись у себя (оптимистично или от сервера/вкладки).
      ✅ v0.4.10: краевые детали w/wi/dw/dr — единый реестр по каноническому
      краю; окно/проём ЗАМЕНЯЮТ стену, дверь — дверной проём (на том же
      крае, старый меш сносится, старая запись возвращается в _replaced
      для отката при bdeny) */
  function applyRecord(b, opts) {
    opts = opts || {};
    if (!b || !inited) return null;
    /* ✅ v0.4.22 СУНДУК / ✅ v0.4.44 ПЕЧКА — свободные постройки,
       свой реестр (не на сетке) */
    if (b.ty === 'ch') return applyChest(b, opts);
    if (b.ty === 'fu') return applyFurnace(b, opts);
    if (b.ty === 'wb') return applyWorkbench(b, opts);   /* ✅ v0.9.8 */
    if (b.ty === 'sb') return applySleepbag(b, opts);    /* ✅ v0.10.0 */
    var cellKey = key(b.gx, b.gz);
    var canon, ekey;

    /* ✅ v0.4.44: ключ края С УРОВНЕМ ('gx,gz,e' этаж 0 / 'gx,gz,e,1' — 2 этаж) */
    function edgeKeyLocal(gx2, gz2, e2, lv2) {
      return key(gx2, gz2) + ',' + e2 + (lv2 === 1 ? ',1' : '');
    }

    if (EDGE_TY[b.ty]) {
      canon = canonicalEdge(b.gx, b.gz, b.e);
      ekey = edgeKeyLocal(canon.gx, canon.gz, canon.e, b.lv === 1 ? 1 : 0);
      var ex = edgeRecs.get(ekey);
      if (ex) {
        if (ex.rec.id === b.id) {
          // эхо: обновляем ЖИВОЕ состояние двери (open/hc/own)
          if (b.ty === 'dr') {
            var ch = (ex.rec.open ? 1 : 0) !== (b.open ? 1 : 0) ||
                     (ex.rec.hc ? 1 : 0) !== (b.hc ? 1 : 0);
            ex.rec.open = b.open ? 1 : 0;
            ex.rec.hc = b.hc ? 1 : 0;
            if (b.own !== undefined) ex.rec.own = b.own;
            if (ch) applyDoorState(ex);
          }
          /* ✅ v0.9.5: уровень/хп из эха (снапшот welcome, улучшение) */
          var tChE = false;
          if (b.tier !== undefined && ex.rec.tier !== b.tier) {
            ex.rec.tier = b.tier;
            tChE = true;
          }
          if (b.hp !== undefined) {
            ex.rec.hp = b.hp;
            pieceHp.set(b.id, b.hp);
          }
          if (tChE) applyUpgradeLook(b.id);
          return ex.rec;
        }
        // на крае уже что-то стоит (оптимистичный локальный меш или
        // предыдущая деталь) — сносим и ставим новую (сервер главнее)
        var old = ex.rec;
        destroyEntry(ex);
        edgeRecs.delete(ekey);
        ex = null;
        if (old.id !== b.id) {
          b._replacedOld = old;          // для отката bdeny
          /* ✅ fix 0.4.11: замена «L…» → серверный id (эхо своей постройки
             или добор badopt) — звук строительства НЕ играем: свой звук
             уже прозвучал при оптимистичной установке, а массовый добор
             дома после reconnect не должен греметь серией ударов */
          b._silentReid = String(old.id).charAt(0) === 'L';
        }
      }
    } else {
      if (!cellRecs.has(cellKey)) cellRecs.set(cellKey, { f: null, c: null, c1: null, ld: null });
      var cell = cellRecs.get(cellKey);
      /* ✅ v0.4.44: слот клетки по типу/уровню:
         f — фундамент, c — потолок 1 этажа, c1 — потолок 2 этажа, ld — лестница */
      var slot = b.ty === 'f' ? 'f'
        : b.ty === 'c' ? (b.lv === 1 ? 'c1' : 'c')
        : b.ty === 'ld' ? 'ld' : 'c';
      if (cell[slot]) {
        if (cell[slot].rec.id === b.id) {
          /* ✅ v0.9.5: эхо/снимок несёт УРОВЕНЬ и ХП — принять; тир сменился —
             перестроить вид (солома/дерево/камень/металл) */
          var tCh0 = false;
          if (b.tier !== undefined && cell[slot].rec.tier !== b.tier) {
            cell[slot].rec.tier = b.tier;
            tCh0 = true;
          }
          if (b.hp !== undefined) {
            cell[slot].rec.hp = b.hp;
            pieceHp.set(b.id, b.hp);
          }
          if (tCh0) applyUpgradeLook(b.id);
          return cell[slot].rec;
        }
        // ключ тот же, id новый (локальная → серверная): переставляем id
        var oldId = cell[slot].rec.id;
        cell[slot].rec.id = b.id;
        /* ✅ v0.4.28: реестр ломания должен знать новый (серверный) id —
           иначе bhp/brem по серверному id не найдут деталь */
        if (pieceById.get(oldId) === cell[slot]) {
          pieceById.delete(oldId);
          pieceHp.delete(oldId);
          pieceById.set(b.id, cell[slot]);
          pieceHp.set(b.id, b.hp !== undefined ? b.hp : buildMaxHpTier(b.ty, b.tier));
          cell[slot].group.traverse(function (o) {
            if (o.isMesh && o.userData.bid === oldId) o.userData.bid = b.id;
          });
        }
        if (slot === 'f') fTop.set(cellKey, b.top);
        /* ✅ v0.9.5: серверный рекорд несёт tier/hp — принять; тир сменился
           (локальная была соломой, сервер прислал дерево/камень/металл) —
           ПЕРЕСТРОИТЬ вид детали */
        var tCh = false;
        if (b.tier !== undefined && cell[slot].rec.tier !== b.tier) {
          cell[slot].rec.tier = b.tier;
          tCh = true;
        }
        if (b.hp !== undefined) cell[slot].rec.hp = b.hp;
        if (tCh) applyUpgradeLook(b.id);
        return cell[slot].rec;
      }
    }

    var built, entry = { rec: b };
    if (b.ty === 'f') {
      built = buildFoundationGroup(b);
      entry.group = built.group; entry.deck = built.deck;
      rayTargets.push(built.deck);
      var cellF = cellRecs.get(cellKey);
      cellF.f = entry;
      fTop.set(cellKey, b.top);
    } else if (b.ty === 'w') {
      built = buildWallGroup(b);
      entry.group = built.group; entry.slab = built.slab;
      built.slab.userData.bedge = ekey;
      rayTargets.push(built.slab);
      edgeRecs.set(ekey, entry);
    } else if (b.ty === 'wi') {
      built = buildWindowGroup(b);
      entry.group = built.group; entry.slab = built.slab; entry.solids = built.solids;
      built.slab.userData.bedge = ekey;
      rayTargets.push(built.slab);
      pushSolids(entry);
      edgeRecs.set(ekey, entry);
    } else if (b.ty === 'dw') {
      built = buildDoorwayGroup(b);
      entry.group = built.group; entry.slab = built.slab; entry.solids = built.solids;
      built.slab.userData.bedge = ekey;
      rayTargets.push(built.slab);
      pushSolids(entry);
      edgeRecs.set(ekey, entry);
    } else if (b.ty === 'dr') {
      built = buildDoorGroup(b);
      entry.group = built.group; entry.slab = built.slab; entry.solids = built.solids;
      entry.leafPivot = built.leafPivot; entry.leaf = built.leaf;
      entry.lock = built.lock; entry.dot = built.dot;
      entry.lockHit = built.lockHit || null;
      /* ✅ v0.9.4: второй замок (обратная сторона двери) */
      entry.lock2 = built.lock2 || null; entry.dot2 = built.dot2 || null;
      entry.lockHit2 = built.lockHit2 || null;
      built.slab.userData.bedge = ekey;
      rayTargets.push(built.slab);
      pushSolids(entry);
      edgeRecs.set(ekey, entry);
      doorEntries.set(b.id, entry);
    } else if (b.ty === 'c') {
      built = buildCeilingGroup(b);
      entry.group = built.group; entry.slab = built.slab;
      /* ✅ v0.4.44: потолок в ЛУЧ призрака/прицела — сундук/печку можно
         ставить НА потолок, а потолок 2 этажа — достраивать по потолку; и
         userData.bcell — план сундука берёт высоту из записи клетки */
      built.slab.userData.bcell = cellKey;
      /* ✅ v0.4.45 ОКНО НА ПОТОЛОК: маркер «это ПЛИТА ПЕРЕКРЫТИЯ» на всех
         мешах потолка — план окна отличает попадание в потолок от попадания
         в палубу фундамента (у палубы bcell тоже есть!) */
      built.group.traverse(function (oo) {
        if (oo.isMesh && !oo.userData.bceil) oo.userData.bceil = 1;
      });
      rayTargets.push(built.slab);
      var cellC = cellRecs.get(cellKey);
      if (b.lv === 1) cellC.c1 = entry;
      else cellC.c = entry;
    } else if (b.ty === 'ld') {
      /* ✅ v0.4.44 ЛЕСТНИЦА в клетке фундамента без потолка */
      built = buildLadderGroup(b);
      entry.group = built.group; entry.slab = built.slab;
      rayTargets.push(built.slab);
      var cellL = cellRecs.get(cellKey);
      cellL.ld = entry;
    } else {
      return null;
    }
    _scene.add(entry.group);
    rebuildAux();

    /* ✅ v0.4.28: деталь в реестре ломания — луч удара, всплывающее ХП, чистка */
    entry.group.traverse(function (o) {
      if (o.isMesh && !o.userData.bid) o.userData.bid = b.id;
    });
    hitGroups.push(entry.group);
    pieceById.set(b.id, entry);
    if (pieceHp.get(b.id) === undefined) {
      pieceHp.set(b.id, (b.hp !== undefined ? b.hp : buildMaxHpTier(b.ty, b.tier)));
    }

    // звук: свои — сразу; чужие — с затуханием по дистанции
    if (!opts.silent && !b._silentReid) {
      var vol = 0.8;
      if (opts.remote && _getPos) {
        var dx = (b.gx * CELL) - _getPos().x, dz = (b.gz * CELL) - _getPos().z;
        var d = Math.sqrt(dx * dx + dz * dz);
        vol = Math.max(0, 0.85 - d / 45);
        if (vol < 0.02) return entry;
        vol *= vol;
      }
      var names = ['build1', 'build2', 'build3'];
      if (window.BrixSfx) {
        BrixSfx.play(names[Math.floor(Math.random() * names.length)],
          { volume: vol, jitter: 0.05 });
      }
    }
    return entry;
  }

  function removeRecord(rec) {
    if (!rec) return;
    /* ✅ v0.4.62: ПОСЛЕ ЛОМАНИЯ БЭКАП ЧИСТИТСЯ СРАЗУ. Раньше removeRecord
       не пересохранял localStorage — сломанная деталь оставалась в бэкапе,
       при перезаходе клиент «добирал» её серверу (badopt) и СЛОМАННАЯ
       ПОСТРОЙКА ВОСКРЕСАЛА у всех. Теперь сломанное уходит и из бэкапа */
    if (rec.ty === 'ch') {
      var cen = chestRecs.get(rec.id);
      if (cen && _scene) _scene.remove(cen.group);
      chestRecs.delete(rec.id);
      /* ✅ v0.4.28: сундук уходит из реестра ломания */
      var cgi = hitGroups.indexOf(cen && cen.group);
      if (cgi >= 0) hitGroups.splice(cgi, 1);
      pieceById.delete(rec.id); pieceHp.delete(rec.id);
      saveLocal();
      return;
    }
    if (rec.ty === 'fu') {
      var fen = furnaceRecs.get(rec.id);
      if (fen && _scene) _scene.remove(fen.group);
      furnaceRecs.delete(rec.id);
      var fgi = hitGroups.indexOf(fen && fen.group);
      if (fgi >= 0) hitGroups.splice(fgi, 1);
      pieceById.delete(rec.id); pieceHp.delete(rec.id);
      saveLocal();
      return;
    }
    /* ✅ v0.10.0 СПАЛЬНЫЙ МЕШОК: снос — группа из сцены, реестры чистятся,
       bagList отдаёт только живые → карта смерти обновляется мгновенно.
       ✅ ФИКС заодно: ВЕРСТАК здесь не обрабатывался — сломанный на
       сервере верстак навсегда оставался висеть в мире у клиента */
    if (rec.ty === 'sb' || rec.ty === 'wb') {
      var sen = rec.ty === 'sb' ? sbRecs.get(rec.id) : benchRecs.get(rec.id);
      if (sen && _scene) _scene.remove(sen.group);
      if (rec.ty === 'sb') sbRecs.delete(rec.id); else benchRecs.delete(rec.id);
      var sgi = hitGroups.indexOf(sen && sen.group);
      if (sgi >= 0) hitGroups.splice(sgi, 1);
      pieceById.delete(rec.id); pieceHp.delete(rec.id);
      saveLocal();
      return;
    }
    var cellKey = key(rec.gx, rec.gz);
    if (EDGE_TY[rec.ty]) {
      var canon = canonicalEdge(rec.gx, rec.gz, rec.e);
      /* ✅ v0.4.44: ключ края с уровнем */
      var ekey = key(canon.gx, canon.gz) + ',' + canon.e + (rec.lv === 1 ? ',1' : '');
      var en = edgeRecs.get(ekey);
      if (en && en.rec.id === rec.id) { destroyEntry(en); edgeRecs.delete(ekey); }
    } else {
      var cell = cellRecs.get(cellKey);
      if (cell) {
        /* ✅ v0.4.44: слот по типу/уровню (потолок 2 этажа — c1, лестница — ld) */
        var slot = rec.ty === 'f' ? 'f'
          : rec.ty === 'c' ? (rec.lv === 1 ? 'c1' : 'c')
          : rec.ty === 'ld' ? 'ld' : 'c';
        if (cell[slot] && cell[slot].rec.id === rec.id) {
          destroyEntry(cell[slot]);
          cell[slot] = null;
          if (slot === 'f') fTop.delete(cellKey);
        }
      }
    }
    rebuildAux();
    saveLocal();
  }

  function allRecords() {
    var out = [];
    cellRecs.forEach(function (cell) {
      if (cell.f) out.push(cell.f.rec);
      if (cell.c) out.push(cell.c.rec);
      /* ✅ v0.4.44: потолок 2 этажа и лестница — тоже в бэкап/добор */
      if (cell.c1) out.push(cell.c1.rec);
      if (cell.ld) out.push(cell.ld.rec);
    });
    edgeRecs.forEach(function (en) { out.push(en.rec); });
    /* ✅ v0.4.22: сундуки тоже едут в бэкап localStorage (с их содержимым) */
    chestRecs.forEach(function (en) { out.push(en.rec); });
    /* ✅ v0.4.44: печки — тоже (с содержимым и флагом вкл/выкл) */
    furnaceRecs.forEach(function (en) { out.push(en.rec); });
    /* ✅ v0.9.8: верстаки — тоже */
    benchRecs.forEach(function (en) { out.push(en.rec); });
    /* ✅ v0.10.0: спальные мешки — тоже (переживают перезаход) */
    sbRecs.forEach(function (en) { out.push(en.rec); });
    return out;
  }

  /* ============================================================
     ✅ v0.4.41 С4: все детали в РАДИУсе точки взрыва — мир координат
     детали (фундамент/потолок — центр клетки на их высоте, стена —
     центр края на низе, сундук — его точка). Урон накладывает
     gameworld (localHit 'c4' в соло, сервер в мультиплеере)
     ============================================================ */
  function pieceWorldPos(rec) {
    var half = CELL / 2;
    /* ✅ v0.10.0: + верстак и спальный мешок (свободные координаты) */
    if (rec.ty === 'ch' || rec.ty === 'fu' || rec.ty === 'wb' || rec.ty === 'sb') {
      return new THREE.Vector3(rec.x, rec.y || 0, rec.z);
    }
    if (rec.e !== undefined) {
      var c = { x: rec.gx * CELL + (rec.e === 1 ? half : rec.e === 3 ? -half : 0),
        z: rec.gz * CELL + (rec.e === 2 ? half : rec.e === 0 ? -half : 0) };
      return new THREE.Vector3(c.x, (rec.top || 0) + WALL_H / 2, c.z);
    }
    return new THREE.Vector3(rec.gx * CELL, rec.top || 0, rec.gz * CELL);
  }
  function piecesInRadius(x, y, z, r) {
    var out = [];
    var r2 = r * r;
    allRecords().forEach(function (rec) {
      var p = pieceWorldPos(rec);
      var dx = p.x - x, dz = p.z - z;
      var dh = dx * dx + dz * dz;
      if (dh > r2) return;
      if (Math.abs(p.y - y) > 5.5) return;   // по высоте ±5.5 м
      out.push({ id: rec.id, ty: rec.ty, pos: p });
    });
    return out;
  }

  /* ============================================================
     ✅ v0.4.22 РЕЕСТР СУНДУКОВ: id -> { rec, group, lidPivot, open,
     target }. rec.cont — содержимое ({ itemId: count }), живёт в
     записи постройки: на сервере, в бэкапе localStorage, в снимках
     ============================================================ */
  var chestRecs = new Map();
  /* ✅ v0.4.44: печки — реестр как у сундука (свободная постройка,
     состояние cont/on живёт на сервере и приходит в 'fust') */
  var furnaceRecs = new Map();
  /* ✅ v0.9.4: крышка открывается ВВЕРХ (стоя, ~72°), а не откидывается
     назад на 106°, как было — прос игрока «крышка вверх, а не назад».
     Отрицательный угол: ось X крутит крышку от корпуса ВВЕРХ */
  var CHEST_OPEN_ANGLE = -1.25;

  function placeChest(en) {
    en.group.position.set(en.rec.x, en.rec.y, en.rec.z);
    en.group.rotation.y = en.rec.rot || 0;
    en.group.visible = true;
  }

  function applyChest(b, opts) {
    opts = opts || {};
    if (!_scene) return null;
    /* серверное эхо своей оптимистичной установки: локальный «L…» сундук
       в той же точке заменяем серверным (иначе он задвоится) */
    var dup = null;
    chestRecs.forEach(function (en) {
      if (String(en.rec.id).charAt(0) !== 'L') return;
      var dx = en.rec.x - b.x, dz = en.rec.z - b.z;
      if (dx * dx + dz * dz < 0.02) dup = en;
    });
    if (dup) {
      _scene.remove(dup.group);
      chestRecs.delete(dup.rec.id);
      b._silentReid = true;
    }
    var ex = chestRecs.get(b.id);
    if (ex) {
      /* эхо/снимок: обновляем живую запись (позицию и содержимое) */
      ex.rec.x = b.x; ex.rec.z = b.z; ex.rec.y = b.y;
      if (b.rot !== undefined) ex.rec.rot = b.rot;
      if (b.cont !== undefined) ex.rec.cont = b.cont || {};
      if (b.by !== undefined) ex.rec.by = b.by;
      if (b.own !== undefined) ex.rec.own = b.own;
      placeChest(ex);
      return ex.rec;
    }
    var built = buildChestGroup(b);
    var en = { rec: b, group: built.group, lidPivot: built.lidPivot,
      open: 0, target: 0 };
    chestRecs.set(b.id, en);
    _scene.add(built.group);
    placeChest(en);
    /* ✅ v0.4.28: сундук в реестре ломания (хп 25, любой удар почти убивает) */
    built.group.traverse(function (o) {
      if (o.isMesh && !o.userData.bid) o.userData.bid = b.id;
    });
    hitGroups.push(built.group);
    pieceById.set(b.id, en);
    if (pieceHp.get(b.id) === undefined) {
      pieceHp.set(b.id, (b.hp !== undefined ? b.hp : buildMaxHp('ch')));
    }
    if (!opts.silent && !b._silentReid && window.BrixSfx) {
      BrixSfx.play('build' + (1 + Math.floor(Math.random() * 3)),
        { volume: 0.55, jitter: 0.03 });
    }
    return b;
  }

  /* ============================================================
     ✅ v0.4.44 ПЕЧКА — применение записи (как сундук): свободная
     постройка, cont/on живут в rec и приходят с сервера в 'fust'
     ============================================================ */
  function applyFurnace(b, opts) {
    opts = opts || {};
    if (!_scene) return null;
    var dup = null;
    furnaceRecs.forEach(function (en) {
      if (String(en.rec.id).charAt(0) !== 'L') return;
      var dx = en.rec.x - b.x, dz = en.rec.z - b.z;
      if (dx * dx + dz * dz < 0.02) dup = en;
    });
    if (dup) {
      _scene.remove(dup.group);
      furnaceRecs.delete(dup.rec.id);
      b._silentReid = true;
    }
    var ex = furnaceRecs.get(b.id);
    if (ex) {
      ex.rec.x = b.x; ex.rec.z = b.z; ex.rec.y = b.y;
      if (b.rot !== undefined) ex.rec.rot = b.rot;
      if (b.cont !== undefined) ex.rec.cont = b.cont || {};
      if (b.on !== undefined) ex.rec.on = b.on ? 1 : 0;
      if (b.by !== undefined) ex.rec.by = b.by;
      if (b.own !== undefined) ex.rec.own = b.own;
      ex.group.position.set(ex.rec.x, ex.rec.y, ex.rec.z);
      ex.group.rotation.y = ex.rec.rot || 0;
      return ex.rec;
    }
    /* запись регистрируем СРАЗУ (модель соберётся асинхронно — эхо/снос
       должны найти запись, пока buildFurnaceGroup ещё работает) */
    var en = { rec: b, group: null, fire: null, body: null, hole: null };
    furnaceRecs.set(b.id, en);
    buildFurnaceGroup(b, function (built) {
      if (furnaceRecs.get(b.id) !== en) {
        /* запись снесли, пока собиралась модель — группу не показываем */
        if (_scene) _scene.remove(built.group);
        return;
      }
      en.group = built.group; en.fire = built.fire;
      en.body = built.body; en.hole = built.hole;
      _scene.add(built.group);
      built.group.position.set(b.x, b.y || 0, b.z);
      built.group.rotation.y = b.rot || 0;
      built.group.traverse(function (o) {
        if (o.isMesh && !o.userData.bid) o.userData.bid = b.id;
      });
      hitGroups.push(built.group);
      pieceById.set(b.id, en);
      if (pieceHp.get(b.id) === undefined) {
        pieceHp.set(b.id, (b.hp !== undefined ? b.hp : buildMaxHp('fu')));
      }
      if (!opts.silent && !b._silentReid && window.BrixSfx) {
        BrixSfx.play('build' + (1 + Math.floor(Math.random() * 3)),
          { volume: 0.55, jitter: 0.03 });
      }
      saveLocal();
    });
    return b;
  }
  /* живое состояние печки (для меню): rec {cont, on, ...} */
  function furnaceCont(id) {
    var en = furnaceRecs.get(id);
    return en ? en.rec : null;
  }

  /* ============================================================
     ✅ v0.9.8 ВЕРСТАК (ty 'wb') — модель игрока (stylized weapons
     workshop, FBX → GLB со встроенными текстурами). Свободная
     постройка как сундук/печка: земля / палуба фундамента / потолок
     (1 и 2 этаж). F по прицелу — ДЕРЕВО ТЕХНОЛОГИЙ (BrixWorkbench).
     Синхронизация и сохранение — как у сундука (wbplace/bnew/
     world-objs.json), состояние изучений — на сервере по BRIX-ID
     ============================================================ */
  var benchRecs = new Map();
  /* ============================================================
     ✅ v0.9.3 МОДЕЛЬ ВЕРСТАКА — ПРОЦЕДУРНАЯ (одна на призрак и постановку)
     Было: поставленный верстак грузил assets/models/workbench.glb
     (7 МБ, старый «промышленный станок» с битыми bufferView — сильно
     отличался от призрака-силуэта, кэшировался, иногда ставился
     болванкой до загрузки). Теперь шаблон строится кодом мгновенно:
     деревянный столярный верстак (столешница, полка, косынки, тиски,
     инструменты) — призрак и поставленный верстак ВЫГЛЯДЯТ ОДИНАКОВО,
     без загрузки файлов и кэш-проблем.
     ============================================================ */
  var wbTemplate = null;      // THREE.Group — шаблон (строится один раз, далее clone())

  /** деревянная текстура на canvas (доски с волокнами и сучками) */
  function wbWoodTexture(baseHex, grainHex, plankW) {
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    var cx = cv.getContext('2d');
    cx.fillStyle = baseHex;
    cx.fillRect(0, 0, 256, 256);
    var grain = 380;
    while (grain-- > 0) {
      cx.strokeStyle = grainHex;
      cx.globalAlpha = 0.05 + Math.random() * 0.14;
      cx.lineWidth = 0.6 + Math.random() * 1.6;
      var y = Math.random() * 256;
      cx.beginPath();
      cx.moveTo(0, y);
      cx.bezierCurveTo(85, y + (Math.random() * 6 - 3),
        170, y + (Math.random() * 6 - 3), 256, y + (Math.random() * 5 - 2.5));
      cx.stroke();
    }
    cx.globalAlpha = 1;
    /* поперечные стыки досок */
    cx.strokeStyle = 'rgba(30,20,12,0.55)';
    cx.lineWidth = 2;
    for (var px = plankW; px < 256; px += plankW) {
      cx.beginPath(); cx.moveTo(px, 0); cx.lineTo(px, 256); cx.stroke();
    }
    /* сучки */
    for (var k = 0; k < 5; k++) {
      var kx = 12 + Math.random() * 232, ky = 12 + Math.random() * 232;
      var kr = 2 + Math.random() * 3.5;
      cx.fillStyle = 'rgba(48,32,18,0.8)';
      cx.beginPath(); cx.ellipse(kx, ky, kr * 1.6, kr, 0, 0, Math.PI * 2); cx.fill();
    }
    var tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  /** металлическая текстура (потёртая краска/црапины) */
  function wbMetalTexture(baseHex) {
    var cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    var cx = cv.getContext('2d');
    cx.fillStyle = baseHex;
    cx.fillRect(0, 0, 128, 128);
    for (var i = 0; i < 260; i++) {
      cx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.16)';
      cx.lineWidth = 0.7 + Math.random();
      cx.beginPath();
      var x = Math.random() * 128, y = Math.random() * 128;
      cx.moveTo(x, y);
      cx.lineTo(x + (Math.random() * 22 - 11), y + (Math.random() * 3 - 1.5));
      cx.stroke();
    }
    var tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  /** собрать шаблон верстака (столярный стол, как силуэт у призрака) */
  function wbBuildTemplate() {
    var g = new THREE.Group();
    var texWood = wbWoodTexture('#8a6642', '#5e4028', 64);
    var texWood2 = wbWoodTexture('#9a7850', '#6b4c30', 42);
    var texMetal = wbMetalTexture('#4c5259');
    var wood  = new THREE.MeshLambertMaterial({ map: texWood });
    var wood2 = new THREE.MeshLambertMaterial({ map: texWood2 });
    var metal = new THREE.MeshLambertMaterial({ map: texMetal });
    var iron  = new THREE.MeshLambertMaterial({ color: 0x33383d });

    /* столешница из досок (5 досок вдоль X) */
    var plankY = 0.94;
    for (var pi = 0; pi < 5; pi++) {
      var plank = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.09, 0.166), wood);
      plank.position.set(0, plankY, -0.34 + pi * 0.17);
      g.add(plank);
    }
    /* торцевые обвязки столешницы */
    [[-0.97, 0.045, 0.045, 0.88], [0.97, 0.045, 0.045, 0.88]].forEach(function (o) {
      var edge = new THREE.Mesh(new THREE.BoxGeometry(o[2], 0.115, o[3]), wood2);
      edge.position.set(o[0], plankY, 0);
      g.add(edge);
    });

    /* царги (рама под столешницей) */
    var apron = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.14, 0.06), wood2);
    apron.position.set(0, 0.80, 0.36); g.add(apron);
    var apron2 = apron.clone(); apron2.position.z = -0.36; g.add(apron2);
    var apron3 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.66), wood2);
    apron3.position.set(-0.93, 0.80, 0); g.add(apron3);
    var apron4 = apron3.clone(); apron4.position.x = 0.93; g.add(apron4);

    /* 4 ножки */
    [[-0.88, -0.30], [0.88, -0.30], [-0.88, 0.30], [0.88, 0.30]].forEach(function (o) {
      var leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.90, 0.15), wood);
      leg.position.set(o[0], 0.44, o[1]);
      g.add(leg);
      /* башмак ножки (железо) */
      var shoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.06, 0.17), iron);
      shoe.position.set(o[0], 0.03, o[1]);
      g.add(shoe);
    });

    /* косынки (диагональные упоры) */
    [[-0.88, 0.30, 1], [0.88, 0.30, 1], [-0.88, -0.30, -1], [0.88, -0.30, -1]].forEach(function (o) {
      var brace = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.07), wood2);
      brace.position.set(o[0], 0.62, o[1] * 0.82);
      brace.rotation.x = o[2] * 0.72;
      g.add(brace);
    });

    /* нижняя полка с ящиком */
    var shelf = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.05, 0.52), wood2);
    shelf.position.set(0, 0.26, 0); g.add(shelf);
    var box1 = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.16, 0.22), wood);
    box1.position.set(-0.45, 0.37, 0.02); g.add(box1);
    var box2 = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.13, 0.18), wood);
    box2.position.set(0.10, 0.355, -0.05); g.add(box2);

    /* ТИСКИ справа на столешнице */
    var viceBase = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.06, 0.16), metal);
    viceBase.position.set(0.70, 1.015, 0.18); g.add(viceBase);
    var viceBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.12), metal);
    viceBody.position.set(0.72, 1.10, 0.18); g.add(viceBody);
    var viceJaw = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, 0.14), metal);
    viceJaw.position.set(0.62, 1.095, 0.18); g.add(viceJaw);
    var viceScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.20, 10), iron);
    viceScrew.rotation.z = Math.PI / 2;
    viceScrew.position.set(0.86, 1.10, 0.18); g.add(viceScrew);
    var viceBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.10, 8), iron);
    viceBar.rotation.x = Math.PI / 2;
    viceBar.position.set(0.98, 1.10, 0.18); g.add(viceBar);

    /* инструменты на столешнице: молоток + гаечный ключ + керосинка */
    var hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.07), iron);
    hammerHead.position.set(-0.55, 1.045, 0.22); g.add(hammerHead);
    var hammerHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.22, 8), wood2);
    hammerHandle.rotation.z = Math.PI / 2;
    hammerHandle.position.set(-0.46, 1.03, 0.24); g.add(hammerHandle);
    var wrench = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.02, 0.05), metal);
    wrench.rotation.y = 0.5;
    wrench.position.set(-0.12, 1.0, 0.28); g.add(wrench);
    var canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 12), metal);
    canBody.position.set(0.30, 1.045, -0.26); g.add(canBody);
    var canSpout = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.03), metal);
    canSpout.position.set(0.38, 1.08, -0.26); g.add(canSpout);

    /* настольная лампа-«работа идёт»: тлеющий уголёк в жестянке */
    var ember = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.07),
      new THREE.MeshLambertMaterial({ color: 0x8a3d1a }));
    ember.position.set(0.30, 1.115, -0.26); g.add(ember);

    g.userData.m = g.children[0];   // главный меш (для справки)
    return g;
  }

  /** получить шаблон верстака (мгновенно; cb совместим со старым кодом) */
  function wbTemplateGet(cb) {
    if (!wbTemplate) wbTemplate = wbBuildTemplate();
    cb(wbTemplate);
  }

  /** собрать группу верстака из шаблона (clone — материалы общие) */
  function buildWorkbenchGroup(b, cb) {
    wbTemplateGet(function (tpl) {
      var g = tpl.clone();
      g.position.set(b.x, b.y || 0, b.z);
      g.rotation.y = b.rot || 0;
      cb(g);
    });
  }

  function applyWorkbench(b, opts) {
    opts = opts || {};
    if (!_scene) return null;
    var dup = null;
    benchRecs.forEach(function (en) {
      if (String(en.rec.id).charAt(0) !== 'L') return;
      var dx = en.rec.x - b.x, dz = en.rec.z - b.z;
      if (dx * dx + dz * dz < 0.02) dup = en;
    });
    if (dup) {
      _scene.remove(dup.group);
      benchRecs.delete(dup.rec.id);
      b._silentReid = true;
    }
    var ex = benchRecs.get(b.id);
    if (ex) {
      /* эхо/снимок: обновляем живую запись */
      ex.rec.x = b.x; ex.rec.z = b.z; ex.rec.y = b.y;
      if (b.rot !== undefined) ex.rec.rot = b.rot;
      if (b.by !== undefined) ex.rec.by = b.by;
      if (b.own !== undefined) ex.rec.own = b.own;
      ex.group.position.set(ex.rec.x, ex.rec.y, ex.rec.z);
      ex.group.rotation.y = ex.rec.rot || 0;
      return ex.rec;
    }
    var en = { rec: b, group: null };
    benchRecs.set(b.id, en);
    buildWorkbenchGroup(b, function (g) {
      en.group = g;
      if (!benchRecs.get(b.id)) return;   // запись снесли, пока грузилась модель
      _scene.add(g);
      g.traverse(function (o) {
        if (o.isMesh && !o.userData.bid) o.userData.bid = b.id;
      });
      hitGroups.push(g);
      pieceById.set(b.id, en);
      if (pieceHp.get(b.id) === undefined) {
        pieceHp.set(b.id, (b.hp !== undefined ? b.hp : buildMaxHp('wb')));
      }
      if (!opts.silent && !b._silentReid && window.BrixSfx) {
        BrixSfx.play('build' + (1 + Math.floor(Math.random() * 3)),
          { volume: 0.55, jitter: 0.03 });
      }
      saveLocal();
    });
    return b;
  }

  /** F наведён на верстак — вернуть его id (или null). Луч по всем
      постройкам+рельефу: сквозь стену открыть нельзя (как у сундука) */
  function workbenchAim() {
    if (!inited || !_intRay || !_camera || !center2) return null;
    if (pad.open || vault || menu.open || uiBlocked()) return null;
    if (!window.BrixGame || BrixGame.state.phase !== 'playing') return null;
    if (!benchRecs.size) return null;
    _intRay.setFromCamera(center2, _camera);
    _intRay.far = 3.2;
    var targets = [];
    benchRecs.forEach(function (en) { if (en.group) targets.push(en.group); });
    if (!targets.length) return null;
    var solids = rayTargets.slice();
    if (_terrainMesh) solids.push(_terrainMesh);
    targets = targets.concat(solids);
    var hits = _intRay.intersectObjects(targets, true);
    if (!hits.length) return null;
    var o = hits[0].object;
    while (o && !(o.userData && o.userData.bid && benchRecs.has(o.userData.bid))) {
      o = o.parent;
    }
    return o ? o.userData.bid : null;
  }

  /* ✅ v0.4.44 ЗОНА ЛЕСТНИЦЫ под игроком: если (x, z) в клетке с лестницей,
     возвращает {y0, y1} — допустимые высоты НОГ (controls.js в этой зоне
     выключает гравитацию: W — вверх, S — вниз, наверху шаг на потолок).
     Иначе — null */
  function ladderAt(x, z) {
    var found = null;
    cellRecs.forEach(function (cell) {
      if (found || !cell.ld) return;
      var cx = cell.ld.rec.gx * CELL, cz = cell.ld.rec.gz * CELL;
      if (Math.abs(x - cx) <= CELL / 2 - 0.15 && Math.abs(z - cz) <= CELL / 2 - 0.15) {
        found = { y0: cell.ld.rec.top,
          y1: cell.ld.rec.top + WALL_H + 0.3 };
      }
    });
    return found;
  }
  /* ============================================================
     ✅ v0.10.0 СПАЛЬНЫЙ МЕШОК — точка возрождения (как в Rust).
     Модель игрока Sleeping Bag_skinned.glb → assets/models/sleeping_bag.glb
     (2.65×0.43×1.02, лежит вдоль X; нормализуем к ~1.05 м). Ставится:
     земля / палуба фундамента / потолок 1–2 этажа — и даже на ПОТОЛОК
     ИЗНУТРИ (m=1, «инверсия гравитации»: нормаль поверхности вниз,
     мешок висит на перекрытии). Ориентация — кватернионом по нормали
     поверхности, поэтому мешок ПРИЛЕГАЕТ к склону у всех одинаково.
     Синхронизация как у сундуков: sbplace → bnew всем + world-objs.json;
     сломан (bhit → brem) — bagList отдаёт только живые, с карты
     смерти значок исчезает мгновенно. Возрождение — gameworld (клик
     по карте смерти рядом со значком мешка)
     ============================================================ */
  var sbRecs = new Map();          // id -> { rec, group }
  var sbTemplate = null;           // THREE.Group из GLB (загружается один раз)
  var sbTemplateCbs = [];          // очередь ожидающих загрузку
  var SB_LEN = 1.05;               // длина мешка в мире (м)

  /** шаблон мешка из GLB (fallback — процедурный «кокон» из ткани) */
  function sbTemplateGet(cb) {
    if (sbTemplate) { cb(sbTemplate); return; }
    sbTemplateCbs.push(cb);
    if (sbTemplateCbs.length > 1) return;            // загрузка уже идёт
    var done = function (tpl) {
      sbTemplate = tpl;
      /* превью меню могло отрисоваться по fallback — сбрасываем кэш,
         чтобы после загрузки GLB мешок перерисовался моделью */
      try { if (prevCache && prevCache.sb) delete prevCache.sb; } catch (eP) {}
      var cbs = sbTemplateCbs; sbTemplateCbs = [];
      cbs.forEach(function (c) { c(tpl); });
    };
    if (!window.BrixGLB) { done(sbFallbackTemplate()); return; }
    BrixGLB.load('assets/models/sleeping_bag.glb', function (g, size) {
      /* нормализация: длина по X → SB_LEN, база (min y) в 0 */
      var sc = SB_LEN / Math.max(size.x, 0.01);
      g.scale.setScalar(sc);
      try {
        var box = new THREE.Box3().setFromObject(g);
        g.position.y -= box.min.y;                   // низ мешка → 0
        var box2 = new THREE.Box3().setFromObject(g);
        g.userData.h = box2.max.y - box2.min.y;
        g.userData.w = box2.max.z - box2.min.z;
      } catch (eB) { g.userData.h = 0.43 * sc; g.userData.w = 1.0 * sc; }
      done(g);
    }, function () { done(sbFallbackTemplate()); });
  }

  /** запасной вид, если GLB не загрузился (нет файла/сервера): матрас */
  function sbFallbackTemplate() {
    var g = new THREE.Group();
    var cloth = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.9 });
    var dark = new THREE.MeshStandardMaterial({ color: 0x5e3d28, roughness: 0.9 });
    var body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 0.42), cloth);
    body.position.y = 0.09; g.add(body);
    var pillow = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.38), dark);
    pillow.position.set(-0.34, 0.1, 0); g.add(pillow);
    return g;
  }

  /* ✅ v0.10.0a РЕБАЗА КЛОНА ШАБЛОНА: у GLB-шаблона внутри СВОЁ смещение
     (корень поднят при нормализации на высоту мешка), и если позицию
     группы просто перезаписать точкой установки, мешок уезжает на
     ~0.4 м ПОД точку — «модель в мире не появляется». Теперь клон
     центрируется по XZ и ставится НИЗОМ в собственный (0,0,0), а
     позицию/поворот несёт внешняя (pivot) группа */
  function sbRebaseClone(tpl) {
    var g = tpl.clone(true);
    try {
      var box0 = new THREE.Box3().setFromObject(g);
      var c0 = box0.getCenter(new THREE.Vector3());
      if (isFinite(box0.min.y) && isFinite(c0.x)) {
        g.position.set(g.position.x - c0.x, g.position.y - box0.min.y,
          g.position.z - c0.z);
      }
    } catch (eR) {}
    return g;
  }

  /** собрать группу мешка: ориентация по НОРМАЛИ поверхности.
      n = [nx, ny, nz] — «вверх» мешка; m=1 — на потолке (нормаль вниз).
      ✅ v0.10.0a: возвращает PIVOT-группу (позиция+поворот на ней),
      внутри — ребейзнутый клон шаблона (низ мешка в 0 pivot'а) */
  function buildSleepbagGroup(b, cb) {
    sbTemplateGet(function (tpl) {
      var g = sbRebaseClone(tpl);
      var pivot = new THREE.Group();
      pivot.position.set(b.x, b.y || 0, b.z);
      /* ОРИЕНТАЦИЯ (детерминированная, одинаковая у всех клиентов):
         «вверх» мешка = нормаль поверхности n; длина (ось X модели)
         = горизонтальное направление взгляда при установке (rot),
         спроецированное в плоскость поверхности. Так мешок ПРИЛЕГАЕТ
         к склону и висит на потолке у всех игроков одинаково */
      var up = new THREE.Vector3(
        (b.n && b.n[0]) || 0, (b.n && b.n[1]) || 1, (b.n && b.n[2]) || 0);
      if (up.lengthSq() < 0.001) up.set(0, 1, 0);
      up.normalize();
      var along = new THREE.Vector3(
        Math.cos(b.rot || 0), 0, Math.sin(b.rot || 0));
      along.addScaledVector(up, -along.dot(up));   // в плоскость поверхности
      if (along.lengthSq() < 0.0001) along.set(1, 0, 0);
      along.normalize();
      var zAxis = new THREE.Vector3().crossVectors(along, up).normalize();
      var yAxis = new THREE.Vector3().crossVectors(zAxis, along).normalize();
      pivot.quaternion.setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(along, yAxis, zAxis));
      pivot.add(g);
      cb(pivot);
    });
  }

  /** поставить/обновить спальный мешок (свободная постройка) */
  function applySleepbag(b, opts) {
    opts = opts || {};
    if (!_scene) return null;
    /* ✅ v0.10.0a АВТО-РЕМОНТ «ЗАКОПАННЫХ» МЕШКОВ: у v0.10.0 был баг —
       клон шаблона терял внутренний подъём, и мешок уходил на ~0.4 м
       под точку установки (невидим, не ломается, но занимает место и
       висит на карте смерти). Мешки, оказавшиеся ПОД рельефом (легально
       быть там не может), поднимаем на поверхность при загрузке */
    if (!b.m && window.BrixTerrain && BrixTerrain.meshHeightAt) {
      try {
        var hT = BrixTerrain.meshHeightAt(b.x, b.z);
        if (isFinite(hT) && b.y !== undefined && b.y < hT - 0.35) b.y = hT;
      } catch (eT) {}
    }
    var dup = null;
    sbRecs.forEach(function (en) {
      if (String(en.rec.id).charAt(0) !== 'L') return;
      var dx = en.rec.x - b.x, dz = en.rec.z - b.z;
      if (dx * dx + dz * dz < 0.02) dup = en;
    });
    if (dup) {
      _scene.remove(dup.group);
      sbRecs.delete(dup.rec.id);
      b._silentReid = true;
    }
    var ex = sbRecs.get(b.id);
    if (ex) {
      /* эхо/снимок: обновляем живую запись */
      ex.rec.x = b.x; ex.rec.z = b.z; ex.rec.y = b.y;
      if (b.rot !== undefined) ex.rec.rot = b.rot;
      if (b.n !== undefined) ex.rec.n = b.n;
      if (b.m !== undefined) ex.rec.m = b.m;
      if (b.by !== undefined) ex.rec.by = b.by;
      if (b.own !== undefined) ex.rec.own = b.own;
      if (ex.group) {
        buildSleepbagGroup(ex.rec, function (g) {
          if (_scene && ex.group) {
            _scene.remove(ex.group);
            _scene.add(g);
            ex.group = g;
            g.traverse(function (o) {
              if (o.isMesh && !o.userData.bid) o.userData.bid = b.id;
            });
          }
        });
      }
      return ex.rec;
    }
    var en = { rec: b, group: null };
    sbRecs.set(b.id, en);
    buildSleepbagGroup(b, function (g) {
      en.group = g;
      if (!sbRecs.get(b.id)) return;   // запись снесли, пока грузилась модель
      _scene.add(g);
      g.traverse(function (o) {
        if (o.isMesh && !o.userData.bid) o.userData.bid = b.id;
      });
      hitGroups.push(g);
      pieceById.set(b.id, en);
      if (pieceHp.get(b.id) === undefined) {
        pieceHp.set(b.id, (b.hp !== undefined ? b.hp : buildMaxHp('sb')));
      }
      if (!opts.silent && !b._silentReid && window.BrixSfx) {
        BrixSfx.play('build' + (1 + Math.floor(Math.random() * 3)),
          { volume: 0.55, jitter: 0.03 });
      }
      saveLocal();
    });
    return b;
  }

  /** ✅ v0.10.0: живые спальные мешки для КАРТЫ СМЕРТИ (иконки +
      возрождение по клику). Сломанный мешок уходит из реестра (removeRecord)
      — значок исчезает с карты мгновенно, возродиться нельзя */
  function bagList() {
    var out = [];
    sbRecs.forEach(function (en) {
      out.push({ x: en.rec.x, y: en.rec.y || 0, z: en.rec.z });
    });
    return out;
  }

  /* сервер/вкладки прислали состояние — обновляем запись и подсветку */
  function setFurnaceState(id, cont, on) {
    var en = furnaceRecs.get(id);
    if (!en) return;
    en.rec.cont = cont || {};
    en.rec.on = on ? 1 : 0;
    saveLocal();
  }
  /* ✅ v0.4.44: прицел на печку (F): луч по печкам + постройки + рельеф — печка
     откроется, только если она ПЕРВАЯ, во что упёрся взгляд */
  function furnaceAim() {
    if (!inited || !_intRay || !_camera || !center2) return null;
    if (pad.open || vault || menu.open || uiBlocked()) return null;
    if (!window.BrixGame || BrixGame.state.phase !== 'playing') return null;
    if (!furnaceRecs.size) return null;
    _intRay.setFromCamera(center2, _camera);
    _intRay.far = 3.0;
    var targets = [];
    furnaceRecs.forEach(function (en) { if (en.group) targets.push(en.group); });
    var solids = rayTargets.slice();
    if (_terrainMesh) solids.push(_terrainMesh);
    targets = targets.concat(solids);
    var hits = _intRay.intersectObjects(targets, true);
    if (!hits.length) return null;
    var o = hits[0].object;
    while (o && !(o.userData && o.userData.bfu && furnaceRecs.has(o.userData.bfu))) {
      o = o.parent;
    }
    return o ? o.userData.bfu : null;
  }

  /* ============================================================
     СИНХРОНИЗАЦИЯ
     ============================================================ */
  /* ✅ v0.5.23 БЭКАП ПОСТРОЕК — У КАЖДОГО СЕРВЕРА СВОЙ (пользователь:
     «с старого аккаунта в brixwipe он перенёс все свои ПОСТРОЙКИ с
     brixland в brixwipe»). Раньше ключ был ОДИН на все серверы — дома
     BrixLand восстанавливались (adoptLocalToServer!) и на вайп-мире.
     Теперь ключ делится по реалму: window.BRIX_REALM ставит
     gameworld.js по ответу сервера (realm из /status), запасной
     вариант — порт соединения */
  function lsKey() {
    var r = String(window.BRIX_REALM || '');
    if (!r) {
      /* ✅ FIX: запасной порт — BrixData.mainPort() (8789), не мёртвый 8787 */
      var p = (window.BrixData && BrixData.mainPort) ? BrixData.mainPort() : 8787;
      try { p = Number((window.BrixNet && BrixNet.port) || p) || p; } catch (eP) {}
      r = 'port' + p;
    }
    return 'brix-builds-v1-' + r;
  }
  var LS_KEY = 'brix-builds-v1';   // (оставлено для совместимости — используйте lsKey())

  /* ✅ v0.4.13 — ПОКОЛЕНИЕ МИРА (epoch), лечение «батник не работает»:
     CLEAR-BUILDS.bat повышает epoch в world-objs.json. Клиент хранит
     в бэкапе ПОКОЛЕНИЕ, при котором записи были известны серверу, и
     присылает его в badopt. Сервер отвергает бэкап из старого поколения
     и шлёт bwipe — клиент сам выкидывает очищенные постройки (и из мира,
     и из бэкапа). Потеря файла на сервере (свежий мир, epoch=0) по-прежнему
     спасается добором, как в 0.4.12.
     serverEp — текущее поколение с сервера; backupEp — поколение записей
     бэкапа (минимальное среди живых записей — консервативно) */
  var serverEp = 0;
  var backupEp = 0;
  var wipeToasted = false;

  /* ✅ v0.4.9 — ГЛАВНЫЙ ФИКС «ДОМ ПРОПАДАЕТ ПРИ ПЕРЕЗАХОДЕ»:
     раньше applyRecord молча отбрасывал ПОСТРОЙКИ, если мир ещё не
     построен (!inited), а loadLocal() вызывался ВНУТРИ init() ДО
     inited=true — локальный бэкап из localStorage НЕ ВОССТАНАВЛИВАЛСЯ
     НИКОГДА. Теперь: 1) очередь — снапшот, пришедший до init, ждёт и
     применяется после; 2) inited=true ставится СРАЗУ после сборки
     материалов/призрака, ещё до loadLocal. Бэкап (вкладки/соло) и
     снимок сервера (welcome) теперь применяются всегда */
  var pendingSnapshot = null;
  var pendingEp = 0;          /* ✅ v0.4.13: поколение снимка, пришедшего до init */
  var adoptToasted = false;

  /* ✅ fix 0.4.11 «НА СТАРЫЕ ФУНДАМЕНТЫ НЕЛЬЗЯ СТРОИТЬ»: если сервер
     потерял часть мира (перенос папки сервера без world-objs.json, сбой
     файла, рестарт «с чистого листа») — дом у клиента всё равно ВИДЕН
     (страховочный бэкап в localStorage), но сервер не знал таких
     фундаментов и ОТКАЗЫВАЛ в каждой стене/окне («нет фундамента»).
     Теперь после каждого снимка клиент сравнивает СВОИ записи с
     идентификаторами СЕРВЕРА: всё, чего в снимке нет (и локальные
     «L…», и прежние серверные «b…», которые сервер потерял) уходит
     серверу на добор. Занятые клетки/края сервер пропускает, свободные
     принимает, рассылает всем и сохраняет на диск. Как у бочек: мир
     снова единый у всех игроков */
  function adoptLocalToServer(snapList) {
    if (!window.BrixNet || BrixNet.mode !== 'server') return;
    var known = {};
    (snapList || []).forEach(function (b) { if (b && b.id) known[b.id] = true; });
    var lost = [];
    allRecords().forEach(function (r) {
      /* ✅ v0.4.13: на добор едет только поколение бэкапа (backupEp) —
         смешанных эпох не предлагает: сервер всё равно отвергнет старые */
      if (r && r.id && !known[r.id] && (r._ep | 0) === backupEp) lost.push(r);
    });
    if (!lost.length) return;
    try {
      BrixNet.send({ t: 'badopt', list: lost, ep: backupEp });   // ✅ v0.4.13: поколение бэкапа
      if (window.BrixHud && !adoptToasted) {
        adoptToasted = true;
        BrixHud.toast(L('Сервер добрал ' + lost.length + ' постр. из вашего бэкапа',
          'Server adopted ' + lost.length + ' builds from your backup'), 6);
      }
    } catch (e) { /* нет связи — попробуем при следующем снимке */ }
  }

  function applySnapshot(list, ep) {
    /* ✅ v0.4.13: поколение мира из снимка сервера (objs.ep)
       ✅ v0.4.18: снимок ПРОШЛОГО поколения (ep меньше текущего)
       применять НЕЛЬЗЯ. Так бывает, когда welcome ещё летит по сети,
       а админ в этот момент стёр постройки и нам уже пришёл bwipe.
       Раньше такой снимок ПОНИЖАЛ serverEp и возвращал стёртые дома
       (записи получали старое _ep — bwipe их больше не подчищал).
       Правило: сервер главнее, поколение растёт только вверх */
    var newEp = Math.round(Number(ep)) | 0;
    if (newEp < serverEp) return;
    serverEp = newEp;
    if (!inited) {
      // мир ещё строится — копим, применим в init() (см. ниже)
      pendingEp = serverEp;
      pendingSnapshot = (pendingSnapshot || []).concat(list || []);
      return;
    }
    (list || []).forEach(function (b) {
      if (b) b._ep = serverEp;   // ✅ v0.4.13: запись известна серверу в ЭТОМ поколении
      applyRecord(b, { silent: true });
    });
    adoptLocalToServer(list);   // ✅ fix 0.4.11: добор построек, которых сервер не знает
    saveLocal();   // ✅ v0.4.9: бэкап всегда свежий, во всех режимах
  }

  function saveLocal() {
    try {
      /* ✅ v0.4.13: в бэкап едет МИНИМАЛЬНОЕ поколение среди записей —
         если в памяти ещё висит хоть одна устаревшая (до очистки),
         бэкап остаётся в старом поколении и сервер его отвергнет */
      var recs = allRecords();
      var minEp = serverEp;
      if (recs.length) {
        minEp = recs[0]._ep | 0;
        recs.forEach(function (r) { var e2 = (r && r._ep) | 0; if (e2 < minEp) minEp = e2; });
      }
      backupEp = minEp;
      localStorage.setItem(lsKey(), JSON.stringify({ ep: minEp, list: recs }));
    } catch (e) { /* недоступно — играем без сохранения вкладок */ }
  }

  function loadLocal() {
    /* ✅ v0.4.65 ПВП-АРЕНА: локальный бэкап построек BrixLand из
       localStorage на арену НЕ ВОССТАНАВЛИВАЕТСЯ — там своя локация */
    if (window.BRIX_PVP) return;
    /* ✅ v0.5.23 ОДНОРАЗОВАЯ МИГРАЦИЯ: старый общий бэкап
       'brix-builds-v1' — это дома BRIXLAND (ключ был один на все
       серверы). Переезжает ТОЛЬКО в ключ brixland и сразу стирается —
       на brixwipe/pvp он больше не восстановится никогда */
    if (lsKey() === 'brix-builds-v1-brixland') {
      try {
        if (!localStorage.getItem(lsKey()) && localStorage.getItem('brix-builds-v1')) {
          localStorage.setItem(lsKey(), localStorage.getItem('brix-builds-v1'));
          localStorage.removeItem('brix-builds-v1');
          console.log('[build] старый общий бэкап построек перенесён в ключ BrixLand');
        }
      } catch (eM) {}
    }
    try {
      var a = JSON.parse(localStorage.getItem(lsKey()));
      if (!a) return;
      /* ✅ v0.4.13: новый формат {ep, list}; старый — просто массив (ep=0) */
      if (Array.isArray(a)) a = { ep: 0, list: a };
      backupEp = Math.round(Number(a.ep)) | 0;
      if (!Array.isArray(a.list) || !a.list.length) return;
      a.list.forEach(function (r) {
        if (r) { r._ep = backupEp; applyRecord(r, { silent: true }); }
      });
    } catch (e) { /* нет сохранения */ }
  }

  function onBnew(msg) {
    if (!msg || !msg.b) return;
    /* ✅ v0.4.13: сервер подтвердил запись в ТЕКУЩЕМ поколении мира */
    msg.b._ep = serverEp;
    var remote = msg.pid !== (window.BrixNet && BrixNet.id);
    applyRecord(msg.b, { remote: remote });
    // подтверждение своей оптимистичной постройки
    for (var tid in pendingPlace) {
      var p = pendingPlace[tid];
      /* ✅ v0.4.22: сундук сверяем по точке (x/z), сеточные — по клетке */
      var sameSpot = (p.rec.ty === 'ch')
        ? (p.rec.x === msg.b.x && p.rec.z === msg.b.z)
        : (p.rec.gx === msg.b.gx && p.rec.gz === msg.b.gz &&
           (p.rec.ty !== 'w' || p.rec.e === msg.b.e));
      if (p.rec.ty === msg.b.ty && sameSpot) {
        clearTimeout(p.timer);
        delete pendingPlace[tid];
      }
    }
    // ✅ v0.4.9: бэкап в localStorage — во ВСЕХ режимах (страхование)
    saveLocal();
  }

  /* ✅ v0.5.26 ПОЛНАЯ ЗАЧИСТКА БЭКАПА (вызывается при вайпе мира):
     сервер стёр ВСЁ (wipenow) — клиент обязан забыть свои постройки:
     убирает их из мира, стирает localStorage и сдвигает backupEp к
     serverEp. Финальная страховка против «домов-призраков» после
     вайпа — даже если серверная проверка badopt не сработала */
  function purgeLocalBackup() {
    var recs = allRecords();
    recs.forEach(function (r) { removeRecord(r); });
    try { localStorage.removeItem(lsKey()); } catch (eL) {}
    backupEp = serverEp;
    saveLocal();
    console.log('[BrixBuilding] вайп: локальный бэкап построек очищен (' +
      recs.length + ' шт.)');
  }

  /* ✅ v0.4.13: сервер отклонил бэкап (bwipe) — постройки были ОЧИЩЕНЫ
     батником CLEAR-BUILDS.bat Выкидываем все записи старого поколения
     (и из мира, и из бэкапа) — «дом-призрак» не остаётся даже у себя */
  function onBwipe(msg) {
    var wEp = Math.round(Number(msg && msg.ep)) | 0;
    if (wEp > serverEp) serverEp = wEp;
    if (wEp <= backupEp) return;   // бэкап не старее очистки — не наше дело
    var recs = allRecords();
    var removed = 0;
    recs.forEach(function (r) {
      if ((r._ep | 0) < wEp) { removeRecord(r); removed++; }
    });
    saveLocal();
    if (window.BrixHud && removed && !wipeToasted) {
      wipeToasted = true;
      BrixHud.toast(L('Постройки были очищены на сервере',
        'Builds were wiped on the server'), 6);
    }
    console.log('[BrixBuilding] bwipe: убрал ' + removed +
      ' постр. старого поколения (epoch ' + wEp + ')');
  }

  /* ✅ v0.4.18 СТРАХОВКА «ПУСТЬ ИГРОК ТОЖЕ НЕ ВИДИТ»: сервер ДВАЖДЫ
     отказал в установке («нет фундамента») в клетке, где у игрока
     фундамент ВИДЕН. Значит у игрока — призрак: постройка стёрта на
     сервере (админ-панель / CLEAR-BUILDS.bat), а bwipe до него не
     дошёл (дисконнект во время очистки). Сервер главнее — убираем
     фундамент и потолок этой клетки и у игрока */
  function removeGhostCell(gx, gz) {
    var cell = cellRecs.get(key(gx, gz));
    if (!cell) return;
    var removed = 0;
    if (cell.f) { removeRecord(cell.f.rec); removed++; }
    if (cell.c) { removeRecord(cell.c.rec); removed++; }
    if (!removed) return;
    saveLocal();
    if (window.BrixHud) {
      BrixHud.toast(L('Этот фундамент стёрт на сервере — убрал и у вас',
        'This foundation was wiped on the server — removed locally too'), 5);
    }
    console.log('[BrixBuilding] removeGhostCell: убрал призрак-постройки клетки ' +
      gx + ',' + gz + ' (сервер дважды ответил «нет фундамента»)');
  }

  function onBdeny(msg) {
    var p = pendingPlace[msg && msg.tid];
    if (!p) return;
    clearTimeout(p.timer);
    delete pendingPlace[msg.tid];
    removeRecord(p.rec);
    /* ✅ v0.9.6: сервер отказал — возвращаем списанную стоимость установки
       (соломенная деталь/сундук/печка/верстак/дверь) */
    refundCost(p.cost);
    // ✅ v0.4.10: если новая деталь ЗАМЕНИЛА старую (стена→окно и т.п.) —
    // при отказе сервера возвращаем старую на место
    if (p.old) applyRecord(p.old, { silent: true });
    /* ✅ v0.4.12 «НА СТАРЫЕ ФУНДАМЕНТЫ НЕЛЬЗЯ СТРОИТЬ» — финальное лечение:
       сервер не знал фундамент, на который игрок смотрел (потерянный
       world-objs.json, сбой файла, старая сетка). Клиент ДОБИРАЕТ свои
       постройки серверу (badopt — сервер берёт свободные клетки) и ОДИН
       раз повторяет установку сам. Игрок жмёт ЛКМ как обычно — дом строится */
    if (msg.why === 'nofound' && window.BrixNet && BrixNet.mode === 'server' &&
        p.plan) {
      if (!p.retried) {
        /* ✅ v0.4.12: первый отказ — пробуем добор из бэкапа (так чинится
           «сервер потерял world-objs.json») */
        p.retried = true;
        forceAdopt();
        if (window.BrixHud) {
          BrixHud.toast(L('Сервер не знал этот фундамент — добираю из бэкапа…',
            'Server missed this foundation — restoring from backup…'), 4);
        }
        setTimeout(function () {
          retryPlace(p.plan);
        }, 380);
        return;
      }
      /* ✅ v0.4.18: повтор ТОЖЕ отклонён → добор не помог, фундамент
         серверу действительно не известен — это призрак. Убираем его
         и у игрока (раньше модель висела вечно: сервер «не видит»,
         а игрок видит) */
      removeGhostCell(p.plan.gx, p.plan.gz);
    }
    if (window.BrixHud) {
      var why = { busy: L('Здесь уже стоит постройка', 'Occupied'),
        nofound: L('Под постройкой должен быть фундамент', 'Needs a foundation below'),
        nowall: L('Сначала поставь стену', 'Place a wall first'),
        noceil: L('Нужен потолок 1 этажа (пол 2 этажа)', 'Needs a first-floor ceiling (2nd floor)'),
        ceil: L('В этой клетке потолок — лестнице некуда', 'This cell has a ceiling — no room for a ladder'),
        ld: L('В этой клетке лестница — потолок перекроет проход', 'This cell has stairs — a ceiling would block them'),
        ceilmax: L('Один потолок держит максимум 2 потолка без стены — поставь стену',
          'One ceiling holds at most 2 wall-less ceilings — place a wall'),
        nodw: L('Дверь ставится в дверной проём', 'A door needs a doorway'),
        zone: L('На локации строить нельзя — это общая территория',
          'No building on locations — shared territory'),
        spam: L('Слишком быстро', 'Too fast') }[msg.why] ||
        L('Сервер не дал построить', 'Server denied the build');
      BrixHud.toast(why);
    }
  }

  /* ✅ v0.4.12: добор ВСЕХ своих построек серверу (как при входе, но по
     требованию). Сервер пропустит занятые клетки/края — безопасно */
  function forceAdopt() {
    try {
      var list = allRecords().filter(function (r) {
        return r && (r._ep | 0) === backupEp;   // ✅ v0.4.13: только поколение бэкапа
      }).slice(0, 400);
      if (!list.length) return;
      BrixNet.send({ t: 'badopt', list: list, ep: backupEp });   // ✅ v0.4.13
    } catch (e) { /* нет связи */ }
  }

  /* ✅ v0.4.12: повтор установки тем же планом после добора фундамента.
     ✅ v0.4.44: уровень (стена 2 этажа) тоже передаётся */
  function retryPlace(plan) {
    if (window.BrixGame.state.phase !== 'playing') return;
    var tid = 'T' + Math.random().toString(36).slice(2, 9);
    var rec = { id: 'L' + (++localSeq), ty: plan.ty,
      /* ✅ v0.9.5: сеточные детали сразу СОЛОМА (tier 0, хп 100) — вид и
         ХП-бар верные СРАЗУ, до эха сервера (было «дерево 100/350») */
      tier: UPG_PIECES[plan.ty] ? 0 : undefined,
      hp: UPG_PIECES[plan.ty] ? TIER_HP[0] : undefined,
      gx: plan.gx, gz: plan.gz,
      top: plan.top, by: myName, at: Date.now(), _ep: serverEp };   // ✅ v0.4.13
    if (plan.e !== undefined) rec.e = plan.e;
    if (plan.lv === 1) rec.lv = 1;
    /* ✅ v0.9.6: повтор после badopt — снова списываем стоимость (первая
       попытка была возвращена в onBdeny). silent: если за эти 0.4 с
       ресурсы куда-то делись — ставим бесплатно, чинить «старые
       фундаменты» важнее копеек */
    var paid = payCost(installCost(plan.ty), true);
    applyRecord(rec);
    pendingPlace[tid] = { rec: rec, old: rec._replacedOld || null,
      plan: plan, retried: true, cost: paid ? installCost(plan.ty) : null };
    BrixNet.sendBplace(plan.ty, plan.gx, plan.gz, plan.e, plan.top, tid,
      plan.px, plan.pz, plan.lv);
    placeFallbackTimer(tid);
    saveLocalTry();
  }

  function placeFallbackTimer(tid) {
    pendingPlace[tid].timer = setTimeout(function () {
      if (!pendingPlace[tid]) return;
      delete pendingPlace[tid];
      // ✅ как в v0.4.0: старый сервер молчит — постройка работает ЛОКАЛЬНО
      if (window.BrixHud) {
        BrixHud.toast(L('Старый server.js не знает строительства: дом виден только вам. ' +
          'Перезапусти сервер из новой папки', 'Old server.js: your build is local only. Restart the server'), 7);
      }
    }, 1600);
  }

  /* ✅ v0.4.22: сундук — своя страховка с текстом про сундук */
  function chestPlaceFallbackTimer(tid) {
    pendingPlace[tid].timer = setTimeout(function () {
      if (!pendingPlace[tid]) return;
      delete pendingPlace[tid];
      if (window.BrixHud) {
        /* ✅ v0.4.23: показываем РЕАЛЬНУЮ версию сервера — сразу видно,
           что процесс сервера не перезапущен (или server.js заменён
           не в той папке) */
        var svOld = (window.BrixNet && BrixNet.serverSv) || 'старый';
        BrixHud.toast(L('Сервер отвечает как v' + svOld + ' — он ещё не знает сундуков, ' +
          'поставленный сундук виден только вам. server.js нужно не только заменить, но и ' +
          'ПЕРЕЗАПУСТИТЬ сервер: закрой чёрное окно (Ctrl+C) и запусти заново (README-FIX-v0.4.23)',
          'Old server.js (v' + svOld + '): chest is local only. Replace server.js AND restart the server'), 9);
      }
    }, 1600);
  }

  /* ============================================================
     УСТАНОВКА (ЛКМ с планом) + ПРИЗРАК
     ============================================================ */
  var ghost = { group: null, mats: null, valid: false, plan: null, shown: false };
  var ray = null;
  var center2 = null;

  function ghostMats() {
    return {
      ok: new THREE.MeshBasicMaterial({ color: 0x8fd07a, transparent: true,
        opacity: 0.42, depthWrite: false }),
      bad: new THREE.MeshBasicMaterial({ color: 0xe05a4a, transparent: true,
        opacity: 0.42, depthWrite: false })
    };
  }

  function rebuildGhost() {
    if (ghost.group && _scene) _scene.remove(ghost.group);
    var g = new THREE.Group();
    var kind = current;
    if (kind === 'f') {
      var d = new THREE.Mesh(_geo.deck, null); d.position.y = -DECK_T / 2; g.add(d); g.userData.m = d;
      var offs = [[-1.26, -1.26], [1.26, -1.26], [1.26, 1.26], [-1.26, 1.26]];
      offs.forEach(function (o) {
        var p = new THREE.Mesh(_geo.post, null);
        p.scale.y = 1.2; p.position.set(o[0], -0.6, o[1]); g.add(p);
      });
    } else if (kind === 'w') {
      var w = new THREE.Mesh(_geo.wall, null); w.position.y = WALL_H / 2; g.add(w); g.userData.m = w;
    } else if (kind === 'wi' || kind === 'dw' || kind === 'dr') {
      // ✅ v0.4.10: призрак окна/проёма/двери — из ТЕХ ЖЕ частей
      function mk(geo, x, y) {
        var m = new THREE.Mesh(geo, null);
        m.position.set(x, y, 0); g.add(m); return m;
      }
      if (kind === 'wi') {
        mk(_geo.wiBot, 0, WI_Y0 / 2);
        mk(_geo.wiTop, 0, WI_Y1 + (WALL_H - WI_Y1) / 2);
        mk(_geo.wiSide, -(CELL / 2 + WI_HALF) / 2, (WI_Y0 + WI_Y1) / 2);
        mk(_geo.wiSide, (CELL / 2 + WI_HALF) / 2, (WI_Y0 + WI_Y1) / 2);
      } else {
        mk(_geo.dwSide, -(CELL / 2 + DW_HALF) / 2, WALL_H / 2);
        mk(_geo.dwSide, (CELL / 2 + DW_HALF) / 2, WALL_H / 2);
        mk(_geo.dwTop, 0, DW_H + (WALL_H - DW_H) / 2);
      }
      if (kind === 'dr') {
        var lf = mk(_geo.doorLeaf, 0, DW_H / 2);   // полотно по центру проёма
        g.userData.m = lf;
      } else {
        g.userData.m = g.children[0];
      }
    } else if (kind === 'ch') {
      // ✅ v0.4.22 призрак сундука: поднижник + корпус + крышка из ТЕХ ЖЕ геометрий
      var cg = chestGeo();
      var cpl = new THREE.Mesh(cg.plinth, null); cpl.position.y = 0.045; g.add(cpl);
      var cb = new THREE.Mesh(cg.base, null); cb.position.y = 0.29; g.add(cb);
      var cl = new THREE.Mesh(cg.lid, null); cl.position.set(0, 0.55, 0); g.add(cl);
      g.userData.m = cb;
    } else if (kind === 'ld') {
      // ✅ v0.4.45 призрак лестницы: силуэт ступеней с площадкой
      var lg = ladderGeo();
      var gl = new THREE.Mesh(lg.landing, null); gl.position.set(0, LDR.MID - 0.06, -0.75); g.add(gl);
      for (var glk = 0; glk < LDR.LO_N; glk++) {
        var glr = new THREE.Mesh(lg.riserL, null);
        glr.position.set(-0.7, LDR.LO_RISE * glk + LDR.LO_RISE / 2,
          LDR.Z_F - LDR.LO_RUN * glk - LDR.LO_RUN / 2);
        g.add(glr);
      }
      for (var glj = 0; glj < LDR.UP_N; glj++) {
        var glu = new THREE.Mesh(lg.riserU, null);
        glu.position.set(0.7, LDR.MID + LDR.UP_RISE * glj + LDR.UP_RISE / 2,
          LDR.Z_B + LDR.UP_RUN * glj + LDR.UP_RUN / 2);
        g.add(glu);
      }
      g.userData.m = gl;
    } else if (kind === 'fu') {
      // ✅ v0.9.4 призрак печки: клон ШАБЛОНА новой детализированной
      // модели (как у верстака) — призрак и поставленная печка совпадают.
      // Цвет (зелёный/красный) красит setGhostColor по всем мешам
      furnTemplateGet(function (tpl) {
        var fGhost = tpl.clone(true);
        fGhost.position.y = 0.02;
        g.add(fGhost);
        g.userData.m = fGhost.children[0] || null;
      });
    } else if (kind === 'wb') {
      // ✅ v0.9.3 призрак верстака: СРАЗУ строится из того же шаблона,
      // что и поставленный верстак (процедурная модель строится
      // мгновенно) — призрак и модель больше не различаются вовсе.
      // Цвет (зелёный/красный) призраку красит setGhostColor.
      var wbGhost = null;
      try {
        wbTemplateGet(function (tpl) { wbGhost = tpl.clone(true); });
        if (wbGhost) {
          wbGhost.position.y = 0;
          g.add(wbGhost);
          g.userData.m = wbGhost.children[0] || null;
        }
      } catch (eWb) { wbGhost = null; }
    } else if (kind === 'sb') {
      /* ✅ v0.10.0 призрак мешка: клон того же GLB-шаблона; ориентация
         по нормали применяется в tryPlace/applyRecord, призрак ждёт
         загрузку шаблона (сразу — fallback «матрас»).
         ✅ v0.10.0a: GLB грузится АСИНХРОННО — раньше результат загрузки
         присваивался локальной переменной и ТЕРЯЛСЯ: призрак навсегда
         оставался тонким fallback-«матрасом» (выглядел крошечной точкой).
         Теперь после загрузки модель подменяется, если мешок ещё выбран */
      var sbGhost = sbFallbackTemplate();
      g.add(sbGhost);
      g.userData.m = sbGhost.children[0] || null;
      sbTemplateGet(function (tpl) {
        var g2 = sbRebaseClone(tpl);
        if (ghost.group === g && sbGhost.parent === g) {
          g.remove(sbGhost);
          g.add(g2);
          g.userData.m = g2.children[0] || null;
          setGhostColor(ghost.valid);   // перекрасить новую модель
        }
      });
    } else {
      var c = new THREE.Mesh(_geo.ceil, null); c.position.y = CEIL_T / 2; g.add(c); g.userData.m = c;
    }
    g.visible = false;
    _scene.add(g);
    ghost.group = g;
    ghost.mats = ghost.mats || ghostMats();
  }

  function setGhostColor(ok) {
    if (!ghost.group || !ghost.mats) return;
    ghost.group.traverse(function (o) {
      if (o.isMesh) o.material = ok ? ghost.mats.ok : ghost.mats.bad;
    });
  }

  /** план для ФУНДАМЕНТА по точке прицела */
  function planFoundation(P) {
    var gx = Math.round(P.x / CELL), gz = Math.round(P.z / CELL);
    var cell = cellRecs.get(key(gx, gz));
    if (cell && cell.f) return { valid: false, why: 'busy', gx: gx, gz: gz };
    /* ✅ v0.9.4 ЗАПРЕТ СТРОИТЕЛЬСТВА НА ЛОКАЦИЯХ (просьба владельца:
       на «МИРНОМ» и в амбарах фундаменты/сундуки/печки ставить нельзя).
       Центр клетки — как её рисует мир (gx*CELL, gz*CELL) */
    if (inNoBuildZone(gx * CELL, gz * CELL)) {
      zoneHint();
      return { valid: false, why: 'zone', gx: gx, gz: gz };
    }
    // ✅ МАГНИТ: у соседа (4 стороны) есть фундамент → берём ЕГО высоту
    var snap = null;
    var nb = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (var i = 0; i < nb.length; i++) {
      var t = fTop.get(key(gx + nb[i][0], gz + nb[i][1]));
      if (t !== undefined && snap === null) snap = t;
    }
    var top;
    if (snap !== null) {
      top = snap;
    } else {
      // свободная установка: верх палубы по САМОЙ ВЫСОКОЙ точке клетки
      var hMax = -1e9, hMin = 1e9;
      var pts = [[0, 0], [-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]];
      for (var j = 0; j < pts.length; j++) {
        var h = _groundY(gx * CELL + pts[j][0], gz * CELL + pts[j][1]);
        if (h > hMax) hMax = h;
        if (h < hMin) hMin = h;
      }
      if (hMax - hMin > 2.8) return { valid: false, why: 'slope', gx: gx, gz: gz };
      if (hMax < WATER_LEVEL - 0.15) return { valid: false, why: 'water', gx: gx, gz: gz };
      top = Math.round((hMax + DECK_LIFT) * 100) / 100;
    }
    return { valid: true, ty: 'f', gx: gx, gz: gz, top: top };
  }

  /** ✅ v0.4.10 план для КРАЕВОЙ детали (стена/окно/проём) по точке прицела.
      Окно и проём можно ставить и ВМЕТО существующей стены (замена);
      на край с окном/проёмом/дверью — нельзя.
      ✅ v0.4.45 ОКНО НА ПОТОЛОК (просьба игрока «пусть окно можно ставить
      и на потолок»): целишься в ПЛИТУ перекрытия с окном в руках — окно
      встаёт на ближайший край этой клетки ВТОРЫМ ЭТАЖОМ (стена с окном
      на уровне потолка). А целишься в СТЕНУ 2 ЭТАЖА — окно встаёт ВМЕТО
      неё (замена, как у стены 1 этажа) */
  function planOnEdge(P, hit, ty) {
    var gx, gz;
    // если попали в палубу/стену/окно/проём — берём её клетку
    var viaMesh = null, viaEdge2 = null, viaCeil = false, o = hit && hit.object;
    while (o) {
      /* ✅ fix 0.4.11: ПОПАЛИ В СТЕНУ/ОКНО/ПРОЁМ — их канонический ключ
         (bedge) точно знает клетку-анкер. Раньше клетку «угадывали"
         округлением точки прицела и на половине краёв промахивались —
         призрак краснел «нет фундамента», хотя фундамент рядом */
      if (o.userData && o.userData.bceil) viaCeil = true;
      if (!viaEdge2 && o.userData && o.userData.bedge) viaEdge2 = o.userData.bedge;
      if (o.userData && o.userData.bcell) { viaMesh = o.userData.bcell; break; }
      o = o.parent;
    }
    if (viaMesh) {
      var parts = viaMesh.split(',');
      gx = parseInt(parts[0], 10); gz = parseInt(parts[1], 10);
    } else if (viaEdge2) {
      var ppE = viaEdge2.split(',');
      gx = parseInt(ppE[0], 10); gz = parseInt(ppE[1], 10);
    } else {
      gx = Math.round(P.x / CELL); gz = Math.round(P.z / CELL);
    }
    var anchorCell = cellRecs.get(key(gx, gz));
    if (!anchorCell || !anchorCell.f) return { valid: false, why: 'nofound' };
    /* ✅ v0.4.45 ОКНО НА ПОТОЛОК: в ПЛИТУ потолка с окном — окно на
       ближайший край клетки УРОВНЕМ ВЫШЕ (база = верх плиты потолка,
       как у стен 2 этажа). Край занят стеной 2 этажа — замена окном;
       занят окном/проёмом/дверью — нельзя */
    if (ty === 'wi' && viaCeil && anchorCell.c) {
      var cwTop = Math.round((anchorCell.c.rec.top + CEIL_T) * 100) / 100;
      var cwDx = P.x - gx * CELL, cwDz = P.z - gz * CELL;
      var cwE = Math.abs(cwDx) > Math.abs(cwDz) ? (cwDx > 0 ? 1 : 3) : (cwDz > 0 ? 2 : 0);
      var cwCan = canonicalEdge(gx, gz, cwE);
      var cwEx = edgeRecs.get(key(cwCan.gx, cwCan.gz) + ',' + cwCan.e + ',1');
      if (cwEx && (cwEx.rec.ty !== 'w' || cwEx.rec.lv !== 1)) {
        return { valid: false, why: 'busy', gx: gx, gz: gz, e: cwE };
      }
      return { valid: true, ty: 'wi', lv: 1,
        gx: gx, gz: gz, e: cwE, top: cwTop };
    }
    // ближайший край клетки: куда смещена точка прицела от центра
    var dx = P.x - gx * CELL, dz = P.z - gz * CELL;
    var e = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0);
    var canon = canonicalEdge(gx, gz, e);
    var ekey = key(canon.gx, canon.gz) + ',' + canon.e;
    var ex = edgeRecs.get(ekey);
    if (ex) {
      var et = ex.rec.ty;
      /* ✅ v0.4.44 СТЕНА НА СТЕНУ: целишься в обычную стену 1 этажа
         со стеной в руках — призрак перелезает НАВЕРХ (стена 2 этажа
         стоит на краю потолка, если он есть в клетке этого края) */
      if (ty === 'w' && et === 'w' && ex.rec.lv !== 1) {
        var s1 = cellRecs.get(key(ex.rec.gx, ex.rec.gz));
        var s2 = null;
        // вторая клетка края (за стеной)
        if (ex.rec.e === 0) s2 = cellRecs.get(key(ex.rec.gx, ex.rec.gz - 1));
        else if (ex.rec.e === 3) s2 = cellRecs.get(key(ex.rec.gx - 1, ex.rec.gz));
        /* ✅ v0.4.44: якорем шлём КЛЕТКУ С ПОТОЛКОМ (сервер ищет потолок
           именно в ней; если потолок только за стеной — шлём вторую) */
        var anch = (s1 && s1.c) ? { gx: ex.rec.gx, gz: ex.rec.gz }
          : (s2 && s2.c) ? { gx: (ex.rec.e === 0 ? ex.rec.gx : ex.rec.gx - 1),
                             gz: (ex.rec.e === 0 ? ex.rec.gz - 1 : ex.rec.gz) }
          : null;
        if (anch && !edgeRecs.get(ekey + ',1')) {
          var supC = (s1 && s1.c) ? s1.c : s2.c;
          return { valid: true, ty: 'w', lv: 1,
            gx: anch.gx, gz: anch.gz, e: ex.rec.e,
            top: Math.round((supC.rec.top + CEIL_T) * 100) / 100 };
        }
        return { valid: false, why: 'noceil' };
      }
      if (ty === 'w') return { valid: false, why: 'busy' };
      /* ✅ v0.4.45 ОКНО НА 2 ЭТАЖ: целишься в СТЕНУ 2 ЭТАЖА (lv1) с окном
         в руках — окно встаёт ВМЕТО неё (замена, как у стены 1 этажа) */
      if (ty === 'wi' && et === 'w' && ex.rec.lv === 1) {
        return { valid: true, ty: 'wi', lv: 1,
          gx: ex.rec.gx, gz: ex.rec.gz, e: ex.rec.e, top: ex.rec.top };
      }
      // окно/проём встают ВМЕТО обычной стены (замена) — иначе нельзя
      if ((ty === 'wi' || ty === 'dw') && et !== 'w') return { valid: false, why: 'busy' };
    }
    // ✅ МАГНИТ К КРАЮ: деталь встаёт ровно на край фундамента
    return { valid: true, ty: ty, gx: gx, gz: gz, e: e, top: anchorCell.f.rec.top };
  }

  /* ============================================================
     ✅ v0.4.44 план ЛЕСТНИЦЫ: клетка фундамента БЕЗ потолка (проём,
     через который залезают на 2 этаж). Призрак по центру клетки
     ============================================================ */
  function planLadder(P, hit) {
    var viaCell = null, o = hit && hit.object;
    while (o) {
      if (o.userData && o.userData.bcell) { viaCell = o.userData.bcell; break; }
      o = o.parent;
    }
    var gx = viaCell ? parseInt(viaCell.split(',')[0], 10) : Math.round(P.x / CELL);
    var gz = viaCell ? parseInt(viaCell.split(',')[1], 10) : Math.round(P.z / CELL);
    var cell = cellRecs.get(key(gx, gz));
    if (!cell || !cell.f) return { valid: false, why: 'nofound', gx: gx, gz: gz };
    if (cell.ld) return { valid: false, why: 'busy', gx: gx, gz: gz };
    if (cell.c) return { valid: false, why: 'ceil', gx: gx, gz: gz };
    return { valid: true, ty: 'ld', gx: gx, gz: gz, top: cell.f.rec.top };
  }

  /* ============================================================
     ✅ v0.10.0 ПЛАН СПАЛЬНОГО МЕШКА: луч упёрся в ПОВЕРХНОСТЬ —
     землю/рельеф, палубу фундамента или потолок (сверху или ИЗНУТРИ —
     «инверсия гравитации», мешок висит на перекрытии). К отвесным
     стенам не ставится. Нормаль поверхности уезжает в rec.n — по ней
     ВСЕ клиенты строят одинаковую ориентацию
     ============================================================ */
  function planSleepbag(P, hit) {
    if (!hit || !hit.face || !hit.object) return null;
    var wn = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (!wn || !isFinite(wn.x)) return null;
    var ceilMode = wn.y < -0.55;                       // потолок изнутри
    if (!ceilMode && wn.y < 0.55) return null;         // отвесная стена — мимо
    var x = P.x, z = P.z, y = P.y;
    /* палуба/потолок: магнит к опорной высоте клетки (как у сундука) */
    if (!ceilMode && hit.object.userData && hit.object.userData.bcell) {
      var fcell = cellRecs.get(hit.object.userData.bcell);
      if (fcell && fcell.f) {
        var cands = [];
        if (fcell.f) cands.push(fcell.f.rec.top);
        if (fcell.c) cands.push(fcell.c.rec.top + CEIL_T);
        if (fcell.c1) cands.push(fcell.c1.rec.top + CEIL_T);
        var bestY = null;
        for (var ci = 0; ci < cands.length; ci++) {
          if (cands[ci] <= P.y + 0.45 && (bestY === null || cands[ci] > bestY)) bestY = cands[ci];
        }
        if (bestY !== null) y = bestY;
      }
    }
    var valid = true;
    var planZone = false;
    if (inNoBuildZone(x, z)) { valid = false; planZone = true; zoneHint(); }
    if (!ceilMode && y < WATER_LEVEL + 0.1) valid = false;   // не в воде
    /* потолок не ниже 1.9 м над полом — иначе мешком перекроет комнату */
    sbRecs.forEach(function (en) {
      var dx = en.rec.x - x, dz = en.rec.z - z;
      if (dx * dx + dz * dz < 1.44) valid = false;    // рядом другой мешок
    });
    /* yaw — горизонтальное направление взгляда (длина мешка вдоль него) */
    var rot = 0;
    if (_camera) {
      var fwd = new THREE.Vector3();
      _camera.getWorldDirection(fwd);
      var fl = Math.sqrt(fwd.x * fwd.x + fwd.z * fwd.z);
      if (fl > 0.0001) rot = Math.atan2(fwd.z / fl, fwd.x / fl);
    }
    var plan = { ty: 'sb', x: x, z: z, y: y, rot: rot,
      n: [Math.round(wn.x * 100) / 100, Math.round(wn.y * 100) / 100,
          Math.round(wn.z * 100) / 100],
      m: ceilMode ? 1 : 0, valid: valid };
    if (planZone) plan.why = 'zone';
    return plan;
  }

  /** центр края (мировые координаты середины стены) — для поиска проёма */
  function edgeCenter(r) {
    var half = CELL / 2;
    if (r.e === 0) return { x: r.gx * CELL, z: r.gz * CELL - half };
    if (r.e === 2) return { x: r.gx * CELL, z: r.gz * CELL + half };
    if (r.e === 1) return { x: r.gx * CELL + half, z: r.gz * CELL };
    return { x: r.gx * CELL - half, z: r.gz * CELL };
  }

  /** ✅ v0.4.10 план для ДВЕРИ: нужна ДВЕРНАЯ РАМА (dw) — целимся прямо в
      неё (рама ловит луч) или берём ближайший проём к точке прицела */
  function planDoor(P, hit) {
    var viaEdge = null, o2 = hit && hit.object;
    while (o2) {
      if (o2.userData && o2.userData.bedge) { viaEdge = o2.userData.bedge; break; }
      o2 = o2.parent;
    }
    if (viaEdge) {
      var en = edgeRecs.get(viaEdge);
      if (en && en.rec.ty === 'dw') {
        var pp = viaEdge.split(',');
        return { valid: true, ty: 'dr', gx: +pp[0], gz: +pp[1], e: +pp[2], top: en.rec.top };
      }
      return { valid: false, why: en ? 'busy' : 'nodw' };
    }
    // свободный поиск: ближайший дверной проём к точке прицела
    var best = null, bestD = 1.35;
    edgeRecs.forEach(function (en2) {
      if (en2.rec.ty !== 'dw') return;
      var c = edgeCenter(en2.rec);
      var d = Math.hypot(P.x - c.x, P.z - c.z);
      if (d < bestD) { bestD = d; best = en2.rec; }
    });
    if (best) return { valid: true, ty: 'dr', gx: best.gx, gz: best.gz, e: best.e, top: best.top };
    return { valid: false, why: 'nodw' };
  }

  /** план для ПОТОЛКА: клетка должна иметь фундамент И хотя бы одну стену.
      ✅ v0.4.41 МАГНИТ ПОТОЛКА (было «сложно нормально поставить»):
      1) целишься в СТЕНУ — потолок встаёт в клетку, где ТЫ стоишь (внутреннюю),
         а не в «якорную» клетку края (раньше часто ставился в соседнюю);
      2) целишься в НЕБО/мимо — потолок ищется НАД ИГРОКОМ и на клетку ВПЕРЁД
         по взгляду (внутри комнаты луч всё равно ни во что не упирался);
      3) целишься в УЖЕ ПОСТАВЛЕННЫЙ потолок — достройка продолжается:
         берётся СОСЕДНЯЯ клетка в направлении от игрока к точке прицела;
      4) прежняя логика (точка прицела) осталась как резервный кандидат.
      Порядок проверки: первый кандидат, у которого есть фундамент +
      стена + нет потолка — и есть план */
  function planCeiling(P, hit) {
    // разбираем, во что попал луч (стена — bedge, палуба/потолок — bcell)
    var viaEdge = null, viaCell = null, o2 = hit && hit.object;
    while (o2) {
      if (!viaCell && o2.userData && o2.userData.bcell) viaCell = o2.userData.bcell;
      if (!viaEdge && o2.userData && o2.userData.bedge) viaEdge = o2.userData.bedge;
      o2 = o2.parent;
    }
    // клетка игрока и клетка «вперёд по взгляду»
    var pcx = null, pcz = null;
    if (_getPos) {
      pcx = Math.round(_getPos().x / CELL);
      pcz = Math.round(_getPos().z / CELL);
    }
    var fwdCell = null;
    if (pcx !== null && _camera) {
      var dir = new THREE.Vector3();
      _camera.getWorldDirection(dir);
      var fx = pcx + (Math.abs(dir.x) > 0.4 ? (dir.x > 0 ? 1 : -1) : 0);
      var fz = pcz + (Math.abs(dir.z) > 0.4 ? (dir.z > 0 ? 1 : -1) : 0);
      if (fx !== pcx || fz !== pcz) fwdCell = { gx: fx, gz: fz };
    }
    // кандидаты (gx,gz) в порядке приоритета
    var cands = [];
    function pushCand(gx, gz) {
      if (gx === null || gz === null || isNaN(gx) || isNaN(gz)) return;
      for (var i = 0; i < cands.length; i++) {
        if (cands[i].gx === gx && cands[i].gz === gz) return;
      }
      cands.push({ gx: gx, gz: gz });
    }
    if (viaEdge) {
      // стена: обе клетки края; ПЕРВОЙ — та, где стоит игрок
      var pp = viaEdge.split(',');
      var ax = parseInt(pp[0], 10), az = parseInt(pp[1], 10), ae = parseInt(pp[2], 10);
      var bx = ax, bz = az;                    // вторая клетка края
      if (ae === 0) bz = az - 1;
      else if (ae === 3) bx = ax - 1;
      var firstIn = (pcx !== null && pcx === bx && pcz === bz);
      if (firstIn) { pushCand(bx, bz); pushCand(ax, az); }
      else { pushCand(ax, az); pushCand(bx, bz); }
    }
    if (viaCell) {
      // попали в палубу/потолок: та клетка + сосед в направлении взгляда
      var cp = viaCell.split(',');
      var cx = parseInt(cp[0], 10), cz = parseInt(cp[1], 10);
      pushCand(cx, cz);
      var dxc = P.x - cx * CELL, dzc = P.z - cz * CELL;
      if (Math.abs(dxc) > Math.abs(dzc)) pushCand(cx + (dxc > 0 ? 1 : -1), cz);
      else pushCand(cx, cz + (dzc > 0 ? 1 : -1));
    }
    if (viaEdge && !viaCell) {
      // целимся в стену изНУТРИ — потолок над ИГРОКОМ главнее точки прицела
      pushCand(pcx, pcz);
      if (fwdCell) pushCand(fwdCell.gx, fwdCell.gz);
    }
    // точка прицела (прежнее поведение; P может быть null — вызов «по игроку»)
    if (P) pushCand(Math.round(P.x / CELL), Math.round(P.z / CELL));
    pushCand(pcx, pcz);
    if (fwdCell) pushCand(fwdCell.gx, fwdCell.gz);

    for (var i = 0; i < cands.length; i++) {
      var gx = cands[i].gx, gz = cands[i].gz;
      var cell = cellRecs.get(key(gx, gz));
      if (!cell || !cell.f) continue;          // нет фундамента
      if (cell.c) continue;                    // потолок уже стоит
      /* ✅ v0.4.45: в клетке ЛЕСТНИЦА — потолок нельзя (перекроет
         проход на 2 этаж; сервер считает так же — причина 'ld') */
      if (cell.ld) continue;
      // есть ли стена на любом из 4 краёв клетки (канонические ключи)
      var hasWall = edgeRecs.has(key(gx, gz) + ',0') ||
                    edgeRecs.has(key(gx, gz) + ',3') ||
                    edgeRecs.has(key(gx, gz + 1) + ',0') ||
                    edgeRecs.has(key(gx + 1, gz) + ',3');
      /* ✅ v0.4.44 ПОТОЛОК НА ПОТОЛОК: без стены — можно, если рядом есть
         потолок-опора и она ещё держит < 2 потолков без стен (сервер
         считает так же — 'ceilmax') */
      if (!hasWall) {
        var nbC = [[gx + 1, gz], [gx - 1, gz], [gx, gz + 1], [gx, gz - 1]];
        var sup = null;
        for (var si = 0; si < nbC.length; si++) {
          var nc = cellRecs.get(key(nbC[si][0], nbC[si][1]));
          if (nc && nc.c) { sup = nc.c.rec; break; }
        }
        if (!sup) continue;                    // ни стены, ни потолка рядом
        var hanging = 0;
        var snb = [[sup.gx + 1, sup.gz], [sup.gx - 1, sup.gz],
                   [sup.gx, sup.gz + 1], [sup.gx, sup.gz - 1]];
        for (var sj = 0; sj < snb.length; sj++) {
          var sc = cellRecs.get(key(snb[sj][0], snb[sj][1]));
          var scHasWall = edgeRecs.has(key(snb[sj][0], snb[sj][1]) + ',0') ||
                          edgeRecs.has(key(snb[sj][0], snb[sj][1]) + ',3') ||
                          edgeRecs.has(key(snb[sj][0], snb[sj][1] + 1) + ',0') ||
                          edgeRecs.has(key(snb[sj][0] + 1, snb[sj][1]) + ',3');
          if (sc && sc.c && !scHasWall) hanging++;
        }
        if (hanging >= 2) continue;            // опора уже держит два
      }
      return { valid: true, ty: 'c', gx: gx, gz: gz,
        top: Math.round((cell.f.rec.top + WALL_H) * 100) / 100 };
    }
    /* ============================================================
       ✅ v0.4.44 ПОТОЛОК 2 ЭТАЖА (второй проход): все клетки 1 этажа
       уже накрыты — потолок строится НАД ПОТОЛКОМ: клетка должна
       иметь потолок 1 этажа (пол 2 этажа), НЕ иметь потолка 2 этажа
       и стену 2 этажа (lv1) на любом краю. Ходьба по перекрытию 2
       этажа работает (floorAt держит c1)
       ============================================================ */
    for (var k = 0; k < cands.length; k++) {
      var gx2 = cands[k].gx, gz2 = cands[k].gz;
      var cell2 = cellRecs.get(key(gx2, gz2));
      if (!cell2 || !cell2.c || cell2.c1) continue;
      var hasWall1 = edgeRecs.has(key(gx2, gz2) + ',0,1') ||
                     edgeRecs.has(key(gx2, gz2) + ',3,1') ||
                     edgeRecs.has(key(gx2, gz2 + 1) + ',0,1') ||
                     edgeRecs.has(key(gx2 + 1, gz2) + ',3,1');
      if (!hasWall1) continue;
      return { valid: true, ty: 'c', lv: 1, gx: gx2, gz: gz2,
        top: Math.round((cell2.c.rec.top + CEIL_T + WALL_H) * 100) / 100 };
    }
    // ничего подходящего — прежняя причина (по первой клетке-якорю, если была)
    if (viaEdge) {
      var pp2 = viaEdge.split(',');
      var cell3 = cellRecs.get(key(parseInt(pp2[0], 10), parseInt(pp2[1], 10)));
      if (!cell3 || !cell3.f) return { valid: false, why: 'nofound' };
    }
    return { valid: false, why: 'nowall' };
  }

  function holdingPlan() {
    try {
      var inv = window.BrixInventory && BrixInventory.get();
      if (!inv) return false;
      /* ✅ v0.4.9 (по просьбе игрока): строим ТОЛЬКО когда план стоит
         В СЛОТЕ ХОТБАРА и этот слот выбран (план в руках, onSelect
         уже переключил руки на ватман). Клик по плану в рюкзаке больше
         НЕ берёт его в руки — сначала перетащи план в хотбар */
      var it = inv.getSelectedItem();
      return !!(it && it.tool === 'plan');
    } catch (e) { return false; }
  }

  function uiBlocked() {
    return !!((window.BrixInventory && BrixInventory.get() && BrixInventory.get().isOpen) ||
      (window.BrixLootMenu && BrixLootMenu.isOpen()) ||
      (window.BrixMiniMenu && BrixMiniMenu.isAnyOpen()));
  }

  /* ============================================================
     ✅ v0.4.22 СУНДУК: свободная установка — на землю, на палубу
     фундамента и ✅ v0.4.44 НА ПОТОЛОК (просьба игрока «сундук на
     потолок»): потолок — тоже горизонтальная поверхность, ставим на
     его верх (2 этаж). Высоту берём из записи клетки, поворот —
     лицом к игроку. В воде и рядом с другим сундуком — нельзя
     ============================================================ */
  /* ============================================================
     ✅ v0.9.4 ЗАПРЕТ СТРОИТЕЛЬСТВА НА ЛОКАЦИЯХ
     Город «МИРНЫЙ» и амбары — общие территории (просьба владельца:
     «на локациях МОЖНО ставить фундамент, сундуки и т.д.» — это баг,
     теперь нельзя). Зоны берём у тех же модулей, что и генератор
     мира (BrixCity.blocks / BrixBarn.blocks) — клиент и сервер
     считают их одинаково по сиду карты. На арене (PVP) своего
     строительства нет вообще (меню крафта/плана недоступно)
     ============================================================ */
  function inNoBuildZone(x, z) {
    if (window.BrixCity && BrixCity.blocks && BrixCity.blocks(x, z, 2)) return true;
    if (window.BrixBarn && BrixBarn.blocks && BrixBarn.blocks(x, z, 2)) return true;
    return false;
  }
  var lastZoneHint = 0;
  function zoneHint() {
    var now = performance.now();
    if (now - lastZoneHint < 2500) return;
    lastZoneHint = now;
    if (window.BrixHud) {
      BrixHud.toast(L('На локации строить нельзя — это общая территория',
        'No building on locations — shared territory'), 3);
    }
  }

  function planChest(P, hit) {
    var wn = (hit && hit.face && hit.object)
      ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
      : null;
    if (!wn || wn.y < 0.55) return null;              // только горизонтальное
    var x = P.x, z = P.z, y = P.y;
    var onDeck = !!(hit.object.userData && hit.object.userData.bcell);
    if (onDeck) {
      var fcell = cellRecs.get(hit.object.userData.bcell);
      if (fcell && fcell.f) {
        /* палуба, потолок 1 этажа или потолок 2 этажа — та поверхность,
           в которую упёрся луч: берём самую высокую опору НЕ ВЫШЕ точки + 0.4 */
        var cands = [];
        if (fcell.f) cands.push(fcell.f.rec.top);
        if (fcell.c) cands.push(fcell.c.rec.top + CEIL_T);
        if (fcell.c1) cands.push(fcell.c1.rec.top + CEIL_T);
        var bestY = null;
        for (var ci = 0; ci < cands.length; ci++) {
          if (cands[ci] <= P.y + 0.45 && (bestY === null || cands[ci] > bestY)) bestY = cands[ci];
        }
        if (bestY !== null) y = bestY;
        else onDeck = false;
      } else onDeck = false;
    }
    var valid = true;
    var planZone = false;
    /* ✅ v0.9.4: на локациях (город «МИРНЫЙ», амбары) сундуки/печки
       ставить нельзя — та же зона, что у фундаментов */
    if (inNoBuildZone(x, z)) { valid = false; planZone = true; zoneHint(); }
    if (y < WATER_LEVEL + 0.1) valid = false;         // не в воде
    chestRecs.forEach(function (en) {
      var dx = en.rec.x - x, dz = en.rec.z - z;
      if (dx * dx + dz * dz < 1.44) valid = false;    // рядом другой сундук
    });
    var rot = 0;
    if (_camera) rot = Math.atan2(_camera.position.x - x, _camera.position.z - z);
    var plan = { ty: 'ch', x: x, z: z, y: y, rot: rot, valid: valid };
    if (planZone) plan.why = 'zone';
    return plan;
  }

  /* ✅ v0.4.44 ПЕЧКА — та же свободная установка, что у сундука:
     земля / палуба / потолок (и 2 этажа). Клист с печками вместо сундуков */
  function planFurnace(P, hit) {
    var plan = planChest(P, hit);
    if (!plan) return null;
    furnaceRecs.forEach(function (en) {
      var dx = en.rec.x - plan.x, dz = en.rec.z - plan.z;
      if (dx * dx + dz * dz < 1.44) plan.valid = false;   // рядом другая печка
    });
    plan.ty = 'fu';
    return plan;
  }

  /* ✅ v0.9.8 ВЕРСТАК — та же свободная установка, что у сундука:
     земля / палуба фундамента / потолок (1 и 2 этаж). Верстак крупный —
     не ставим вплотную к другим верстакам (2 м) */
  function planWorkbench(P, hit) {
    var plan = planChest(P, hit);
    if (!plan) return null;
    benchRecs.forEach(function (en) {
      var dx = en.rec.x - plan.x, dz = en.rec.z - plan.z;
      if (dx * dx + dz * dz < 4.0) plan.valid = false;    // рядом другой верстак
    });
    plan.ty = 'wb';
    return plan;
  }

  function updateGhost() {
    if (!ghost.group) return;
    var active = holdingPlan() && !menu.open && !upg.open && !isUiBlocked() &&
      window.BrixGame && BrixGame.state.phase === 'playing';
    if (!active) {
      ghost.group.visible = false;
      ghost.shown = false;
      ghost.plan = null;
      return;
    }
    ray.setFromCamera(center2, _camera);
    ray.far = MAX_PLACE_DIST;
    // луч: рельеф + уже поставленные палубы/стены (целиться можно и в дом)
    var targets = _terrainMesh ? [_terrainMesh] : [];
    targets = targets.concat(rayTargets);
    var hits = ray.intersectObjects(targets, false);
    if (!hits.length) {
      /* ✅ v0.4.41 МАГНИТ ПОТОЛКА БЕЗ ЛУЧА: внутри комнаты смотрим ВВЕРХ —
         луч ни во что не упирается (потолка ещё нет), и раньше призрак
         просто исчезал — потолок было не поставить. Теперь для потолка
         план ищется ПО ИГРОКУ (клетка под ногами + клетка вперёд) */
      if (current === 'c') {
        var planSky = planCeiling(null, null);
        if (planSky && planSky.valid) {
          planSky.px = _getPos ? _getPos().x : planSky.gx * CELL;
          planSky.pz = _getPos ? _getPos().z : planSky.gz * CELL;
          ghost.plan = planSky;
          /* ✅ v0.9.6: потолок тоже стоит ресурсов — красный призрак без денег */
          ghost.valid = canAfford('c');
          ghost.group.position.set(planSky.gx * CELL, planSky.top || 0, planSky.gz * CELL);
          ghost.group.rotation.y = 0;
          setGhostColor(ghost.valid);
          ghost.group.visible = true;
          ghost.shown = true;
          return;
        }
      }
      ghost.group.visible = false;
      ghost.shown = false;
      ghost.plan = null;
      return;
    }
    var P = hits[0].point;
    var plan;
    if (current === 'f') plan = planFoundation(P);
    else if (current === 'c') plan = planCeiling(P, hits[0]);
    else if (current === 'dr') plan = planDoor(P, hits[0]);
    else if (current === 'ch') plan = planChest(P, hits[0]);   // ✅ v0.4.22
    else if (current === 'ld') plan = planLadder(P, hits[0]);   // ✅ v0.4.44
    else if (current === 'fu') plan = planFurnace(P, hits[0]);  // ✅ v0.4.44
    else if (current === 'wb') plan = planWorkbench(P, hits[0]); // ✅ v0.9.8
    else if (current === 'sb') plan = planSleepbag(P, hits[0]); // ✅ v0.10.0
    else plan = planOnEdge(P, hits[0], current);   // 'w' | 'wi' | 'dw'
    if (!plan) { ghost.group.visible = false; ghost.shown = false; return; }
    /* ✅ v0.4.12: точку прицела едет НА СЕРВЕР (px/pz) — сервер сам
       проверяет, что под лучом есть фундамент. Лечит «старые фундаменты»:
       любое расхождение координат клиент/сервер больше не ломает стройку */
    plan.px = P.x; plan.pz = P.z;
    ghost.plan = plan;
    /* ✅ v0.9.6: призрак КРАСНЫЙ, если на установку не хватает ресурсов
       (фундамент 25 дер., стена 15, потолок 10, лестница 20, сундук 25,
       печка 50 камня, дверь 15 дер.+5 фрагм., верстак 50 скрапа+100 дер.) */
    ghost.valid = !!plan.valid && canAfford(current);
    if (current === 'ch' || current === 'fu' || current === 'wb' ||
        current === 'sb') {
      // ✅ v0.4.22 сундук / ✅ v0.4.44 печка / ✅ v0.9.8 верстак /
      // ✅ v0.10.0 спальный мешок: свободные координаты + поворот.
      // (Точная ориентация по нормали — в buildSleepbagGroup; призрак
      // показывает позицию и yaw, ставится уже «по поверхности»)
      ghost.group.position.set(plan.x, plan.y, plan.z);
      ghost.group.rotation.y = plan.rot || 0;
    } else if (current === 'ld') {
      // ✅ v0.4.44 лестница: призрак по центру клетки, от палубы вверх
      ghost.group.position.set(plan.gx * CELL, plan.top || 0, plan.gz * CELL);
      ghost.group.rotation.y = 0;
    } else if (EDGE_TY[current]) {
      ghost.group.position.set(plan.gx * CELL + (plan.e === 1 ? CELL / 2 : plan.e === 3 ? -CELL / 2 : 0),
        plan.top || 0,
        plan.gz * CELL + (plan.e === 2 ? CELL / 2 : plan.e === 0 ? -CELL / 2 : 0));
      ghost.group.rotation.y = (plan.e === 1 || plan.e === 3) ? Math.PI / 2 : 0;
    } else {
      ghost.group.position.set(plan.gx * CELL, plan.top || 0, plan.gz * CELL);
      ghost.group.rotation.y = 0;
    }
    setGhostColor(ghost.valid);
    ghost.group.visible = true;
    ghost.shown = true;
  }

  /** ЛКМ с планом — установить выбранную деталь */
  function tryPlace() {
    if (window.BrixGame.state.phase !== 'playing' || menu.open || isUiBlocked()) return;
    if (placeCd > 0 || !ghost.shown || !ghost.plan || !ghost.plan.valid) return;
    var plan = ghost.plan;
    placeCd = PLACE_CD;
    var tid = 'T' + Math.random().toString(36).slice(2, 9);
    /* ============================================================
       ✅ v0.4.22 СУНДУК — свободная постройка: свои координаты и свой
       канал сервера (chplace). Вкладки/соло — bnew + localStorage
       ============================================================ */
    if (plan.ty === 'ch') {
      /* ✅ v0.9.6: сундук стоит 25 дерева — нет ресурсов: не ставим */
      if (!payCost(INSTALL_COST.ch)) return;
      var chRec = { id: 'L' + (++localSeq), ty: 'ch', x: plan.x, z: plan.z,
        y: plan.y, rot: plan.rot, by: myName, at: Date.now(),
        _ep: serverEp, cont: {} };
      applyRecord(chRec);                    // у себя — СРАЗУ (оптимистично)
      pendingPlace[tid] = { rec: chRec, old: null, plan: plan,
        cost: INSTALL_COST.ch };
      if (window.BrixNet && BrixNet.mode === 'server') {
        /* ✅ v0.9.4: СТРАХОВОЧНЫЙ ТОСТ «сервер старый…» УБРАН (просьба
           игрока) — при установке сундука больше НИКАКИХ предупреждений.
           chplace уходит всегда: старый server.js просто молча пропустит
           неизвестный тип, сундук останется локальным, как и работал */
        BrixNet.sendChestPlace(plan.x, plan.z, plan.y, plan.rot, tid);
        saveLocalTry();
      } else {
        if (window.BrixNet) {
          BrixNet.send({ t: 'bnew', pid: (BrixNet.id || 'tab') + ':p', b: chRec });
        }
        saveLocal();
      }
      return;
    }
    /* ============================================================
       ✅ v0.4.44 ПЕЧКА — свободная постройка как сундук: свой канал
       сервера (fuplace), состояние cont/on живёт у сервера ('fust')
       ============================================================ */
    if (plan.ty === 'fu') {
      /* ✅ v0.9.6: печка стоит 50 камня — нет ресурсов: не ставим */
      if (!payCost(INSTALL_COST.fu)) return;
      var fuRec = { id: 'L' + (++localSeq), ty: 'fu', x: plan.x, z: plan.z,
        y: plan.y, rot: plan.rot, by: myName, at: Date.now(),
        _ep: serverEp, cont: {}, on: 0 };
      applyRecord(fuRec);                    // у себя — СРАЗУ (оптимистично)
      pendingPlace[tid] = { rec: fuRec, old: null, plan: plan,
        cost: INSTALL_COST.fu };
      if (window.BrixNet && BrixNet.mode === 'server') {
        BrixNet.sendFuPlace(plan.x, plan.z, plan.y, plan.rot, tid);
        chestPlaceFallbackTimer(tid);
        saveLocalTry();
      } else {
        if (window.BrixNet) {
          BrixNet.send({ t: 'bnew', pid: (BrixNet.id || 'tab') + ':p', b: fuRec });
        }
        saveLocal();
      }
      return;
    }
    /* ============================================================
       ✅ v0.9.8 ВЕРСТАК — свободная постройка как сундук/печка: свой
       канал сервера (wbplace), изучения живут на сервере по BRIX-ID
       ============================================================ */
    if (plan.ty === 'wb') {
      /* ✅ v0.9.6: верстак стоит 50 скрапа + 100 дерева */
      if (!payCost(INSTALL_COST.wb)) return;
      var wbRec = { id: 'L' + (++localSeq), ty: 'wb', x: plan.x, z: plan.z,
        y: plan.y, rot: plan.rot, by: myName, at: Date.now(),
        _ep: serverEp };
      applyWorkbench(wbRec);                 // у себя — СРАЗУ (оптимистично)
      pendingPlace[tid] = { rec: wbRec, old: null, plan: plan,
        cost: INSTALL_COST.wb };
      if (window.BrixNet && BrixNet.mode === 'server') {
        if (BrixNet.sendWbPlace) {
          BrixNet.sendWbPlace(plan.x, plan.z, plan.y, plan.rot, tid);
          chestPlaceFallbackTimer(tid);
          saveLocalTry();
        } else {
          removeRecord(wbRec);
          if (window.BrixHud) BrixHud.toast(L(
            'Верстак пока НЕ поставлен: старый server.js — замени server.js из архива и перезапусти сервер',
            'Workbench needs the updated server.js'), 9);
        }
      } else {
        if (window.BrixNet) {
          BrixNet.send({ t: 'bnew', pid: (BrixNet.id || 'tab') + ':p', b: wbRec });
        }
        saveLocal();
      }
      return;
    }
    /* ============================================================
       ✅ v0.10.0 СПАЛЬНЫЙ МЕШОК — свободная постройка как сундук/
       верстак: свой канал сервера (sbplace), нормаль + режим потолка
       уезжают в rec.n/rec.m. Сломан — bagList пустеет, карта смерти
       обновляется мгновенно
       ============================================================ */
    if (plan.ty === 'sb') {
      /* мешок стоит 30 ткани — нет ткани: не ставим */
      if (!payCost(INSTALL_COST.sb)) return;
      var sbRec = { id: 'L' + (++localSeq), ty: 'sb', x: plan.x, z: plan.z,
        y: plan.y, rot: plan.rot, n: plan.n || [0, 1, 0], m: plan.m || 0,
        by: myName, at: Date.now(), _ep: serverEp };
      applySleepbag(sbRec);                  // у себя — СРАЗУ (оптимистично)
      pendingPlace[tid] = { rec: sbRec, old: null, plan: plan,
        cost: INSTALL_COST.sb };
      if (window.BrixNet && BrixNet.mode === 'server') {
        if (BrixNet.sendSbPlace) {
          BrixNet.sendSbPlace(plan.x, plan.z, plan.y, plan.rot,
            plan.n, plan.m, tid);
          chestPlaceFallbackTimer(tid);
          saveLocalTry();
        } else {
          removeRecord(sbRec);
          refundCost(INSTALL_COST.sb);
          if (window.BrixHud) BrixHud.toast(L(
            'Мешок пока НЕ поставлен: старый server.js — замени server.js из архива и перезапусти сервер',
            'Sleeping bag needs the updated server.js'), 9);
        }
      } else {
        if (window.BrixNet) {
          BrixNet.send({ t: 'bnew', pid: (BrixNet.id || 'tab') + ':p', b: sbRec });
        }
        saveLocal();
      }
      return;
    }
    /* ============================================================
       ✅ v0.9.6 СТОИМОСТЬ УСТАНОВКИ: сеточная деталь (солома) или дверь
       списывают ресурсы ПЕРЕД постановкой. Нет ресурсов — ЛКМ молчит,
       тост «Не хватает ресурсов» (и призрак уже горит красным — canAfford
       в updateGhost). Сервер откажет (bdeny) — вернём (refundCost)
       ============================================================ */
    var pay = installCost(plan.ty);
    if (!payCost(pay)) return;
    var rec = { id: 'L' + (++localSeq), ty: plan.ty,
      /* ✅ v0.9.5: сеточные детали сразу СОЛОМА (tier 0, хп 100) — вид и
         ХП-бар верные СРАЗУ, до эха сервера (было «дерево 100/350») */
      tier: UPG_PIECES[plan.ty] ? 0 : undefined,
      hp: UPG_PIECES[plan.ty] ? TIER_HP[0] : undefined,
      gx: plan.gx, gz: plan.gz,
      top: plan.top, by: myName, at: Date.now(), _ep: serverEp };   // ✅ v0.4.13
    if (plan.e !== undefined) rec.e = plan.e;
    if (plan.lv === 1) rec.lv = 1;   /* ✅ v0.4.44: стена/потолок 2 этажа */
    applyRecord(rec);                        // у себя — СРАЗУ (оптимистично)
    // ✅ v0.4.10: запоминаем, ЧТО заменили (стена→окно/проём, проём→дверь)
    // — при отказе сервера вернём на место
    // ✅ v0.4.12: храним ПЛАН — при nofound сервер доберёт фундамент
    // из бэкапа и мы ОДИН раз повторим установку автоматически
    pendingPlace[tid] = { rec: rec, old: rec._replacedOld || null, plan: plan,
      cost: pay };
    if (window.BrixNet && BrixNet.mode === 'server') {
      BrixNet.sendBplace(plan.ty, plan.gx, plan.gz, plan.e, plan.top, tid,
        plan.px, plan.pz, plan.lv);
      placeFallbackTimer(tid);
      saveLocalTry();
    } else {
      // вкладки: рассылаем другим; соло — только localStorage
      if (window.BrixNet) {
        BrixNet.send({ t: 'bnew', pid: (BrixNet.id || 'tab') + ':p', b: rec });
      }
      saveLocal();
    }
  }

  function saveLocalTry() {
    // в серверном режиме localStorage — страховка на случай «только у меня
    // работает»: снимок сервера всё равно главнее и придёт в welcome
    saveLocal();
  }

  /* ============================================================
     ✅ v0.4.10 ДВЕРЬ И КОДОВЫЙ ЗАМОК: состояние, анимация,
     права (владелец/разгадавшие), клавиатура кода — как в Rust.
     Код ХРАНИТСЯ ТОЛЬКО НА СЕРВЕРЕ (rec.code не покидает server.js);
     клиент знает только «есть код» (rec.hc) и «я его разгадал» (myUnl)
     ============================================================ */
  var myUnl = {};            // замки, код которых я уже ввёл верно
  var lastTog = null;        /* ✅ fix 0.4.11: последняя оптимистичная дверь
                    {id, to} — для ОТКАТА, если сервер не пустил */

  function myNick() {
    /* ✅ fix 0.4.11: сервер режет ник до 16 символов (p.name) — сравниваем
       владельца в ТОЙ ЖЕ форме, иначе «n:ДлинныйНик» ≠ «n:ОбрезанныйНик» */
    try { return String((window.BrixNet && BrixNet.NAME) || myName).slice(0, 16); }
    catch (e) { return String(myName).slice(0, 16); }
  }
  /** ключ владельца: BRIX-ID профиля, для гостей — 'n:'+ник.
      Он же живёт на сервере в rec.own — переживёт перезаход.
      ✅ fix 0.4.11: BRIX-ID создаётся СРАЗУ (раньше — только при первом
      открытии профиля: дверь, поставленная до этого, навсегда теряла
      владельца — F по своей двери требовал код) */
  function ownerKey() {
    try {
      var aid = (window.BrixState && BrixState.ensureProfileId && BrixState.ensureProfileId()) ||
                (window.BrixState && BrixState.data.profileId) || '';
      return aid ? String(aid) : ('n:' + myNick());
    } catch (e) { return 'n:' + myNick(); }
  }
  /* ✅ fix 0.4.11: владелец узнаётся в ОБОИХ формах, которые сервер мог
     записать: новый BRIX-ID и старый «n:ник» (двери из прошлых сессий).
     Раньше совпадала только одна — свои двери «не открывались» */
  function isOwner(rec) {
    if (!rec || !rec.own) return false;
    try {
      var aid = (window.BrixState && BrixState.data.profileId) || '';
      if (aid && rec.own === String(aid)) return true;
    } catch (e) {}
    return rec.own === ('n:' + myNick());
  }
  function applyUnl(list) { (list || []).forEach(function (id) { myUnl[id] = true; }); }
  /** можно ли открыть дверь БЕЗ ввода кода */
  function doorAuth(rec) {
    /* ✅ v0.4.15: админ (ID владельца, подтверждён сервером) открывает
       ЛЮБЫЕ замки — F по чужой закрытой двери просто открывает её */
    if (window.BrixAdmin && BrixAdmin.masterkey) return true;
    if (!rec.hc) return true;           // кода нет — зелёная лампа
    if (isOwner(rec)) return true;      // владелец всегда может
    return !!myUnl[rec.id];             // уже разгадал этот замок
  }

  function findEntry(id) { return doorEntries.get(id) || null; }
  function findRec(id) {
    var found = null;
    cellRecs.forEach(function (cell) {
      if (!found && cell.f && cell.f.rec.id === id) found = cell.f.rec;
      if (!found && cell.c && cell.c.rec.id === id) found = cell.c.rec;
      /* ✅ v0.4.44: потолок 2 этажа и лестница тоже ищутся по id */
      if (!found && cell.c1 && cell.c1.rec.id === id) found = cell.c1.rec;
      if (!found && cell.ld && cell.ld.rec.id === id) found = cell.ld.rec;
    });
    if (found) return found;
    var e2 = null;
    edgeRecs.forEach(function (en) { if (!e2 && en.rec.id === id) e2 = en.rec; });
    return e2;
  }

  /** лампочка замка: зелёная (кода нет) / красная (код есть).
      ✅ v0.9.4: замок С ДВУХ СТОРОН — красим ОБЕ лампы */
  function updateLight(en) {
    if (en && _mat) {
      if (en.dot) en.dot.material = en.rec.hc ? _mat.lampOff : _mat.lampOn;
      if (en.dot2) en.dot2.material = en.rec.hc ? _mat.lampOff : _mat.lampOn;
    }
  }
  /** привести меш двери к rec (без анимации — для снимков/рестарта) */
  function applyDoorState(en) {
    if (en.leafPivot) {
      en.leafPivot.rotation.y = en.rec.open ? DOOR_OPEN_ANGLE : 0;
      en.anim = null;
    }
    updateLight(en);
    rebuildAux();
  }

  /** локально открыть/закрыть: анимация + звук + коллизия полотна */
  function setDoorLocal(en, open, silent) {
    var rec = en.rec;
    if ((rec.open ? 1 : 0) === (open ? 1 : 0)) return;
    rec.open = open ? 1 : 0;
    if (en.leafPivot) {
      en.anim = { from: en.leafPivot.rotation.y, to: rec.open ? DOOR_OPEN_ANGLE : 0, t: 0 };
    }
    if (!silent && window.BrixSfx) {
      /* ✅ v0.9.2: свой звук на открытие и на закрытие (файлы владельца);
         раньше был один doorMove (стук топором) на оба направления */
      BrixSfx.play(rec.open ? 'doorOpen' : 'doorClose',
        { volume: 0.5, jitter: 0.03 });
    }
    rebuildAux();   // бокс полотна active = !open
  }

  /** F по двери: открыть/закрыть (свой/разгадавший/без кода).
      В серверном режиме решает сервер; во вкладках — сами */
  function toggleDoor(en) {
    var rec = en.rec;
    var next = rec.open ? 0 : 1;
    setDoorLocal(en, next);
    lastTog = { id: rec.id, to: next };   /* ✅ fix 0.4.11: для отката */
    if (window.BrixNet && BrixNet.mode === 'server') {
      BrixNet.send({ t: 'btog', id: rec.id });
    } else if (window.BrixNet && BrixNet.mode === 'tabs') {
      BrixNet.send({ t: 'bdoor', id: rec.id, open: next });
      saveLocal();
    }
  }

  /* ---------- наведение на дверь/замок + подсказка ---------- */
  /* ✅ v0.4.32 fix: подсказку двери и ХП-бар нужно крепить в #gameHud
     (слой HUD ВНУТРИ #gameLayer, z-index 60), а не в <body>. Всё, что
     висит на <body> с z-index ниже 60, рисуется ПОД игровым экраном и
     НИКОГДА не видно — из-за этого ХП-бар построек и подсказка «F —
     ОТКРЫТЬ ДВЕРЬ» были невидимы. #gameHud может исчезнуть при выходе
     из игры раньше teardown — поэтому каждый раз берём живой узел */
  var _intRay = null;
  var aim = { hit: false, en: null, onLock: false, t: 0 };
  var doorHintEl = null;
  function uiHost() {
    return document.getElementById('gameHud') || document.body;
  }
  function ensureDoorHint() {
    if (doorHintEl && doorHintEl.parentElement === uiHost()) return doorHintEl;
    if (doorHintEl && doorHintEl.parentElement) doorHintEl.parentElement.removeChild(doorHintEl);
    doorHintEl = document.createElement('div');
    doorHintEl.id = 'brixDoorHint';
    /* ✅ v0.4.32: top 64% — раньше 56%, но теперь там ХП-бар прицела
       (50%+38px..+84px) — текст «F — ОТКРЫТЬ ДВЕРЬ» лип на бар */
    doorHintEl.style.cssText = 'position:fixed;left:50%;top:64%;transform:translateX(-50%);' +
      'z-index:8;color:#ffe9b8;font:13px/1.4 Consolas,monospace;letter-spacing:.06em;' +
      'text-shadow:0 1px 4px rgba(0,0,0,.95);pointer-events:none;display:none;';
    uiHost().appendChild(doorHintEl);
    return doorHintEl;
  }
  function doorHintText(en, onLock) {
    var rec = en.rec;
    if (onLock && isOwner(rec)) {
      return rec.hc ? L('F — СМЕНИТЬ КОД ЗАМКА', 'F — CHANGE LOCK CODE')
                    : L('F — ЗАДАТЬ КОД ЗАМКА', 'F — SET LOCK CODE');
    }
    if (rec.open) return L('F — ЗАКРЫТЬ ДВЕРЬ', 'F — CLOSE DOOR');
    if (doorAuth(rec)) return L('F — ОТКРЫТЬ ДВЕРЬ', 'F — OPEN DOOR');
    if (rec.hc) return L('F — ВВЕСТИ КОД', 'F — ENTER CODE');
    return '';
  }
  function aimCheck(force) {
    if (!force && aim.t > 0) return;
    aim.t = 0.12;
    aim.hit = false; aim.en = null; aim.onLock = false;
    if (!_intRay || !_camera) return;
    if (pad.open || vault || menu.open || uiBlocked() ||
        !window.BrixGame || BrixGame.state.phase !== 'playing') return;
    var targets = [];
    doorEntries.forEach(function (en) {
      if (en.leaf) targets.push(en.leaf);
      /* ✅ v0.9.4: замок с ДВУХ сторон — хитбоксы и лампы обеих сторон */
      if (en.lock) targets.push(en.lock);
      if (en.lockHit) targets.push(en.lockHit);   // ✅ fix 0.4.12: большой хитбокс
      if (en.dot) targets.push(en.dot);
      if (en.lock2) targets.push(en.lock2);
      if (en.lockHit2) targets.push(en.lockHit2);
      if (en.dot2) targets.push(en.dot2);
    });
    if (!targets.length) return;
    _intRay.setFromCamera(center2, _camera);
    _intRay.far = 3.4;
    var hits = _intRay.intersectObjects(targets, false);
    if (!hits.length) return;
    var m = hits[0].object;
    var en = m.userData && m.userData.bid ? doorEntries.get(m.userData.bid) : null;
    if (!en) return;
    aim.hit = true; aim.en = en;
    aim.onLock = !!(m.userData.bdot || m.userData.block);
  }
  function updateDoorHint() {
    aimCheck(false);
    var el = ensureDoorHint();
    var txt = aim.hit ? doorHintText(aim.en, aim.onLock) : '';
    if (!txt) { el.style.display = 'none'; return; }
    if (el.textContent !== txt) el.textContent = txt;
    el.style.display = 'block';
  }

  /** F — дверь/замок. Вызывается gameworld ПЕРЕД tryPickup;
      true = «я обработал F» (подбор лута не запускается) */
  function interact() {
    if (!inited) return false;
    /* ✅ fix 0.4.12: клавиатура открыта — F закрывает её ЗДЕСЬ (раньше
       полагались на padKeyDown, но gameworld теперь гасит событие через
       stopImmediatePropagation — закрытие переехало сюда) */
    if (pad.open) { closePad(); return true; }
    if (vault || menu.open || uiBlocked()) return false;
    if (!window.BrixGame || BrixGame.state.phase !== 'playing') return false;
    aimCheck(true);
    if (!aim.hit || !aim.en) return false;
    var rec = aim.en.rec;
    if (aim.onLock && isOwner(rec)) { openPad('set', rec.id); return true; }
    if (doorAuth(rec)) { toggleDoor(aim.en); return true; }
    if (rec.open) { toggleDoor(aim.en); return true; }   // открытую чужую можно закрыть
    openPad('enter', rec.id);                            // чужой закрытый — код
    return true;
  }

  /* ============================================================
     ✅ v0.4.22 СУНДУК: наведение (F), содержимое, крышка.
     chestAim() возвращает id сундука, если прицел в 3 м смотрит на
     него — gameworld открывает меню и включает анимацию крышки
     ============================================================ */
  function chestAim() {
    if (!inited || !_intRay || !_camera || !center2) return null;
    if (pad.open || vault || menu.open || uiBlocked()) return null;
    if (!window.BrixGame || BrixGame.state.phase !== 'playing') return null;
    if (!chestRecs.size) return null;
    _intRay.setFromCamera(center2, _camera);
    _intRay.far = 3.0;
    /* ✅ v0.4.41 ФИКС «СУНДУК ОТКРЫВАЕТСЯ СКВОЗЬ СТЕНУ»: раньше луч шёл
       ТОЛЬКО по сундукам — стена/дверь между игроком и сундуком луч не
       перехватывали, и сундук за стеной открывался на 3 м. Теперь в луче
       участвуют ВСЕ постройки + рельеф: сундук откроется, только если он
       ПЕРВОЕ, во что упёрся взгляд (стена ближе — сундук не открыть) */
    var targets = [];
    chestRecs.forEach(function (en) { if (en.group) targets.push(en.group); });
    var solids = rayTargets.slice();
    if (_terrainMesh) solids.push(_terrainMesh);
    targets = targets.concat(solids);
    var hits = _intRay.intersectObjects(targets, true);
    if (!hits.length) return null;
    var o = hits[0].object;
    while (o && !(o.userData && o.userData.bid && chestRecs.has(o.userData.bid))) {
      o = o.parent;
    }
    return o ? o.userData.bid : null;
  }
  /** содержимое сундука ({itemId: count}) или null — если это не сундук */
  function chestCont(id) {
    var en = chestRecs.get(id);
    return en ? (en.rec.cont || {}) : null;
  }
  /** сервер/сеть прислал свежее содержимое — обновляем живую запись */
  function setChestCont(id, cont) {
    var en = chestRecs.get(id);
    if (!en) return;
    en.rec.cont = cont || {};
    saveLocal();
  }
  /** анимация крышки: 1 — открыть, 0 — закрыть (плавно, в tick) */
  function chestLid(id, open) {
    var en = chestRecs.get(id);
    if (!en) return;
    en.target = open ? 1 : 0;
  }

  /* ---------- КЛАВИАТУРА КОДОВОГО ЗАМКА (как на референсе) ---------- */
  var pad = { open: false, mode: null, id: null, code: '', el: null, openedAt: 0 };
  function ensurePad() {
    if (pad.el) return;
    var el = document.createElement('div');
    el.id = 'brixPad';
    el.style.cssText = 'position:fixed;inset:0;z-index:72;display:none;' +
      'background:rgba(8,8,6,0.55);align-items:center;justify-content:center;';
    var btk = 'background:#2b2a26;border:1px solid #56524a;color:#efe9db;' +
      'font:20px/1 Consolas,monospace;width:56px;height:46px;margin:3px;' +
      'border-radius:5px;cursor:pointer;box-shadow:0 2px 0 #191713;';
    var html =
      '<div style="background:#171512;border:2px solid #5c564b;border-radius:10px;' +
      'width:246px;padding:14px 16px 16px;box-shadow:0 18px 60px rgba(0,0,0,.7);">' +
      '<div id="brixPadTitle" class="font-h" style="text-align:center;color:#e8dfc8;' +
      'font-size:11px;letter-spacing:.14em;margin-bottom:8px;"></div>' +
      '<div id="brixPadDisp" style="background:#0c0b09;border:1px solid #46413a;' +
      'border-radius:6px;color:#ffd23e;font:26px/1.4 Consolas,monospace;letter-spacing:.35em;' +
      'text-align:center;height:40px;margin-bottom:4px;"></div>' +
      '<div id="brixPadMsg" style="text-align:center;color:#9a948a;font:11px/1.6 ' +
      'Consolas,monospace;min-height:16px;margin-bottom:6px;"></div>' +
      '<div style="display:flex;justify-content:center;flex-wrap:wrap;">';
    var keys = ['7','8','9','4','5','6','1','2','3','0','C'];
    for (var i = 0; i < keys.length; i++) {
      html += '<button data-k="' + keys[i] + '" style="' + btk + '">' + keys[i] + '</button>';
    }
    html += '</div>' +
      '<div style="text-align:center;color:#6f6a60;font:10px Consolas,monospace;margin-top:8px;">' +
      L('цифры на клавиатуре · F/Esc — закрыть', 'keyboard digits · F/Esc — close') + '</div></div>';
    el.innerHTML = html;
    document.body.appendChild(el);
    el.addEventListener('mousedown', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('button[data-k]') : null;
      if (b) { ev.preventDefault(); padKey(b.getAttribute('data-k')); }
    });
    pad.el = el;
    pad.disp = el.querySelector('#brixPadDisp');
    pad.msg = el.querySelector('#brixPadMsg');
    pad.title = el.querySelector('#brixPadTitle');
  }
  function openPad(mode, id) {
    ensurePad();
    pad.open = true; pad.mode = mode; pad.id = id; pad.code = '';
    /* ✅ fix 0.4.12 «ПРОСТО ИГРАЕТ ЗВУК»: запоминаем время открытия —
       ТО ЖЕ САМОЕ нажатие F, что открыло клавиатуру, докатывается до
       слушателя padKeyDown (оба на document) и МГНОВЕННО закрывало
       панель: игрок видел только звук клика. Теперь F/Esc в первые
       250 мс после открытия игнорируются (см. padKeyDown) */
    pad.openedAt = performance.now();
    /* ✅ fix 0.4.11 «ОТКРЫВАЕТСЯ ПАУЗА»: раньше здесь был exitPointerLock —
       игра считала мышь «потерянной» и показывала СТАРОЕ мини-меню ПАУЗА
       («Кликните по экрану…») ПОВЕРХ клавиатуры замка. Теперь pointer lock
       НЕ трогаем: мышь и так отключена (controls.enabled=false при
       открытом pad), код вводится ЦИФРАМИ с клавиатуры, F/Esc — закрыть.
       Если игрок был в паузе — гасим её сами (onPad) */
    if (_onPad) _onPad(true);
    pad.el.style.display = 'flex';
    if (pad.title) {
      pad.title.textContent = mode === 'set'
        ? L('КОДОВЫЙ ЗАМОК · НОВЫЙ КОД', 'CODE LOCK · SET CODE')
        : L('КОДОВЫЙ ЗАМОК · ВВЕДИТЕ КОД', 'CODE LOCK · ENTER CODE');
    }
    padMsg('', '#9a948a');
    refreshPad();
    if (window.menuAudio) menuAudio.click();
  }
  function closePad() {
    if (!pad.open) return;
    pad.open = false;
    if (pad.el) pad.el.style.display = 'none';
    pad.code = '';
    /* ✅ fix 0.4.11: после закрытия возвращаем мышь в игру сами — игроку
       не нужно кликать по экрану паузы */
    if (_onPad) _onPad(false);
    if (window.menuAudio) menuAudio.click();
  }
  function padMsg(txt, color) {
    if (pad.msg) { pad.msg.textContent = txt || ''; pad.msg.style.color = color || '#9a948a'; }
  }
  function refreshPad() {
    if (pad.disp) pad.disp.textContent = pad.code || '····';
  }
  function padKey(k) {
    if (!pad.open) return;
    if (k === 'C') { pad.code = ''; padMsg('', '#9a948a'); refreshPad(); return; }
    if (pad.code.length >= 4) return;
    if (!/^[0-9]$/.test(k)) return;
    pad.code += k;
    refreshPad();
    if (pad.code.length === 4) setTimeout(padSubmit, 160);
  }
  function padSubmit() {
    if (!pad.open || pad.code.length !== 4) return;
    var rec = findRec(pad.id);
    if (pad.mode === 'set') {
      // ВЛАДЕЛЕЦ задаёт/меняет код: сервер сбрасывает «разгаданность» у всех
      if (window.BrixNet && BrixNet.mode === 'server') {
        BrixNet.send({ t: 'bcode', id: pad.id, code: pad.code });
      } else {
        if (rec) { rec.code = pad.code; rec.hc = 1; rec.unl = {}; updateLight(findEntry(rec.id)); }
        // «разгаданность» старого кода больше не действует (у других
        // вкладок то же самое сделает приходящий block → onBlock)
        delete myUnl[pad.id];
        if (window.BrixNet && BrixNet.mode === 'tabs') {
          BrixNet.send({ t: 'block', id: pad.id, hc: 1 });
        }
        saveLocal();
      }
      padMsg(L('Код сохранён — лампа горит красным', 'Code saved — lamp is red'), '#8fd07a');
      setTimeout(closePad, 500);
    } else {
      // ЧУЖОЙ вводит код
      if (window.BrixNet && BrixNet.mode === 'server') {
        BrixNet.send({ t: 'btry', id: pad.id, code: pad.code });
        padMsg(L('Проверяем…', 'Checking…'), '#cfc8bb');
      } else if (rec && String(rec.code || '') === pad.code) {
        myUnl[pad.id] = true;
        var en = findEntry(pad.id);
        if (en) setDoorLocal(en, 1);
        padMsg(L('Верно! Дверь открыта', 'Correct! Door opened'), '#8fd07a');
        setTimeout(closePad, 400);
      } else {
        padMsg(L('Неверный код', 'Wrong code'), '#e0685c');
        pad.code = '';
        refreshPad();
      }
    }
  }
  function padKeyDown(e) {
    if (!pad.open) return;
    /* ✅ fix 0.4.12: то же нажатие F, что ОТКРЫЛО панель, не должно её
       закрывать (см. openPad). Повторное нажатие (после 250 мс) работает */
    if ((e.code === 'Escape' || e.code === 'KeyF') &&
        performance.now() - pad.openedAt < 250) return;
    if (e.code === 'Escape' || e.code === 'KeyF') { closePad(); e.preventDefault(); return; }
    if (e.code === 'Backspace') { pad.code = pad.code.slice(0, -1); refreshPad(); e.preventDefault(); return; }
    var m = /^Digit([0-9])$/.exec(e.code) || /^Numpad([0-9])$/.exec(e.code);
    if (m) { padKey(m[1]); e.preventDefault(); }
  }

  /* ============================================================
     ✅ v0.4.10 ПЕРЕЛАЗ ЧЕРЕЗ ОКНО: прыжок в упор к окну —
     скриптовая анимация переносит игрока сквозь проём
     ============================================================ */
  var vault = null;
  var vaultCd = 0;
  function lerp(a, b, k) { return a + (b - a) * k; }
  /** плоскость окна: ось нормали, координата плоскости, центр по стене */
  function windowPlane(rec) {
    var half = CELL / 2;
    if (rec.e === 0) return { axis: 'z', plane: rec.gz * CELL - half, along0: rec.gx * CELL, top: rec.top };
    if (rec.e === 2) return { axis: 'z', plane: rec.gz * CELL + half, along0: rec.gx * CELL, top: rec.top };
    if (rec.e === 1) return { axis: 'x', plane: rec.gx * CELL + half, along0: rec.gz * CELL, top: rec.top };
    return { axis: 'x', plane: rec.gx * CELL - half, along0: rec.gz * CELL, top: rec.top };
  }
  function vaultTick(dt) {
    if (!_controls) return;
    if (vault) {
      // ИГРАЕТ АНИМАЦИЯ: управление заморожено, путь ведёт через проём
      vault.t += dt;
      var t = Math.min(1, vault.t / vault.dur);
      var perp;
      if (t < 0.42) perp = lerp(vault.s * 0.62, vault.s * 0.10, t / 0.42);
      else if (t < 0.58) perp = lerp(vault.s * 0.10, -vault.s * 0.12, (t - 0.42) / 0.16);
      else perp = lerp(-vault.s * 0.12, -vault.s * 0.80, (t - 0.58) / 0.42);
      var along = t < 0.5 ? lerp(vault.along0, 0, t / 0.5) : 0;
      var feet;
      if (t < 0.45) feet = lerp(vault.feet0, 1.12, t / 0.45);        // подъем к проёму
      else if (t < 0.62) feet = lerp(1.12, 1.00, (t - 0.45) / 0.17); // над подоконником
      else feet = lerp(1.00, vault.endFeet, (t - 0.62) / 0.38);      // спуск по ту сторону
      var wx = vault.axis === 'z' ? vault.along0 + along : vault.plane + perp;
      var wz = vault.axis === 'z' ? vault.plane + perp : vault.along0 + along;
      _controls.position.set(wx, vault.top + feet + EYE, wz);
      _controls._grounded = false;
      _controls._vy = 0;
      // камера: взгляд вверх при подъеме, вниз при спуске
      _controls.pitch = vault.pitch0 +
        (t < 0.5 ? 0.34 * Math.sin(t / 0.5 * Math.PI)
                 : -0.22 * Math.sin((t - 0.5) / 0.5 * Math.PI));
      if (t >= 1) {
        _controls.position.set(vault.endX, vault.top + vault.endFeet + EYE, vault.endZ);
        _controls._grounded = true;
        _controls._vy = 0;
        _controls.pitch = vault.pitch0;
        vaultCd = 1.2;
        vault = null;
      }
      return;
    }
    if (vaultCd > 0) { vaultCd -= dt; return; }
    if (!window.BrixGame || BrixGame.state.phase !== 'playing' || uiBlocked() || pad.open) return;
    var st = _controls.getMoveState ? _controls.getMoveState() : null;
    if (!st || !st.moving || st.onGround) return;   // надо ПРЫЖОК + движение
    var pos = _controls.position;
    var feetG = pos.y - EYE;
    var done = false;
    edgeRecs.forEach(function (en) {
      if (done || en.rec.ty !== 'wi') return;
      var pl = windowPlane(en.rec);
      var perp2 = pl.axis === 'z' ? pos.z - pl.plane : pos.x - pl.plane;
      var along2 = pl.axis === 'z' ? pos.x - pl.along0 : pos.z - pl.along0;
      var rf = feetG - pl.top;                     // ноги над низом стены
      if (rf < 0.30 || rf > 1.5) return;           // высота прыжка у окна
      if (Math.abs(perp2) > 0.62 || Math.abs(along2) > 1.05) return;  // в упор
      var s = perp2 >= 0 ? 1 : -1;
      var endPerp = -s * 0.80;                     // приземлиться по ту сторону
      var ex = pl.axis === 'z' ? pl.along0 : pl.plane + endPerp;
      var ez = pl.axis === 'z' ? pl.plane + endPerp : pl.along0;
      var fl = floorAt(ex, ez, pl.top + 0.6);
      /* ✅ fix 0.4.11 «КИДАЕТ В НЕБО»: раньше endFeet был АБСОЛЮТНОЙ мировой
         высотой (pl.top — уровень палубы), а ниже он ПРИБАВЛЯЛСЯ К НЕЙ ЖЕ
         ещё раз: position.y = top + endFeet + EYE → игрока взлетало на
         6+ м вверх в конце перелаза. Теперь приземление — ОТНОСИТЕЛЬНО
         палубы: берём самую высокую опору по ту сторону (палуба/рельеф/
         потолок) и считаем её ПРЕВЫШЕНИЕ над палубой (максимум 1.25 м) */
      var landing = Math.max(pl.top, _groundY ? _groundY(ex, ez) : 0,
        (fl !== null && fl !== undefined) ? fl : -1e9);
      var endFeet = Math.max(0, Math.min(1.25, landing - pl.top));
      vault = {
        axis: pl.axis, plane: pl.plane, top: pl.top,
        along0: Math.max(-0.5, Math.min(0.5, along2)),
        s: s, t: 0, dur: 0.95,
        feet0: Math.max(0.3, Math.min(1.4, rf)),
        endFeet: endFeet, endX: ex, endZ: ez,
        pitch0: _controls.pitch || 0
      };
      done = true;
    });
  }

  /** UI занят для игры: чужие меню + наша клавиатура + перелаз.
      ✅ v0.9.4: открытое КОЛЕСО УЛУЧШЕНИЙ тоже гасит движение/удары */
  function isUiBlocked() {
    return !!vault || pad.open || upg.open || uiBlocked();
  }

  /* ---------- ✅ v0.4.10 ПУЛЯ: где её останавливает постройка.
     Возвращает {p, d} или null. В проёме окна/двери меша нет — пуля
     летит; стену/потолок/палубу/раму/полотно — ловит */
  var _bRay = null;
  function bulletBlock(origin, dir, maxDist) {
    if (!inited || !_bRay) return null;
    var targets = rayTargets.concat(solidMeshes);
    if (!targets.length) return null;
    _bRay.set(origin, dir);
    _bRay.far = maxDist || 140;
    var hits = _bRay.intersectObjects(targets, false);
    if (!hits.length) return null;
    return { p: hits[0].point, d: hits[0].distance };
  }

  /* ---------- сеть v0.4.10: дверь/замок живут на сервере ---------- */
  /* ✅ v0.4.31 СНОС ДОХОДИТ ДЛЯ ЛЮБОЙ ДЕТАЛИ: ищем в общем реестре
     pieceById (там и сундуки). Раньше findRec знал только сетку
     (фундаменты/стены/потолки) — сломанный на сервере СУНДУК оставался
     висеть у других игроков, хотя brem приходил */
  function onBrem(msg) {
    if (!msg || !msg.id) return;
    var en = pieceById.get(String(msg.id));
    if (en && en.rec) { removeRecord(en.rec); return; }
    removeRecord(findRec(msg.id));
  }

  /* ============================================================
     ✅ v0.4.31 ЛОМАНИЕ: API для gameworld
       hitTargets()  — группы деталей для луча удара (ЛКМ)
       findPiece(o)  — меш из луча -> { id, ty } (по userData.bid)
       pieceInfo(id) — { id, ty, group }
       localHit(id, tool) — локальный урон (соло/вкладки без сервера),
                            дробный: «1 хп за N ударов»
       setPieceHp(id, hp) — свежий остаток хп от сервера ('bhp') —
                            кормит ХП-бар прицела и бэкап localStorage
     ============================================================ */
  function hitTargets() {
    return hitGroups.slice();
  }
  function findPiece(o) {
    while (o && !(o.userData && o.userData.bid)) o = o.parent;
    if (!o) return null;
    var id = o.userData.bid;
    var en = pieceById.get(id);
    return { id: id, ty: en && en.rec ? en.rec.ty : null };
  }
  function pieceInfo(id) {
    var en = pieceById.get(String(id || ''));
    if (!en) return null;
    return { id: en.rec.id, ty: en.rec.ty, group: en.group,
      tier: en.rec.tier };   /* ✅ v0.9.5: тир — для звука удара */
  }
  function localHit(id, tool) {
    var en = pieceById.get(String(id || ''));
    if (!en) return null;
    var max = buildMaxHpTier(en.rec.ty, en.rec.tier);   /* ✅ v0.9.4: хп уровня */
    var dmg = BUILD_DMG[tool] || 0;
    if (!dmg) return null;
    /* ✅ v0.4.31: урон дробный, округляем до 0.001 — копится точно,
       «5 ударов каменным топором = ровно 1 хп» */
    var hp = Math.round(((pieceHp.get(en.rec.id) === undefined ?
      (en.rec.hp !== undefined ? en.rec.hp : max) : pieceHp.get(en.rec.id)) - dmg) * 1000) / 1000;
    if (hp <= 0) {
      removeRecord(en.rec);
      return { dead: true, id: en.rec.id, max: max };
    }
    pieceHp.set(en.rec.id, hp);
    en.rec.hp = hp;
    return { id: en.rec.id, hp: hp, max: max };
  }
  /* ✅ v0.4.31: остаток хп, присланное СЕРВЕРОМ ('bhp' — идёт всем игрокам,
     не только бьющему). Пишем и в pieceHp (ХП-бар прицела), и в rec.hp
     (бэкап localStorage), чтобы у каждого игрока были актуальные цифры */
  function setPieceHp(id, hp, max) {
    var k = String(id || '');
    if (!k || typeof hp !== 'number') return;
    var en = pieceById.get(k);
    if (max && typeof max === 'number' && hp > max) hp = max;
    pieceHp.set(k, hp);
    if (en && en.rec) en.rec.hp = hp;
  }
  /* ============================================================
     ✅ v0.4.31/0.4.32 ХП-БАР ПРИЦЕЛА: смотришь на постройку (≤ 6 м) — под
     прицелом появляется её полоса хп, и ТОЛЬКО ОДНОЙ — той, в которую
     смотришь (как в Rust). Отвёл взгляд — бар исчез. Отображается:
     название детали, полоса (зелёная → жёлтая → красная) и «хп / макс».
     Данные: pieceHp — обновляется из 'bhp' сервера (все игроки) и
     welcome-снимка; в соло/вкладках — localHit. Постройка при ударе
     НЕ шевелится — только бар меняется
     ============================================================ */
  var _hpRay = null;
  var hpBar = { el: null, name: null, fill: null, num: null, acc: 0, id: null };
  var PIECE_HP_NAME = {
    f: ['ФУНДАМЕНТ', 'FOUNDATION'], w: ['СТЕНА', 'WALL'],
    wi: ['ОКНО', 'WINDOW'], dw: ['ДВЕРНОЙ ПРОЁМ', 'DOORWAY'],
    dr: ['ДВЕРЬ', 'DOOR'], c: ['ПОТОЛОК', 'CEILING'], ch: ['СУНДУК', 'CHEST'],
    /* ✅ v0.10.0 */
    sb: ['СПАЛЬНЫЙ МЕШОК', 'SLEEPING BAG'],
    /* ✅ v0.9.8 */
    fu: ['ПЕЧКА', 'FURNACE'], ld: ['ЛЕСТНИЦА', 'LADDER'],
    wb: ['ВЕРСТАК', 'WORKBENCH']
  };
  function ensureHpBar() {
    if (hpBar.el && hpBar.el.parentElement === uiHost()) return hpBar.el;
    if (hpBar.el && hpBar.el.parentElement) hpBar.el.parentElement.removeChild(hpBar.el);
    hpBar.name = null; hpBar.fill = null; hpBar.num = null;
    var el = document.createElement('div');
    el.id = 'brixBuildHpBar';
    el.style.cssText = 'position:fixed;left:50%;top:calc(50% + 38px);' +
      'transform:translateX(-50%);z-index:7;width:216px;pointer-events:none;display:none;';
    el.innerHTML =
      '<div id="brixBuildHpName" class="font-h" style="text-align:center;color:#f2e8cf;' +
      'font-size:11px;letter-spacing:.14em;text-transform:uppercase;' +
      'text-shadow:0 1px 3px rgba(0,0,0,.92);margin-bottom:4px;"></div>' +
      '<div style="height:10px;border-radius:5px;background:rgba(10,9,7,0.72);' +
      'border:1px solid rgba(255,255,255,0.28);box-shadow:0 2px 10px rgba(0,0,0,.55);' +
      'overflow:hidden;"><div id="brixBuildHpFill" style="height:100%;width:100%;' +
      'background:#7ec96b;transition:width .1s ease,background .1s ease;"></div></div>' +
      '<div id="brixBuildHpNum" style="margin-top:3px;text-align:center;color:#d8d2c4;' +
      'font:11px Consolas,monospace;text-shadow:0 1px 3px rgba(0,0,0,.92);"></div>';
    /* ✅ v0.4.32 fix: крепим в HUD (#gameHud), а не в <body> — раньше бар
       с z-index:7 оказывался ПОД #gameLayer (z-index:60, весь мир) и был
       НЕВИДИМ. Внутри #gameHud (z-index:62) бар выше прицела/хотбара,
       а пауза (z-index:64) всё равно накрывает его — как в Rust */
    uiHost().appendChild(el);
    hpBar.el = el;
    hpBar.name = el.querySelector('#brixBuildHpName');
    hpBar.fill = el.querySelector('#brixBuildHpFill');
    hpBar.num = el.querySelector('#brixBuildHpNum');
    return el;
  }
  /** «349.8 / 350»: целое — без дробной части, дробное — один знак */
  function fmtHpVal(hp, max) {
    if (hp >= max - 0.005) return String(max);
    var r = Math.round(Math.max(0, hp) * 10) / 10;
    if (Math.abs(r - Math.round(r)) < 0.049) return String(Math.round(r));
    return r.toFixed(1);
  }
  function hpBarHide() {
    if (hpBar.el && hpBar.el.style.display !== 'none') hpBar.el.style.display = 'none';
  }
  function hpBarTick(dt) {
    if (!inited) return;
    hpBar.acc -= dt;
    if (hpBar.acc <= 0) {
      hpBar.acc = 0.08;   // пересчёт прицела ~12 раз/с — плавно и дёшево
      hpBar.id = null;
      if (_hpRay && _camera && center2 && window.BrixGame &&
          BrixGame.state.phase === 'playing' && !isUiBlocked() && hitGroups.length) {
        _hpRay.setFromCamera(center2, _camera);
        _hpRay.far = 6.0;   // «рядом» — та же дистанция, что у сервера для bhit
        var hits = _hpRay.intersectObjects(hitGroups, true);
        if (hits.length) {
          var pc = findPiece(hits[0].object);
          if (pc && pc.id) hpBar.id = pc.id;
        }
      }
    }
    if (!hpBar.id) { hpBarHide(); return; }
    var en = pieceById.get(hpBar.id);
    if (!en || !en.rec) { hpBar.id = null; hpBarHide(); return; }   // сломали — бар исчез
    var max = buildMaxHpTier(en.rec.ty, en.rec.tier);   /* ✅ v0.9.4: хп уровня */
    var hp = pieceHp.has(hpBar.id) ? pieceHp.get(hpBar.id)
      : (en.rec.hp !== undefined ? en.rec.hp : max);
    if (hp > max) hp = max;
    ensureHpBar();
    var nm = PIECE_HP_NAME[en.rec.ty] || ['ПОСТРОЙКА', 'BUILD'];
    var nmTxt = L(nm[0], nm[1]);
    /* ✅ v0.9.4: уровень в подписи ХП-бара — «СТЕНА · КАМЕНЬ» */
    if (UPG_PIECES[en.rec.ty]) {
      var tr = tierOf(en.rec);
      nmTxt += ' · ' + L(TIER_NAME[tr][0], TIER_NAME[tr][1]);
    }
    if (hpBar.name.textContent !== nmTxt) hpBar.name.textContent = nmTxt;
    var pct = Math.max(0, Math.min(100, hp / max * 100));
    var wTxt = pct.toFixed(1) + '%';
    if (hpBar.fill.style.width !== wTxt) hpBar.fill.style.width = wTxt;
    var col = pct > 60 ? '#7ec96b' : (pct > 30 ? '#e2b13c' : '#e05a4a');
    if (hpBar.fill.style.background !== col) hpBar.fill.style.background = col;
    var numTxt = fmtHpVal(hp, max) + ' / ' + max;
    if (hpBar.num.textContent !== numTxt) hpBar.num.textContent = numTxt;
    if (hpBar.el.style.display !== 'block') hpBar.el.style.display = 'block';
  }
  function onBdoor(msg) {
    if (!msg || !msg.id) return;
    var en = findEntry(msg.id);
    if (en) setDoorLocal(en, !!msg.open);
  }
  function onBlock(msg) {
    if (!msg || !msg.id) return;
    var rec = findRec(msg.id);
    if (!rec) return;
    rec.hc = msg.hc ? 1 : 0;
    if (rec.hc) delete myUnl[rec.id];   // владелец сменил код — все вводят заново
    updateLight(findEntry(rec.id));
  }
  function onDunl(msg) {
    if (!msg || !msg.id) return;
    myUnl[msg.id] = true;
    if (pad.open && pad.id === msg.id && pad.mode === 'enter') {
      padMsg(L('Верно! Дверь открыта', 'Correct! Door opened'), '#8fd07a');
      setTimeout(closePad, 350);
    }
  }
  function onBdenyD(msg) {
    if (pad.open && pad.mode === 'enter') {
      padMsg(L('Неверный код', 'Wrong code'), '#e0685c');
      pad.code = '';
      refreshPad();
      return;
    }
    /* ✅ fix 0.4.11: сервер ОТКАЗАЛ во включении двери (чужой закрытый
       замок) — раньше оптимистично открытая дверь ОСТАВАЛАСЬ открытой
       локально, только тост. Теперь: откат двери + СРАЗУ клавиатура
       кода (как в Rust: замок не пускает — вводи код) */
    if (lastTog && msg && lastTog.id === msg.id) {
      var en0 = findEntry(lastTog.id);
      if (en0) setDoorLocal(en0, !lastTog.to, true);
      lastTog = null;
      if (window.BrixHud) {
        BrixHud.toast(L('Замок: доступ запрещён — введите код', 'Lock: access denied — enter code'));
      }
      openPad('enter', msg.id);
      return;
    }
    if (window.BrixHud) BrixHud.toast(L('Замок: доступ запрещён', 'Lock: access denied'));
  }

  /* ============================================================
     РАДИАЛЬНОЕ МЕНЮ (как в референсе: колесо с деталями,
     в центре — выбранная). Работает под pointer lock: выбор
     НАПРАВЛЕНИЕМ мыши от центра экрана, ЛКМ — выбрать.
     ============================================================ */
  var menu = { open: false, el: null, segs: [], center: null, hover: -1, accX: 0, accY: 0 };

  function svgIcon(kind, size) {
    var s = size || 34;
    var stroke = 'fill="none" stroke="#e8e4da" stroke-width="1.5" stroke-linejoin="round"';
    if (kind === 'f') {
      // куб-фундамент
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24">' +
        '<path d="M12 3.2l8 4.4v8.8l-8 4.4-8-4.4V7.6l8-4.4z" ' + stroke + '/>' +
        '<path d="M12 12l8-4.4M12 12L4 7.6M12 12v8.8" ' + stroke + '/></svg>';
    }
    if (kind === 'w') {
      // стена-кладка
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24">' +
        '<rect x="3.5" y="4.5" width="17" height="15" ' + stroke + '/>' +
        '<path d="M3.5 9.5h17M3.5 14.5h17M9.2 4.5v5M14.8 9.5v5M9.2 14.5v5" ' + stroke + '/></svg>';
    }
    if (kind === 'wi') {
      // ✅ v0.4.10 окно: стена с квадратным проёмом
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24">' +
        '<rect x="3.5" y="4.5" width="17" height="15" ' + stroke + '/>' +
        '<rect x="8.5" y="9" width="7" height="6" ' + stroke + '/></svg>';
    }
    if (kind === 'dw') {
      // ✅ v0.4.10 дверной проём: стена с высоким проходом
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24">' +
        '<rect x="3.5" y="4.5" width="17" height="15" ' + stroke + '/>' +
        '<path d="M8.5 19.5v-9h7v9" ' + stroke + '/></svg>';
    }
    if (kind === 'ch') {
      // ✅ v0.4.22 сундук: крышка + щеколда
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24">' +
        '<path d="M4 12h16v7.5H4z" ' + stroke + '/>' +
        '<path d="M4 12v-2.2c0-1.2 1-2.2 2.2-2.2h11.6c1.2 0 2.2 1 2.2 2.2V12" ' + stroke + '/>' +
        '<path d="M10.5 12v3.2h3V12" ' + stroke + '/></svg>';
    }
    if (kind === 'ld') {
      // ✅ v0.4.44 лестница: две направляющие и перекладины
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24">' +
        '<path d="M7 3.5L5.5 20.5M17 3.5l1.5 17" ' + stroke + '/>' +
        '<path d="M6.2 8h11.6M6 12.5h12M5.7 17h12.6" ' + stroke + '/></svg>';
    }
    if (kind === 'fu') {
      // ✅ v0.4.44 печка: купол с устьем и огонь внутри
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24">' +
        '<path d="M4 20c0-6 2-13 8-13s8 7 8 13H4z" ' + stroke + '/>' +
        '<path d="M9 20c0-3.5 1-6 3-6s3 2.5 3 6" ' + stroke + '/>' +
        '<path d="M12 16.5c1 1 1 2 0 3" stroke="#e8a04a" fill="none" stroke-width="1.5" stroke-linecap="round"/></svg>';
    }
    if (kind === 'dr') {
      // ✅ v0.4.10 дверь: полотно с ручкой, приоткрытая
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24">' +
        '<path d="M5 4.5h9.5v15H5z" ' + stroke + '/>' +
        '<path d="M14.5 4.5L19 7v10l-4.5 2.5" ' + stroke + '/>' +
        '<circle cx="12" cy="12.5" r="0.9" fill="#e8e4da"/></svg>';
    }
    if (kind === 'wb') {
      // ✅ v0.9.8b верстак: стол с тисками и напильником (свой значок —
      // раньше падал в фолбэк «плита потолка» и выглядел вторым потолком)
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24">' +
        '<path d="M3 11.5h18v3.5H3z" ' + stroke + '/>' +
        '<path d="M6 15v5M18 15v5M6 17.5h12" ' + stroke + '/>' +
        '<path d="M8.5 11.5V8.5h4.5v3" ' + stroke + '/>' +
        '<path d="M16 8.5l3.5-3.5" ' + stroke + '/></svg>';
    }
    // потолок: плита
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24">' +
      '<path d="M12 6.5l8.5 4.2L12 15 3.5 10.7 12 6.5z" ' + stroke + '/>' +
      '<path d="M3.5 10.7v3.6L12 18.5l8.5-4.2v-3.6" ' + stroke + '/></svg>';
  }

  function buildMenuDom() {
    var el = document.createElement('div');
    el.id = 'brixBuildMenu';
    el.style.cssText = 'position:fixed;inset:0;z-index:60;display:none;pointer-events:none;';
    var R = 118;   // радиус колеса
    var html = '<div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 46%,rgba(0,0,0,0.34),rgba(0,0,0,0.12) 55%,rgba(0,0,0,0));"></div>';
    html += '<div class="bwm-wrap" style="position:absolute;left:50%;top:46%;width:320px;height:320px;' +
      'transform:translate(-50%,-50%);">';
    // обод колеса
    html += '<div style="position:absolute;inset:22px;border-radius:50%;' +
      'background:radial-gradient(circle,rgba(24,23,20,0.28) 52%,rgba(24,23,20,0.62) 72%,rgba(24,23,20,0.1) 73%);' +
      'box-shadow:0 10px 44px rgba(0,0,0,0.5),inset 0 0 0 1px rgba(255,255,255,0.08);"></div>';
    // сегменты по кругу
    for (var i = 0; i < PIECES.length; i++) {
      var a = PIECE_ANGLES[i] * Math.PI / 180;
      var px = 160 + Math.cos(a) * R, py = 160 + Math.sin(a) * R;
      html += '<div class="bwm-seg" data-i="' + i + '" style="position:absolute;left:' + px + 'px;top:' + py + 'px;' +
        'transform:translate(-50%,-50%);width:70px;height:70px;border-radius:50%;' +
        'background:rgba(30,29,26,0.88);border:1px solid rgba(255,255,255,0.14);' +
        'display:flex;align-items:center;justify-content:center;' +
        'transition:transform .12s ease,border-color .12s ease,background .12s ease;">' +
        menuIcon(PIECES[i].id, 40) + '</div>';
    }
    // центр: выбранная деталь
    html += '<div class="bwm-center" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);' +
      'width:136px;height:136px;border-radius:50%;background:rgba(20,19,17,0.94);' +
      'border:1px solid rgba(255,255,255,0.16);display:flex;flex-direction:column;' +
      'align-items:center;justify-content:center;box-shadow:0 6px 26px rgba(0,0,0,0.55);">' +
      '<div class="bwm-cicon" style="line-height:0;"></div>' +
      '<div class="bwm-cname font-h" style="margin-top:6px;font-size:13px;letter-spacing:.14em;' +
      'text-transform:uppercase;color:#f2ead6;"></div></div>';
    html += '</div>';
    // подпись под колесом
    html += '<div class="bwm-desc" style="position:absolute;left:50%;top:calc(46% + 178px);' +
      'transform:translateX(-50%);max-width:420px;text-align:center;' +
      'color:#cfc8bb;font:12px/1.55 Consolas,monospace;text-shadow:0 1px 3px rgba(0,0,0,.9);"></div>';
    html += '<div style="position:absolute;left:50%;top:calc(46% + 206px);transform:translateX(-50%);' +
      'color:#8b918a;font:11px Consolas,monospace;text-shadow:0 1px 2px rgba(0,0,0,.9);">' +
      L('ЛКМ — выбрать · Z / Esc — закрыть', 'LMB — pick · Z / Esc — close') + '</div>';
    el.innerHTML = html;
    document.body.appendChild(el);
    menu.el = el;
    menu.segs = [];
    var segs = el.querySelectorAll('.bwm-seg');
    for (var s = 0; s < segs.length; s++) menu.segs.push(segs[s]);
    menu.center = el.querySelector('.bwm-center');
    paintMenuSelection();
  }

  function paintMenuSelection() {
    var idx = PIECES.map(function (p) { return p.id; }).indexOf(current);
    for (var i = 0; i < menu.segs.length; i++) {
      var hl = i === menu.hover || (menu.hover < 0 && i === idx);
      menu.segs[i].style.borderColor = hl ? '#e2572b' : 'rgba(255,255,255,0.14)';
      menu.segs[i].style.background = hl ? 'rgba(74,36,22,0.92)' : 'rgba(30,29,26,0.88)';
      menu.segs[i].style.transform = 'translate(-50%,-50%) scale(' + (hl ? 1.14 : 1) + ')';
    }
    var piece = PIECES[idx];
    if (menu.center) {
      menu.center.querySelector('.bwm-cicon').innerHTML = menuIcon(piece.id, 46);
      menu.center.querySelector('.bwm-cname').textContent =
        L(piece.name, piece.nameEn);
    }
    var desc = menu.el.querySelector('.bwm-desc');
    if (desc) desc.textContent = L(piece.desc, piece.descEn);
  }

  function openMenu() {
    if (menu.open) return;
    if (window.BrixGame.state.phase !== 'playing' || uiBlocked()) return;
    if (!menu.el) buildMenuDom();
    menu.open = true;
    menu.accX = 0; menu.accY = 0; menu.hover = -1;
    menu.el.style.display = 'block';
    paintMenuSelection();
    if (ghost.group) ghost.group.visible = false;
    if (window.menuAudio) menuAudio.click();
  }

  function closeMenu(silent) {
    if (!menu.open) return;
    menu.open = false;
    if (menu.el) menu.el.style.display = 'none';
    menu.hover = -1;
    if (!silent && window.menuAudio) menuAudio.click();
    if (window.BrixHud) {
      var piece = PIECES[PIECES.map(function (p) { return p.id; }).indexOf(current)];
      BrixHud.toast(L('Деталь: ' + piece.name + ' — ЛКМ ставит, глядя на место', 
        'Piece: ' + piece.nameEn + ' — aim and press LMB'), 3);
    }
  }

  function toggleMenu() {
    // ✅ Z работает ТОЛЬКО когда план строителя В РУКАХ
    if (!holdingPlan()) return;
    if (menu.open) closeMenu();
    else openMenu();
  }

  function menuMouseMove(e) {
    if (!menu.open) return;
    if (document.pointerLockElement) {
      // под pointer lock: копим дельты — направление от центра колеса
      menu.accX += e.movementX || 0;
      menu.accY += e.movementY || 0;
    } else {
      // без захвата: курсор сам указывает направление от центра экрана
      menu.accX = e.clientX - window.innerWidth / 2;
      menu.accY = e.clientY - window.innerHeight * 0.46;
    }
    var len = Math.hypot(menu.accX, menu.accY);
    if (len < 22) { menu.hover = -1; paintMenuSelection(); return; }
    var a = Math.atan2(menu.accY, menu.accX) * 180 / Math.PI;   // экранные: y вниз
    var best = -1, bestD = 1e9;
    for (var i = 0; i < PIECES.length; i++) {
      var d = Math.abs(((a - PIECE_ANGLES[i]) % 360 + 540) % 360 - 180);
      if (d < bestD) { bestD = d; best = i; }
    }
    menu.hover = bestD < 34 ? best : -1;   // 10 сегментов по 36°
    paintMenuSelection();
  }

  function menuClick() {
    if (!menu.open) return;
    if (menu.hover >= 0) {
      current = PIECES[menu.hover].id;
      rebuildGhost();
    }
    closeMenu();
  }

  /* ============================================================
     ✅ v0.9.4 3D-ПРЕВЬЮ ДЕТАЛЕЙ В МЕНЮ СТРОИТЕЛЬСТВА (просьба игрока
     «заменить SVG-иконки на 3D-превью предметов»): каждая деталь
     рендерится ОДИН РАЗ офскрин-рендером (128×128, прозрачный фон,
     изометрическая камера, студийный свет) в data-URL. Кэш prevCache;
     SVG-иконка остаётся запасным вариантом, если WebGL недоступен.
     Геометрии/материалы — ОБЩИЕ с игрой (рендер только читает их).
     ============================================================ */
  var prevCache = {};       // kind -> dataURL | null (null — SVG-фолбэк)
  var _prevR = null;
  function prevRenderer() {
    if (_prevR) return _prevR;
    _prevR = new THREE.WebGLRenderer({ antialias: true, alpha: true,
      preserveDrawingBuffer: true });
    _prevR.setSize(128, 128);
    _prevR.setClearColor(0x000000, 0);
    if (_prevR.outputColorSpace !== undefined && THREE.SRGBColorSpace !== undefined) {
      _prevR.outputColorSpace = THREE.SRGBColorSpace;
    }
    return _prevR;
  }
  var _prevGray = null;
  function prevGrayMat() {
    if (!_prevGray) {
      _prevGray = new THREE.MeshStandardMaterial({ color: 0xb9b3a6,
        roughness: 0.85, metalness: 0.04 });
      _prevGray.accent = new THREE.MeshStandardMaterial({ color: 0x8f887a,
        roughness: 0.9, metalness: 0.04 });
    }
    return _prevGray;
  }
  /** меш-композиция детали (те же геометрии, что в ghost/постановке) */
  function prevGroup(kind) {
    var g = new THREE.Group();
    var gm = prevGrayMat();
    function M(geo, mat, x, y, z) {
      var m = new THREE.Mesh(geo, mat);
      m.position.set(x, y || 0, z || 0);
      g.add(m);
      return m;
    }
    if (kind === 'f') {
      M(_geo.deck, gm, 0, -DECK_T / 2);
      [[-1.26, -1.26], [1.26, -1.26], [1.26, 1.26], [-1.26, 1.26]].forEach(function (o) {
        var p = M(_geo.post, gm.accent, o[0], -0.6, o[1]);
        p.scale.y = 1.2;
      });
      M(_geo.dbeamX, gm.accent, 0, -0.06, CELL / 2 - 0.08);
      M(_geo.dbeamX, gm.accent, 0, -0.06, -(CELL / 2 - 0.08));
      M(_geo.dbeamZ, gm.accent, CELL / 2 - 0.08, -0.06, 0);
      M(_geo.dbeamZ, gm.accent, -(CELL / 2 - 0.08), -0.06, 0);
    } else if (kind === 'w') {
      M(_geo.wall, gm, 0, WALL_H / 2);
      M(_geo.wbeam, gm.accent, 0, WALL_H * 0.48);
    } else if (kind === 'wi' || kind === 'dw' || kind === 'dr') {
      if (kind === 'wi') {
        M(_geo.wiBot, gm, 0, WI_Y0 / 2);
        M(_geo.wiTop, gm, 0, WI_Y1 + (WALL_H - WI_Y1) / 2);
        M(_geo.wiSide, gm, -(CELL / 2 + WI_HALF) / 2, (WI_Y0 + WI_Y1) / 2);
        M(_geo.wiSide, gm, (CELL / 2 + WI_HALF) / 2, (WI_Y0 + WI_Y1) / 2);
        M(_geo.wiSill, gm.accent, 0, WI_Y0);
        M(_geo.wiLintel, gm.accent, 0, WI_Y1);
      } else {
        M(_geo.dwSide, gm, -(CELL / 2 + DW_HALF) / 2, WALL_H / 2);
        M(_geo.dwSide, gm, (CELL / 2 + DW_HALF) / 2, WALL_H / 2);
        M(_geo.dwTop, gm, 0, DW_H + (WALL_H - DW_H) / 2);
        M(_geo.dwTrimV, gm.accent, -(DW_HALF + 0.06), DW_H / 2);
        M(_geo.dwTrimV, gm.accent, DW_HALF + 0.06, DW_H / 2);
        M(_geo.dwTrimH, gm.accent, 0, DW_H + 0.06);
        if (kind === 'dr') {
          M(_geo.doorLeaf, gm.accent, 0, DW_H / 2, 0.2);
          M(_geo.lockBox, gm, 0.35, 1.42, 0.26);
        }
      }
    } else if (kind === 'c') {
      M(_geo.ceil, gm, 0, CEIL_T / 2);
      M(_geo.joist, gm.accent, 0, -0.075, 0.75);
      M(_geo.joist, gm.accent, 0, -0.075, -0.75);
    } else if (kind === 'ld') {
      var LG = ladderGeo();
      for (var k = 0; k < LDR.LO_N; k++) {
        M(LG.riserL, gm.accent, -0.7, LDR.LO_RISE * (k + 1) - LDR.LO_RISE / 2,
          LDR.Z_F - LDR.LO_RUN * k - LDR.LO_RUN / 2);
        M(LG.treadL, gm, -0.7, LDR.LO_RISE * (k + 1) + 0.0275,
          LDR.Z_F - LDR.LO_RUN * k - LDR.LO_RUN / 2);
      }
      M(LG.landing, gm, 0, LDR.MID - 0.06, -0.75);
      for (var j = 0; j < LDR.UP_N; j++) {
        M(LG.riserU, gm.accent, 0.7, LDR.MID + LDR.UP_RISE * (j + 1) - LDR.UP_RISE / 2,
          LDR.Z_B + LDR.UP_RUN * j + LDR.UP_RUN / 2);
        M(LG.treadU, gm, 0.7, LDR.MID + LDR.UP_RISE * (j + 1) + 0.0275,
          LDR.Z_B + LDR.UP_RUN * j + LDR.UP_RUN / 2);
      }
      /* ✅ v0.9.6: задержка верха — и в превью меню строительства */
      M(LG.capRiser, gm.accent, 0.7,
        LDR.MID + LDR.UP_RISE * LDR.UP_N - LDR.UP_RISE / 2, (LDR.Z_F + CELL / 2) / 2);
      M(LG.capTread, gm, 0.7,
        LDR.MID + LDR.UP_RISE * LDR.UP_N + 0.0275, (LDR.Z_F + CELL / 2) / 2);
    } else if (kind === 'ch') {
      var cg = buildChestGroup({ id: 'prev' });
      g.add(cg.group);
    } else if (kind === 'fu') {
      furnTemplateGet(function (tpl) { g.add(tpl.clone(true)); });
    } else if (kind === 'wb') {
      wbTemplateGet(function (tpl) { g.add(tpl.clone(true)); });
    } else if (kind === 'sb') {
      /* ✅ v0.10.0: мешок в превью меню строительства. Рендер синхронный:
         если GLB ещё не доехал — рисуем fallback «матрас», после загрузки
         превью пересоздастся из модели (кэш сбрасывается при смене вида).
         ✅ v0.10.0a: клон ребейзится (центр по XZ, низ в 0) — иначе
         внутреннее смещение шаблона уводило мешок из кадра превью */
      if (sbTemplate) g.add(sbRebaseClone(sbTemplate));
      else { sbTemplateGet(function () {}); g.add(sbFallbackTemplate()); }
    } else {
      return null;
    }
    return g;
  }
  /** dataURL 3D-превью (или null — рисуем SVG) */
  function piecePreview(kind) {
    if (kind in prevCache) return prevCache[kind];
    var url = null;
    try {
      if (!inited || !_geo) throw new Error('not inited');
      var r = prevRenderer();
      var sc = new THREE.Scene();
      sc.add(new THREE.AmbientLight(0xffffff, 0.6));
      var dl = new THREE.DirectionalLight(0xfff2dd, 1.3);
      dl.position.set(2.4, 3.4, 2.6); sc.add(dl);
      var dl2 = new THREE.DirectionalLight(0x9db6d8, 0.55);
      dl2.position.set(-2.2, 1.6, -2.4); sc.add(dl2);
      var grp = prevGroup(kind);
      if (!grp) throw new Error('no group');
      sc.add(grp);
      var bb = new THREE.Box3().setFromObject(grp);
      var size = bb.getSize(new THREE.Vector3());
      var ctr = bb.getCenter(new THREE.Vector3());
      var d = Math.max(size.x, size.y, size.z, 0.01);
      var cam = new THREE.PerspectiveCamera(30, 1, 0.01, 60);
      cam.position.set(ctr.x + d * 1.05, ctr.y + d * 0.8, ctr.z + d * 1.05);
      cam.lookAt(ctr);
      r.render(sc, cam);
      url = r.domElement.toDataURL('image/png');
    } catch (e) { url = null; }
    prevCache[kind] = url;
    return url;
  }
  /** <img> 3D-превью или SVG-фолбэк */
  function menuIcon(kind, size) {
    var url = piecePreview(kind);
    if (url) {
      return '<img src="' + url + '" width="' + size + '" height="' + size +
        '" style="display:block;filter:drop-shadow(0 2px 4px rgba(0,0,0,.5));" draggable="false" alt="">';
    }
    return svgIcon(kind, size);
  }
  function disposePreviewRenderer() {
    if (_prevR) { _prevR.dispose(); _prevR = null; }
  }

  /* ============================================================
     ✅ v0.9.4 КОЛЕСО УЛУЧШЕНИЯ (киянка + Z): наведи прицел на постройку
     с киянкой в руках, жми Z — колесо «Дерево / Камень / Металл».
     Выбор мышью (как в меню деталей), ЛКМ — улучшить. Прыжок через
     уровень списывает ресурсы ВСЕХ промежуточных уровней.
     ============================================================ */
  var upg = { open: false, el: null, segs: [], hover: -1, accX: 0, accY: 0,
    rec: null, tiers: [1, 2, 3] };
  var UPG_ANGLES = [270, 30, 150];   // экран. углы сегментов (дерево/камень/металл)

  function holdingHammer() {
    try {
      var inv = window.BrixInventory && BrixInventory.get();
      if (!inv) return false;
      var it = inv.getSelectedItem();
      return !!(it && it.tool === 'hammer');
    } catch (e) { return false; }
  }

  /** прицел на УЛУЧШАЕМУЮ постройку (6 м) — возвращает запись или null */
  var _upgRay = null;
  function upgAim() {
    if (!inited || !_upgRay || !_camera || !center2) return null;
    if (pad.open || vault || menu.open || uiBlocked()) return null;
    if (!window.BrixGame || BrixGame.state.phase !== 'playing') return null;
    if (!hitGroups.length) return null;
    _upgRay.setFromCamera(center2, _camera);
    _upgRay.far = 6.0;
    var hits = _upgRay.intersectObjects(hitGroups, true);
    if (!hits.length) return null;
    var pc = findPiece(hits[0].object);
    if (!pc || !pc.id) return null;
    var en = pieceById.get(pc.id);
    if (!en || !en.rec || !UPG_PIECES[en.rec.ty]) return null;
    return en.rec;
  }

  function costText(cost) {
    if (!cost) return '';
    var parts = [];
    for (var k in cost) {
      var nm = (window.BrixItems && BrixItems[k]) ? (L(BrixItems[k].name, BrixItems[k].nameEn))
        : k;
      parts.push(cost[k] + ' ' + nm.toLowerCase());
    }
    return parts.join(' + ');
  }

  function buildUpgDom() {
    var el = document.createElement('div');
    el.id = 'brixUpgMenu';
    el.style.cssText = 'position:fixed;inset:0;z-index:60;display:none;pointer-events:none;';
    var html = '<div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 46%,rgba(0,0,0,0.34),rgba(0,0,0,0.12) 55%,rgba(0,0,0,0));"></div>';
    html += '<div class="buw-wrap" style="position:absolute;left:50%;top:46%;width:320px;height:320px;transform:translate(-50%,-50%);">';
    html += '<div style="position:absolute;inset:30px;border-radius:50%;' +
      'background:radial-gradient(circle,rgba(24,23,20,0.3) 50%,rgba(24,23,20,0.6) 72%,rgba(24,23,20,0.1) 73%);' +
      'box-shadow:0 10px 44px rgba(0,0,0,0.5),inset 0 0 0 1px rgba(255,255,255,0.08);"></div>';
    for (var i = 0; i < 3; i++) {
      var a = UPG_ANGLES[i] * Math.PI / 180;
      var px = 160 + Math.cos(a) * 108, py = 160 + Math.sin(a) * 108;
      html += '<div class="buw-seg" data-i="' + i + '" style="position:absolute;left:' + px + 'px;top:' + py + 'px;' +
        'transform:translate(-50%,-50%);width:78px;height:78px;border-radius:50%;' +
        'background:rgba(30,29,26,0.9);border:1px solid rgba(255,255,255,0.14);' +
        'display:flex;flex-direction:column;align-items:center;justify-content:center;' +
        'transition:transform .12s ease,border-color .12s ease,background .12s ease;">' +
        '<div class="buw-tname font-h" style="font-size:11px;letter-spacing:.1em;color:#f2ead6;text-transform:uppercase;"></div>' +
        '<div class="buw-tcost" style="margin-top:2px;font:10px/1.3 Consolas,monospace;color:#bfb9ab;text-align:center;padding:0 4px;"></div>' +
        '</div>';
    }
    html += '<div class="buw-center" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);' +
      'width:150px;height:150px;border-radius:50%;background:rgba(20,19,17,0.94);' +
      'border:1px solid rgba(255,255,255,0.16);display:flex;flex-direction:column;' +
      'align-items:center;justify-content:center;box-shadow:0 6px 26px rgba(0,0,0,0.55);text-align:center;">' +
      '<div class="buw-pname font-h" style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#f2ead6;"></div>' +
      '<div class="buw-lvl" style="margin-top:5px;font:12px Consolas,monospace;color:#e2b13c;"></div>' +
      '<div class="buw-hp" style="margin-top:3px;font:11px Consolas,monospace;color:#9a948a;"></div></div>';
    html += '</div>';
    html += '<div class="buw-foot" style="position:absolute;left:50%;top:calc(46% + 196px);' +
      'transform:translateX(-50%);max-width:460px;text-align:center;' +
      'color:#cfc8bb;font:12px/1.5 Consolas,monospace;text-shadow:0 1px 3px rgba(0,0,0,.9);"></div>';
    html += '<div style="position:absolute;left:50%;top:calc(46% + 224px);transform:translateX(-50%);' +
      'color:#8b918a;font:11px Consolas,monospace;text-shadow:0 1px 2px rgba(0,0,0,.9);">' +
      L('ЛКМ — улучшить · Z / Esc — закрыть', 'LMB — upgrade · Z / Esc — close') + '</div>';
    el.innerHTML = html;
    document.body.appendChild(el);
    upg.el = el;
    upg.segs = [];
    var segs = el.querySelectorAll('.buw-seg');
    for (var s = 0; s < segs.length; s++) upg.segs.push(segs[s]);
  }

  function paintUpg() {
    if (!upg.el || !upg.rec) return;
    var rec = upg.rec;
    var curTier = tierOf(rec);
    var piece = PIECES.filter(function (p) { return p.id === rec.ty; })[0] ||
      { name: rec.ty, nameEn: rec.ty };
    var info = upg.el.querySelector('.buw-pname');
    if (info) info.textContent = L(piece.name, piece.nameEn);
    var maxT = UPG_COST[rec.ty] ? (UPG_COST[rec.ty][3] ? 3 : (UPG_COST[rec.ty][2] ? 2 : 1)) : 1;
    var lvlEl = upg.el.querySelector('.buw-lvl');
    var hpEl = upg.el.querySelector('.buw-hp');
    var sel = upg.hover >= 0 ? upg.tiers[upg.hover] : -1;
    if (lvlEl) {
      lvlEl.textContent = L(TIER_NAME[curTier][0], TIER_NAME[curTier][1]) +
        (sel > 0 ? '  →  ' + L(TIER_NAME[sel][0], TIER_NAME[sel][1]) : '');
    }
    var hpNow = buildMaxHpTier(rec.ty, curTier);
    if (hpEl) {
      hpEl.textContent = sel > 0
        ? hpNow + ' → ' + TIER_HP[sel] + ' HP'
        : hpNow + ' HP';
    }
    for (var i = 0; i < upg.segs.length; i++) {
      var t = upg.tiers[i];
      var cost = upgCostSum(rec.ty, curTier, t);
      var can = !!cost && t > curTier;
      var seg = upg.segs[i];
      var nmEl = seg.querySelector('.buw-tname');
      var cEl = seg.querySelector('.buw-tcost');
      if (nmEl) nmEl.textContent = L(TIER_NAME[t][0], TIER_NAME[t][1]);
      if (cEl) cEl.textContent = can ? costText(cost) : '—';
      var hl = i === upg.hover;
      seg.style.opacity = can ? '1' : '0.42';
      seg.style.borderColor = hl ? '#e2b13c' : 'rgba(255,255,255,0.14)';
      seg.style.background = hl ? 'rgba(84,62,20,0.92)' : 'rgba(30,29,26,0.9)';
      seg.style.transform = 'translate(-50%,-50%) scale(' + (hl ? 1.14 : 1) + ')';
    }
    var foot = upg.el.querySelector('.buw-foot');
    if (foot) {
      var txt = '';
      if (sel > 0) {
        var cost2 = upgCostSum(rec.ty, curTier, sel);
        if (cost2) txt = L('Улучшить до ' + L(TIER_NAME[sel][0], TIER_NAME[sel][1]).toLowerCase() + ': ' + costText(cost2),
          'Upgrade to ' + TIER_NAME[sel][1].toLowerCase() + ': ' + costText(cost2));
        else txt = L('Этот уровень недоступен для детали', 'Tier not available for this piece');
      } else {
        txt = curTier >= maxT
          ? L('Постройка уже максимального уровня', 'Already at max tier')
          : L('Выбери уровень колесом мыши', 'Pick a tier with the mouse');
      }
      foot.textContent = txt;
    }
  }

  function openUpg(rec) {
    if (upg.open) return;
    if (!window.BrixGame || BrixGame.state.phase !== 'playing' || uiBlocked()) return;
    if (!rec || !UPG_PIECES[rec.ty]) return;
    if (!upg.el) buildUpgDom();
    upg.rec = rec;
    upg.open = true;
    upg.accX = 0; upg.accY = 0; upg.hover = -1;
    upg.el.style.display = 'block';
    paintUpg();
    if (ghost.group) ghost.group.visible = false;
    if (window.menuAudio) menuAudio.click();
  }
  function closeUpg(silent) {
    if (!upg.open) return;
    upg.open = false;
    upg.rec = null;
    if (upg.el) upg.el.style.display = 'none';
    upg.hover = -1;
    if (!silent && window.menuAudio) menuAudio.click();
  }
  function toggleUpg() {
    /* ✅ Z с киянкой: колесо улучшений. Без киянки — false (меню плана) */
    if (upg.open) { closeUpg(); return true; }
    if (!holdingHammer()) return false;
    var rec = upgAim();
    if (!rec) {
      if (window.BrixHud) {
        BrixHud.toast(L('Киянка: наведи прицел на свою постройку (фундамент/стену/окно/проём/потолок/лестницу) рядом',
          'Mallet: aim at your build piece nearby'), 3);
      }
      return true;
    }
    openUpg(rec);
    return true;
  }
  function upgMouseMove(e) {
    if (!upg.open) return;
    if (document.pointerLockElement) {
      upg.accX += e.movementX || 0;
      upg.accY += e.movementY || 0;
    } else {
      upg.accX = e.clientX - window.innerWidth / 2;
      upg.accY = e.clientY - window.innerHeight * 0.46;
    }
    var len = Math.hypot(upg.accX, upg.accY);
    if (len < 20) { upg.hover = -1; paintUpg(); return; }
    var a = Math.atan2(upg.accY, upg.accX) * 180 / Math.PI;
    var best = -1, bestD = 1e9;
    for (var i = 0; i < 3; i++) {
      var d = Math.abs(((a - UPG_ANGLES[i]) % 360 + 540) % 360 - 180);
      if (d < bestD) { bestD = d; best = i; }
    }
    var newHover = bestD < 46 ? best : -1;
    var curT = tierOf(upg.rec);
    if (newHover >= 0) {
      var t2 = upg.tiers[newHover];
      var ok = !!upgCostSum(upg.rec.ty, curT, t2) && t2 > curT;
      if (!ok) newHover = -1;      // недоступный уровень не подсвечиваем
    }
    if (newHover !== upg.hover) {
      upg.hover = newHover;
      if (window.menuAudio) menuAudio.hover();   /* fix v0.9.5: tick не существует */
    }
    paintUpg();
  }
  /** ЛКМ в колесе — улучшить выбранное (списать ресурсы, применить, на сервер) */
  function upgClick() {
    if (!upg.open || !upg.rec) return;
    if (upg.hover < 0) { closeUpg(); return; }
    var rec = upg.rec;
    var t = upg.tiers[upg.hover];
    confirmUpgrade(rec, t);
    closeUpg(true);
  }
  function confirmUpgrade(rec, tierTo) {
    var inv = window.BrixInventory && BrixInventory.get();
    if (!inv) return;
    var curTier = tierOf(rec);
    if (tierTo <= curTier) return;
    var cost = upgCostSum(rec.ty, curTier, tierTo);
    if (!cost) return;
    /* хватает ли ресурсов */
    for (var k in cost) {
      if (inv.countItem(k) < cost[k]) {
        if (window.BrixHud) {
          BrixHud.toast(L('Не хватает ресурсов: ' + costText(cost),
            'Not enough resources: ' + costText(cost)), 4);
        }
        if (window.menuAudio) menuAudio.error();   /* fix v0.9.5: deny не существует */
        return;
      }
    }
    for (var k2 in cost) inv.removeCountByItem(k2, cost[k2]);
    /* локально: уровень + ПОЛНОЕ ХП нового уровня (как в Rust) */
    rec.tier = tierTo;
    rec.hp = TIER_HP[tierTo];
    pieceHp.set(rec.id, rec.hp);
    applyUpgradeLook(rec.id);
    if (window.BrixHud) {
      BrixHud.toast(L('Улучшено: ' + TIER_NAME[tierTo][0] + ' (' + TIER_HP[tierTo] +
        ' HP) — ' + costText(cost), TIER_NAME[tierTo][1] + ' upgrade (' + TIER_HP[tierTo] +
        ' HP) — ' + costText(cost)), 4);
    }
    if (window.BrixSfx) {
      BrixSfx.play('build' + (1 + Math.floor(Math.random() * 3)),
        { volume: 0.7, jitter: 0.04 });
    }
    if (window.BrixNet && BrixNet.mode === 'server') {
      /* сервер проверит дистанцию/уровень и разошлёт bupg ВСЕМ (+диск) */
      BrixNet.send({ t: 'bupg', id: rec.id, tier: tierTo });
    } else if (window.BrixNet && BrixNet.mode === 'tabs') {
      BrixNet.send({ t: 'bupg', id: rec.id, tier: tierTo, hp: rec.hp });
      saveLocal();
    } else {
      saveLocal();
    }
  }
  /** сервер/вкладка прислал улучшение — применить уровень и вид у всех */
  function onBupg(msg) {
    if (!msg || !msg.id) return;
    var en = pieceById.get(String(msg.id));
    if (!en || !en.rec) return;
    var t = Math.max(0, Math.min(3, msg.tier | 0));
    en.rec.tier = t;
    if (typeof msg.hp === 'number') en.rec.hp = msg.hp;
    else en.rec.hp = TIER_HP[t];
    pieceHp.set(en.rec.id, en.rec.hp);
    applyUpgradeLook(en.rec.id);
    saveLocal();
  }
  /** пересборка детали с новым уровнем (материалы + деталировка) */
  function applyUpgradeLook(id) {
    var en = pieceById.get(String(id));
    if (!en || !en.rec || !UPG_PIECES[en.rec.ty]) return;
    var rec = en.rec;
    removeRecord(rec);      // снесёт старые меши и почистит реестры
    applyRecord(rec, { silent: true });   // пересоберёт с rec.tier
  }

  /* ============================================================
     ПОДСКАЗКА НАД ХОТБАРОМ
     ============================================================ */
  var hintEl = null;
  function ensureHint() {
    if (hintEl) return hintEl;
    hintEl = document.createElement('div');
    hintEl.id = 'brixBuildHint';
    hintEl.style.cssText = 'position:absolute;left:50%;bottom:86px;transform:translateX(-50%);' +
      'z-index:6;color:#e8dfc8;font:12px/1.4 Consolas,monospace;text-shadow:0 1px 3px rgba(0,0,0,.9);' +
      'pointer-events:none;display:none;';
    (document.getElementById('gameHud') || document.body).appendChild(hintEl);
    return hintEl;
  }

  function updateHint() {
    var el = ensureHint();
    /* ✅ v0.9.4: подсказка КИЯНКИ — улучшение построек по Z */
    if (holdingHammer() && !upg.open && window.BrixGame &&
        BrixGame.state.phase === 'playing' && !isUiBlocked()) {
      el.textContent = L('КИЯНКА · наведись на постройку — Z: улучшить (Дерево/Камень/Металл)',
        'MALLET · aim at a build piece — Z: upgrade (Wood/Stone/Metal)');
      el.style.display = 'block';
      return;
    }
    var on = holdingPlan() && !menu.open && window.BrixGame &&
      BrixGame.state.phase === 'playing' && !isUiBlocked();
    if (!on) { el.style.display = 'none'; return; }
    var piece = PIECES[PIECES.map(function (p) { return p.id; }).indexOf(current)];
    el.textContent = L('ПЛАН · ' + piece.name.toUpperCase() +
      ' — ЛКМ: поставить · Z: детали', 'PLAN · ' + piece.nameEn.toUpperCase() +
      ' — LMB: place · Z: pieces');
    el.style.display = 'block';
  }

  /* ============================================================
     ИНИЦИАЛИЗАЦИЯ / ТИК / ВЫКЛЮЧЕНИЕ
     ============================================================ */
  function init(opts) {
    if (inited) return;
    _scene = opts.scene;
    _camera = opts.camera;
    _terrainMesh = opts.terrainMesh;
    _groundY = opts.groundY;
    _controls = opts.controls;
    _getPos = opts.getPos || null;
    _quality = opts.quality || 'medium';
    _onPad = opts.onPad || null;   /* ✅ fix 0.4.11: пауза не мешает клавиатуре замка */
    try {
      myName = (window.BrixNet && BrixNet.NAME) || myName;
    } catch (e) { /* ник по умолчанию */ }

    WATER_LEVEL = (window.BrixTerrain && BrixTerrain.WATER_LEVEL) || 2.2;

    buildMaterials();
    ray = new THREE.Raycaster();
    center2 = new THREE.Vector2(0, 0);
    _intRay = new THREE.Raycaster();   // ✅ v0.4.10: луч F по двери/замку
    _bRay = new THREE.Raycaster();     // ✅ v0.4.10: луч пули по постройкам
    _hpRay = new THREE.Raycaster();    // ✅ v0.4.31: луч ХП-бара прицела
    _upgRay = new THREE.Raycaster();   // ✅ v0.9.4: луч киянки (улучшение)
    rebuildGhost();

    // ✅ v0.4.9: СРАЗУ после сборки материалов/призрака — раньше inited
    // ставился В КОНЦЕ init(), и loadLocal() ниже молча терял ВСЕ
    // постройки из localStorage (applyRecord выходил по !inited) —
    // дом исчезал при каждом перезаходе без сервера. Теперь бэкап
    // применяется всегда; очередь pendingSnapshot — на случай,
    // если bnew/snapshot придёт между подпиской и этой строкой
    inited = true;

    // звуки строительства (3 сэмпла от пользователя, играют рандомно)
    if (window.BrixSfx) {
      BrixSfx.load('build1', sfxUrl('assets/sfx/build/Construction_Wooden_Build_03.wav'));
      BrixSfx.load('build2', sfxUrl('assets/sfx/build/Construction_Wooden_Build_04.wav'));
      BrixSfx.load('build3', sfxUrl('assets/sfx/build/Construction_Wooden_PickUp_04.wav'));
      BrixSfx.load('doorMove', sfxUrl('assets/sfx/wood/chop_2.wav'));   // ✅ v0.4.10
      /* ✅ v0.9.2 ДВЕРИ: настоящие звуки от владельца (door_open_0 /
         door_close_2) — играются в setDoorLocal, куда приходит и ЧУЖАЯ
         дверь через 'bdoor', так что все рядом слышат. На крышке сундука
         остался старый doorMove */
      BrixSfx.load('doorOpen', sfxUrl('assets/sfx/door/door_open_0.ogg'));
      BrixSfx.load('doorClose', sfxUrl('assets/sfx/door/door_close_2.ogg'));
      /* ✅ v0.9.4 СУНДУК: звуки владельца MetalBox_Open/Close.wav —
         открытие и закрытие крышки (старый doorMove-«удар дерева» снят) */
      BrixSfx.load('chestOpen', sfxUrl('assets/sfx/metal/box_open.wav'));
      BrixSfx.load('chestClose', sfxUrl('assets/sfx/metal/box_close.wav'));
    }

    // сеть: постройки авторитетны у сервера; вкладки — через BroadcastChannel
    if (window.BrixNet) {
      BrixNet.on('bnew', onBnew);
      BrixNet.on('bdeny', onBdeny);
      // ✅ v0.4.10: дверь/замок — события сервера (и вкладок)
      BrixNet.on('brem', onBrem);
      BrixNet.on('bdoor', onBdoor);
      BrixNet.on('block', onBlock);
      BrixNet.on('dunl', onDunl);
      BrixNet.on('bcodedeny', onBdenyD);
      BrixNet.on('bdeny-d', onBdenyD);
      BrixNet.on('bwipe', onBwipe);   // ✅ v0.4.13: мир очищен батником
      BrixNet.on('bupg', onBupg);     // ✅ v0.9.4: улучшение постройки (сервер/вкладки)
    }
    if (window.BrixNet && BrixNet.mode !== 'server') loadLocal();
    else {
      // серверный режим: localStorage — только страховка, снимок главнее.
      // Загружаем ПОКА снимок сервера не пришёл, чтобы дом был виден сразу
      loadLocal();
    }
    // ✅ v0.4.9: применяем постройки, пришедшие ДО готовности мира
    if (pendingSnapshot && pendingSnapshot.length) {
      var snap = pendingSnapshot;
      var snapEp = pendingEp;          // ✅ v0.4.13
      pendingSnapshot = null; pendingEp = 0;
      applySnapshot(snap, snapEp);
    }

    // мышь: меню выбора детали живёт на дельтах pointer lock
    document.addEventListener('mousemove', menuMouseMove);
    /* ✅ v0.9.4: колесо улучшений — та же мышь */
    document.addEventListener('mousemove', upgMouseMove);
    // ✅ v0.4.10: клавиатура кодового замка (цифры/F/Esc)
    document.addEventListener('keydown', padKeyDown);
    _onLockChange = function () {
      if (!document.pointerLockElement && menu.open) closeMenu(true);
      if (!document.pointerLockElement && upg.open) closeUpg(true);
    };
    document.addEventListener('pointerlockchange', _onLockChange);

    console.log('[BrixBuilding] v0.4.13 строительство готово: 6 деталей ' +
      '(фундамент/стена/окно/проём/дверь/потолок), окно — перелаз прыжком, ' +
      'дверь на F с кодовым замком (зелёная/красная лампа), ' +
      'всё сохраняется на сервере + localStorage-бэкап, ' +
      'epoch мира — очистка батником работает');
  }

  function sfxUrl(u) { return window.BrixAsset ? window.BrixAsset(u) : u; }
  var _onLockChange = null;
  var _onPad = null;          /* ✅ fix 0.4.11: колбэк «замок открыт/закрыт» из gameworld */

  function tick(dt) {
    if (!inited) return;
    if (placeCd > 0) placeCd = Math.max(0, placeCd - dt);
    // ✅ страховка: план убрали из рук — меню закрывается само
    if (menu.open && !holdingPlan()) closeMenu(true);
    /* ✅ v0.9.4: киянку убрали из рук — колесо улучшений закрывается */
    if (upg.open && !holdingHammer()) closeUpg(true);
    updateGhost();
    updateHint();
    // ✅ v0.4.10: анимация дверей (плавное вращение полотна)
    doorEntries.forEach(function (en) {
      if (en.anim && en.leafPivot) {
        en.anim.t += dt;
        var k = Math.min(1, en.anim.t / 0.5);
        k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;   // easeInOut
        en.leafPivot.rotation.y = en.anim.from + (en.anim.to - en.anim.from) * k;
        if (en.anim.t >= 0.5) { en.leafPivot.rotation.y = en.anim.to; en.anim = null; }
      }
    });
    /* ✅ v0.4.22: плавное открытие/закрытие крышек сундуков.
       ✅ v0.9.4: быстрее (dt*13) — крышка ВСТАЁТ вверх без задержки */
    chestRecs.forEach(function (en) {
      if (Math.abs(en.open - en.target) > 0.001) {
        en.open += (en.target - en.open) * Math.min(1, dt * 13);
        if (Math.abs(en.open - en.target) < 0.002) en.open = en.target;
        if (en.lidPivot) en.lidPivot.rotation.x = CHEST_OPEN_ANGLE * en.open;
      }
    });
    /* ✅ v0.4.44: огонь в устье печки (вкл/выкл + лёгкое мерцание).
       ✅ v0.9.4: пульсирует и РАСКАЛЁННОЕ УСТЬЕ (hole), не только купол */
    furnaceRecs.forEach(function (en) {
      if (en.fire) {
        var burning = en.rec.on ? 1 : 0;
        en.fire.intensity += ((burning * (1.3 + Math.sin(performance.now() * 0.011) * 0.25)) -
          en.fire.intensity) * Math.min(1, dt * 5);
        if (en.body && en.body.material) {
          en.body.material.emissiveIntensity +=
            ((burning * (0.5 + Math.sin(performance.now() * 0.008) * 0.14)) -
             en.body.material.emissiveIntensity) * Math.min(1, dt * 5);
        }
        if (en.hole && en.hole.material) {
          en.hole.material.emissiveIntensity +=
            ((burning * (1.1 + Math.sin(performance.now() * 0.013) * 0.3)) -
             en.hole.material.emissiveIntensity) * Math.min(1, dt * 5);
        }
      }
    });
    vaultTick(dt);          // перелаз через окно
    /* ✅ v0.4.32 fix: aim.t НИКОГДА не уменьшался — aimCheck(false) после
       первого вызова уходил в ранний return навсегда, и подсказка «F —
       ОТКРЫТЬ ДВЕРЬ» не появлялась НИКОГДА (F всё же открывал дверь,
       потому что interact() зовёт aimCheck(true) без троттлинга) */
    if (aim.t > 0) aim.t = Math.max(0, aim.t - dt);
    updateDoorHint();       // подсказка F у двери/замка
    hpBarTick(dt);          // ✅ v0.4.31: ХП-бар той постройки, в которую смотришь
  }

  function shutdown() {
    if (!inited) return;
    // ✅ v0.4.9: СНАЧАЛА бэкап в localStorage (пока записи живы),
    // потом teardown — дом не теряется при выходе в меню
    saveLocal();
    document.removeEventListener('mousemove', menuMouseMove);
    document.removeEventListener('mousemove', upgMouseMove);   // ✅ v0.9.4
    document.removeEventListener('keydown', padKeyDown);   // ✅ v0.4.10
    if (_onLockChange) document.removeEventListener('pointerlockchange', _onLockChange);
    if (ghost.group && _scene) _scene.remove(ghost.group);
    closeUpg(true);   /* ✅ v0.9.4 */
    if (upg.el && upg.el.parentElement) upg.el.parentElement.removeChild(upg.el);
    upg.el = null; upg.segs = [];
    cellRecs.forEach(function (cell) {
      if (cell.f) destroyEntry(cell.f);
      if (cell.c) destroyEntry(cell.c);
    });
    edgeRecs.forEach(destroyEntry);
    cellRecs.clear(); edgeRecs.clear(); fTop.clear(); doorEntries.clear();
    rayTargets.length = 0; wallBoxes.length = 0; solidMeshes.length = 0;
    myUnl = {}; vault = null; vaultCd = 0; closePad();
    for (var tid in pendingPlace) { clearTimeout(pendingPlace[tid].timer); }
    pendingPlace = {};
    if (menu.el && menu.el.parentElement) menu.el.parentElement.removeChild(menu.el);
    menu.el = null; menu.open = false;
    if (hintEl && hintEl.parentElement) hintEl.parentElement.removeChild(hintEl);
    hintEl = null;
    if (doorHintEl && doorHintEl.parentElement) doorHintEl.parentElement.removeChild(doorHintEl);
    doorHintEl = null;
    /* ✅ v0.4.31: убрать ХП-бар прицела */
    if (hpBar.el && hpBar.el.parentElement) hpBar.el.parentElement.removeChild(hpBar.el);
    hpBar.el = null; hpBar.name = null; hpBar.fill = null; hpBar.num = null;
    hpBar.id = null; hpBar.acc = 0;
    _hpRay = null;
    _upgRay = null;
    disposePreviewRenderer();   /* ✅ v0.9.4: офскрин-рендер превью */
    _disposables.forEach(function (d) { if (d.dispose) d.dispose(); });
    _disposables.length = 0;
    _mat = null; _geo = null; _scene = null; _camera = null; _terrainMesh = null;
    ghost.group = null; ghost.mats = null; ray = null;
    inited = false;
  }

  return {
    init: init,
    tick: tick,
    shutdown: shutdown,
    floorAt: floorAt,
    wallBoxes: function () { return wallBoxes; },
    toggleMenu: toggleMenu,
    isMenuOpen: function () { return menu.open; },
    menuClick: menuClick,
    tryPlace: tryPlace,
    holdingPlan: holdingPlan,
    selectPiece: function (id) { current = id; if (inited) rebuildGhost(); },
    applySnapshot: applySnapshot,
    applyRecord: applyRecord,
    count: function () { return allRecords().length; },
    CURRENT: function () { return current; },
    /* ✅ v0.4.10: дверь/замок/окно */
    interact: interact,                 // F — дверь/замок (gameworld вызывает первой)
    /* ✅ v0.9.6: ПРОБА без действия «F доступно?» (подсветка кнопки F
       на тач-экране): aimCheck-луч по дверям/замкам, ничего не открывает */
    interactAvail: function () {
      if (!inited) return false;
      if (pad.open || vault || menu.open || uiBlocked()) return false;
      if (!window.BrixGame || BrixGame.state.phase !== 'playing') return false;
      aimCheck(true);
      return !!(aim.hit && aim.en);
    },
    /* ✅ v0.4.22: сундук-хранилище */
    chestAim: chestAim,                 // F наведён на сундук — вернуть его id (или null)
    workbenchAim: workbenchAim,         // ✅ v0.9.8: F наведён на верстак
    chestCont: chestCont,               // содержимое сундука ({item: count}) или null
    /* ✅ v0.10.0 СПАЛЬНЫЕ МЕШКИ: живые точки возрождения для карты смерти
       (gameworld рисует значки и возрождает по клику) */
    bagList: bagList,
    setChestCont: setChestCont,         // обновить содержимое (сервер главнее)
    chestLid: chestLid,                 // крышка: 1 открыть, 0 закрыть (анимация в tick)
    /* ✅ v0.4.44: печка + лестница */
    furnaceAim: furnaceAim,             // F наведён на печку — вернуть её id (или null)
    furnaceCont: furnaceCont,           // rec печки ({cont, on, ...}) или null
    setFurnaceState: setFurnaceState,   // сервер прислал 'fust' — обновить
    ladderAt: ladderAt,                 // зона лестницы под игроком (для залезания)
    /* ✅ v0.4.44: перебор печек для локальной плавки (соло/вкладки) */
    _furnaces: function (fn) { furnaceRecs.forEach(function (en) { fn(en.rec); }); },
    _furnacesDirty: function () { saveLocal(); },
    /* ✅ v0.4.28: ломание построек (хп + удары) */
    hitTargets: hitTargets,             // группы деталей для луча ЛКМ
    findPiece: findPiece,               // меш -> { id, ty }
    pieceInfo: pieceInfo,               // id -> { id, ty, group } (ХП-плашка)
    localHit: localHit,                 // локальный урон (соло/вкладки)
    setPieceHp: setPieceHp,             // ✅ v0.4.31: хп от сервера ('bhp') — для ХП-бара
    piecesInRadius: piecesInRadius,     // ✅ v0.4.41: детали в радиусе взрыва С4
    bulletBlock: bulletBlock,           // где пуля встречает постройку
    isUiBlocked: isUiBlocked,           // клавиатура замка/перелаз — гасят движение
    /* ✅ v0.9.4: СИСТЕМА УЛУЧШЕНИЯ (киянка + Z) */
    holdingHammer: holdingHammer,       // киянка в руках?
    toggleUpg: toggleUpg,               // Z с киянкой — колесо улучшений (true = обработано)
    isUpgOpen: function () { return upg.open; },
    upgClick: upgClick,                 // ЛКМ в колесе — улучшить
    upgAim: upgAim,                     // прицел на улучшаемую деталь (для подсказки)
    TIER_INFO: function () { return { TIER_HP: TIER_HP, TIER_NAME: TIER_NAME,
      UPG_COST: UPG_COST, UPG_PIECES: UPG_PIECES, tierOf: tierOf,
      upgCostSum: upgCostSum, buildMaxHpTier: buildMaxHpTier }; },
    applyUpgradeLook: applyUpgradeLook, // пересобрать деталь по уровню (тесты)
    onBupg: onBupg,                     // сервер прислал bupg
    applyUnl: applyUnl,                 // «какие замки я разгадал» из welcome
    findRec: findRec,
    doorCount: function () { var n = 0; doorEntries.forEach(function () { n++; }); return n; },
    /* внутренности для тестов (jsdom) */
    _test: function () {
      return {
        edgeRecs: edgeRecs, cellRecs: cellRecs, doorEntries: doorEntries,
        solidMeshes: solidMeshes, wallBoxes: wallBoxes, myUnl: myUnl,
        vault: function () { return vault; }, pad: pad,
        setVault: function (v) { vault = v; }, ownerKey: ownerKey,
        isOwner: isOwner, doorAuth: doorAuth, setDoorLocal: setDoorLocal,
        windowPlane: windowPlane, PIECES: PIECES,
        /* ✅ fix 0.4.11: план-функции и откат двери — для автотестов */
        planOnEdge: planOnEdge, planFoundation: planFoundation,
        planDoor: planDoor, planCeiling: planCeiling, fTop: fTop,
        toggleDoor: toggleDoor, lastTog: function () { return lastTog; },
        onBdenyD: onBdenyD, onBdoor: onBdoor, myNick: myNick,
        /* ✅ fix 0.4.12: клавиатура замка — тест потока клавиш F */
        openPad: openPad, closePad: closePad, padKeyDown: padKeyDown,
        interact: interact, onBdeny: onBdeny,
        /* ✅ v0.4.18: тесты очистки построек (bwipe/nofound-страховка) */
        onBwipe: onBwipe, removeGhostCell: removeGhostCell,
        purgeLocalBackup: purgeLocalBackup,   /* ✅ v0.5.26: зачистка при вайпе */
        /* ✅ v0.4.22: тесты сундука */
        chestRecs: chestRecs, applyChest: applyChest, planChest: planChest,
        chestAim: chestAim, chestCont: chestCont, setChestCont: setChestCont,
        chestLid: chestLid, removeRecord: removeRecord,
        serverEp: function () { return serverEp; },
        backupEp: function () { return backupEp; },
        pendingSnapshot: function () { return pendingSnapshot; },
        setInited: function (v) { inited = !!v; }
      };
    }
  };
})();
