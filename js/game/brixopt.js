// ============================================================
//  brix • js/game/brixopt.js — OPTIMIZAZ ЗАГРУЗЧИК (v0.9.5)
//  Подключает Rust-ядро optimization.rs, скомпилированное в
//  assets/wasm/brixopt.wasm. Если файла нет (пользователь не
//  собрал/не положил) — ВСЁ работает на JS-фолбэке с той же
//  математикой: игра не ломается никогда.
//
//  API:  BrixOpt.ready            — true, если WASM активен
//        BrixOpt.abi()            — версия формата (0x00090500)
//        BrixOpt.scan(xs, zs, hidden, skip, n, px, pz, far2, near2, out)
//            — скан LOD-записей: out[i] = 0|1(скрыть)|2(показать),
//              возвращает число записей, требующих записи матриц
//        BrixOpt.cull(xs, zs, n, px, pz, r2, out)
//            — куллинг кластеров: out[i] = 0|1 (visible)
//  Все массивы — типизированные (Float32Array / Uint8Array).
// ============================================================
window.BrixOpt = (function () {
  'use strict';

  var ABI = 0x00090500;        // 1:1 с optimization.rs
  var exports = null;          // WASM-экспорты
  var wasmMem = null;          // WASI-free линейная память

  /* ---------- WASM-ПУТЬ ---------- */

  function wasmScan(xs, zs, hidden, skip, n, px, pz, far2, near2, out) {
    var e = exports;
    var xsP = 0, zsP = 0, hidP = 0, skpP = 0, outP = 0;
    try {
      xsP = e.brixopt_alloc(n << 2);
      zsP = e.brixopt_alloc(n << 2);
      outP = e.brixopt_alloc(n);
      if (!xsP || !zsP || !outP) return jsScan(xs, zs, hidden, skip, n, px, pz, far2, near2, out);
      var f32 = new Float32Array(wasmMem.buffer, xsP, n);
      f32.set(xs);
      var f32b = new Float32Array(wasmMem.buffer, zsP, n);
      f32b.set(zs);
      if (hidden) {
        hidP = e.brixopt_alloc(n);
        if (!hidP) return jsScan(xs, zs, hidden, skip, n, px, pz, far2, near2, out);
        new Uint8Array(wasmMem.buffer, hidP, n).set(hidden);
      }
      if (skip) {
        skpP = e.brixopt_alloc(n);
        if (!skpP) return jsScan(xs, zs, hidden, skip, n, px, pz, far2, near2, out);
        new Uint8Array(wasmMem.buffer, skpP, n).set(skip);
      }
      var dirty = e.brixopt_scan(xsP, zsP, hidP, skpP, n, px, pz, far2, near2, outP);
      out.set(new Uint8Array(wasmMem.buffer, outP, n));
      return dirty;
    } catch (eW) {
      return jsScan(xs, zs, hidden, skip, n, px, pz, far2, near2, out);
    } finally {
      // bump-аллокатор: освобождаем весь буфер разом (быстро и просто)
      try { if (xsP) e.brixopt_free(xsP, n << 2); if (zsP) e.brixopt_free(zsP, n << 2); } catch (eF) {}
      try { if (outP) e.brixopt_free(outP, n); if (hidP) e.brixopt_free(hidP, n); if (skpP) e.brixopt_free(skpP, n); } catch (eF2) {}
    }
  }

  function wasmCull(xs, zs, n, px, pz, r2, out) {
    var e = exports;
    try {
      var xsP = e.brixopt_alloc(n << 2), zsP = e.brixopt_alloc(n << 2), outP = e.brixopt_alloc(n);
      if (!xsP || !zsP || !outP) return jsCull(xs, zs, n, px, pz, r2, out);
      new Float32Array(wasmMem.buffer, xsP, n).set(xs);
      new Float32Array(wasmMem.buffer, zsP, n).set(zs);
      e.brixopt_cull(xsP, zsP, n, px, pz, r2, outP);
      out.set(new Uint8Array(wasmMem.buffer, outP, n));
      return 1;
    } catch (eW) {
      return jsCull(xs, zs, n, px, pz, r2, out);
    } finally {
      try { if (xsP) e.brixopt_free(xsP, n << 2); if (zsP) e.brixopt_free(zsP, n << 2); if (outP) e.brixopt_free(outP, n); } catch (eF) {}
    }
  }

  /* ---------- JS-ФОЛБЭК (та же математика — optimization.rs) ---------- */

  function jsScan(xs, zs, hidden, skip, n, px, pz, far2, near2, out) {
    var dirty = 0;
    for (var i = 0; i < n; i++) {
      if (skip && skip[i]) { out[i] = 0; continue; }
      var dx = xs[i] - px, dz = zs[i] - pz;
      var dd = dx * dx + dz * dz;
      var wasHidden = hidden ? hidden[i] !== 0 : false;
      if (!wasHidden && dd > far2) { out[i] = 1; dirty++; }
      else if (wasHidden && dd < near2) { out[i] = 2; dirty++; }
      else out[i] = 0;
    }
    return dirty;
  }

  function jsCull(xs, zs, n, px, pz, r2, out) {
    for (var i = 0; i < n; i++) {
      var dx = xs[i] - px, dz = zs[i] - pz;
      out[i] = (dx * dx + dz * dz < r2) ? 1 : 0;
    }
    return 1;
  }

  /* ---------- ЗАГРУЗКА ---------- */

  function load(url) {
    if (!window.WebAssembly || !window.fetch) {
      finish(false);
      return;
    }
    fetch(url)
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(function (b) { return WebAssembly.instantiate(new Uint8Array(b)); })
      .then(function (res) {
        var e = res.instance.exports;
        if (!e || typeof e.brixopt_scan !== 'function' || e.brixopt_abi() !== ABI) {
          finish(false);
          return;
        }
        exports = e;
        wasmMem = e.memory;
        api.ready = true;
        finish(true);
      })
      .catch(function () { finish(false); });
  }

  var _done = false;
  function finish(ok) {
    if (_done) return;
    _done = true;
    console.log('[BrixOpt] ' + (ok
      ? 'OPTIMIZAZ: Rust-ядро (WASM) активно — тяжёлые циклы ушли в wasm'
      : 'OPTIMIZAZ: WASM не найден — работаю на JS-фолбэке (та же математика)'));
  }

  var api = {
    ready: false,
    abi: function () { return ABI; },
    scan: function (xs, zs, hidden, skip, n, px, pz, far2, near2, out) {
      if (exports) return wasmScan(xs, zs, hidden, skip, n, px, pz, far2, near2, out);
      return jsScan(xs, zs, hidden, skip, n, px, pz, far2, near2, out);
    },
    cull: function (xs, zs, n, px, pz, r2, out) {
      if (exports) return wasmCull(xs, zs, n, px, pz, r2, out);
      return jsCull(xs, zs, n, px, pz, r2, out);
    }
  };

  /* путь как у остальных ассетов (версия для кеша) */
  var url = window.BrixAsset
    ? window.BrixAsset('assets/wasm/brixopt.wasm')
    : 'assets/wasm/brixopt.wasm';
  load(url);

  return api;
})();
