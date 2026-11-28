// ============================================================
//  brix • js/game/sfx.js
//  Игровые звуки (WebAudio): сэмплы из репозитория — рубка дерева,
//  падение дерева. Подход как в SoundManager репозитория, но без
//  позиционирования — хватает громкости и случайного pitch.
//  Контекст создаётся по первому жесту пользователя.
// ============================================================
window.BrixSfx = (function () {
  'use strict';

  var ctx = null;
  var master = null;
  var buffers = {};
  var pending = {};

  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 1;
      master.connect(ctx.destination);
      // догружаем то, что запросили до инициализации
      Object.keys(pending).forEach(function (name) {
        load(name, pending[name]);
      });
      pending = {};
    } catch (e) {
      ctx = null;
    }
  }

  /** Предзагрузка сэмпла (можно вызывать до init) */
  function load(name, url) {
    if (!ctx) { pending[name] = url; return; }
    // 1) встроенный сэмпл (js/game/embeddata.js) — работает даже без сервера
    var base = url.split('/').pop();
    var embedded = window.BrixEmbed && window.BrixEmbed.sounds && window.BrixEmbed.sounds[base];
    var bytes = embedded
      ? Promise.resolve(window.BrixEmbed.b64ab(embedded))
      : fetch(url).then(function (r) {
          if (!r.ok) throw new Error('sfx ' + r.status);
          return r.arrayBuffer();
        });
    bytes
      .then(function (ab) { return ctx.decodeAudioData(ab); })
      .then(function (buf) { buffers[name] = buf; })
      .catch(function () { buffers[name] = null; });
  }

  /**
   * Проиграть сэмпл.
   * @param {string} name
   * @param {{volume?:number, rate?:number, jitter?:number, loop?:boolean}} opts
   *   ✅ v0.9.2: loop=true — зациклить (источник вернуть, stop() на вызывающем;
   *   громкость НЕ затухает — затухание делает вызывающий через context())
   */
  function play(name, opts) {
    opts = opts || {};
    if (!ctx || !buffers[name]) return;
    if (ctx.state === 'suspended') ctx.resume();
    var t0 = ctx.currentTime;
    var src = ctx.createBufferSource();
    src.buffer = buffers[name];
    var jitter = opts.jitter !== undefined ? opts.jitter : 0.06;
    src.playbackRate.value = (opts.rate || 1) + (Math.random() * 2 - 1) * jitter;
    var g = ctx.createGain();
    var vol = opts.volume !== undefined ? opts.volume : 0.8;
    g.gain.setValueAtTime(vol, t0);
    if (opts.loop) {
      src.loop = true;
      /* луп громкость держит ровно — дистанцию/стоп ведёт вызывающий */
    } else {
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol * 0.25), t0 + src.buffer.duration);
    }
    src.connect(g); g.connect(master);
    src.start(t0);
    return src;
  }

  /* ✅ v0.9.2: доступ к контексту — для ЛУПОВ с плавной громкостью
     (гул переработчика: свой GainNode, дистанционное затухание по кадру,
     клик-free старт/стоп через linearRamp — как у дождя precipitation.js) */
  function context() {
    return (ctx && master) ? { ctx: ctx, master: master } : null;
  }

  /* ✅ v0.9.2: декодированный буфер сэмпла — чтобы собрать ЛУП со своим
     GainNode (BrixSfx.play возвращает источник без доступа к громкости) */
  function buffer(name) {
    return ctx ? (buffers[name] || null) : null;
  }

  function setEnabled(v) {
    if (master) master.gain.value = v ? 1 : 0;
  }

  return { init: init, load: load, play: play, context: context,
    buffer: buffer, setEnabled: setEnabled };
})();
