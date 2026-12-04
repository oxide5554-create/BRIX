// ============================================================
//  brix • js/game/firstperson.js
//  РУКИ ОТ 1-ГО ЛИЦА
// ============================================================
window.BrixFirstPerson = (function () {
'use strict';
var D = Math.PI / 180;

var GRIP = { sS: 0.52, sC: 1.0, sT: 0.8, sG: 0.14, sX: 0.72, sP: 0.032, sR: 90, tilt: 12 };
var ARMS_SCALE = 1.4;

var AXE_TARGET_LEN = 0.84;
var AXE_YAW = 0;

var GRIP_SPICK = Object.assign({}, GRIP);
var SPICK_TARGET_LEN = 0.84;
var SPICK_YAW = 0;

var GRIP_PICKAXE = Object.assign({}, GRIP);
var PICKAXE_TARGET_LEN = 0.84;
var PICKAXE_PIVOT_Y = 0;
var PICKAXE_YAW = 0;

var GRIP_IRONAXE = Object.assign({}, GRIP);
var IRON_AXE_TARGET_LEN = 0.84;
var IRON_AXE_YAW = 180;

var GRIP_MACE = Object.assign({}, GRIP);

var TORCH_URL = 'assets/models/torch.glb';
var GRIP_TORCH = Object.assign({}, GRIP, { tilt: 6 });
var TORCH_TARGET_LEN = 0.80;
var TORCH_YAW = 0;
var TORCH = { len: TORCH_TARGET_LEN, yaw: TORCH_YAW };

var HAMMER = { len: 0.55, yaw: 0 };

var C4_URL = 'assets/models/c4.glb';
var C4 = {
  len: 0.30,
  ox: 0, oy: 0.02, oz: 0,
  pitch: -22,
  yaw: 180,
  roll: 0
};
var C4 = window.BrixFirstPersonC4Fix || C4;
var C4G = {
  lr: -2.05,
  lu: 0.02,
  lf: 0.06,
  lwrap: 0.85,
  lcurl: 0.85,
  lthumb: 0.40
};

/* Бур: левая рука спереди как цевьё, правая сзади на рукояти, без растяжения рук */
var DRILL_URL = 'assets/models/drill.glb';
var DRILL_UNTILT_RAW = 0;
var DRILL = {
  len: 0.86,
  ox: 0.16,
  oy: -0.24,
  oz: 0.54,
  pitch: 6,
  untilt: DRILL_UNTILT_RAW,
  yaw: 4,
  roll: 0,
  push: 0.14,
  shake: 0.85,
  wrK: 0.35,
  lift: 0.008,
  palmTilt: 0.04,
  rcurl: 0.90,
  rthumb: 0.52,
  lcurl: 0.90,
  lthumb: 0.48
};

/* Шприц: две руки, правая держит шприц, левая подставляется и принимает укол */
var SYRINGE_URL = 'assets/models/syringe.glb';
var SYR2 = {
  scale: 1.0,
  gx: 0.48,
  gn: 0.025,
  tip: 0.08,
  roll: 0,
  press: 0.035,
  siteFrac: 0.78,
  siteUp: 0.015,
  hover: 0.055,
  pen: 0.016
};
var SYR_HEAL_T = 3.45;
var SYR_NEEDLE_T = 2.5;

var PLAYER_URL = 'assets/models/player_claude.glb';
var AXE_URL = 'assets/models/stone_axe.glb';
var SPICK_URL = 'assets/models/stone_pickaxe.glb';
var PICKAXE_URL = 'assets/models/pickaxe.glb';
var IRON_AXE_URL = 'assets/models/iron_axe.glb';

var REVOLVER_URL = 'assets/models/revolver.glb';
var REV = {
  len: 0.36,
  palm: 0.62,
  palmN: 0.03,
  ox: 0, oy: 0, oz: 0,
  pitch: -3,
  yaw: 0,
  roll: 0,
  flip: false,
  upDown: false,
  left: true,
  lr: -0.65,
  lu: -0.05,
  lf: 0.10,
  lwrap: 0.30,
  lcurl: 0.80,
  lthumb: 0.25
};
var RV = { rx: 0.15, ry: 0.05, rz: 0.62 };

var SHOTGUN_URL = 'assets/models/shotgun.glb';
var SGN = {
  len: 0.70,
  palm: 0.62,
  palmN: 0.03,
  ox: 0, oy: 0, oz: 0,
  pitch: -3,
  yaw: 0,
  roll: 0,
  flip: false,
  upDown: false,
  left: false,
  lr: -0.12,
  lu: 0.5,
  lf: 2.0,
  lwrap: 0.55,
  lcurl: 0.85,
  lthumb: 0.30
};

var RIFLE_URL = 'assets/models/ak47.glb';
var GRIP_AK = {
  sS: 0.840,
  sX: 0.890,
  sP: 0.054,
  sR: 0.0
};
var GRIP_AK_LEFT = {
  yPref: -1.85,
  yRear: -1.30,
  zCenter: 0.40,
  fingerAng: 50,
  palmTilt: 0.30,
  palmThick: 0.20,
  palmFrac: 0.50,
  curl: 0.55,
  thumb: 0.25,
  twistShare: 0.5
};
var ADS_AK = {
  rear:   { y: -1.80, z: 1.10 },
  front:  { y: -4.40, z: 1.12 },
  anchor: { y: -4.40, z: 1.04 },
  dist:   0.98,
  adsScale: 1.0,
  fov:    58,
  speed:  12
};
var AK_HALFH = 0.40;
var AK_HALFW = 0.19;
var AK_RELOAD_DUR = 2.6;

var TP_URL = 'assets/models/thompson.glb';
var TP_LEN = 0.78;
var TP_GRIP_PT = { x: -100, y: 92, z: 106.2 };
var GRIP_TP = {
  sS: 0.82,
  sX: 0.89,
  sP: 0.054,
  sR: 0.0
};
var GRIP_TP_LEFT = {
  yPref: -146,
  yRear: -118,
  zCenter: 6,
  ads: {
    yPref: -146,
    yRear: -118,
    zCenter: 6
  },
  fingerAng: 55,
  palmTilt: 0.35,
  palmThick: 0.12,
  palmFrac: 0.50,
  curl: 0.80,
  thumb: 0.40,
  twistShare: 0.5
};
var ADS_TP = {
  rear:   { y: -12,  z: 65 },
  front:  { y: -315, z: 64 },
  anchor: { y: -315, z: 64 },
  dist:   0.98,
  adsScale: 1.0,
  fov:    58,
  speed:  12
};
var TP_HALFH = 7.5;
var TP_HALFW = 7.7;
var TP_RELOAD_DUR = 2.8;

var RIFLE_CFGS = {
  ak: {
    grip: GRIP_AK, left: GRIP_AK_LEFT, ads: ADS_AK,
    halfH: AK_HALFH, halfW: AK_HALFW, reloadDur: AK_RELOAD_DUR, len: 0.85
  },
  tp: {
    grip: GRIP_TP, left: GRIP_TP_LEFT, ads: ADS_TP,
    halfH: TP_HALFH, halfW: TP_HALFW, reloadDur: TP_RELOAD_DUR, len: TP_LEN
  }
};

var AK_SWAY = {
  yaw: 2.8, pitch: 1.8, drop: 0.022,
  maxV: 7.5, maxYaw: 7.5, maxPitch: 5.5, smooth: 10
};
var AK_DEP = { dur: 0.52, drop: 0.38, pitch: 44, yaw: 14, roll: 8 };
var AK_HOLD = { dur: 0.48, drop: 0.38, pitch: 44, yaw: 14, roll: 8 };
var AK_RECOIL_PATTERN = [
  [0.0, 1.0], [0.8, 0.7], [0.3, 1.0], [-0.9, 0.6],
  [-0.4, 1.0], [1.0, 0.5], [0.5, 0.9], [-0.7, 0.8]
];

var FIDLE_AK = {
  hy: 0, sx: 0, sy: 0, hx: 0,
  ltx: 0, ltk: 0, rtx: 0, rtk: 0,
  rx: 0.230, ry: 0.290, rz: 0.500,
  rphi: 0.0, ryaw: 5, roll: 90,
  curl: 0.500, thumb: 0.280,
  lx: 0.450, ly: 0.300, lz: 0.950,
  lcurl: 0.450,
  gw: 0, gyaw: 0, gpitch: 0, groll: 0,
  ppitch: 0, pyaw: 0, proll: 0,
  ox: 0, oy: 0, oz: 0,
  ljx: 0, ljy: 0, ljz: 0,
  ads: 0
};

var F_RUN_AK = Object.assign({}, FIDLE_AK, {
  rx: -0.12, ry: -0.04, rz: 0.38,
  gw: 1, gyaw: -22, gpitch: 38, groll: 0,
  curl: 0.85, thumb: 0.60,
  sx: 3, sy: -4
});

var FIDLE_TP = Object.assign({}, FIDLE_AK, {
  rx: 0.10, ry: 0.29, rz: 0.37,
  sy: -16,
  rphi: 0, ryaw: 0,
  curl: 0.82, thumb: 0.30,
  idx: 0.35,
  gw: 1, gyaw: 0, gpitch: 0, groll: 0
});

var F_RUN_TP = Object.assign({}, F_RUN_AK, {
  idx: 0.35
});

var HANDS_CAM_POS = null;
var HANDS_CAM_TARGET = null;
var CAM_TARGET_Y = 1.0;

function fitToolLikeAxe(proto, targetLen) {
  proto.updateMatrixWorld(true);
  var inv = proto.matrixWorld.clone().invert();
  var P = [], v = new THREE.Vector3();
  proto.traverse(function (o) {
    if (!(o.isMesh && o.geometry && o.geometry.attributes.position)) return;
    var a = o.geometry.attributes.position;
    var m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    for (var i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(m);
      P.push(v.x, v.y, v.z);
    }
  });
  var n = P.length / 3;
  if (n < 4) return;
  var mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (var i2 = 0; i2 < n; i2++) {
    for (var k = 0; k < 3; k++) {
      var c = P[i2 * 3 + k];
      if (c < mn[k]) mn[k] = c;
      if (c > mx[k]) mx[k] = c;
    }
  }
  var size = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
  var L = size.indexOf(Math.max(size[0], size[1], size[2]));
  if (size[L] < 1e-6) return;
  var o1 = (L + 1) % 3, o2 = (L + 2) % 3;
  var span = function (lo, hi) {
    var a = [Infinity, Infinity], b = [-Infinity, -Infinity];
    for (var j = 0; j < n; j++) {
      var f = (P[j * 3 + L] - mn[L]) / size[L];
      if (f < lo || f > hi) continue;
      var x1 = P[j * 3 + o1], x2 = P[j * 3 + o2];
      if (x1 < a[0]) a[0] = x1;
      if (x1 > b[0]) b[0] = x1;
      if (x2 < a[1]) a[1] = x2;
      if (x2 > b[1]) b[1] = x2;
    }
    return [b[0] - a[0], b[1] - a[1]];
  };
  var lowS = span(0, 0.25), highS = span(0.75, 1);
  var headHigh = Math.max(highS[0], highS[1]) >= Math.max(lowS[0], lowS[1]);
  var headS = headHigh ? highS : lowS;
  var latAxis = headS[0] >= headS[1] ? o1 : o2;
  var ex = new THREE.Vector3().setComponent(latAxis, 1);
  var ey = new THREE.Vector3().setComponent(L, headHigh ? 1 : -1);
  var ez = new THREE.Vector3().crossVectors(ex, ey);
  proto.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, ey, ez).transpose());
  var sc = targetLen / size[L];
  proto.scale.setScalar(sc);
  var endV = headHigh ? mn[L] : mx[L];
  var end = new THREE.Vector3(), cnt = 0, s1 = 0, s2 = 0;
  for (var j2 = 0; j2 < n; j2++) {
    var f2 = (P[j2 * 3 + L] - mn[L]) / size[L];
    if ((headHigh && f2 <= 0.08) || (!headHigh && f2 >= 0.92)) {
      s1 += P[j2 * 3 + o1]; s2 += P[j2 * 3 + o2]; cnt++;
    }
  }
  end.setComponent(L, endV);
  end.setComponent(o1, cnt ? s1 / cnt : 0);
  end.setComponent(o2, cnt ? s2 / cnt : 0);
  proto.position.copy(end.multiplyScalar(sc).applyQuaternion(proto.quaternion).negate());
  proto.updateMatrixWorld(true);
}

function collectPoints(proto) {
  proto.updateMatrixWorld(true);
  var inv = proto.matrixWorld.clone().invert();
  var P = [], v = new THREE.Vector3();
  proto.traverse(function (o) {
    if (!(o.isMesh && o.geometry && o.geometry.attributes.position)) return;
    var a = o.geometry.attributes.position;
    var m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    for (var i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(m);
      P.push(v.x, v.y, v.z);
    }
  });
  return P;
}

function fitGun(proto, flip, upDown) {
  var P = collectPoints(proto), n = P.length / 3;
  if (n < 4) return false;
  var mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (var i = 0; i < n; i++) {
    for (var k = 0; k < 3; k++) {
      var c = P[i * 3 + k];
      if (c < mn[k]) mn[k] = c;
      if (c > mx[k]) mx[k] = c;
    }
  }
  var size = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
  var ord = [0, 1, 2].sort(function (a, b) { return size[b] - size[a]; });
  var L = ord[0], H = ord[1];
  if (size[L] < 1e-6 || size[H] < 1e-6) return false;
  var endStat = function (lo, hi) {
    var hmin = Infinity, hmax = -Infinity, hs = 0, cnt = 0;
    for (var j = 0; j < n; j++) {
      var f = (P[j * 3 + L] - mn[L]) / size[L];
      if (f < lo || f > hi) continue;
      var h = P[j * 3 + H];
      if (h < hmin) hmin = h;
      if (h > hmax) hmax = h;
      hs += h; cnt++;
    }
    return { ext: cnt ? hmax - hmin : 0, mean: cnt ? hs / cnt : 0 };
  };
  var lowEnd = endStat(0, 0.28), highEnd = endStat(0.72, 1);
  var gripLow0 = lowEnd.ext >= highEnd.ext;
  var g0 = gripLow0 ? lowEnd : highEnd, m0 = gripLow0 ? highEnd : lowEnd;
  var sH = g0.mean < m0.mean ? 1 : -1;
  if (upDown) sH = -sH;
  var gripLow = flip ? !gripLow0 : gripLow0;
  var sL = gripLow ? 1 : -1;
  var gLo = gripLow ? 0 : 0.72, gHi = gripLow ? 0.28 : 1;
  var G = new THREE.Vector3(), gc = 0;
  for (var j2 = 0; j2 < n; j2++) {
    var f2 = (P[j2 * 3 + L] - mn[L]) / size[L];
    if (f2 < gLo || f2 > gHi) continue;
    var hh = P[j2 * 3 + H];
    var u = sH > 0 ? (hh - mn[H]) / size[H] : (mx[H] - hh) / size[H];
    if (u > 0.5) continue;
    G.x += P[j2 * 3]; G.y += P[j2 * 3 + 1]; G.z += P[j2 * 3 + 2]; gc++;
  }
  if (gc) G.multiplyScalar(1 / gc);
  else G.set((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2);
  var ex = new THREE.Vector3().setComponent(L, sL);
  var ey = new THREE.Vector3().setComponent(H, sH);
  var ez = new THREE.Vector3().crossVectors(ex, ey);
  proto.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, ey, ez).transpose());
  var sc = 1 / size[L];
  proto.scale.setScalar(sc);
  proto.position.copy(G.multiplyScalar(sc).applyQuaternion(proto.quaternion).negate());
  proto.updateMatrixWorld(true);
  return true;
}

var IDLE = {
  hy: 0, sx: 2, sy: 0, hx: 0,
  ltx: 4, ltk: 6, rtx: -3, rtk: 8,
  rx: 0.22, ry: -0.62, rz: 0.5, rphi: 28, ryaw: 6, roll: 90, curl: 0.9, thumb: 0.8,
  lx: -0.25, ly: -0.85, lz: 0.12, lcurl: 0.35
};

var FIDLE_AXE = Object.assign({}, IDLE, {
  sx: 0, hx: 0,
  rx: 0.12, ry: 0.08, rz: 0.8, rphi: 35, ryaw: 8, roll: 90, curl: 0.92,
  lx: -0.1, ly: -0.05, lz: 0.72, lcurl: 0.35
});

var FIDLE_MACE = Object.assign({}, FIDLE_AXE, {
  rx: 0.16, ry: 0.10, rz: 0.66, rphi: 30, curl: 0.95
});

var FIDLE_TORCH = Object.assign({}, FIDLE_AXE, {
  rx: 0.16, ry: 0.10, rz: 0.64, rphi: 22, roll: 90, curl: 0.88
});

var FIDLE_C4 = Object.assign({}, IDLE, {
  sx: 0, hx: 0,
  rx: 0.22, ry: 0.28, rz: 0.74, rphi: 0, ryaw: 0, roll: 90,
  curl: 0.88, thumb: 0.48,
  lx: -0.22, ly: 0.28, lz: 0.74, lcurl: 0.88
});

/* Стойка для бура: правая сзади на рукояти, левая впереди на корпусе (как цевьё) */
var FIDLE_DRILL = Object.assign({}, IDLE, {
  sx: 0, hx: 0,
  rx: 0.12, ry: -0.12, rz: 0.54, rphi: 0, ryaw: 0, roll: 90,
  curl: 0.90, thumb: 0.52,
  lx: -0.12, ly: 0.04, lz: 0.70, lcurl: 0.90, lthumb: 0.48
});

/* Стойка шприца: две руки, правая держит шприц, левая рядом в кадре */
var FIDLE_SYR = Object.assign({}, IDLE, {
  sx: 0, hx: 0,
  rx: 0.14, ry: 0.16, rz: 0.56, rphi: 0, ryaw: 0, roll: 90,
  curl: 0.68, thumb: 0.55,
  lx: -0.14, ly: 0.06, lz: 0.58, lcurl: 0.35
});

var FIDLE_PICK = Object.assign({}, FIDLE_AXE, {
  rx: 0.02, ry: 0.02, rz: 0.52,
  curl: 0.95
});

var FIDLE_REV = Object.assign({}, IDLE, {
  sx: 0, hx: 0,
  rx: RV.rx, ry: RV.ry, rz: RV.rz, rphi: 0, ryaw: 0, roll: 90, curl: 0.95, thumb: 0.95,
  lx: 0, ly: 0, lz: 0, lcurl: 0.65
});

/* Прицеливание на ПКМ для револьвера и дробовика (как прицел дробовика) */
var FPOSE_AIM = Object.assign({}, FIDLE_REV, {
  rx: -0.10, ry: RV.ry + 0.36, rz: RV.rz + 0.14,
  rphi: 0, ryaw: 0, curl: 1, thumb: 1,
  lcurl: 0.78, sx: -2, sy: 6
});

var F_RUN_GUN = Object.assign({}, FIDLE_REV, {
  rx: -0.02, ry: 0.16, rz: 0.44, rphi: 0, ryaw: 0, curl: 1, thumb: 1,
  lcurl: 0.72
});

function lerpP(a, b, t) {
  var o = {};
  for (var k in a) {
    o[k] = (typeof a[k] === 'number' && typeof b[k] === 'number')
      ? a[k] + (b[k] - a[k]) * t
      : a[k];
  }
  return o;
}

var mk = function (base) {
  return function (t, p, e) { return { t: t, p: Object.assign({}, base, p), e: e }; };
};

var k1Axe = mk(FIDLE_AXE);
var k1Pick = mk(FIDLE_PICK);
var k1Rev = mk(FIDLE_REV);
var k1Sg = mk(FIDLE_REV);
var k1C4 = mk(FIDLE_C4);
var k1Syr = mk(FIDLE_SYR);
var k1Torch = mk(FIDLE_TORCH);
var k1Hammer = mk(FIDLE_MACE);
var k1Drill = mk(FIDLE_DRILL);
var k1Ak = mk(FIDLE_AK);
var k1Tp = mk(FIDLE_TP);

/* Прямой и боковой удары для инструментов + плавный осмотр на T */
var CL = {
  atk1: {
    dur: 0.78,
    keys: [
      k1Axe(0, {}),
      k1Axe(0.16, { rx: 0.24, ry: 0.36, rz: 0.42, rphi: -24, curl: 1, sx: -3 }),
      k1Axe(0.32, { rx: 0.32, ry: 0.46, rz: 0.36, rphi: -34, curl: 1, sx: -5 }),
      k1Axe(0.46, { rx: 0.04, ry: 0.02, rz: 0.96, rphi: 42, curl: 1, sx: 6 }, 'in'),
      k1Axe(0.60, { rx: 0.08, ry: 0.05, rz: 0.86, rphi: 36, curl: 0.94 }),
      k1Axe(0.78, {})
    ]
  },
  atk2: {
    dur: 0.82,
    keys: [
      k1Axe(0, {}),
      k1Axe(0.16, { rx: 0.56, ry: 0.14, rz: 0.54, rphi: -16, curl: 1, sy: -14, sx: -2 }),
      k1Axe(0.32, { rx: 0.74, ry: 0.22, rz: 0.48, rphi: -24, curl: 1, sy: -20, sx: -4 }),
      k1Axe(0.48, { rx: -0.34, ry: 0.04, rz: 0.90, rphi: 78, curl: 1, sy: 22, sx: 5 }, 'in'),
      k1Axe(0.64, { rx: -0.04, ry: 0.06, rz: 0.82, rphi: 44, curl: 0.94, sy: 6 }),
      k1Axe(0.82, {})
    ]
  },
  atkP: {
    dur: 0.76,
    keys: [
      k1Pick(0, {}),
      k1Pick(0.16, { rx: 0.14, ry: 0.42, rz: 0.34, rphi: -28, curl: 1, sx: -4 }),
      k1Pick(0.32, { rx: 0.18, ry: 0.52, rz: 0.28, rphi: -36, curl: 1, sx: -6 }),
      k1Pick(0.46, { rx: -0.04, ry: -0.10, rz: 0.94, rphi: 68, curl: 1, sx: 6 }, 'in'),
      k1Pick(0.60, { rx: -0.02, ry: -0.04, rz: 0.74, rphi: 48, curl: 0.94 }),
      k1Pick(0.76, {})
    ]
  },
  atkPSide: {
    dur: 0.80,
    keys: [
      k1Pick(0, {}),
      k1Pick(0.16, { rx: 0.52, ry: 0.16, rz: 0.46, rphi: -18, curl: 1, sy: -15 }),
      k1Pick(0.32, { rx: 0.68, ry: 0.24, rz: 0.40, rphi: -26, curl: 1, sy: -21 }),
      k1Pick(0.48, { rx: -0.30, ry: -0.06, rz: 0.88, rphi: 82, curl: 1, sy: 20 }, 'in'),
      k1Pick(0.64, { rx: -0.05, ry: -0.02, rz: 0.68, rphi: 54, curl: 0.94, sy: 5 }),
      k1Pick(0.80, {})
    ]
  },
  atkHFront: {
    dur: 0.76,
    keys: [
      k1Hammer(0, {}),
      k1Hammer(0.16, { rx: 0.20, ry: 0.38, rz: 0.36, rphi: -26, curl: 1, sx: -4 }),
      k1Hammer(0.32, { rx: 0.26, ry: 0.48, rz: 0.30, rphi: -34, curl: 1, sx: -6 }),
      k1Hammer(0.46, { rx: 0.04, ry: 0.02, rz: 0.92, rphi: 46, curl: 1, sx: 6 }, 'in'),
      k1Hammer(0.60, { rx: 0.10, ry: 0.06, rz: 0.78, rphi: 36, curl: 0.95 }),
      k1Hammer(0.76, {})
    ]
  },
  atkHSide: {
    dur: 0.80,
    keys: [
      k1Hammer(0, {}),
      k1Hammer(0.16, { rx: 0.54, ry: 0.16, rz: 0.48, rphi: -16, curl: 1, sy: -14 }),
      k1Hammer(0.32, { rx: 0.70, ry: 0.24, rz: 0.42, rphi: -24, curl: 1, sy: -20 }),
      k1Hammer(0.48, { rx: -0.32, ry: 0.04, rz: 0.88, rphi: 78, curl: 1, sy: 22 }, 'in'),
      k1Hammer(0.64, { rx: 0.02, ry: 0.07, rz: 0.74, rphi: 40, curl: 0.95, sy: 6 }),
      k1Hammer(0.80, {})
    ]
  },
  shoot: {
    dur: 0.24,
    keys: [
      k1Rev(0, {}),
      k1Rev(0.05, { ry: RV.ry + 0.085, rz: RV.rz - 0.16, rphi: -22, sx: -2.2 }),
      k1Rev(0.15, { ry: RV.ry + 0.02, rz: RV.rz - 0.05, rphi: -6, sx: -0.6 }),
      k1Rev(0.24, {})
    ]
  },
  shootSg: {
    dur: 0.34,
    keys: [
      k1Sg(0, {}),
      k1Sg(0.05, { ry: RV.ry + 0.11, rz: RV.rz - 0.22, rx: RV.rx - 0.05, rphi: -26, sx: -2.8 }),
      k1Sg(0.20, { ry: RV.ry + 0.03, rz: RV.rz - 0.10, rphi: -10, sx: -1.1 }),
      k1Sg(0.34, {})
    ]
  },
  reload: {
    dur: 1.75,
    keys: [
      k1Rev(0, {}),
      k1Rev(0.30, { ry: RV.ry - 0.34, rz: RV.rz - 0.12, rx: RV.rx + 0.06, rphi: 16, curl: 1, sx: 3 }),
      k1Rev(1.05, { ry: RV.ry - 0.34, rz: RV.rz - 0.12, rx: RV.rx + 0.06, rphi: 16, curl: 1, sx: 3 }),
      k1Rev(1.45, { ry: RV.ry - 0.06, rz: RV.rz - 0.02, rphi: 4, curl: 0.95, sx: 1 }),
      k1Rev(1.75, {})
    ]
  },
  reloadSg: {
    dur: 1.95,
    keys: [
      k1Sg(0, {}),
      k1Sg(0.32, { ry: RV.ry - 0.30, rz: RV.rz - 0.10, rx: RV.rx + 0.06, rphi: 18, curl: 1, sx: 3 }),
      k1Sg(1.25, { ry: RV.ry - 0.30, rz: RV.rz - 0.10, rx: RV.rx + 0.06, rphi: 18, curl: 1, sx: 3 }),
      k1Sg(1.65, { ry: RV.ry - 0.05, rz: RV.rz - 0.02, rphi: 4, curl: 0.95, sx: 1 }),
      k1Sg(1.95, {})
    ]
  },
  /* Плавный понятный осмотр пистолета/дробовика на T */
  inspect: {
    dur: 1.9,
    keys: [
      k1Rev(0, {}),
      k1Rev(0.28, { rx: RV.rx - 0.04, ry: RV.ry + 0.12, rz: RV.rz + 0.04, rphi: -12, sx: -3, sy: 8 }),
      k1Rev(0.95, { rx: RV.rx - 0.02, ry: RV.ry + 0.14, rz: RV.rz + 0.05, rphi: 12, sx: -2, sy: -10 }),
      k1Rev(1.55, { rx: RV.rx, ry: RV.ry + 0.05, rz: RV.rz + 0.02, rphi: 2, sx: -1, sy: -3 }),
      k1Rev(1.90, {})
    ]
  },
  /* Плавный осмотр АК на T */
  inspectRifle: {
    dur: 2.1,
    keys: [
      k1Ak(0, {}),
      k1Ak(0.30, { rx: 0.18, ry: 0.25, rz: 0.45, gw: 1, gyaw: 14, gpitch: -6, groll: 16, sx: -2, sy: 6 }),
      k1Ak(1.05, { rx: 0.18, ry: 0.26, rz: 0.46, gw: 1, gyaw: -12, gpitch: 5, groll: -14, sx: -2, sy: -7 }),
      k1Ak(1.65, { rx: 0.21, ry: 0.28, rz: 0.48, gw: 1, gyaw: 2, gpitch: 0, groll: 2, sx: -1 }),
      k1Ak(2.10, {})
    ]
  },
  /* Плавный осмотр Томпсона на T */
  inspectTp: {
    dur: 2.0,
    keys: [
      k1Tp(0, {}),
      k1Tp(0.30, { rx: 0.08, ry: 0.25, rz: 0.35, gw: 1, gyaw: 12, gpitch: -5, groll: 14, sx: -2, sy: 6 }),
      k1Tp(1.00, { rx: 0.08, ry: 0.26, rz: 0.36, gw: 1, gyaw: -10, gpitch: 4, groll: -12, sx: -2, sy: -6 }),
      k1Tp(1.55, { rx: 0.10, ry: 0.28, rz: 0.37, gw: 1, gyaw: 0, gpitch: 0, groll: 0, sx: -1 }),
      k1Tp(2.00, {})
    ]
  },
  /* Плавный осмотр инструментов/предметов на T */
  inspectTool: {
    dur: 1.85,
    keys: [
      k1Axe(0, {}),
      k1Axe(0.30, { rx: 0.08, ry: 0.16, rz: 0.72, rphi: -10, sx: -3, sy: 8 }),
      k1Axe(0.95, { rx: 0.10, ry: 0.18, rz: 0.74, rphi: 14, sx: -2, sy: -8 }),
      k1Axe(1.50, { rx: 0.11, ry: 0.10, rz: 0.78, rphi: 26, sx: -1 }),
      k1Axe(1.85, {})
    ]
  },
  c4Throw: {
    dur: 0.40,
    keys: [
      k1C4(0, {}),
      k1C4(0.10, { rx: 0.27, ry: 0.10, rz: 0.40, curl: 1, lx: -0.27, ly: 0.10, lz: 0.40, lcurl: 1 }),
      k1C4(0.25, { rx: 0.08, ry: 0.24, rz: 0.95, rphi: -8, curl: 0.2, thumb: 0.1, lx: -0.08, ly: 0.24, lz: 0.95, lcurl: 0.2 }),
      k1C4(0.40, {})
    ]
  },
  c4Arm: {
    dur: 1.50,
    keys: [
      k1C4(0, {}),
      k1C4(0.35, { rx: 0.20, ry: 0.30, rz: 0.68, rphi: -6, sy: 6, lx: -0.20, ly: 0.30, lz: 0.68 }),
      k1C4(0.95, { rx: 0.20, ry: 0.30, rz: 0.68, rphi: 6, sy: -6, lx: -0.20, ly: 0.30, lz: 0.68 }),
      k1C4(1.50, {})
    ]
  },
  torchWave: {
    dur: 1.65,
    keys: [
      k1Torch(0, {}),
      k1Torch(0.35, { rx: 0.12, ry: 0.16, rz: 0.66, rphi: 8, sy: 7 }),
      k1Torch(1.00, { rx: 0.18, ry: 0.12, rz: 0.64, rphi: 24, sy: -7 }),
      k1Torch(1.65, {})
    ]
  },
  hammerSpin: {
    dur: 1.60,
    keys: [
      k1Hammer(0, {}),
      k1Hammer(0.35, { rx: 0.18, ry: 0.16, rz: 0.66, rphi: -10, sy: 8 }),
      k1Hammer(1.00, { rx: 0.14, ry: 0.06, rz: 0.70, rphi: 38, sy: -8 }),
      k1Hammer(1.60, {})
    ]
  },
  drillPulse: {
    dur: 1.70,
    keys: [
      k1Drill(0, {}),
      k1Drill(0.35, { rx: 0.10, ry: -0.10, rz: 0.56, sy: 7 }),
      k1Drill(1.00, { rx: 0.12, ry: -0.12, rz: 0.55, sy: -7 }),
      k1Drill(1.70, {})
    ]
  },
  /* Анимация шприца: две руки, шприц вбивается в левую руку */
  syringe: {
    dur: 3.4,
    keys: [
      k1Syr(0, {}),
      k1Syr(0.16, { rx: 0.06, ry: 0.18, rz: 0.60, curl: 0.72, thumb: 0.65, lx: -0.12, ly: 0.10, lz: 0.62, lcurl: 0.38 }),
      k1Syr(0.34, { rx: -0.14, ry: 0.18, rz: 0.66, curl: 0.84, thumb: 0.85, lx: -0.13, ly: 0.11, lz: 0.63, lcurl: 0.36 }),
      k1Syr(0.50, { rx: -0.20, ry: 0.18, rz: 0.68, curl: 0.88, thumb: 1.00, lx: -0.13, ly: 0.11, lz: 0.63, lcurl: 0.36 }),
      k1Syr(0.68, { rx: -0.20, ry: 0.18, rz: 0.68, curl: 0.88, thumb: 1.00, lx: -0.13, ly: 0.11, lz: 0.63, lcurl: 0.36 }),
      k1Syr(0.84, { rx: 0.04, ry: 0.17, rz: 0.58, curl: 0.72, thumb: 0.60, lx: -0.14, ly: 0.07, lz: 0.59, lcurl: 0.35 }),
      k1Syr(1.00, {})
    ]
  },
  syrCheck: {
    dur: 1.70,
    keys: [
      k1Syr(0, {}),
      k1Syr(0.35, { rx: 0.10, ry: 0.20, rz: 0.58, thumb: 0.75, sy: 7, lx: -0.14, ly: 0.08, lz: 0.58 }),
      k1Syr(1.05, { rx: 0.12, ry: 0.18, rz: 0.57, thumb: 0.60, sy: -7, lx: -0.14, ly: 0.06, lz: 0.58 }),
      k1Syr(1.70, {})
    ]
  }
};

function sm(u) { return u * u * (3 - 2 * u); }
function sample(keys, tn) {
  var i = 0;
  while (i < keys.length - 2 && tn >= keys[i + 1].t) i++;
  var a = keys[i], b = keys[i + 1];
  var u = Math.min(1, Math.max(0, (tn - a.t) / (b.t - a.t)));
  u = b.e === 'in' ? u * u * u : sm(u);
  var o = {};
  for (var k in a.p) o[k] = a.p[k] + (b.p[k] - a.p[k]) * u;
  return o;
}

/* ============================================================ */
function FirstPersonPlayer(camera, renderer) {
  this.camera = camera;
  this.renderer = renderer || null;
  HANDS_CAM_POS = new THREE.Vector3(0, 1.7, 0);
  HANDS_CAM_TARGET = new THREE.Vector3(0, CAM_TARGET_Y, 5);
  this.handsScene = new THREE.Scene();

  this.handsScene.add(new THREE.HemisphereLight(0xcfe0ff, 0x3a2e24, 0.85));
  var sun = new THREE.DirectionalLight(0xfff0dc, 2.35);
  sun.position.set(3, 5, 3.5);
  this.handsScene.add(sun);
  var rim = new THREE.DirectionalLight(0x7fa8ff, 1.15);
  rim.position.set(-3, 2.5, -3);
  this.handsScene.add(rim);
  var fill = new THREE.DirectionalLight(0xffc9a0, 0.55);
  fill.position.set(-3, 1, 3);
  this.handsScene.add(fill);

  this.handsCamera = new THREE.PerspectiveCamera(74, 1, 0.02, 200);
  this.model = null;
  this.axe = null;
  this.stonePick = null;
  this.ironPick = null;
  this.ironAxe = null;
  this.hammer = null;
  this.plan = null;
  this.torch = null;
  this.torchGlow = null;
  this.c4 = null;
  this.revolver = null;
  this.shotgun = null;
  this.rifle = null;
  this.syringe = null;
  this.drill = null;

  this._ads = 0;
  this._runW = 0;
  this._rec = 0; this._recV = 0;
  this._shake = 0;
  this._recSide = 0; this._recVert = 1;
  this._shotCount = 0;
  this._rifleReload = false; this._rifleReloadT = 0;
  this._deployT = -1;
  this._holsterT = -1;
  this._holsterBase = null;
  this._swayLastYaw = null; this._swayLastPitch = null;
  this._swayOY = 0; this._swayOP = 0;
  this._genSwayY = 0; this._genSwayP = 0;
  this._drillOn = false;
  this._drillPushW = 0;
  this.worldScene = null;
  this._isRunning = false;
  this.axeHolder = null;
  this.pickaxeHolder = null;
  this.handBone = null;
  this.loaded = false;
  this.visible = false;
  this._firstPerson = true;
  this._swingType = null;
  this._animTime = 0;
  this._clock = 0;
  this.currentWeapon = 'none';
  this._aiming = false;
  this._aimBlend = 0;
  this._skinItem = null;

  if (window.BrixSfx && BrixSfx.load) {
    BrixSfx.load('akDeploy', 'assets/sfx/rifle/ak_deploy.ogg');
    BrixSfx.load('akHolster', 'assets/sfx/rifle/ak_holster.ogg');
  }
  this._load();
}

FirstPersonPlayer.prototype._load = function () {
  var self = this;
  function loadModel(url) {
    return new Promise(function (ok, no) {
      BrixGLB.load(url, function (group) { ok(group); }, no);
    });
  }
  Promise.all([
    loadModel(PLAYER_URL),
    loadModel(AXE_URL),
    loadModel(SPICK_URL),
    loadModel(PICKAXE_URL),
    loadModel(IRON_AXE_URL)
  ]).then(function (r) {
    self._init(r[0], r[1], r[2], r[3], r[4]);

    loadModel(REVOLVER_URL).then(function (rvg) {
      if (self._attachRevolver) self._attachRevolver(rvg);
    }).catch(function () {});

    loadModel(SHOTGUN_URL).then(function (sg) {
      if (self._attachShotgun) self._attachShotgun(sg);
    }).catch(function () {});

    loadModel(RIFLE_URL).then(function (akg) {
      if (self._attachRifle) self._attachRifle(akg);
    }).catch(function () {});

    loadModel(TP_URL).then(function (tpg) {
      if (self._attachThompson) self._attachThompson(tpg);
    }).catch(function () {});

    loadModel(C4_URL).then(function (cg) {
      if (self._attachC4) self._attachC4(cg);
    }).catch(function () {});

    loadModel(TORCH_URL).then(function (tg) {
      if (self._attachTorch) self._attachTorch(tg);
    }).catch(function () {});

    loadModel(DRILL_URL).then(function (drg) {
      if (self._attachDrill) self._attachDrill(drg);
    }).catch(function () {});

    new Promise(function (ok2, no2) {
      if (!BrixGLB.loadAnim) { no2(new Error('нет loadAnim')); return; }
      BrixGLB.loadAnim(SYRINGE_URL, function (r2) { ok2(r2); }, no2);
    }).then(function (r2) {
      if (self._attachSyringe) self._attachSyringe(r2);
    }).catch(function () {});
  }).catch(function (err) {
    console.error('[BrixFirstPerson] ошибка загрузки:', err);
  });
};

FirstPersonPlayer.prototype._init = function (pg, ag, spg, pkg, iag) {
  var model = pg;
  this.model = model;
  this.handsScene.add(model);
  model.updateMatrixWorld(true);

  var hipsY = null;
  var findHips = function (o) {
    if (!o || hipsY !== null) return;
    if (o.isBone && /Hips/i.test(o.name || '')) {
      var p = new THREE.Vector3();
      o.getWorldPosition(p);
      hipsY = p.y; return;
    }
    if (o.children) for (var i = 0; i < o.children.length; i++) findHips(o.children[i]);
  };
  findHips(model);
  if (hipsY !== null && hipsY > 50) {
    model.scale.multiplyScalar(0.01);
    model.updateMatrixWorld(true);
  }

  var meshes = [];
  var walkShadows = function (o) {
    if (!o) return;
    if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
      o.frustumCulled = false;
      meshes.push(o);
    }
    if (o.children) for (var i = 0; i < o.children.length; i++) walkShadows(o.children[i]);
  };
  walkShadows(model);
  model.updateMatrixWorld(true);
  this.meshes = meshes;

  var B = {}, rest = {};
  var walkBones = function (o) {
    if (!o) return;
    if (o.isBone) {
      var k = (o.name || '').replace(/^mixamorig:?/, '').replace(/_\d+$/, '');
      B[k] = o;
    }
    if (o.children) for (var i = 0; i < o.children.length; i++) walkBones(o.children[i]);
  };
  walkBones(model);
  this.bones = B;

  for (var k in B) {
    var b = B[k];
    rest[k] = {
      q: b.quaternion.clone(),
      s: b.scale.clone(),
      p: b.position.clone(),
      wq: b.getWorldQuaternion(new THREE.Quaternion())
    };
  }
  this.rest = rest;

  var wp = function (bone) { return bone.getWorldPosition(new THREE.Vector3()); };
  var UP = new THREE.Vector3(0, 1, 0);
  var RT = wp(B.RightShoulder).clone().sub(wp(B.LeftShoulder)).setY(0).normalize();
  var FW = new THREE.Vector3().crossVectors(UP, RT);
  var LF = RT.clone().negate();
  this.UP = UP; this.RT = RT; this.FW = FW; this.LF = LF;
  this.REST_ANKLE = wp(B.LeftFoot).y;

  var HF = {}, AXC = {}, AXF = {}, AXN = {}, SG = {};
  var loc = function (key, v) { return v.clone().applyQuaternion(rest[key].wq.clone().invert()); };
  ['Left', 'Right'].forEach(function (s) {
    var h = wp(B[s + 'Hand']);
    var m = wp(B[s + 'HandMiddle1']);
    var i2 = wp(B[s + 'HandIndex1']);
    var pk = wp(B[s + 'HandPinky1']);
    var f = m.clone().sub(h);
    var palmLen = f.length(); f.normalize();
    var a = i2.clone().sub(pk);
    a.addScaledVector(f, -a.dot(f)).normalize();
    var c = new THREE.Vector3().crossVectors(f, a);
    var n = c.clone();
    if (n.dot(new THREE.Vector3(-h.x, 0, 0)) < 0) n.negate();
    HF[s] = {
      f: f, a: a, c: c, n: n, palmLen: palmLen, h0: h.clone(),
      wq: rest[s + 'Hand'].wq.clone(),
      inv: B[s + 'Hand'].matrixWorld.clone().invert(),
      ws: new THREE.Vector3().setFromMatrixScale(B[s + 'Hand'].matrixWorld).x
    };
    SG[s] = {
      curl: Math.sign(new THREE.Vector3().crossVectors(a, f).dot(n)) || 1,
      tf:   Math.sign(c.dot(n)) || 1,
      tn:   Math.sign(new THREE.Vector3().crossVectors(n, a).dot(f)) || 1
    };
    ['Index', 'Middle', 'Ring', 'Pinky'].forEach(function (F) {
      [1, 2, 3].forEach(function (kn) {
        var key = s + 'Hand' + F + (kn);
        AXC[key] = loc(key, a);
      });
    });
    [1, 2, 3].forEach(function (kn) {
      var key = s + 'HandThumb' + kn;
      AXF[key] = loc(key, f);
      AXN[key] = loc(key, n);
    });
  });
  this.HF = HF; this.AXC = AXC; this.AXF = AXF; this.AXN = AXN; this.SG = SG;

  var self = this;
  var walkMat = function walkMat(o) {
    if (!o) return;
    if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
      o.frustumCulled = false;
      var m = o.material;
      if (m) {
        m.side = THREE.DoubleSide;
        if (m.map) m.map.anisotropy = 8;
        m.metalness = 0;
        m.roughness = Math.max(m.roughness !== undefined ? m.roughness : 1, 0.75);
      }
    }
    if (o.children) for (var i = 0; i < o.children.length; i++) walkMat(o.children[i]);
  };

  var makeTool = function (proto, targetLen, yawDeg, pivotY) {
    fitToolLikeAxe(proto, targetLen);
    if (yawDeg) proto.rotateY(yawDeg * D);
    proto.position.y += pivotY;
    walkMat(proto);
    var wrap = new THREE.Group();
    wrap.add(proto);
    var holder = new THREE.Group();
    holder.add(wrap);
    B.RightHand.add(holder);
    holder.visible = false;
    return { holder: holder, wrap: wrap };
  };

  this.axe = makeTool(ag, AXE_TARGET_LEN, AXE_YAW, 0);
  this.axeHolder = this.axe.holder;
  this.stonePick = makeTool(spg, SPICK_TARGET_LEN, SPICK_YAW, 0);
  this.ironPick = makeTool(pkg, PICKAXE_TARGET_LEN, PICKAXE_YAW, PICKAXE_PIVOT_Y);
  this.pickaxeHolder = this.ironPick.holder;
  this.ironAxe = makeTool(iag, IRON_AXE_TARGET_LEN, IRON_AXE_YAW, 0);

  var HAMMER_URL = 'assets/models/mallet.glb';
  this._attachHammerProcedural = function () {
    if (self.hammer) return;
    var hg = new THREE.Group();
    var woodM = new THREE.MeshStandardMaterial({ color: 0x9a6f42, roughness: 0.85, metalness: 0.02 });
    var steelM = new THREE.MeshStandardMaterial({ color: 0x6a6e74, roughness: 0.45, metalness: 0.7 });
    var rubberM = new THREE.MeshStandardMaterial({ color: 0xd8d4ca, roughness: 0.72, metalness: 0.05 });
    var handle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.52, 0.045), woodM);
    handle.position.y = 0.26; hg.add(handle);
    var head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.11), steelM);
    head.position.y = 0.545; hg.add(head);
    var capL = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.05, 12), rubberM);
    capL.rotation.z = Math.PI / 2; capL.position.set(-0.135, 0.545, 0); hg.add(capL);
    var capR = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.05, 12), rubberM);
    capR.rotation.z = Math.PI / 2; capR.position.set(0.135, 0.545, 0); hg.add(capR);
    var wedge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.115), steelM);
    wedge.position.y = 0.615; hg.add(wedge);
    walkMat(hg);
    var hwrap = new THREE.Group(); hwrap.add(hg);
    var hholder = new THREE.Group(); hholder.add(hwrap);
    B.RightHand.add(hholder);
    hholder.visible = self.currentWeapon === 'hammer' && self.visible;
    self.hammer = { holder: hholder, wrap: hwrap };
  };

  this._attachHammer = function (mg) {
    if (self.hammer) return;
    fitToolLikeAxe(mg, HAMMER.len);
    if (HAMMER.yaw) mg.rotateY(HAMMER.yaw * D);
    walkMat(mg);
    mg.traverse(function (o) {
      if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; }
    });
    var hwrap = new THREE.Group(); hwrap.add(mg);
    var hholder = new THREE.Group(); hholder.add(hwrap);
    B.RightHand.add(hholder);
    hholder.visible = self.currentWeapon === 'hammer' && self.visible;
    self.hammer = { holder: hholder, wrap: hwrap };
  };

  new Promise(function (ok, no) {
    BrixGLB.load(HAMMER_URL, function (g) { ok(g); }, no);
  }).then(function (mg) {
    self._attachHammer(mg);
  }).catch(function () {
    self._attachHammerProcedural();
  });

  this._attachTorch = function (tg) {
    if (self.torch) return;
    fitToolLikeAxe(tg, TORCH.len);
    if (TORCH.yaw) tg.rotateY(TORCH.yaw * D);
    walkMat(tg);
    tg.traverse(function (o) {
      if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; }
    });
    var glow = new THREE.PointLight(0xff9a4d, 0, 2.6, 2);
    glow.castShadow = false;
    glow.position.set(0, TORCH.len * 0.60, 0);
    var twrap = new THREE.Group();
    twrap.add(tg);
    var tholder = new THREE.Group();
    tholder.add(glow);
    tholder.add(twrap);
    B.RightHand.add(tholder);
    tholder.visible = self.currentWeapon === 'torch' && self.visible;
    self.torch = { holder: tholder, wrap: twrap };
    self.torchGlow = glow;
  };

  this._attachDrill = function (dg) {
    if (self.drill) return;
    walkMat(dg);
    dg.traverse(function (o) {
      if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; }
    });

    var gloveMeshes = [];
    dg.traverse(function (o) {
      if (!o.isMesh) return;
      if (((o.material && o.material.name) || '') === 'M_Glove') gloveMeshes.push(o);
    });
    var glovePts = [];
    gloveMeshes.forEach(function (m) {
      var gb = new THREE.Box3().setFromObject(m);
      if (!gb.isEmpty()) glovePts.push(gb.getCenter(new THREE.Vector3()));
    });
    gloveMeshes.forEach(function (m) {
      if (m.parent) m.parent.remove(m);
    });

    var yellowMeshes = [];
    dg.traverse(function (o) {
      if (!o.isMesh) return;
      if (((o.material && o.material.name) || '') === 'M_Yellow') yellowMeshes.push(o);
    });
    yellowMeshes.forEach(function (m) {
      if (m.parent) m.parent.remove(m);
    });

    glovePts.sort(function (a, b) { return a.x - b.x; });

    var drillGrips = {};
    var handleBy = { r: 'JH_DBar', l: 'JH_HandleWood' };
    dg.traverse(function (o) {
      if (!o.isMesh) return;
      var nm = (o.geometry && o.geometry.name) || o.name || '';
      ['r', 'l'].forEach(function (k) {
        if (nm === handleBy[k] && !drillGrips[k]) {
          var hb = new THREE.Box3().setFromObject(o);
          if (!hb.isEmpty()) drillGrips[k] = hb.getCenter(new THREE.Vector3());
        }
      });
    });
    if (!drillGrips.r && glovePts.length >= 1) drillGrips.r = glovePts[0];
    if (!drillGrips.l && glovePts.length >= 2) drillGrips.l = glovePts[1];

    var box = new THREE.Box3().setFromObject(dg);
    var size = box.getSize(new THREE.Vector3());
    var rawLen = Math.max(size.x, size.y, size.z) || 1;
    var sc = (DRILL.len || 0.86) / rawLen;
    dg.scale.setScalar(sc);
    var c = box.getCenter(new THREE.Vector3()).multiplyScalar(sc);
    dg.position.set(-c.x, -c.y, -c.z);

    var dwrap = new THREE.Group();
    dwrap.add(dg);

    var _qZ = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 0, 1), (DRILL.untilt !== undefined ? DRILL.untilt : 0) * D);
    var _qY = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0), (-90 + (DRILL.yaw || 0)) * D);
    var _qX = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0), (DRILL.pitch || 0) * D);
    dwrap.quaternion.copy(_qX.multiply(_qY).multiply(_qZ));

    var drillGripLocal = {};
    ['r', 'l'].forEach(function (gk) {
      if (!drillGrips[gk]) return;
      var p = drillGrips[gk].clone().multiplyScalar(sc).sub(c);
      p.applyQuaternion(dwrap.quaternion);
      drillGripLocal[gk] = p;
    });

    /* Правая рука сзади (-Z), левая спереди (+Z, как цевьё) */
    var halfBody = Math.max(size.x, size.z) * sc * 0.34;
    if (!drillGripLocal.r) {
      drillGripLocal.r = new THREE.Vector3(0.03, -0.05, -halfBody * 0.55);
    }
    if (!drillGripLocal.l) {
      drillGripLocal.l = new THREE.Vector3(-0.02, -0.02, halfBody * 0.42);
    }

    var drillAxisLocal = new THREE.Vector3(0, 0, 1).applyQuaternion(dwrap.quaternion).normalize();
    var dholder = new THREE.Group();
    dholder.add(dwrap);
    self.handsScene.add(dholder);
    dholder.visible = self.currentWeapon === 'drill' && self.visible;
    self.drill = {
      holder: dholder,
      wrap: dwrap,
      proto: dg,
      grips: drillGripLocal,
      axisLocal: drillAxisLocal
    };
  };

  this._attachC4 = function (cg) {
    if (self.c4) return;
    walkMat(cg);
    var box = new THREE.Box3().setFromObject(cg);
    var size = box.getSize(new THREE.Vector3());
    var mx = Math.max(size.x, size.y, size.z) || 1;
    cg.scale.setScalar(1 / mx);
    var c = box.getCenter(new THREE.Vector3()).multiplyScalar(1 / mx);
    cg.position.set(-c.x, -c.y, -c.z);
    var cwrap = new THREE.Group();
    cwrap.add(cg);
    var cholder = new THREE.Group();
    cholder.add(cwrap);
    B.RightHand.add(cholder);
    cholder.visible = self.currentWeapon === 'c4' && self.visible;
    self.c4 = { holder: cholder, wrap: cwrap, proto: cg };
    self._applyDesiredSkin();
  };

  this._attachSyringe = function (res) {
    if (self.syringe || !res || !res.group) return;
    var root = res.group;
    root.updateMatrixWorld(true);
    var sm = null;
    root.traverse(function (o) {
      if (sm || !o.isSkinnedMesh) return;
      var mats = Array.isArray(o.material) ? o.material : [o.material];
      for (var i = 0; i < mats.length; i++) {
        if (/syringe/i.test((mats[i] && mats[i].name) || '')) { sm = o; break; }
      }
    });
    if (!sm || !sm.skeleton) return;

    var skel = sm.skeleton;
    var botonIdx = -1;
    for (var bi = 0; bi < skel.bones.length; bi++) {
      if (/boton/i.test(skel.bones[bi].name || '')) botonIdx = bi;
    }

    var meshInv = new THREE.Matrix4().copy(sm.matrixWorld).invert();
    var bm = [];
    for (var b2 = 0; b2 < skel.bones.length; b2++) {
      bm.push(new THREE.Matrix4().multiplyMatrices(meshInv, skel.bones[b2].matrixWorld)
        .multiply(skel.boneInverses[b2]));
    }
    var g0 = sm.geometry;
    var posA = g0.attributes.position;
    var siA = g0.attributes.skinIndex, swA = g0.attributes.skinWeight;
    var n = posA.count;
    var baked = new Float32Array(n * 3);
    var isPl = new Uint8Array(n);
    var vv = new THREE.Vector3(), tv = new THREE.Vector3(), bv = new THREE.Vector3();
    for (var i = 0; i < n; i++) {
      vv.fromBufferAttribute(posA, i);
      tv.set(0, 0, 0);
      var bestJ = 0, bestW = -1;
      for (var k = 0; k < 4; k++) {
        var w = swA.array[i * 4 + k];
        if (w > bestW) { bestW = w; bestJ = siA.array[i * 4 + k]; }
        if (w > 0.0001) {
          bv.copy(vv).applyMatrix4(bm[siA.array[i * 4 + k]]).multiplyScalar(w);
          tv.add(bv);
        }
      }
      baked[i * 3] = tv.x; baked[i * 3 + 1] = tv.y; baked[i * 3 + 2] = tv.z;
      if (bestJ === botonIdx) isPl[i] = 1;
    }

    var nA = g0.attributes.normal, uvA = g0.attributes.uv;
    function splitGeo(needPl) {
      var P = [], I = [], NN = [], UV = [];
      var pushV = function (vi) {
        I.push(P.length / 3);
        P.push(baked[vi * 3], baked[vi * 3 + 1], baked[vi * 3 + 2]);
        if (nA) NN.push(nA.array[vi * 3], nA.array[vi * 3 + 1], nA.array[vi * 3 + 2]);
        if (uvA) UV.push(uvA.array[vi * 2], uvA.array[vi * 2 + 1]);
      };
      var idxA = g0.index;
      if (idxA) {
        for (var t = 0; t + 2 < idxA.count; t += 3) {
          var v0 = idxA.array[t];
          if (!!isPl[v0] === needPl) { pushV(v0); pushV(idxA.array[t + 1]); pushV(idxA.array[t + 2]); }
        }
      } else {
        for (var t2 = 0; t2 + 2 < n; t2 += 3) {
          if (!!isPl[t2] === needPl) { pushV(t2); pushV(t2 + 1); pushV(t2 + 2); }
        }
      }
      var g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      if (NN.length) g2.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3));
      if (UV.length) g2.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
      return g2;
    }

    var bodyGeo = splitGeo(false), plGeo = splitGeo(true);
    var body = new THREE.Mesh(bodyGeo, sm.material);
    var pl = plGeo && plGeo.attributes.position.count ? new THREE.Mesh(plGeo, sm.material) : null;
    [body, pl].forEach(function (m) {
      if (!m) return;
      m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false;
      if (m.material) {
        m.material.side = THREE.DoubleSide;
        if (m.material.map) m.material.map.anisotropy = 8;
      }
    });

    var norm = new THREE.Group();
    norm.rotation.y = Math.PI;
    norm.add(body);
    if (pl) norm.add(pl);
    var tmp = new THREE.Group();
    tmp.add(norm);
    tmp.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(body);
    if (pl) {
      box.expandByPoint(new THREE.Box3().setFromObject(pl).min)
         .expandByPoint(new THREE.Box3().setFromObject(pl).max);
    }
    var c1 = box.getCenter(new THREE.Vector3());
    norm.position.set(-c1.x, -c1.y, (SYR2.tip || 0.08) - box.max.z);
    var tipZ = (SYR2.tip || 0.08);

    var holder = new THREE.Group();
    holder.add(norm);
    B.RightHand.add(holder);
    holder.visible = self.currentWeapon === 'syringe' && self.visible;
    self.syringe = { holder: holder, norm: norm, body: body, plunger: pl, tipZ: tipZ, _press: 0 };
  };

  (function () {
    var tex = self._makePlanTexture();
    var g = new THREE.Group();
    var sheet = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.008, 0.3),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0 }));
    sheet.rotation.x = -0.12;
    g.add(sheet);
    var rollGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.3, 10);
    var rollMat = new THREE.MeshStandardMaterial({ color: 0x8ba4b6, roughness: 0.92, metalness: 0 });
    var r1 = new THREE.Mesh(rollGeo, rollMat);
    r1.rotation.x = Math.PI / 2; r1.position.set(-0.21, 0.014, 0); g.add(r1);
    var r2 = new THREE.Mesh(rollGeo, rollMat);
    r2.rotation.x = Math.PI / 2; r2.position.set(0.21, 0.014, 0); g.add(r2);
    walkMat(g);
    var wrap = new THREE.Group();
    wrap.add(g);
    wrap.rotation.x = -0.55;
    var holder = new THREE.Group();
    holder.add(wrap);
    B.RightHand.add(holder);
    holder.visible = false;
    self.plan = { holder: holder, wrap: wrap };
  })();

  this._attachRevolver = function (rvg) {
    if (self.revolver) return;
    walkMat(rvg);
    var wrap = new THREE.Group();
    wrap.add(rvg);
    var holder = new THREE.Group();
    holder.add(wrap);
    B.RightHand.add(holder);
    holder.visible = self.currentWeapon === 'revolver' && self.visible;
    self.revolver = { holder: holder, wrap: wrap, proto: rvg };
    self._refitRevolver();
    self._applyDesiredSkin();
  };

  this._refitRevolver = function () {
    if (!self.revolver) return;
    fitGun(self.revolver.proto, !!REV.flip, !!REV.upDown);
    self._revFlip = REV.flip;
    self._revUD = REV.upDown;
  };

  this._attachShotgun = function (sg) {
    if (self.shotgun) return;
    walkMat(sg);
    sg.traverse(function (o) {
      if (o.isMesh && o.material) {
        o.material.metalness = 1;
        o.material.roughness = 1;
      }
    });
    var wrap = new THREE.Group();
    wrap.add(sg);
    var holder = new THREE.Group();
    holder.add(wrap);
    B.RightHand.add(holder);
    holder.visible = self.currentWeapon === 'shotgun' && self.visible;
    self.shotgun = { holder: holder, wrap: wrap, proto: sg };
    self._refitShotgun();
  };

  this._refitShotgun = function () {
    if (!self.shotgun) return;
    fitGun(self.shotgun.proto, !!SGN.flip, !!SGN.upDown);
    self._sgFlip = SGN.flip;
    self._sgUD = SGN.upDown;
  };

  this._attachRifle = function (akg) {
    if (self.rifle && self.rifle.models && self.rifle.models.ak) return;
    var box = new THREE.Box3().setFromObject(akg);
    var size = box.getSize(new THREE.Vector3());
    var len = Math.max(size.x, size.y, size.z);
    if (len > 1) { akg.scale.multiplyScalar(RIFLE_CFGS.ak.len / len); akg.updateMatrixWorld(true); }
    var walkAK = function (o) {
      if (!o) return;
      if (o.isMesh) {
        o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false;
        var m = o.material;
        if (m) { m.side = THREE.DoubleSide; if (m.map) m.map.anisotropy = 8; }
      }
      if (o.children) for (var i = 0; i < o.children.length; i++) walkAK(o.children[i]);
    };
    walkAK(akg);
    akg.visible = false;
    if (!self.rifle) {
      var holder = new THREE.Group();
      holder.add(akg);
      B.RightHand.add(holder);
      holder.visible = false;
      self.rifle = { holder: holder, proto: akg, kind: 'ak', models: {} };
    } else {
      self.rifle.holder.add(akg);
    }
    self.rifle.models.ak = akg;
    self.rifle.holder.visible = self.visible &&
      (self.currentWeapon === 'rifle' || self.currentWeapon === 'smg');
    if (self.currentWeapon === 'rifle') self._setRifleModel('ak');

    if (self.currentWeapon === 'rifle' || self.currentWeapon === 'smg') {
      self._deployT = 0;
      try { if (window.BrixSfx && self.rifle.kind === 'ak') BrixSfx.play('akDeploy', { volume: 0.8, jitter: 0.02 }); } catch (eDep2) {}
    }
  };

  this._attachThompson = function (tpg) {
    if (self.rifle && self.rifle.models && self.rifle.models.tp) return;
    var box = new THREE.Box3().setFromObject(tpg);
    var size = box.getSize(new THREE.Vector3());
    var len = Math.max(size.x, size.y, size.z);
    var k = TP_LEN / len;
    var walkTP = function (o) {
      if (!o) return;
      if (o.isMesh) {
        o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false;
        var m = o.material;
        if (m) { m.side = THREE.DoubleSide; if (m.map) m.map.anisotropy = 8; }
      }
      if (o.children) for (var i = 0; i < o.children.length; i++) walkTP(o.children[i]);
    };
    walkTP(tpg);

    var inner = new THREE.Group();
    inner.rotation.y = -Math.PI / 2;
    inner.position.set(TP_GRIP_PT.z, -TP_GRIP_PT.y, -TP_GRIP_PT.x);
    inner.add(tpg);
    var tpProto = new THREE.Group();
    tpProto.scale.setScalar(k);
    tpProto.add(inner);
    tpProto.visible = false;

    if (!self.rifle) {
      var holder = new THREE.Group();
      holder.add(tpProto);
      B.RightHand.add(holder);
      holder.visible = false;
      self.rifle = { holder: holder, proto: tpProto, kind: 'tp', models: {} };
    } else {
      self.rifle.holder.add(tpProto);
    }
    self.rifle.models.tp = tpProto;
    self.rifle.holder.visible = self.visible &&
      (self.currentWeapon === 'rifle' || self.currentWeapon === 'smg');
    if (self.currentWeapon === 'smg') self._setRifleModel('tp');
    self._applyDesiredSkin();
  };

  this._setRifleModel = function (kind) {
    var rf = self.rifle;
    if (!rf || !rf.models) return;
    var proto = rf.models[kind];
    if (!proto) return;
    rf.kind = kind;
    rf.proto = proto;
    if (rf.models.ak) rf.models.ak.visible = kind === 'ak';
    if (rf.models.tp) rf.models.tp.visible = kind === 'tp';
  };

  this.handBone = B.RightHand;
  this._poseHelpers();
  this.loaded = true;
  this.setWeapon(this.currentWeapon === 'none' ? null : this.currentWeapon);
  this._applyDesiredSkin();
};

/* ---------- помощники поз ---------- */
FirstPersonPlayer.prototype._poseHelpers = function () {
  var self = this;
  var B = this.bones, rest = this.rest;
  var wp = function (b) { return b.getWorldPosition(new THREE.Vector3()); };

  this.setWQ = function (b, q) {
    var pq = b.parent.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(pq.invert().multiply(q));
    b.updateMatrixWorld(true);
  };
  this.rotW = function (b, ax, ang) {
    self.setWQ(b, new THREE.Quaternion().setFromAxisAngle(ax, ang).multiply(b.getWorldQuaternion(new THREE.Quaternion())));
  };
  this.aimW = function (b, from, to) {
    self.setWQ(b, new THREE.Quaternion().setFromUnitVectors(from, to).multiply(b.getWorldQuaternion(new THREE.Quaternion())));
  };
  /* IK с жёстким ограничением длины, чтобы руки никогда не растягивались */
  this.ik = function (arm, fore, hand, target, pole) {
    var S = wp(arm), E = wp(fore), W = wp(hand);
    var l1 = E.distanceTo(S), l2 = W.distanceTo(E);
    var maxReach = Math.max(0.05, (l1 + l2) * 0.94);
    var minReach = Math.abs(l1 - l2) + 0.02;
    var d = target.clone().sub(S);
    var dist = Math.min(d.length(), maxReach);
    dist = Math.max(dist, minReach);
    if (d.lengthSq() > 1e-8) d.normalize();
    else d.set(0, 0, 1);
    var x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    var h = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
    var p = pole.clone().addScaledVector(d, -pole.dot(d));
    if (p.lengthSq() > 1e-8) p.normalize();
    else p.set(0, -1, 0);
    var En = S.clone().addScaledVector(d, x).addScaledVector(p, h);
    var v1 = E.clone().sub(S);
    var v1n = En.clone().sub(S);
    if (v1.lengthSq() > 1e-8 && v1n.lengthSq() > 1e-8) {
      self.aimW(arm, v1.normalize(), v1n.normalize());
    }
    var E2 = wp(fore), W2 = wp(hand), T2 = S.clone().addScaledVector(d, dist);
    var v2 = W2.clone().sub(E2);
    var v2n = T2.clone().sub(E2);
    if (v2.lengthSq() > 1e-8 && v2n.lengthSq() > 1e-8) {
      self.aimW(fore, v2.normalize(), v2n.normalize());
    }
  };
  this.orientHand = function (side, f2, a2) {
    var H = self.HF[side];
    var m0 = new THREE.Matrix4().makeBasis(H.f, H.a, H.c);
    var m1 = new THREE.Matrix4().makeBasis(f2, a2, new THREE.Vector3().crossVectors(f2, a2));
    var qm = new THREE.Quaternion().setFromRotationMatrix(m1.multiply(m0.clone().transpose()));
    self.setWQ(self.bones[side + 'Hand'], qm.multiply(H.wq));
  };
  var q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  this.fingers = function (side, curl, thumb, idxRelax) {
    var g = self.SG[side];
    var idxK = 1 - (idxRelax || 0);
    ['Index', 'Middle', 'Ring', 'Pinky'].forEach(function (F, fi) {
      [70, 80, 55].forEach(function (deg, n) {
        var k = side + 'Hand' + F + (n + 1);
        var mult = [idxK, 1.05, 1.1, 1.15][fi];
        self.bones[k].quaternion.copy(rest[k].q)
          .multiply(q1.setFromAxisAngle(self.AXC[k], g.curl * deg * D * curl * mult));
      });
    });
    [[35, 22], [30, 8], [30, 4]].forEach(function (pair, n) {
      var k = side + 'HandThumb' + (n + 1);
      self.bones[k].quaternion.copy(rest[k].q)
        .multiply(q1.setFromAxisAngle(self.AXF[k], g.tf * pair[0] * D * thumb))
        .multiply(q2.setFromAxisAngle(self.AXN[k], g.tn * pair[1] * D * thumb));
    });
  };
  this.reach = function (s) {
    var a = wp(self.bones[s + 'Arm']), e = wp(self.bones[s + 'ForeArm']);
    return a.distanceTo(e) + e.distanceTo(wp(self.bones[s + 'Hand']));
  };

  var placeLikeAxe = function (roll, holder, weapon, grip) {
    var H = self.HF.Right;
    var gx = grip.sX, gp = grip.sP, G = grip.sG, S = grip.sS;
    var pos = H.h0.clone()
      .addScaledVector(H.f, H.palmLen * gx)
      .addScaledVector(H.n, gp)
      .applyMatrix4(H.inv);
    holder.position.copy(pos);
    var fl = H.f.clone().applyQuaternion(H.wq.clone().invert());
    var al = H.a.clone().applyQuaternion(H.wq.clone().invert());
    var cl = new THREE.Vector3().crossVectors(fl, al);
    var qb = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fl, al, cl));
    holder.quaternion.copy(qb)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (roll + grip.sR) * D));
    holder.scale.setScalar(S / H.ws);
    weapon.position.set(0, -G, 0);
    if (grip.tilt) weapon.rotation.z = grip.tilt * D;
  };

  this.placeAxe = function (roll) { placeLikeAxe(roll, self.axe.holder, self.axe.wrap, GRIP); };
  this.placeStonePick = function (roll) { placeLikeAxe(roll, self.stonePick.holder, self.stonePick.wrap, GRIP_SPICK); };
  this.placeIronPick = function (roll) { placeLikeAxe(roll, self.ironPick.holder, self.ironPick.wrap, GRIP_PICKAXE); };
  this.placeIronAxe = function (roll) { placeLikeAxe(roll, self.ironAxe.holder, self.ironAxe.wrap, GRIP_IRONAXE); };
  this.placeHammer = function (roll) {
    if (!self.hammer) return;
    placeLikeAxe(roll, self.hammer.holder, self.hammer.wrap, GRIP_MACE);
  };
  this.placeTorch = function (roll) {
    if (!self.torch) return;
    placeLikeAxe(roll, self.torch.holder, self.torch.wrap, GRIP_TORCH);
  };
  this.placePlan = function (roll) {
    if (self.plan) placeLikeAxe(roll, self.plan.holder, self.plan.wrap, GRIP);
  };

  this.placeC4 = function () {
    var c4 = self.c4;
    if (!c4) return;
    var hb = self.bones.RightHand;
    var pr = self.bones.RightHand.getWorldPosition(new THREE.Vector3());
    var pl = self.bones.LeftHand.getWorldPosition(new THREE.Vector3());
    var mid = pr.clone().add(pl).multiplyScalar(0.5)
      .addScaledVector(self.camFrame.u, C4.oy || 0)
      .addScaledVector(self.camFrame.r, C4.ox || 0)
      .addScaledVector(self.camFrame.f, C4.oz || 0);
    var cf = self.camFrame.f, cu = self.camFrame.u, cr = self.camFrame.r;
    var bf = cf.clone().multiplyScalar(Math.cos((C4.pitch || 0) * D))
      .addScaledVector(cu, Math.sin((C4.pitch || 0) * D)).normalize();
    var bu = cu.clone();
    if (C4.yaw || C4.roll) {
      var qe = new THREE.Quaternion().setFromEuler(
        new THREE.Euler((C4.pitch || 0) * D, (C4.yaw || 0) * D, (C4.roll || 0) * D, 'YXZ'));
      bf.applyQuaternion(qe); bu.applyQuaternion(qe);
    }
    var br = new THREE.Vector3().crossVectors(bf, bu).normalize();
    bu = new THREE.Vector3().crossVectors(br, bf).normalize();
    var qW = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(br, bu, bf.clone().negate()));
    var hs = new THREE.Vector3().setFromMatrixScale(hb.matrixWorld).x || 1;
    c4.holder.scale.setScalar(C4.len / hs);
    var inv = hb.getWorldQuaternion(new THREE.Quaternion()).invert();
    c4.holder.quaternion.copy(inv.multiply(qW));
    var invM = hb.matrixWorld.clone().invert();
    c4.holder.position.copy(mid.applyMatrix4(invM));
    c4.wrap.rotation.set(0, 0, 0);
    c4.wrap.position.set(0, 0, 0);
  };

  this.placeDrill = function () {
    var dr = self.drill;
    if (!dr) return;
    var cf = self.camFrame;
    if (!cf) return;
    var want = self._drillOn ? 1 : 0;
    self._drillPushW = (self._drillPushW || 0) + (want - (self._drillPushW || 0)) * 0.25;
    if (self._drillPushW < 0.002) self._drillPushW = 0;
    var pushK = self._drillPushW;

    var idleVib = 0.0004;
    var s = (DRILL.shake === undefined ? 0.85 : DRILL.shake) * pushK;
    var amp = idleVib + 0.0045 * s;
    var t = self._clock || 0;
    var jx = (Math.sin(t * 53.0) * 0.6 + (Math.random() * 2 - 1) * 0.4) * amp;
    var jy = (Math.cos(t * 61.0) * 0.6 + (Math.random() * 2 - 1) * 0.4) * amp;
    var jz = (Math.sin(t * 47.0 + 1.2) * 0.6 + (Math.random() * 2 - 1) * 0.4) * (amp * 0.75);

    var ox = (DRILL.ox !== undefined ? DRILL.ox : 0.16) + jx;
    var oy = (DRILL.oy !== undefined ? DRILL.oy : -0.24) + jy;
    var oz = (DRILL.oz !== undefined ? DRILL.oz : 0.54) + (DRILL.push || 0.14) * pushK + jz;

    dr.holder.position.set(
      cf.pos.x + cf.r.x * ox + cf.u.x * oy + cf.f.x * oz,
      cf.pos.y + cf.r.y * ox + cf.u.y * oy + cf.f.y * oz,
      cf.pos.z + cf.r.z * ox + cf.u.z * oy + cf.f.z * oz
    );

    var rotAmp = (0.12 + 2.2 * s) * D;
    dr.holder.rotation.set(
      (Math.random() * 2 - 1) * rotAmp * 0.3,
      (Math.random() * 2 - 1) * rotAmp * 0.3,
      (DRILL.roll !== undefined ? DRILL.roll : 0) * D + (Math.random() * 2 - 1) * rotAmp
    );

    dr.holder.updateMatrixWorld(true);
    var hq = dr.holder.getWorldQuaternion(new THREE.Quaternion());
    var g = {};
    if (dr.grips && dr.grips.r) g.r = dr.holder.localToWorld(dr.grips.r.clone());
    if (dr.grips && dr.grips.l) g.l = dr.holder.localToWorld(dr.grips.l.clone());
    g.axis = (dr.axisLocal || new THREE.Vector3(0, 0, 1)).clone()
      .applyQuaternion(hq).normalize();
    self._drillGrips = g;
  };

  FirstPersonPlayer.prototype.setDrilling = function (on) {
    this._drillOn = !!on;
  };

  this.placeSyringe = function () {
    var sy = self.syringe;
    if (!sy) return;
    var H = self.HF.Right;
    var pos = H.h0.clone()
      .addScaledVector(H.f, H.palmLen * SYR2.gx)
      .addScaledVector(H.n, SYR2.gn)
      .applyMatrix4(H.inv);
    sy.holder.position.copy(pos);
    var fl = H.f.clone().applyQuaternion(H.wq.clone().invert());
    var al = H.a.clone().applyQuaternion(H.wq.clone().invert());
    var xl = new THREE.Vector3().crossVectors(al, fl).normalize();
    var qb = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(xl, al, fl));
    qb.multiply(new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 0, 1), (SYR2.roll || 0) * D));
    sy.holder.quaternion.copy(qb);
    sy.holder.scale.setScalar((SYR2.scale || 1) / (H.ws || 1));
    if (sy.plunger) sy.plunger.position.z = -(sy._press || 0) * (SYR2.press || 0.035);
  };

  this.placeRevolver = function () {
    var rv = self.revolver;
    if (!rv) return;
    if (self._revFlip !== REV.flip || self._revUD !== REV.upDown) self._refitRevolver();
    var H = self.HF.Right, hb = self.bones.RightHand;
    var pos = H.h0.clone()
      .addScaledVector(H.f, H.palmLen * REV.palm)
      .addScaledVector(H.n, REV.palmN)
      .applyMatrix4(H.inv);
    rv.holder.position.copy(pos);
    var hs = new THREE.Vector3().setFromMatrixScale(hb.matrixWorld).x || 1;
    rv.holder.scale.setScalar(REV.len / hs);
    var gf = self._gunF || self.FW, ga = self._gunA || self.UP;
    var gcr = new THREE.Vector3().crossVectors(gf, ga);
    var qg = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(gf, ga, gcr));
    var runW = self._swingType ? 0 : (self._runW || 0);
    var pitch = (REV.pitch + 40 * runW) * (1 - (self._aimBlend || 0));
    var yawR = REV.yaw - 22 * runW;
    qg.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(REV.roll * D, yawR * D, pitch * D, 'XYZ')));
    var hq = hb.getWorldQuaternion(new THREE.Quaternion()).invert();
    rv.holder.quaternion.copy(hq.multiply(qg));
    rv.wrap.rotation.set(0, 0, 0);
    rv.wrap.position.set(REV.ox, REV.oy, REV.oz);
  };

  this.placeShotgun = function () {
    var sg = self.shotgun;
    if (!sg) return;
    if (self._sgFlip !== SGN.flip || self._sgUD !== SGN.upDown) self._refitShotgun();
    var H = self.HF.Right, hb = self.bones.RightHand;
    var pos = H.h0.clone()
      .addScaledVector(H.f, H.palmLen * SGN.palm)
      .addScaledVector(H.n, SGN.palmN)
      .applyMatrix4(H.inv);
    sg.holder.position.copy(pos);
    var hs = new THREE.Vector3().setFromMatrixScale(hb.matrixWorld).x || 1;
    sg.holder.scale.setScalar(SGN.len / hs);
    var gf = self._gunF || self.FW, ga = self._gunA || self.UP;
    var gcr = new THREE.Vector3().crossVectors(gf, ga);
    var qg = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(gf, ga, gcr));
    var runW = self._swingType ? 0 : (self._runW || 0);
    var pitch = (SGN.pitch + 34 * runW) * (1 - (self._aimBlend || 0));
    var yawS = SGN.yaw - 18 * runW;
    qg.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(SGN.roll * D, yawS * D, pitch * D, 'XYZ')));
    var hq = hb.getWorldQuaternion(new THREE.Quaternion()).invert();
    sg.holder.quaternion.copy(hq.multiply(qg));
    sg.wrap.rotation.set(0, 0, 0);
    sg.wrap.position.set(SGN.ox, SGN.oy, SGN.oz);
  };

  this.placeRifle = function () {
    var rf = self.rifle;
    if (!rf) return;
    var G = RIFLE_CFGS[rf.kind || 'ak'].grip;
    var H = self.HF.Right;
    var pos = H.h0.clone()
      .addScaledVector(H.f, H.palmLen * G.sX)
      .addScaledVector(H.n, G.sP)
      .applyMatrix4(H.inv);
    rf.holder.position.copy(pos);
    var fl = H.f.clone().applyQuaternion(H.wq.clone().invert());
    var al = H.a.clone().applyQuaternion(H.wq.clone().invert());
    var cl = new THREE.Vector3().crossVectors(fl, al);
    var qb = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fl, al, cl));
    rf.holder.quaternion.copy(qb).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), G.sR * D));
    var adsS = 1 + ((RIFLE_CFGS[rf.kind || 'ak'].ads.adsScale || 1) - 1) * Math.min(1, self._ads || 0);
    rf.holder.scale.setScalar(G.sS / (H.ws || 1) * adsS);
    rf.proto.position.set(0, 0, 0);
    rf.proto.rotation.set(0, Math.PI / 2, 0);
  };

  this.gunFrame = function (yaw, pitch, roll) {
    var c = self.camFrame;
    var q = new THREE.Quaternion().setFromAxisAngle(c.u, -yaw * D)
      .multiply(new THREE.Quaternion().setFromAxisAngle(c.r, pitch * D));
    var f = c.f.clone().applyQuaternion(q);
    var u = c.u.clone().applyQuaternion(q);
    u.applyQuaternion(new THREE.Quaternion().setFromAxisAngle(f, roll * D));
    return { f: f, a: u };
  };

  var _mzBox = new THREE.Box3(), _mzC = new THREE.Vector3(), _p = new THREE.Vector3();
  var _qInv = new THREE.Quaternion(), _v3 = new THREE.Vector3();
  this.muzzleWorld = function (out) {
    var obj = null;
    if (self.rifle && self.rifle.holder.visible) obj = self.rifle.proto;
    else if (self.revolver && self.revolver.holder.visible) obj = self.revolver.proto;
    else if (self.shotgun && self.shotgun.holder.visible) obj = self.shotgun.proto;
    if (!obj) return null;
    var f = self._gunF || self.FW;
    obj.updateMatrixWorld(true);
    _mzBox.setFromObject(obj);
    _mzBox.getCenter(_mzC);
    var mn = _mzBox.min, mx = _mzBox.max, best = null, bd = -Infinity;
    for (var i = 0; i < 8; i++) {
      _p.set(i & 1 ? mx.x : mn.x, i & 2 ? mx.y : mn.y, i & 4 ? mx.z : mn.z);
      var d = _p.clone().sub(_mzC).dot(f);
      if (d > bd) { bd = d; best = _p.clone(); }
    }
    out.copy(best).addScaledVector(f, -bd * 0.10);
    out.sub(self.camFrame.pos);
    _qInv.copy(self.handsCamera.quaternion).invert();
    out.applyQuaternion(_qInv).applyQuaternion(self.camera.quaternion);
    out.add(_v3.copy(self.camera.position));
    return out;
  };

  this.rifleLeftTarget = function (LL, SL) {
    var B = self.bones;
    var cfg = RIFLE_CFGS[self.rifle.kind || 'ak'];
    var G = cfg.left, HALF_H = cfg.halfH, HALF_W = cfg.halfW;
    var adsK = Math.min(1, self._ads || 0), AG = G.ads;
    var yPref = AG ? G.yPref + (AG.yPref - G.yPref) * adsK : G.yPref;
    var yRear = AG ? G.yRear + (AG.yRear - G.yRear) * adsK : G.yRear;
    var zC = AG ? G.zCenter + (AG.zCenter - G.zCenter) * adsK : G.zCenter;
    var obj = self.rifle.proto, objW = obj.matrixWorld;
    var fwd = new THREE.Vector3(0, 0, 1).transformDirection(objW);
    var up = new THREE.Vector3(0, 1, 0).transformDirection(objW);
    var right = new THREE.Vector3().crossVectors(fwd, up).normalize();
    var unit = new THREE.Vector3().setFromMatrixScale(objW).x;
    var palmLenW = wp(B.LeftHand).distanceTo(wp(B.LeftHandMiddle1));
    var pd = up.clone().addScaledVector(right, G.palmTilt).normalize();
    var fa = G.fingerAng * D;
    var f2 = fwd.clone().multiplyScalar(Math.cos(fa)).addScaledVector(right, Math.sin(fa));
    f2.addScaledVector(pd, -f2.dot(pd)).normalize();
    var c2 = pd.clone().multiplyScalar(-self.SG.Left.curl);
    var a2 = new THREE.Vector3().crossVectors(c2, f2).normalize();
    var halfExt = (Math.abs(pd.dot(up)) * HALF_H + Math.abs(pd.dot(right)) * HALF_W) * unit;
    var dist = halfExt + G.palmThick * palmLenW;
    var reachMax = LL * 0.94;
    var t0 = yPref, t1 = yRear, W = null, bestW = null, bestD = Infinity, N = 12;
    for (var i = 0; i < N; i++) {
      var t = t0 + (t1 - t0) * (i / (N - 1));
      var gc = obj.localToWorld(new THREE.Vector3(0, zC, -t));
      var w = gc.addScaledVector(pd, -dist).addScaledVector(f2, -G.palmFrac * palmLenW);
      var d = w.distanceTo(SL);
      if (d < bestD) { bestD = d; bestW = w; }
      if (d <= reachMax) { W = w; break; }
    }
    return { W: W || bestW, f2: f2, a2: a2, shortfall: W ? 0 : (bestD - reachMax) };
  };

  this.poseLeftHandRifle = function (LL, SL, pole) {
    var G = RIFLE_CFGS[self.rifle.kind || 'ak'].left, H = self.HF.Left;
    var T = self.rifleLeftTarget(LL, SL);
    self.ik(self.bones.LeftArm, self.bones.LeftForeArm, self.bones.LeftHand, T.W, pole);
    var e = wp(self.bones.LeftHand).sub(wp(self.bones.LeftForeArm)).normalize();
    var R = self.bones.LeftHand.getWorldQuaternion(new THREE.Quaternion()).multiply(H.wq.clone().invert());
    var aCur = H.a.clone().applyQuaternion(R);
    aCur.addScaledVector(e, -aCur.dot(e));
    var aTgt = T.a2.clone().addScaledVector(e, -T.a2.dot(e));
    if (aCur.lengthSq() > 1e-6 && aTgt.lengthSq() > 1e-6) {
      aCur.normalize(); aTgt.normalize();
      var ang = Math.atan2(e.dot(new THREE.Vector3().crossVectors(aCur, aTgt)), aCur.dot(aTgt));
      self.rotW(self.bones.LeftForeArm, e, ang * G.twistShare);
    }
    self.orientHand('Left', T.f2, T.a2);
    self.fingers('Left', G.curl, G.thumb);
  };

  (function () {
    var cf = HANDS_CAM_TARGET.clone().sub(HANDS_CAM_POS).normalize();
    var cr = new THREE.Vector3().crossVectors(cf, new THREE.Vector3(0, 1, 0)).normalize();
    var cu = new THREE.Vector3().crossVectors(cr, cf).normalize();
    self.camFrame = { pos: HANDS_CAM_POS.clone(), f: cf, u: cu, r: cr };
  })();

  /* ---------- применение позы к ригу ---------- */
  this.pose = function (p, fp) {
    var B = self.bones, rest = self.rest;
    var UP = self.UP, RT = self.RT, FW = self.FW, LF = self.LF;
    var wpp = function (b) { return b.getWorldPosition(new THREE.Vector3()); };

    for (var k in B) {
      B[k].quaternion.copy(rest[k].q);
      B[k].scale.copy(rest[k].s);
      B[k].position.copy(rest[k].p);
    }
    if (fp) {
      B.LeftArm.scale.multiplyScalar(ARMS_SCALE);
      B.RightArm.scale.multiplyScalar(ARMS_SCALE);
    }

    var sx = (p.sx || 0) + (self._genSwayY || 0) * 1.4;
    var sy = (p.sy || 0) + (self._genSwayP || 0) * 1.2;

    self.model.position.y = 0;
    self.model.updateMatrixWorld(true);
    self.rotW(B.Hips, UP, (p.hy || 0) * D);
    ['Spine', 'Spine1', 'Spine2'].forEach(function (k) {
      self.rotW(B[k], UP, sy * D / 3);
      self.rotW(B[k], LF, sx * D / 3);
    });
    self.rotW(B.Head, LF, (p.hx || 0) * D);
    [['Left', p.ltx, p.ltk], ['Right', p.rtx, p.rtk]].forEach(function (pair) {
      var s = pair[0], tx = pair[1] || 0, tk = pair[2] || 0;
      self.rotW(B[s + 'UpLeg'], LF, -tx * D);
      self.rotW(B[s + 'Leg'], LF, tk * D);
      self.rotW(B[s + 'Foot'], LF, (tx - tk) * D);
    });
    self.model.updateMatrixWorld(true);
    self.model.position.y = self.REST_ANKLE - Math.min(wpp(B.LeftFoot).y, wpp(B.RightFoot).y);
    self.model.updateMatrixWorld(true);

    var qT = B.Spine2.getWorldQuaternion(new THREE.Quaternion()).multiply(rest.Spine2.wq.clone().invert());
    var Ut = UP.clone().applyQuaternion(qT);
    var Ft = FW.clone().applyQuaternion(qT);
    var Rt = RT.clone().applyQuaternion(qT);
    var tgt = function (S, L, x, y, z) {
      return S.clone().addScaledVector(Rt, x * L).addScaledVector(Ut, y * L).addScaledVector(Ft, z * L);
    };
    var LR = self.reach('Right'), SR = wpp(B.RightArm);
    var LL = self.reach('Left'), SL = wpp(B.LeftArm);
    var rightPole = Ut.clone().multiplyScalar(-1).addScaledVector(Rt, 0.5).addScaledVector(Ft, -0.3);
    var leftPole  = Ut.clone().multiplyScalar(-1).addScaledVector(Rt, -0.5).addScaledVector(Ft, -0.3);

    var rkOff = null;
    if ((self.currentWeapon === 'rifle' || self.currentWeapon === 'smg') &&
        self.rifle && self.camFrame) {
      rkOff = new THREE.Vector3()
        .addScaledVector(self.camFrame.r, p.ox || 0)
        .addScaledVector(self.camFrame.u, p.oy || 0)
        .addScaledVector(self.camFrame.f, p.oz || 0);
    }
    var rTgt = tgt(SR, LR, p.rx, p.ry, p.rz);
    if (rkOff) rTgt.add(rkOff);
    self.ik(B.RightArm, B.RightForeArm, B.RightHand, rTgt, rightPole);

    var ph = (p.rphi || 0) * D;
    var a2 = Ut.clone().multiplyScalar(Math.cos(ph)).addScaledVector(Ft, Math.sin(ph))
      .applyAxisAngle(Ut, (p.ryaw || 0) * D).normalize();
    var fd = wpp(B.RightHand).clone().sub(wpp(B.RightForeArm)).normalize();
    var pr = fd.clone().addScaledVector(a2, -fd.dot(a2));
    var ln = pr.length(); pr.normalize();
    var gg = new THREE.Vector3().crossVectors(a2, Rt).normalize();
    if (gg.dot(pr) < 0) gg.negate();
    var w = Math.min(1, Math.max(0, (ln - 0.35) / 0.35));
    var f2 = pr.multiplyScalar(w).addScaledVector(gg, 1 - w).normalize();
    self.orientHand('Right', f2, a2);
    self._gunF = gg.clone();
    self._gunA = a2.clone();
    self.fingers('Right', p.curl, p.thumb);

    // --- ШПРИЦ: две руки, правая держит шприц, левая подставляется и шприц вбивается в неё ---
    if (self.currentWeapon === 'syringe' && self.syringe) {
      var sy = self.syringe;
      var SYD = (CL.syringe && CL.syringe.dur) || 3.4;
      var playing = self._swingType === 'syringe';
      var prog = playing ? Math.min(1, Math.max(0, self._animTime / SYD)) : 0;
      var smq = function (u) { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };

      /* Нажатие поршня во время введённой иглы */
      var prS = 0;
      if (playing) {
        if (prog >= 0.48 && prog < 0.66) prS = smq((prog - 0.48) / 0.18);
        else if (prog >= 0.66 && prog < 0.84) prS = 1 - smq((prog - 0.66) / 0.18);
      }
      sy._press = prS;

      /* Плавный подвод левой руки и шприца к точке укола */
      var presW = 0;
      if (playing) {
        if (prog < 0.18) presW = smq(prog / 0.18);
        else if (prog < 0.80) presW = 1;
        else if (prog < 0.98) presW = 1 - smq((prog - 0.80) / 0.18);
      }
      sy._lookW = playing ? presW * 0.65 : 0;

      /* Левая рука: обе руки видны в кадре, левая поднимает предплечье/кисть навстречу уколу */
      var lStart = tgt(SL, LL, -0.14, 0.04, 0.54);
      var lMeet  = tgt(SL, LL, -0.12, 0.16, 0.62);
      var lTgt = lStart.clone().lerp(lMeet, presW);
      self.ik(B.LeftArm, B.LeftForeArm, B.LeftHand, lTgt, leftPole);

      var fLr = wpp(B.LeftHand).clone().sub(wpp(B.LeftForeArm)).normalize();
      var aLr = Ut.clone();
      aLr.addScaledVector(fLr, -aLr.dot(fLr)).normalize();
      var fLp = Rt.clone().multiplyScalar(0.86).addScaledVector(Ft, -0.45).normalize();
      var aLp = Ut.clone().cross(fLp).normalize();
      var fLm = fLr.clone().lerp(fLp, presW).normalize();
      var aLm = aLr.clone().lerp(aLp, presW).normalize();
      self.orientHand('Left', fLm, aLm);
      self.fingers('Left', p.lcurl, 0.35);
      self.model.updateMatrixWorld(true);

      /* Правая рука держит шприц остриём к левой руке */
      var fHold = Ft.clone().multiplyScalar(0.88).addScaledVector(Ut, 0.25)
        .addScaledVector(Rt, -0.25).normalize();
      var fDrive = Ft.clone().multiplyScalar(0.68).addScaledVector(Ut, -0.38)
        .addScaledVector(Rt, -0.62).normalize();
      var f2s = fHold.clone().lerp(fDrive, presW * 0.9).normalize();
      var aT = Ut.clone();
      aT.addScaledVector(f2s, -aT.dot(f2s)).normalize();
      self.orientHand('Right', f2s, aT);
      self.fingers('Right', p.curl, p.thumb);
      self.placeSyringe();
      self.model.updateMatrixWorld(true);

      if (presW > 0.35) {
        var site = wpp(B.LeftForeArm).clone().lerp(wpp(B.LeftHand), SYR2.siteFrac)
          .addScaledVector(Ut, SYR2.siteUp);
        var pen = -SYR2.hover;
        if (prog >= 0.32 && prog < 0.48) {
          pen = -SYR2.hover + (SYR2.pen + SYR2.hover) * smq((prog - 0.32) / 0.16);
        } else if (prog >= 0.48 && prog < 0.72) {
          pen = SYR2.pen;
        } else if (prog >= 0.72) {
          pen = SYR2.pen + (-SYR2.hover - SYR2.pen) * smq((prog - 0.72) / 0.14);
        }
        var tipW = sy.holder.localToWorld(new THREE.Vector3(0, 0, sy.tipZ));
        var des = site.clone().addScaledVector(f2s, pen);
        var wr2 = wpp(B.RightHand).clone().add(des.sub(tipW));
        self.ik(B.RightArm, B.RightForeArm, B.RightHand, wr2, rightPole);
        self.orientHand('Right', f2s, aT);
        self.fingers('Right', p.curl, p.thumb);
        self.placeSyringe();
      }
      self.model.updateMatrixWorld(true);
      return;
    }

    // --- БУР: левая рука держит спереди как цевьё, правая — заднюю часть, без растяжения ---
    if (self.currentWeapon === 'drill' && self.drill) {
      self.ik(B.RightArm, B.RightForeArm, B.RightHand,
        tgt(SR, LR, p.rx, p.ry, p.rz), rightPole);
      self.ik(B.LeftArm, B.LeftForeArm, B.LeftHand,
        tgt(SL, LL, p.lx, p.ly, p.lz), leftPole);
      self.model.updateMatrixWorld(true);
      self.placeDrill();
      self.model.updateMatrixWorld(true);

      var gD = self._drillGrips;
      if (gD && gD.axis && (gD.r || gD.l)) {
        var axD = gD.axis;
        var palmLenR = wpp(B.RightHand).distanceTo(wpp(B.RightHandMiddle1)) || 0.08;
        var palmLenL = wpp(B.LeftHand).distanceTo(wpp(B.LeftHandMiddle1)) || 0.08;
        var wrB = (DRILL.wrK === undefined ? 0.35 : DRILL.wrK);
        var ptD = (DRILL.palmTilt === undefined ? 0.04 : DRILL.palmTilt);
        var pdD = Ut.clone().multiplyScalar(-1).addScaledVector(axD, ptD).normalize();
        var liftD = (DRILL.lift === undefined ? 0.008 : DRILL.lift);
        var liftDirD = pdD.clone().negate();

        if (gD.r) {
          var f2R = axD.clone();
          var c2R = pdD.clone().multiplyScalar(-self.SG.Right.curl);
          var a2R = new THREE.Vector3().crossVectors(c2R, f2R).normalize();
          var wrR = gD.r.clone()
            .addScaledVector(axD, -palmLenR * wrB)
            .addScaledVector(liftDirD, liftD);
          self.ik(B.RightArm, B.RightForeArm, B.RightHand, wrR, rightPole);
          self.orientHand('Right', f2R, a2R);
          self.fingers('Right',
            DRILL.rcurl !== undefined ? DRILL.rcurl : 0.90,
            DRILL.rthumb !== undefined ? DRILL.rthumb : 0.52);
        }

        if (gD.l) {
          var f2L = axD.clone();
          var c2L = pdD.clone().multiplyScalar(-self.SG.Left.curl);
          var a2L = new THREE.Vector3().crossVectors(c2L, f2L).normalize();
          var wrL = gD.l.clone()
            .addScaledVector(axD, -palmLenL * wrB)
            .addScaledVector(liftDirD, liftD);
          self.ik(B.LeftArm, B.LeftForeArm, B.LeftHand, wrL, leftPole);
          self.orientHand('Left', f2L, a2L);
          self.fingers('Left',
            DRILL.lcurl !== undefined ? DRILL.lcurl : 0.90,
            DRILL.lthumb !== undefined ? DRILL.lthumb : 0.48);
        }
      }
      self.model.updateMatrixWorld(true);
      return;
    }

    // --- КАЛАШ И ТОМПСОН ---
    if (self.currentWeapon === 'rifle' || self.currentWeapon === 'smg') {
      if (self.rifle) {
        var fF = f2.clone(), aF = a2.clone();
        if ((p.gw || 0) > 0.001) {
          var ge = self.gunFrame(p.gyaw || 0, p.gpitch || 0, p.groll || 0);
          fF.lerp(ge.f, p.gw).normalize();
          aF.lerp(ge.a, p.gw); aF.addScaledVector(fF, -aF.dot(fF)).normalize();
        }
        var adsK = p.ads || 0;
        if (adsK > 0.001) {
          var cfA = self.camFrame;
          var fAim = cfA.f.clone().normalize();
          var aAim = cfA.u.clone();
          aAim.addScaledVector(fAim, -aAim.dot(fAim)).normalize();
          fF.lerp(fAim, adsK * 0.72).normalize();
          aF.lerp(aAim, adsK * 0.72);
          aF.addScaledVector(fF, -aF.dot(fF)).normalize();
        }
        if (p.ppitch || p.pyaw || p.proll) {
          var cfD = self.camFrame;
          var qd = new THREE.Quaternion().setFromAxisAngle(cfD.u, -(p.pyaw || 0) * D)
            .multiply(new THREE.Quaternion().setFromAxisAngle(cfD.r, (p.ppitch || 0) * D))
            .multiply(new THREE.Quaternion().setFromAxisAngle(cfD.f, (p.proll || 0) * D));
          fF.applyQuaternion(qd); aF.applyQuaternion(qd);
          aF.addScaledVector(fF, -aF.dot(fF)).normalize();
        }
        self.orientHand('Right', fF, aF);
        if (adsK > 0.001) {
          var aimRightTgt = tgt(SR, LR, p.rx * (1 - 0.35 * adsK) + 0.04 * adsK,
            p.ry + 0.05 * adsK, p.rz + 0.08 * adsK);
          if (rkOff) aimRightTgt.add(rkOff);
          self.ik(B.RightArm, B.RightForeArm, B.RightHand, aimRightTgt, rightPole);
          self.orientHand('Right', fF, aF);
        }
        self.fingers('Right', p.curl, p.thumb, p.idx);
        self.model.updateMatrixWorld(true);
        self.placeRifle();
        self.model.updateMatrixWorld(true);
        self.poseLeftHandRifle(LL, SL, leftPole);
        self.model.updateMatrixWorld(true);
        return;
      }
    }

    // --- ЛЕВАЯ РУКА ДЛЯ ОСТАЛЬНЫХ ПРЕДМЕТОВ ---
    var gunCfg = null;
    if (self.currentWeapon === 'revolver' && self.revolver && REV.left) gunCfg = REV;
    else if (self.currentWeapon === 'shotgun' && self.shotgun && SGN.left) gunCfg = SGN;
    else if (self.currentWeapon === 'c4' && self.c4) gunCfg = C4G;

    if (gunCfg) {
      var gF = self._gunF, gA = self._gunA;
      var gR = new THREE.Vector3().crossVectors(gF, gA);
      var uu = self.HF.Right.palmLen * ARMS_SCALE;
      var wr = wpp(B.RightHand);
      var tL = wr.clone()
        .addScaledVector(gR, gunCfg.lr * uu)
        .addScaledVector(gA, gunCfg.lu * uu)
        .addScaledVector(gF, gunCfg.lf * uu);
      self.ik(B.LeftArm, B.LeftForeArm, B.LeftHand, tL, leftPole);
      var fL = gF.clone().addScaledVector(gR, gunCfg.lwrap).addScaledVector(gA, -0.1).normalize();
      var aL = gA.clone().addScaledVector(fL, -gA.dot(fL)).normalize();
      self.orientHand('Left', fL, aL);
      self.fingers('Left', gunCfg.lcurl, gunCfg.lthumb);
    } else if (self.currentWeapon === 'shotgun' ||
               (self.currentWeapon === 'ironAxe' && self.ironAxe) ||
               (self.currentWeapon === 'ironPickaxe' && self.ironPick)) {
      B.LeftArm.scale.setScalar(0.001);
      B.LeftForeArm.scale.setScalar(0.001);
      B.LeftHand.scale.setScalar(0.001);
    } else {
      self.ik(B.LeftArm, B.LeftForeArm, B.LeftHand, tgt(SL, LL, p.lx, p.ly, p.lz), leftPole);
      var fl = wpp(B.LeftHand).clone().sub(wpp(B.LeftForeArm)).normalize();
      var al = Ut.clone().multiplyScalar(0.8).addScaledVector(Rt, 0.5);
      al.addScaledVector(fl, -al.dot(fl)).normalize();
      self.orientHand('Left', fl, al);
      self.fingers('Left', p.lcurl, 0.35);
    }

    self.model.updateMatrixWorld(true);
    var rollVal = p.roll !== undefined ? p.roll : 90;
    if (self.currentWeapon === 'axe') self.placeAxe(rollVal);
    else if (self.currentWeapon === 'pickaxe') self.placeStonePick(rollVal);
    else if (self.currentWeapon === 'ironAxe') self.placeIronAxe(rollVal);
    else if (self.currentWeapon === 'ironPickaxe') self.placeIronPick(rollVal);
    else if (self.currentWeapon === 'hammer' && self.hammer) self.placeHammer(rollVal);
    else if (self.currentWeapon === 'torch' && self.torch) self.placeTorch(rollVal);
    else if (self.currentWeapon === 'plan' && self.plan) self.placePlan(rollVal);
    else if (self.currentWeapon === 'revolver' && self.revolver) self.placeRevolver();
    else if (self.currentWeapon === 'shotgun' && self.shotgun) self.placeShotgun();
    else if (self.currentWeapon === 'c4' && self.c4) self.placeC4();
  };
};

FirstPersonPlayer.prototype._applyVisibility = function (showArms) {
  if (!this.model || !this.meshes) return;
  this.visible = showArms;
  for (var i = 0; i < this.meshes.length; i++) {
    var m = this.meshes[i];
    var mn = (m.material && m.material.name) || '';
    var isArm = /arms/i.test(mn);
    if (this._firstPerson) m.visible = showArms && isArm;
    else m.visible = showArms;
  }
};

FirstPersonPlayer.prototype._makePlanTexture = function () {
  var c = document.createElement('canvas');
  c.width = 256; c.height = 192;
  var x = c.getContext('2d');
  x.fillStyle = '#9db6c9';
  x.fillRect(0, 0, 256, 192);
  for (var i = 0; i < 14; i++) {
    x.fillStyle = 'rgba(120,140,155,' + (0.05 + Math.random() * 0.08).toFixed(3) + ')';
    x.beginPath();
    x.arc(Math.random() * 256, Math.random() * 192, 6 + Math.random() * 22, 0, Math.PI * 2);
    x.fill();
  }
  x.strokeStyle = 'rgba(255,255,255,0.5)';
  x.lineWidth = 1;
  for (var gx = 0; gx <= 256; gx += 16) {
    x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, 192); x.stroke();
  }
  for (var gy = 0; gy <= 192; gy += 16) {
    x.beginPath(); x.moveTo(0, gy); x.lineTo(256, gy); x.stroke();
  }
  x.strokeStyle = 'rgba(255,255,255,0.8)';
  for (var g4 = 0; g4 <= 256; g4 += 64) {
    x.beginPath(); x.moveTo(g4, 0); x.lineTo(g4, 192); x.stroke();
    x.beginPath(); x.moveTo(0, g4); x.lineTo(256, g4); x.stroke();
  }
  x.strokeStyle = 'rgba(255,255,255,0.95)';
  x.lineWidth = 2;
  x.strokeRect(84, 92, 88, 44);
  x.beginPath();
  x.moveTo(84, 92); x.lineTo(128, 62); x.lineTo(172, 92); x.stroke();
  x.lineWidth = 1;
  for (var hx = 86; hx < 172; hx += 8) {
    x.beginPath(); x.moveTo(hx, 136); x.lineTo(hx + 6, 142); x.stroke();
  }
  x.strokeRect(84, 136, 88, 6);
  x.strokeRect(118, 110, 18, 26);
  x.fillStyle = 'rgba(255,255,255,0.9)';
  x.font = 'bold 13px Consolas,monospace';
  x.fillText('BRIX', 14, 26);
  x.font = '9px Consolas,monospace';
  x.fillText('FOUNDATION / WALL / CEILING', 14, 40);
  var t = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace !== undefined) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

FirstPersonPlayer.prototype.setWeapon = function (type) {
  var prev = this.currentWeapon;
  this.currentWeapon = type || 'none';
  var showArms = this.currentWeapon === 'axe' ||
    this.currentWeapon === 'pickaxe' ||
    this.currentWeapon === 'ironPickaxe' ||
    this.currentWeapon === 'ironAxe' ||
    this.currentWeapon === 'hammer' ||
    this.currentWeapon === 'torch' ||
    this.currentWeapon === 'c4' ||
    this.currentWeapon === 'plan' ||
    this.currentWeapon === 'revolver' ||
    this.currentWeapon === 'shotgun' ||
    this.currentWeapon === 'rifle' ||
    this.currentWeapon === 'smg' ||
    this.currentWeapon === 'syringe' ||
    this.currentWeapon === 'drill';

  this.visible = showArms;
  this._swingType = null;
  this._aiming = false;
  this._aimBlend = 0;
  if (this.currentWeapon !== 'drill') this._drillOn = false;

  if (!this.model || !this.meshes) return;
  this._applyVisibility(showArms);
  if (this.axe) this.axe.holder.visible = showArms && this.currentWeapon === 'axe';
  if (this.stonePick) this.stonePick.holder.visible = showArms && this.currentWeapon === 'pickaxe';
  if (this.ironPick) this.ironPick.holder.visible = showArms && this.currentWeapon === 'ironPickaxe';
  if (this.ironAxe) this.ironAxe.holder.visible = showArms && this.currentWeapon === 'ironAxe';
  if (this.hammer) this.hammer.holder.visible = showArms && this.currentWeapon === 'hammer';
  if (this.torch) this.torch.holder.visible = showArms && this.currentWeapon === 'torch';
  if (this.c4) this.c4.holder.visible = showArms && this.currentWeapon === 'c4';
  if (this.drill) this.drill.holder.visible = showArms && this.currentWeapon === 'drill';
  if (this.plan) this.plan.holder.visible = showArms && this.currentWeapon === 'plan';
  if (this.revolver) this.revolver.holder.visible = showArms && this.currentWeapon === 'revolver';
  if (this.shotgun) this.shotgun.holder.visible = showArms && this.currentWeapon === 'shotgun';

  if (this.rifle) {
    var isGun = this.currentWeapon === 'rifle' || this.currentWeapon === 'smg';
    var wasVisible = this.rifle.holder.visible;
    this.rifle.holder.visible = showArms && isGun;
    if (isGun) this._setRifleModel(this.currentWeapon === 'smg' ? 'tp' : 'ak');
    var wasGun = prev === 'rifle' || prev === 'smg';
    if (isGun && !wasGun && showArms) {
      this._holsterT = -1;
      this._holsterBase = null;
      this._deployT = 0;
      try { if (window.BrixSfx && this.rifle.kind === 'ak') BrixSfx.play('akDeploy', { volume: 0.8, jitter: 0.02 }); } catch (eDep) {}
    } else if (!isGun && wasGun && wasVisible) {
      this._deployT = -1;
      this._holsterT = 0;
      this._holsterBase = {
        pos: this.rifle.holder.position.clone(),
        quat: this.rifle.holder.quaternion.clone()
      };
      this.rifle.holder.visible = true;
      try { if (window.BrixSfx && this.rifle.kind === 'ak') BrixSfx.play('akHolster', { volume: 0.8, jitter: 0.02 }); } catch (eHol) {}
    }
  }

  if (this.syringe) {
    var syrOn = showArms && this.currentWeapon === 'syringe';
    this.syringe.holder.visible = syrOn;
    if (!syrOn && (this._swingType === 'syringe' || this._swingType === 'syrCheck')) {
      this._swingType = null;
    }
  }
};

FirstPersonPlayer.prototype.applySkin = function (group, url) {
  if (!group) return;
  if (group.userData._skinUrl === (url || null)) return;
  group.userData._skinUrl = url || null;
  var token = (group.userData._skinToken = (group.userData._skinToken || 0) + 1);

  group.traverse(function (o) {
    if (!o.isMesh || !o.material) return;
    var mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(function (m) {
      if (m.userData._origMap === undefined) {
        m.userData._origMap = m.map || null;
        m.userData._origColor = m.color ? m.color.getHex() : 0xffffff;
        m.userData._origRough = ('roughnessMap' in m) ? (m.roughnessMap || null) : undefined;
        m.userData._origMetal = ('metalnessMap' in m) ? (m.metalnessMap || null) : undefined;
        m.userData._origRoughF = ('roughness' in m) ? m.roughness : undefined;
        m.userData._origMetalF = ('metalness' in m) ? m.metalness : undefined;
      }
      m.map = m.userData._origMap;
      if (m.color) m.color.setHex(m.userData._origColor);
      if (m.userData._origRough !== undefined) m.roughnessMap = m.userData._origRough;
      if (m.userData._origMetal !== undefined) m.metalnessMap = m.userData._origMetal;
      if (m.userData._origRoughF !== undefined) m.roughness = m.userData._origRoughF;
      if (m.userData._origMetalF !== undefined) m.metalness = m.userData._origMetalF;
      m.needsUpdate = true;
    });
  });

  if (!url || !window.BrixWeaponSkins || !BrixWeaponSkins.getTex) return;
  var applyMaps = function (tex) {
    if (group.userData._skinToken !== token) return;
    group.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      var mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(function (m) {
        m.map = tex;
        if (m.color) m.color.setHex(0xffffff);
        if ('roughnessMap' in m) { m.roughnessMap = null; m.roughness = 0.6; }
        if ('metalnessMap' in m) { m.metalnessMap = null; m.metalness = 0.15; }
        m.needsUpdate = true;
      });
    });
  };
  BrixWeaponSkins.getTex(url, applyMaps);
};

FirstPersonPlayer.prototype.setSkinItem = function (skinId) {
  this._skinItem = skinId || null;
  this._applyDesiredSkin();
};

FirstPersonPlayer.prototype._applyDesiredSkin = function () {
  if (!window.BrixWeaponSkins) return;
  var id = this._skinItem || null;
  var sk = id ? BrixWeaponSkins.def(id) : null;
  var w = sk ? sk.wrap : null;
  if (this.revolver && this.revolver.wrap) {
    this.applySkin(this.revolver.wrap, id === 'exkimo' ? w : null);
  }
  if (this.rifle && this.rifle.models) {
    this.applySkin(this.rifle.models.ak, null);
    this.applySkin(this.rifle.models.tp, id === 'candy' ? w : null);
  }
  if (this.axe && this.axe.wrap) {
    this.applySkin(this.axe.wrap, id === 'frozen' ? w : null);
  }
  if (this.stonePick && this.stonePick.wrap) {
    this.applySkin(this.stonePick.wrap, null);
  }
  if (this.ironAxe && this.ironAxe.wrap) {
    this.applySkin(this.ironAxe.wrap, id === 'ice' ? w : null);
  }
  if (this.ironPick && this.ironPick.wrap) {
    this.applySkin(this.ironPick.wrap, id === 'retro' ? w : null);
  }
  if (this.c4 && this.c4.wrap) {
    this.applySkin(this.c4.wrap, id === 'gift' ? w : null);
  }
};

FirstPersonPlayer.prototype.playShoot = function () {
  if (!this.loaded || !this.visible) return;
  if (this.currentWeapon === 'revolver') {
    this._swingType = 'shoot';
    this._animTime = 0;
  } else if (this.currentWeapon === 'shotgun') {
    this._swingType = 'shootSg';
    this._animTime = 0;
  } else if (this.currentWeapon === 'rifle' || this.currentWeapon === 'smg') {
    var kick = this.currentWeapon === 'smg' ? 0.44 : 0.55;
    this._shotCount = (this._shotCount || 0) + 1;
    var pk = AK_RECOIL_PATTERN[(this._shotCount - 1) % AK_RECOIL_PATTERN.length];
    this._recSide = pk[0]; this._recVert = pk[1];
    this._rec = Math.min(1.8, (this._rec || 0) + kick + Math.random() * 0.2);
    this._shake = Math.min((this._shake || 0) + 0.30, 0.85);
  }
};

FirstPersonPlayer.prototype.playReload = function () {
  if (!this.loaded || !this.visible) return;
  if (this.currentWeapon === 'revolver') {
    this._swingType = 'reload';
    this._animTime = 0;
    this._aiming = false;
  } else if (this.currentWeapon === 'shotgun') {
    this._swingType = 'reloadSg';
    this._animTime = 0;
    this._aiming = false;
  } else if (this.currentWeapon === 'rifle' || this.currentWeapon === 'smg') {
    this._rifleReload = true;
    this._rifleReloadT = 0;
    this._aiming = false;
  }
};

FirstPersonPlayer.prototype.playSyringe = function () {
  if (!this.loaded || !this.visible) return;
  if (this.currentWeapon !== 'syringe') return;
  this._aiming = false;
  this._swingType = 'syringe';
  this._animTime = 0;
  if (this.syringe) this.syringe._press = 0;
};

/* Плавный осмотр оружия / предмета по клавише T */
FirstPersonPlayer.prototype.playInspect = function (customClip) {
  if (!this.loaded || !this.visible) return;
  if (customClip && CL[customClip]) {
    this._swingType = customClip;
    this._animTime = 0;
    return;
  }
  var clipName = 'inspect';
  if (this.currentWeapon === 'rifle') clipName = 'inspectRifle';
  else if (this.currentWeapon === 'smg') clipName = 'inspectTp';
  else if (this.currentWeapon === 'torch') clipName = 'torchWave';
  else if (this.currentWeapon === 'hammer') clipName = 'hammerSpin';
  else if (this.currentWeapon === 'c4') clipName = 'c4Arm';
  else if (this.currentWeapon === 'drill') clipName = 'drillPulse';
  else if (this.currentWeapon === 'syringe') clipName = 'syrCheck';
  else if (this.currentWeapon === 'axe' || this.currentWeapon === 'pickaxe' ||
           this.currentWeapon === 'ironAxe' || this.currentWeapon === 'ironPickaxe' ||
           this.currentWeapon === 'plan') {
    clipName = 'inspectTool';
  }
  if (CL[clipName]) {
    this._swingType = clipName;
    this._animTime = 0;
  }
};

FirstPersonPlayer.prototype.setAim = function (on) {
  this._aiming = !!on;
};

FirstPersonPlayer.prototype.aimProgress = function () {
  return this._aimBlend || 0;
};

FirstPersonPlayer.prototype.setVisible = function (v) {
  this.setWeapon(v ? 'axe' : null);
};

FirstPersonPlayer.prototype.triggerSwing = function (type) {
  if (!this.loaded || !this.visible) return;
  if (!CL[type]) return;
  this._swingType = type;
  this._animTime = 0;
};

FirstPersonPlayer.prototype.setRunning = function (v) {
  this._isRunning = !!v;
};

FirstPersonPlayer.prototype._riflePose = function (dt) {
  var A = RIFLE_CFGS[this.rifle && this.rifle.kind === 'tp' ? 'tp' : 'ak'].ads;
  var reloadDur = RIFLE_CFGS[this.rifle && this.rifle.kind === 'tp' ? 'tp' : 'ak'].reloadDur;
  var t = this._clock;
  var sm1 = function (cur, tgt, rate) {
    var n = cur + (tgt - cur) * (1 - Math.exp(-rate * dt));
    return Math.abs(n - tgt) < 0.002 ? tgt : n;
  };
  var wantAds = this._aiming && !this._isRunning && !this._rifleReload;
  this._ads = sm1(this._ads, wantAds ? 1 : 0, A.speed);
  this._runW = sm1(this._runW, this._isRunning ? 1 : 0, 9);

  var h = Math.min(dt, 1 / 30) / 2;
  for (var i = 0; i < 2; i++) {
    this._recV += (-420 * this._rec - 26 * this._recV) * h;
    this._rec += this._recV * h;
  }
  this._rec = Math.max(-0.4, Math.min(1.8, this._rec));
  this._shake *= Math.exp(-dt * 7);

  /* Чистая перезарядка калаша без лишних деталей и резких заломов */
  var relDip = 0;
  if (this._rifleReload) {
    this._rifleReloadT += dt;
    var rp = Math.min(1, this._rifleReloadT / reloadDur);
    if (rp >= 1) this._rifleReload = false;
    else {
      var u = rp < 0.22 ? rp / 0.22 : rp > 0.78 ? Math.max(0, (1 - rp) / 0.22) : 1;
      relDip = u * u * (3 - 2 * u);
    }
  }

  var tpHold = this.rifle && this.rifle.kind === 'tp';
  var idle = Object.assign({}, tpHold ? FIDLE_TP : FIDLE_AK);
  idle.sx += Math.sin(t * 1.8) * 0.85;
  idle.sy += Math.sin(t * 1.5) * 0.55;

  var run = Object.assign({}, tpHold ? F_RUN_TP : F_RUN_AK);
  run.sx += Math.sin(t * 8) * 1.25;
  run.gpitch += Math.sin(t * 8) * 1.25;
  run.gyaw += Math.cos(t * 4) * 1.05;

  var p = lerpP(idle, run, this._runW);

  if (this._swingType && CL[this._swingType] &&
      (this._swingType === 'inspectRifle' || this._swingType === 'inspectTp')) {
    var ic = CL[this._swingType];
    this._animTime += dt;
    if (this._animTime >= ic.dur) {
      this._swingType = null;
    } else {
      var ip = sample(ic.keys, Math.max(0, this._animTime) / ic.dur);
      p = lerpP(p, ip, 1);
    }
  }

  var ads = this._ads;
  p.ads = ads;
  p.sx *= (1 - 0.85 * ads);
  p.sy *= (1 - 0.85 * ads);

  var tr = function (f1, f2, ph) { return Math.sin(t * f1 + ph) + 0.6 * Math.sin(t * f2 + ph * 1.7); };
  var rec = this._rec, sh = this._shake, damp = (1 - 0.5 * ads);
  var recVert = this._recVert || 1.0, recSide = this._recSide || 0;

  p.oz = (0.026 * rec + 0.0025 * sh * tr(23, 37, 2.1)) * damp - 0.05 * relDip;
  p.oy = (0.004 * rec + 0.0022 * sh * tr(29, 41, 0.8)) * damp - 0.045 * relDip + Math.sin(t * 1.6) * 0.0012 * ads;
  p.ox = (0.0022 * sh * tr(31, 43, 1.7)) * damp;
  p.ppitch = (0.40 * recVert * rec + 0.35 * sh * tr(27, 39, 0.3)) * damp - 12 * relDip;
  p.pyaw = (0.32 * recSide * rec + 0.30 * sh * tr(25, 35, 1.1)) * damp + 10 * relDip;
  p.proll = (0.40 * sh * tr(21, 33, 2.6) + 0.15 * recSide * rec) * damp - 14 * relDip;

  var swayAdsK = 1 - 0.75 * ads;
  p.pyaw += (this._swayOY || 0) * swayAdsK;
  p.ppitch += (this._swayOP || 0) * swayAdsK;
  p.ljx = 0.0035 * sh * tr(33, 47, 0.9);
  p.ljy = 0.0030 * sh * tr(26, 45, 2.2);
  p.ljz = 0.0020 * sh * tr(30, 40, 1.4);

  /* Анимация доставания: плавно поднимается снизу-сбоку в рабочую стойку */
  if (this._deployT >= 0) {
    this._deployT += dt;
    var dp = Math.min(1, this._deployT / AK_DEP.dur);
    if (dp >= 1) this._deployT = -1;
    else {
      var de = dp * dp * (3 - 2 * dp);
      var k1 = 1 - de;
      p.oy -= AK_DEP.drop * k1;
      p.oz += 0.06 * k1;
      p.ppitch -= AK_DEP.pitch * k1;
      p.pyaw += AK_DEP.yaw * k1;
      p.proll -= AK_DEP.roll * k1;
      p.gw = 0;
      p.curl = Math.max(0.35, p.curl - 0.2 * k1);
    }
  }
  return p;
};

FirstPersonPlayer.prototype.update = function (dt, opts) {
  if (!this.loaded) return;
  this._clock += dt;

  if (opts && typeof opts.yaw === 'number' && dt > 0) {
    var SWC = AK_SWAY;
    if (this._swayLastYaw !== null) {
      var vYaw = (opts.yaw - this._swayLastYaw) / dt;
      var vPitch = ((opts.pitch || 0) - (this._swayLastPitch || 0)) / dt;
      if (vYaw > SWC.maxV) vYaw = SWC.maxV; else if (vYaw < -SWC.maxV) vYaw = -SWC.maxV;
      if (vPitch > SWC.maxV) vPitch = SWC.maxV; else if (vPitch < -SWC.maxV) vPitch = -SWC.maxV;
      var swTY = Math.max(-SWC.maxYaw, Math.min(SWC.maxYaw, vYaw * SWC.yaw));
      var swTP = Math.max(-SWC.maxPitch, Math.min(SWC.maxPitch, -vPitch * SWC.pitch));
      var swK = Math.min(1, dt * SWC.smooth);
      this._swayOY += (swTY - this._swayOY) * swK;
      this._swayOP += (swTP - this._swayOP) * swK;
      this._genSwayY += (Math.max(-5, Math.min(5, vYaw * 1.4)) - this._genSwayY) * swK;
      this._genSwayP += (Math.max(-4, Math.min(4, -vPitch * 1.1)) - this._genSwayP) * swK;
    }
    this._swayLastYaw = opts.yaw;
    this._swayLastPitch = opts.pitch || 0;
  }

  /* Анимация убирания калаша: строго обратная анимации доставания (уходит вниз с тем же наклоном) */
  if (this._holsterT >= 0 && this.rifle && this._holsterBase) {
    this._holsterT += dt;
    var hp = Math.min(1, this._holsterT / AK_HOLD.dur);
    var he = hp * hp * (3 - 2 * hp);
    var hold = this.rifle.holder;
    hold.position.copy(this._holsterBase.pos);
    hold.position.y -= AK_HOLD.drop * he;
    hold.quaternion.copy(this._holsterBase.quat);
    hold.rotateX(-AK_HOLD.pitch * D * he);
    hold.rotateY(AK_HOLD.yaw * D * he);
    hold.rotateZ(-AK_HOLD.roll * D * he);
    if (hp >= 1) {
      this._holsterT = -1;
      this._holsterBase = null;
      hold.visible = false;
    }
  }

  if (opts) {
    if (typeof opts.bobPhase === 'number') this._vmBob = opts.bobPhase;
    this._vmMoveW = (this._vmMoveW || 0) +
      (((opts.moving && opts.onGround) ? 1 : 0) - (this._vmMoveW || 0)) * Math.min(1, dt * 8);
    this._vmSprint = !!opts.sprint;
  }

  if (this.torchGlow) {
    var nightOn = this.currentWeapon === 'torch' && window.BrixEnvironment &&
      BrixEnvironment.isNight && BrixEnvironment.isNight();
    var wantGlow = nightOn ? 1.15 : 0;
    this._glowK = (this._glowK === undefined ? 0 : this._glowK) +
      (wantGlow - (this._glowK === undefined ? 0 : this._glowK)) * Math.min(1, dt * 3);
    this.torchGlow.intensity = this._glowK;
    this.torchGlow.visible = this._glowK > 0.02;
  }

  var idle;
  if (this.currentWeapon === 'revolver' || this.currentWeapon === 'shotgun') idle = FIDLE_REV;
  else if (this.currentWeapon === 'hammer') idle = FIDLE_MACE;
  else if (this.currentWeapon === 'torch') idle = FIDLE_TORCH;
  else if (this.currentWeapon === 'c4') idle = FIDLE_C4;
  else if (this.currentWeapon === 'syringe') idle = FIDLE_SYR;
  else if (this.currentWeapon === 'drill') idle = FIDLE_DRILL;
  else idle = FIDLE_AXE;

  var wantAim = this._aiming &&
    (this.currentWeapon === 'revolver' || this.currentWeapon === 'shotgun') &&
    !this._swingType && !this._isRunning;
  this._aimBlend += ((wantAim ? 1 : 0) - this._aimBlend) * Math.min(1, dt * 11);
  if (this._aimBlend < 0.002) this._aimBlend = 0;

  var p;
  if (this.currentWeapon === 'rifle' || this.currentWeapon === 'smg') {
    p = this._riflePose(dt);
  } else if (this._swingType && CL[this._swingType]) {
    var c = CL[this._swingType];
    this._animTime += dt;
    if (this._swingType === 'syringe' && window.__syrHold !== undefined) {
      this._animTime = window.__syrHold;
    }
    if (this._animTime >= c.dur) {
      this._swingType = null;
      p = Object.assign({}, idle);
    } else {
      p = sample(c.keys, Math.max(0, this._animTime) / c.dur);
    }
  } else {
    this._runW += ((this._isRunning ? 1 : 0) - this._runW) * Math.min(1, dt * 9);
    if (this._runW < 0.002) this._runW = 0;
    p = Object.assign({}, idle);

    var breath = Math.sin(this._clock * 1.85);
    var micro = Math.cos(this._clock * 1.15);
    p.sx += breath * 0.85;
    p.sy += micro * 0.45;
    if (this.currentWeapon === 'c4') {
      p.ry = (p.ry || 0.28) + breath * 0.012;
    } else if (this.currentWeapon === 'plan') {
      p.sx += micro * 1.4;
      p.ry = (p.ry || 0.08) + breath * 0.014;
    } else if (this.currentWeapon === 'torch') {
      p.sx += micro * 1.1;
      p.rphi = (p.rphi || 22) + breath * 1.6;
    }

    if ((this.currentWeapon === 'revolver' || this.currentWeapon === 'shotgun') &&
        this._runW > 0) {
      var runP = Object.assign({}, F_RUN_GUN);
      runP.sx += Math.sin(this._clock * 8) * 1.25;
      p = lerpP(p, runP, this._runW);
    }
  }

  if (this._aimBlend > 0) p = lerpP(p, FPOSE_AIM, this._aimBlend);
  this.pose(p, true);
};

FirstPersonPlayer.prototype.renderOverlay = function () {
  if (!this.loaded || !this.visible) return;
  if (!this.renderer) return;

  var aim = this._aimBlend || 0;
  HANDS_CAM_POS.set(0, 1.7 - 0.06 * aim, 0);

  var vmK = (this._vmMoveW || 0) * (this._vmSprint ? 1.7 : 1) * (1 - aim * 0.75);
  if (vmK > 0.001) {
    var vb = this._vmBob || 0;
    HANDS_CAM_POS.x += Math.sin(vb) * 0.012 * vmK;
    HANDS_CAM_POS.y += Math.abs(Math.cos(vb)) * 0.014 * vmK;
  }

  var syw = (this.currentWeapon === 'syringe' && this.syringe)
    ? (this.syringe._lookW || 0) : 0;
  HANDS_CAM_TARGET.set(0, CAM_TARGET_Y + 0.55 * aim - 0.22 * syw, 5);
  this.handsCamera.position.copy(HANDS_CAM_POS);
  this.handsCamera.up.set(0, 1, 0);
  this.handsCamera.lookAt(HANDS_CAM_TARGET);

  if (!this.camFrame) {
    var cf = HANDS_CAM_TARGET.clone().sub(HANDS_CAM_POS).normalize();
    var cr = new THREE.Vector3().crossVectors(cf, new THREE.Vector3(0, 1, 0)).normalize();
    var cu = new THREE.Vector3().crossVectors(cr, cf).normalize();
    this.camFrame = { pos: HANDS_CAM_POS.clone(), f: cf, u: cu, r: cr };
  }

  this.handsCamera.fov = 74;
  if (this.currentWeapon === 'rifle' || this.currentWeapon === 'smg') {
    var adsFov = RIFLE_CFGS[this.rifle && this.rifle.kind === 'tp' ? 'tp' : 'ak'].ads.fov;
    this.handsCamera.fov = 74 + (adsFov - 74) * (this._ads || 0);
  }
  this.handsCamera.aspect = this.camera.aspect;
  this.handsCamera.near = 0.02;
  this.handsCamera.far = 200;
  this.handsCamera.updateProjectionMatrix();

  var prevAutoClear = this.renderer.autoClear;
  this.renderer.autoClear = false;
  this.renderer.setRenderTarget(null);
  this.renderer.clearDepth();
  this.renderer.render(this.handsScene, this.handsCamera);
  this.renderer.autoClear = prevAutoClear;
};

FirstPersonPlayer.prototype.dispose = function () {
  if (this.model && this.model.parent) this.model.parent.remove(this.model);
  if (this.handsScene) {
    this.handsScene.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function (m) { m.dispose(); });
      }
    });
    while (this.handsScene.children.length) this.handsScene.remove(this.handsScene.children[0]);
  }
  this.model = null;
  this.axe = null;
  this.axeHolder = null;
  this.stonePick = null;
  this.ironPick = null;
  this.ironAxe = null;
  this.hammer = null;
  this.plan = null;
  this.torch = null;
  this.torchGlow = null;
  this.revolver = null;
  this.shotgun = null;
  this.rifle = null;
  this.c4 = null;
  this.syringe = null;
  this.drill = null;
  this.pickaxeHolder = null;
  this.bones = null;
  this.loaded = false;
  this.visible = false;
  this._drillOn = false;
  this._deployT = -1;
  this._holsterT = -1;
  this._holsterBase = null;
};

FirstPersonPlayer.REV = REV;
FirstPersonPlayer.SGN = SGN;
FirstPersonPlayer.AK = GRIP_AK;
FirstPersonPlayer.AK_LEFT = GRIP_AK_LEFT;
FirstPersonPlayer.AK_ADS = ADS_AK;
FirstPersonPlayer.TP = GRIP_TP;
FirstPersonPlayer.TP_LEFT = GRIP_TP_LEFT;
FirstPersonPlayer.TP_ADS = ADS_TP;
FirstPersonPlayer.TP_LEN = TP_LEN;
FirstPersonPlayer.TP_CFG = RIFLE_CFGS.tp;
FirstPersonPlayer.TORCH = TORCH;
FirstPersonPlayer.HAMMER = HAMMER;
FirstPersonPlayer.DRILL = DRILL;
FirstPersonPlayer.C4 = C4;
FirstPersonPlayer.C4G = C4G;
FirstPersonPlayer.SYR2 = SYR2;
FirstPersonPlayer.SYR_HEAL_T = SYR_HEAL_T;
FirstPersonPlayer.SYR_NEEDLE_T = SYR_NEEDLE_T;

return FirstPersonPlayer;
})();