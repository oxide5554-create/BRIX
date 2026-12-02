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

  /* ============================================================
     ✅ v0.11.0 ШАГИ (порт SFX.step из Wipe Day): синтез БЕЗ сэмплов —
     короткие шумовые/тоновые всплески по поверхности. surf:
     'grass' | 'sand' | 'snow' | 'gravel' | 'wood'; mul 0.6 шаг / 1 бег.
     Шаги слышны и у других игроков — потому что звук идёт из мира
     локального игрока (в BRIX чужие шаги не синхронизируются)
     ============================================================ */
  function step(surf, mul) {
    if (!ctx || ctx.state === 'suspended') { if (ctx) ctx.resume(); else return; }
    mul = mul || 0.6;
    var t0 = ctx.currentTime;
    var g = ctx.createGain();
    g.connect(master);
    var out = g;
    /* helper: полосовой шум */
    function nz(type, f, dur, vol, q) {
      var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      var b = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = b.getChannelData(0);
      var last = 0;
      for (var i = 0; i < len; i++) {
        var w = Math.random() * 2 - 1;
        if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
        else d[i] = w;
      }
      var src = ctx.createBufferSource();
      src.buffer = b;
      var fl = ctx.createBiquadFilter();
      fl.type = type === 'brown' ? 'lowpass' : (type === 'highpass' ? 'highpass' : 'bandpass');
      fl.frequency.value = f;
      if (q) fl.Q.value = q;
      var gg = ctx.createGain();
      gg.gain.setValueAtTime(vol, t0);
      gg.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(fl); fl.connect(gg); gg.connect(out);
      src.start(t0);
    }
    /* helper: короткий тон (деревянный стук) */
    function tn(f, f2, dur, vol) {
      var o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t0);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
      var gg = ctx.createGain();
      gg.gain.setValueAtTime(vol, t0);
      gg.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(gg); gg.connect(out);
      o.start(t0); o.stop(t0 + dur + 0.02);
    }
    if (surf === 'wood') {
      tn(150, 100, 0.08, 0.22 * mul);
      nz('bandpass', 900, 0.05, 0.12 * mul, 1.5);
    } else if (surf === 'sand') {
      nz('highpass', 2000, 0.13, 0.10 * mul);
    } else if (surf === 'snow') {
      nz('brown', 500, 0.14, 0.13 * mul);
      nz('highpass', 2600, 0.05, 0.05 * mul);
    } else if (surf === 'gravel') {
      nz('bandpass', 1700, 0.06, 0.13 * mul, 2);
      nz('brown', 500, 0.06, 0.08 * mul);
    } else { // grass / dirt
      nz('brown', 800, 0.11, 0.13 * mul);
      nz('highpass', 3000, 0.05, 0.04 * mul);
    }
  }

  return { init: init, load: load, play: play, context: context,
    buffer: buffer, setEnabled: setEnabled, step: step };
})();
