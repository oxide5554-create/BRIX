/* ============================================================================
   BRIX — система частиц и обломков (порт из Wipe Day, v0.11.0)
   ----------------------------------------------------------------------------
   Два GPU-пула частиц (обычные + светящиеся), физические обломки-кубики,
   палитры эффектов по типу поверхности (дерево/камень/металл/земля/песок/...).
   Используется: ломание ресурсов (деревья/руда/кактусы), разрушение построек,
   красный дым аирдропа. API: window.BrixParticles
   ============================================================================ */
(function () {
  'use strict';
  if (!window.THREE) return;

  var TAU = Math.PI * 2;

  function rnd(a, b) { if (a == null) return Math.random(); if (b == null) { b = a; a = 0; } return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* мягкая круглая текстура для точечных частиц */
  var softTex = (function () {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.5, 'rgba(255,255,255,.5)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    var t = new THREE.CanvasTexture(c);
    return t;
  })();

  /* ---------- пул частиц: один THREE.Points + шейдер (размер/альфа на частицу) ---------- */
  function ParticleSys(n, additive, scene) {
    var g = new THREE.BufferGeometry();
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: softTex }, scale: { value: 600 } },
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;' +
        'void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/max(-mv.z,0.1); gl_Position=projectionMatrix*mv; vC=color; vA=alpha; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA;' +
        'void main(){ float a=texture2D(map,gl_PointCoord).a*vA; if(a<0.01) discard; gl_FragColor=vec4(vC,a); }'
    });
    this.pts = new THREE.Points(g, this.mat);
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 5;
    if (scene) scene.add(this.pts);
    this.list = []; this.free = [];
    for (var i = n - 1; i >= 0; i--) this.free.push(i);
    this.g = g;
    this.scene = scene;
  }

  ParticleSys.prototype.spawn = function (x, y, z, vx, vy, vz, color, life, size, grav, alpha) {
    if (!this.free.length) return;
    var i = this.free.pop();
    this._c.set(color);
    this.list.push({ i: i, x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, life: life, max: life, size: size, grav: grav == null ? 1 : grav, a0: alpha == null ? 1 : alpha });
    this.col[i * 3] = this._c.r; this.col[i * 3 + 1] = this._c.g; this.col[i * 3 + 2] = this._c.b;
  };
  ParticleSys.prototype._c = null;

  ParticleSys.prototype.update = function (dt) {
    var L = this.list;
    for (var k = L.length - 1; k >= 0; k--) {
      var p = L[k]; p.life -= dt;
      if (p.life <= 0) { this.size[p.i] = 0; this.alpha[p.i] = 0; this.free.push(p.i); L[k] = L[L.length - 1]; L.pop(); continue; }
      p.vy -= 9.8 * p.grav * dt;
      var dr = Math.pow(0.35, dt); p.vx *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.grav > 0.2) { // отскок от земли
        var h = this.groundAt(p.x, p.z);
        if (h != null && p.y < h) { p.y = h; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; }
      }
      var f = p.life / p.max;
      this.pos[p.i * 3] = p.x; this.pos[p.i * 3 + 1] = p.y; this.pos[p.i * 3 + 2] = p.z;
      this.size[p.i] = p.grav < 0 ? p.size * (1 + (1 - f) * 2.5) : p.size; // дым растёт
      this.alpha[p.i] = p.a0 * Math.min(1, f * 2.5);
    }
    this.g.attributes.position.needsUpdate = true;
    this.g.attributes.color.needsUpdate = true;
    this.g.attributes.size.needsUpdate = true;
    this.g.attributes.alpha.needsUpdate = true;
  };

  ParticleSys.prototype.groundAt = function (x, z) {
    var T = window.BrixTerrain;
    if (T && T.meshHeightAt) { var h = T.meshHeightAt(x, z); return h == null ? null : h; }
    return 0;
  };

  /* ---------- физические обломки (кубики с кувырками, максимум 140) ---------- */
  var chunkGeo = null, chunkMats = {}, chunks = [];
  function chunkMat(c) {
    return chunkMats[c] || (chunkMats[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true }));
  }
  function spawnChunks(scene, p, colors, n, size, spd) {
    if (!scene) return;
    if (!chunkGeo) chunkGeo = new THREE.BoxGeometry(1, 1, 1);
    spd = spd || 3.5;
    for (var k = 0; k < n; k++) {
      if (chunks.length > 140) { var old = chunks.shift(); scene.remove(old.m); }
      var col = Array.isArray(colors) ? pick(colors) : colors;
      var m = new THREE.Mesh(chunkGeo, chunkMat(col));
      var s = size * rnd(0.5, 1.2);
      m.scale.set(s * rnd(0.7, 1.4), s * rnd(0.5, 1), s * rnd(0.7, 1.4));
      m.position.set(p.x + rnd(-0.15, 0.15), p.y + rnd(-0.1, 0.15), p.z + rnd(-0.15, 0.15));
      m.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
      m.castShadow = size > 0.1;
      scene.add(m);
      chunks.push({ m: m, vx: rnd(-1, 1) * spd, vy: rnd(0.4, 1.3) * spd, vz: rnd(-1, 1) * spd, ax: rnd(-9, 9), az: rnd(-9, 9), life: rnd(2.2, 3.4), s0: m.scale.clone(), rest: false });
    }
  }
  function updateChunks(dt) {
    var T = window.BrixTerrain;
    for (var k = chunks.length - 1; k >= 0; k--) {
      var c = chunks[k], m = c.m; c.life -= dt;
      if (!c.rest) {
        c.vy -= 16 * dt;
        m.position.x += c.vx * dt; m.position.y += c.vy * dt; m.position.z += c.vz * dt;
        m.rotation.x += c.ax * dt; m.rotation.z += c.az * dt;
        var gy = (T && T.meshHeightAt) ? T.meshHeightAt(m.position.x, m.position.z) : 0;
        var g = (gy != null ? gy : 0) + m.scale.y * 0.5;
        if (m.position.y < g) {
          m.position.y = g;
          if (Math.abs(c.vy) < 1.2) c.rest = true;
          c.vy = Math.abs(c.vy) * 0.32; c.vx *= 0.55; c.vz *= 0.55; c.ax *= 0.5; c.az *= 0.5;
        }
        if (m.position.y < -1) c.rest = true;
      }
      if (c.life < 0.6) m.scale.copy(c.s0).multiplyScalar(Math.max(0.001, c.life / 0.6));
      if (c.life <= 0) { if (c.m.parent) c.m.parent.remove(m); chunks.splice(k, 1); }
    }
  }

  /* ---------- публичный API ---------- */
  var PS = null, PSA = null, _scene = null;
  var _pc = null;

  function ensure() {
    if (!_pc) _pc = new THREE.Color();
  }

  window.BrixParticles = {
    /* вызвать один раз после создания сцены */
    setScene: function (scene) {
      _scene = scene;
      ensure();
      if (!PS) { PS = new ParticleSys(3000, false, scene); PS._c = _pc; }
      if (!PSA) { PSA = new ParticleSys(1200, true, scene); PSA._c = _pc; }
    },
    scene: function () { return _scene; },
    /* одна частица: grav < 0 — поднимающийся дым, add — светящаяся */
    spawn: function (x, y, z, vx, vy, vz, color, life, size, grav, alpha, add) {
      if (!_pc) return;
      (add ? PSA : PS).spawn(x, y, z, vx, vy, vz, color, life, size, grav, alpha);
    },
    /* веер частиц из точки p = {x,y,z} */
    burst: function (p, n, color, spd, life, size, grav, add, up) {
      if (!_pc) return;
      for (var i = 0; i < n; i++) {
        window.BrixParticles.spawn(
          p.x, p.y, p.z,
          rnd(-1, 1) * spd, rnd(0.2, 1) * spd * (up || 1), rnd(-1, 1) * spd,
          color, life * rnd(0.6, 1.2), size * rnd(0.6, 1.3), grav, 1, add);
      }
    },
    /* обломки-кубики */
    chunks: function (p, colors, n, size, spd) {
      spawnChunks(_scene, p, colors, n, size, spd);
    },
    /* эффекты по типу поверхности (палитры из Wipe Day) */
    fx: {
      wood: function (p) { window.BrixParticles.burst(p, 8, 0x9c7a4c, 3, 0.9, 0.07, 1); window.BrixParticles.burst(p, 4, 0x6b5030, 2, 1.2, 0.05, 1); },
      stone: function (p) { window.BrixParticles.burst(p, 8, 0x8e8b84, 3.5, 0.8, 0.06, 1); window.BrixParticles.burst(p, 5, 0xffd080, 5, 0.25, 0.05, 1, true); window.BrixParticles.burst(p, 2, 0x9a968d, 0.6, 1.2, 0.5, -0.05); },
      metal: function (p) { window.BrixParticles.burst(p, 10, 0xffc070, 6, 0.3, 0.05, 1, true); },
      blood: function (p) { window.BrixParticles.burst(p, 10, 0x7a0e08, 2.5, 0.8, 0.07, 1); window.BrixParticles.burst(p, 3, 0x5a0a06, 0.8, 0.8, 0.25, 0.3); },
      dirt: function (p) { window.BrixParticles.burst(p, 8, 0x6b5a42, 2.5, 0.9, 0.08, 1); window.BrixParticles.burst(p, 3, 0x8a7a60, 0.6, 1.5, 0.6, -0.04); },
      sand: function (p) { window.BrixParticles.burst(p, 10, 0xc2b083, 2.5, 0.8, 0.07, 1); },
      water: function (p) { window.BrixParticles.burst(p, 14, 0xd8eef0, 2.2, 0.8, 0.1, 1, false, 2.5); },
      snow: function (p) { window.BrixParticles.burst(p, 10, 0xffffff, 2, 0.8, 0.08, 1); },
      leaf: function (p) { window.BrixParticles.burst(p, 8, 0x4a7a2e, 2.2, 1.1, 0.06, 0.6); window.BrixParticles.burst(p, 4, 0x35591e, 1.6, 1.4, 0.05, 0.5); }
    },
    /* «добивание»: большой финальный взрыв частиц + обломки (уничтожение ресурса/постройки) */
    finish: function (p, kind) {
      var pal = {
        wood: [0x9c7a4c, 0x6b5030, 0xb89868],
        stone: [0x8a877f, 0x6c6962, 0xb0ada5],
        metal: [0x6d7075, 0x8a4a2a],
        cactus: [0x4f7a3a, 0x3d6128]
      }[kind] || [0x8e8b84, 0x6c6962];
      window.BrixParticles.burst(p, 25, kind === 'stone' ? 0x8e8b84 : pal[0], 4, 1.2, 0.12, 1);
      window.BrixParticles.burst(p, 10, pal[1] || 0x9a968d, 1, 2, 1, -0.03);
      window.BrixParticles.chunks(p, pal, 10, 0.28, 3.6);
    },
    /* обновление каждый кадр */
    tick: function (dt) {
      if (PS) PS.update(dt);
      if (PSA) PSA.update(dt);
      updateChunks(dt);
    },
    reset: function () {
      if (PS) { PS.list.length = 0; PS.size.fill(0); PS.alpha.fill(0); PS.free.length = 0; for (var i = PS.n - 1; i >= 0; i--) PS.free.push(i); }
      if (PSA) { PSA.list.length = 0; PSA.size.fill(0); PSA.alpha.fill(0); PSA.free.length = 0; for (var j = PSA.n - 1; j >= 0; j--) PSA.free.push(j); }
      for (var k = chunks.length - 1; k >= 0; k--) { if (chunks[k].m.parent) chunks[k].m.parent.remove(chunks[k].m); }
      chunks.length = 0;
    }
  };
})();
