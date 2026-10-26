/*
 * skins.js — Model 3D & efek visual untuk 26 skin pesawat (Three.js r128).
 *
 *  Elite  : model asli, hanya ganti warna.
 *  Epic   : cat mengkilap, garis balap, kokpit kaca, lampu sayap, nyala mesin.
 *  Legend : sayap baru, ekor ganda, winglet, neon, jejak partikel.
 *  Mythic : badan besar, warna berubah, cincin aura berputar, jejak api, kilau bintang.
 *  IMO    : sayap bulu emas berlapis, mahkota, 2 cincin, 5 bintang Pancasila, petir, jejak pelangi.
 *
 * API:  PKNSkins.mount(THREE, scene, planeGroup, skinId)   // pasang skin ke pesawat
 *       PKNSkins.tick(dt, speed)                            // panggil tiap frame
 *       PKNSkins.thumb(renderer, THREE, skinId, w, h)       // dataURL gambar pratinjau (cache)
 */
(function (root) {
  "use strict";

  /* ---------------- spesifikasi warna per skin ---------------- */
  var SPEC = {
    // Elite: b = badan, a = aksen
    "elite-1": { b: 0xffffff, a: 0xd62839 },
    "elite-2": { b: 0xeaf4ff, a: 0x1d6fe0 },
    "elite-3": { b: 0xeaffef, a: 0x1f9d4d },
    "elite-4": { b: 0xfff3e6, a: 0xf2761b },
    "elite-5": { b: 0xfffbe0, a: 0xe6b800 },
    "elite-6": { b: 0xf6ecff, a: 0x8a3fd1 },
    "elite-7": { b: 0xfff0f6, a: 0xe8467f },
    "elite-8": { b: 0x3a3f4a, a: 0xd62839 },
    "elite-9": { b: 0xb9bec7, a: 0x4b5260 },
    "elite-10": { b: 0xe3fffb, a: 0x12b5a5 },
    // Epic: b badan, a aksen, s garis, g warna nyala
    "epic-1": { b: 0xdff0ff, a: 0x2b7bff, s: 0x0b3fae, g: 0x62b4ff },
    "epic-2": { b: 0xe1ffee, a: 0x12b862, s: 0x066a38, g: 0x56ffa0 },
    "epic-3": { b: 0xffe5e5, a: 0xe52b3a, s: 0x7a0b18, g: 0xff6a6a },
    "epic-4": { b: 0xf1e5ff, a: 0x9b4dff, s: 0x4e1b9e, g: 0xc79bff },
    "epic-5": { b: 0xfff6d6, a: 0xf0a800, s: 0x9c5f00, g: 0xffd24a },
    "epic-6": { b: 0x1d2330, a: 0x2a3550, s: 0x00e1ff, g: 0x31e8ff },
    "epic-7": { b: 0xfff0f8, a: 0xff7ab8, s: 0xc23d84, g: 0xffb0d6 },
    // Legend: b badan, a aksen, n neon, t warna jejak, w model sayap
    "legend-1": { b: 0xffe9d2, a: 0xff5a14, n: 0xffd23a, t: [0xff3b0a, 0xff9a1a, 0xffe14a], w: "swept" },
    "legend-2": { b: 0xe8fbff, a: 0x2fb7ff, n: 0xaef2ff, t: [0x2fa8ff, 0x8fe3ff, 0xffffff], w: "delta" },
    "legend-3": { b: 0xfffbd0, a: 0xf5c400, n: 0xfff27a, t: [0xffd400, 0xfff27a, 0xffffff], w: "forward" },
    "legend-4": { b: 0xdcffe9, a: 0x0fae5c, n: 0x6bff9f, t: [0x0fcf6a, 0x7bffb0, 0xe4ffe9], w: "swept" },
    "legend-5": { b: 0x2a2140, a: 0x6b2dd6, n: 0xc07bff, t: [0x7a2dff, 0xc07bff, 0xff7bf5], w: "delta" },
    // Mythic: hue bergerak antara h0..h1
    "mythic-1": { h0: 0.00, h1: 0.14, ring: 0xff7a1a },
    "mythic-2": { h0: 0.46, h1: 0.60, ring: 0x33e6ff },
    "mythic-3": { h0: 0.72, h1: 0.86, ring: 0xc27dff }
  };

  /* ---------------- tekstur sprite (dibuat sekali) ---------------- */
  var TEX = null;
  function textures(THREE) {
    if (TEX) return TEX;
    function mk(draw) {
      var c = document.createElement("canvas"); c.width = c.height = 64;
      draw(c.getContext("2d")); return new THREE.CanvasTexture(c);
    }
    TEX = {
      dot: mk(function (g) {
        var r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(.35, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = r; g.fillRect(0, 0, 64, 64);
      }),
      star: mk(function (g) {
        g.translate(32, 32); g.fillStyle = "#fff"; g.beginPath();
        for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, r = i % 2 ? 6 : 30; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        g.closePath(); g.fill();
        var r2 = g.createRadialGradient(0, 0, 0, 0, 0, 14); r2.addColorStop(0, "rgba(255,255,255,1)"); r2.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = r2; g.fillRect(-32, -32, 64, 64);
      })
    };
    return TEX;
  }

  /* ---------------- partikel jejak (world-space) ---------------- */
  function Trail(THREE, cfg) {
    var tx = textures(THREE), group = new THREE.Group(), P = [], acc = 0, i;
    for (i = 0; i < cfg.n; i++) {
      var m = new THREE.SpriteMaterial({ map: cfg.star ? tx.star : tx.dot, transparent: true, depthWrite: false, fog: false, opacity: 0 });
      var s = new THREE.Sprite(m); s.visible = false; group.add(s);
      P.push({ s: s, age: 0, max: 1, vx: 0, vy: 0, on: false });
    }
    var cursor = 0;
    function spawn(o) {
      for (var k = 0; k < P.length; k++) {
        var p = P[(cursor + k) % P.length];
        if (p.on) continue;
        cursor = (cursor + k + 1) % P.length;
        p.on = true; p.age = 0; p.max = cfg.life * (.7 + Math.random() * .6);
        p.s.visible = true;
        p.s.position.set(o.x + (Math.random() - .5) * cfg.jit, o.y + (Math.random() - .5) * cfg.jit, o.z);
        p.vx = (Math.random() - .5) * cfg.drift; p.vy = (Math.random() - .5) * cfg.drift + (cfg.rise || 0);
        p.hue = Math.random();
        return;
      }
    }
    return {
      group: group,
      update: function (dt, V, origin, clock) {
        acc += dt * cfg.rate;
        var guard = 6;
        while (acc >= 1 && guard--) { acc -= 1; spawn(origin); }
        if (acc > 1) acc = 0;
        for (var k = 0; k < P.length; k++) {
          var p = P[k]; if (!p.on) continue;
          p.age += dt; var u = p.age / p.max;
          if (u >= 1) { p.on = false; p.s.visible = false; continue; }
          p.s.position.z += V * dt * (cfg.follow == null ? 1 : cfg.follow);
          p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt;
          var sz = cfg.s0 + (cfg.s1 - cfg.s0) * u;
          p.s.scale.set(sz, sz, 1);
          p.s.material.opacity = (1 - u) * (1 - u) * cfg.alpha;
          p.s.material.color.setHex(cfg.color(u, p.hue, clock));
        }
      },
      dispose: function () { P.forEach(function (p) { p.s.material.dispose(); }); }
    };
  }
  function hsl(THREE, h, s, l) { return new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l).getHex(); }
  function lerpHex(THREE, a, b, u) { return new THREE.Color(a).lerp(new THREE.Color(b), u).getHex(); }

  /* ---------------- pembangun pesawat ---------------- */
  function build(THREE, id) {
    var tier = id.split("-")[0], spec = SPEC[id], G = new THREE.Group(), anim = [], disposables = [];
    var tx = textures(THREE), trail = null, tailGlow = [];
    var inst = { id: id, tier: tier, group: G, trail: null };

    function lam(c, o) { var m = new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {})); disposables.push(m); return m; }
    function pho(c, o) { var m = new THREE.MeshPhongMaterial(Object.assign({ color: c, specular: 0xffffff, shininess: 90 }, o || {})); disposables.push(m); return m; }
    function box(w, h, d, x, y, z, mat, rx, ry, rz) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
      G.add(m); disposables.push(m.geometry); return m;
    }
    function cyl(rt, rb, h, seg, x, y, z, mat, rx, ry, rz) {
      var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z);
      m.rotation.set(rx || 0, ry || 0, rz || 0); G.add(m); disposables.push(m.geometry); return m;
    }
    function sph(r, x, y, z, mat, sx, sy, sz, parent) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat); m.position.set(x, y, z); m.scale.set(sx || 1, sy || 1, sz || 1);
      (parent || G).add(m); disposables.push(m.geometry); return m;
    }
    function sprite(map, color, size, x, y, z, op, parent) {
      var m = new THREE.SpriteMaterial({ map: map, color: color, transparent: true, depthWrite: false, fog: false, opacity: op == null ? 1 : op });
      var s = new THREE.Sprite(m); s.position.set(x, y, z); s.scale.set(size, size, 1); (parent || G).add(s); disposables.push(m); return s;
    }
    // sayap dari poligon (x, maju) — dicerminkan kiri/kanan
    function wing(pts, mat, thick, y, mir) {
      [1, -1].forEach(function (side) {
        var sh = new THREE.Shape();
        pts.forEach(function (p, i) { var x = p[0] * side, yy = p[1]; if (i) sh.lineTo(x, yy); else sh.moveTo(x, yy); });
        var g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
        var m = new THREE.Mesh(g, mat); m.rotation.x = -Math.PI / 2; m.position.y = (y || 0) - thick / 2; G.add(m); disposables.push(g);
      });
    }
    function twoSided(m) { m.side = THREE.DoubleSide; return m; }

    /* ======================= ELITE ======================= */
    if (tier === "elite") {
      var wm = lam(spec.b), rm = lam(spec.a);
      cyl(.4, .5, 4, 10, 0, 0, 0, wm, Math.PI / 2);
      cyl(0, .5, 1.2, 10, 0, 0, -2.6, rm, -Math.PI / 2);
      box(7, .12, 1.4, 0, 0, -.2, wm); box(7.2, .14, .4, 0, 0, -.75, rm);
      box(2.6, .1, .8, 0, 0, 1.8, wm); box(.1, 1.1, .9, 0, .6, 1.8, rm);
    }

    /* ======================= EPIC ======================= */
    else if (tier === "epic") {
      var eb = pho(spec.b, { emissive: spec.b, emissiveIntensity: .08 }), ea = pho(spec.a, { shininess: 120 }), es = pho(spec.s);
      var glass = pho(0x10243f, { emissive: spec.g, emissiveIntensity: .35, shininess: 140, transparent: true, opacity: .92 });
      var led = new THREE.MeshBasicMaterial({ color: spec.g }); disposables.push(led);
      cyl(.4, .5, 4, 14, 0, 0, 0, eb, Math.PI / 2);
      cyl(0, .5, 1.2, 14, 0, 0, -2.6, ea, -Math.PI / 2);
      box(7, .12, 1.4, 0, 0, -.2, eb); box(7.2, .14, .4, 0, 0, -.75, ea);
      box(2.6, .1, .8, 0, 0, 1.8, eb); box(.1, 1.1, .9, 0, .6, 1.8, ea);
      // garis balap ganda di badan + kokpit kaca
      box(.09, .03, 3.6, -.12, .44, -.1, es); box(.09, .03, 3.6, .12, .44, -.1, es);
      sph(.36, 0, .36, -.9, glass, 1, .75, 1.9);
      // lampu ujung sayap + strip aksen di sayap ekor
      [-1, 1].forEach(function (s) { box(.22, .2, .5, s * 3.55, 0, -.2, led); box(.8, .12, .12, s * 1.2, .09, 1.8, es); });
      tailGlow.push(sprite(tx.dot, spec.g, 1.5, 0, 0, 2.15, .85));
      inst.glowCol = spec.g;
      trail = Trail(THREE, { n: 18, rate: 22, life: .45, jit: .08, drift: .12, s0: .5, s1: .12, alpha: .8, color: function () { return spec.g; } });
    }

    /* ======================= LEGEND ======================= */
    else if (tier === "legend") {
      var lb = pho(spec.b, { emissive: spec.a, emissiveIntensity: .12 }), la = pho(spec.a, { emissive: spec.a, emissiveIntensity: .25, shininess: 130 });
      var ln = new THREE.MeshBasicMaterial({ color: spec.n }); disposables.push(ln);
      var lg = pho(0x0b1b30, { emissive: spec.n, emissiveIntensity: .45, shininess: 150, transparent: true, opacity: .93 });
      twoSided(lb); twoSided(la);
      cyl(.38, .5, 4.2, 14, 0, 0, 0, lb, Math.PI / 2);
      cyl(0, .5, 1.5, 14, 0, 0, -2.8, la, -Math.PI / 2);
      var W = { straight: [[.3, .9], [3.6, .9], [3.6, -.5], [.3, -.5]],
        swept: [[.3, 1.3], [3.9, -1.0], [3.9, -1.8], [.3, -.7]],
        delta: [[.3, 1.9], [3.5, -1.6], [.3, -1.6]],
        forward: [[.3, -.1], [3.9, 1.4], [3.9, .6], [.3, -.9]] }[spec.w];
      wing(W, lb, .14, 0);
      var tipZ = W.length === 3 ? -W[1][1] : -(W[1][1] + W[2][1]) / 2;   // z dunia = -y bentuk (y positif = maju)
      // strip neon di tepi sayap
      [-1, 1].forEach(function (s) {
        var a = W[0], b = W[1], dx = (b[0] - a[0]) * s, dz = -(b[1] - a[1]), len = Math.hypot(dx, dz);
        box(len, .05, .09, s * (a[0] + b[0]) / 2, .08, -(a[1] + b[1]) / 2, ln, 0, -Math.atan2(dz, dx), 0);
      });
      // ekor ganda + winglet + kokpit
      [-1, 1].forEach(function (s) {
        box(.1, 1.3, .9, s * .9, .65, 2.0, la, 0, 0, s * -.18);
        box(.1, .7, .6, s * (W[1][0] - .05), .35, tipZ, la, 0, 0, s * .25);
        box(1.2, .09, .7, s * .7, 0, 1.9, lb);
        cyl(.18, .24, 1.3, 10, s * 1.25, -.22, .5, la, Math.PI / 2);          // nacelle
        tailGlow.push(sprite(tx.dot, spec.n, 1.3, s * 1.25, -.22, 1.2, .9));
      });
      sph(.37, 0, .38, -1.0, lg, 1, .75, 2.0);
      tailGlow.push(sprite(tx.dot, spec.n, 2.2, 0, 0, 2.3, .8));
      trail = Trail(THREE, { n: 46, rate: 55, life: .75, jit: .22, drift: .5, s0: .9, s1: .2, alpha: .9,
        color: function (u) { return u < .5 ? lerpHex(THREE, spec.t[2], spec.t[1], u * 2) : lerpHex(THREE, spec.t[1], spec.t[0], (u - .5) * 2); } });
      anim.push(function (t) { tailGlow.forEach(function (g, i) { var k = 1 + .15 * Math.sin(t * 9 + i); g.scale.set(g.userData.s * k, g.userData.s * k, 1); }); });
    }

    /* ======================= MYTHIC ======================= */
    else if (tier === "mythic") {
      var mm = pho(0xffffff, { emissive: 0xffffff, emissiveIntensity: .35, shininess: 160 }),
          mm2 = pho(0xffffff, { emissive: 0xffffff, emissiveIntensity: .55, shininess: 160 });
      twoSided(mm); twoSided(mm2);
      var white = pho(0xffffff, { emissive: 0xdddddd, emissiveIntensity: .25, shininess: 160 });
      var mgl = pho(0x050a18, { emissive: 0xffffff, emissiveIntensity: .5, shininess: 200, transparent: true, opacity: .95 });
      cyl(.42, .56, 4.6, 16, 0, 0, 0, white, Math.PI / 2);
      cyl(0, .56, 1.9, 16, 0, 0, -3.1, mm2, -Math.PI / 2);
      wing([[.35, 1.5], [4.4, -1.4], [4.8, -2.4], [3.7, -2.4], [.35, -.9]], mm, .15, 0);       // sayap utama menyapu
      wing([[.35, 2.6], [1.9, 1.7], [1.9, 1.3], [.35, 1.5]], mm2, .1, .05);                    // canard
      wing([[.35, -1.4], [2.2, -2.2], [2.2, -2.9], [.35, -2.4]], mm, .1, .04);                 // ekor
      [-1, 1].forEach(function (s) {
        box(.12, 1.7, 1.1, s * 1.0, .85, 2.1, mm2, 0, 0, s * -.22);
        box(.1, 1.0, .8, s * 4.6, .5, 1.9, mm2, 0, 0, s * .3);
        cyl(.22, .3, 1.8, 12, s * 1.45, -.25, .6, mm2, Math.PI / 2);
        tailGlow.push(sprite(tx.dot, 0xffffff, 1.7, s * 1.45, -.25, 1.6, .95));
      });
      sph(.42, 0, .42, -1.3, mgl, 1, .75, 2.2);
      var halo = sprite(tx.dot, 0xffffff, 6, 0, 0, 0, .28);
      var tg = sprite(tx.dot, 0xffffff, 3, 0, 0, 2.6, .85); tailGlow.push(tg);
      // cincin aura
      var ringMat = new THREE.MeshBasicMaterial({ color: spec.ring, transparent: true, opacity: .75 }); disposables.push(ringMat);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, .07, 8, 56), ringMat); ring.rotation.x = Math.PI / 2; G.add(ring); disposables.push(ring.geometry);
      var ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.5, .05, 8, 48), ringMat); G.add(ring2); disposables.push(ring2.geometry);
      // kilau bintang yang mengorbit
      var sparks = [];
      for (var q = 0; q < 6; q++) sparks.push({ s: sprite(tx.star, 0xffffff, .7, 0, 0, 0, .95), a: q * Math.PI / 3, r: 3.2 + (q % 2) * .5, y: (q % 3 - 1) * .5 });
      trail = Trail(THREE, { n: 70, rate: 80, life: .95, jit: .3, drift: .8, s0: 1.4, s1: .25, alpha: .95,
        color: function (u, h, clk) { return hsl(THREE, spec.h0 + (spec.h1 - spec.h0) * (.5 + .5 * Math.sin(clk * 2 + u * 3)), 1, .5 + .1 * (1 - u)); } });
      anim.push(function (t) {
        var h = spec.h0 + (spec.h1 - spec.h0) * (.5 + .5 * Math.sin(t * 1.6)), c = hsl(THREE, h, 1, .55), c2 = hsl(THREE, h, .95, .5);
        mm.color.setHex(c); mm.emissive.setHex(c2); mm2.color.setHex(c); mm2.emissive.setHex(c);
        mgl.emissive.setHex(c);
        halo.material.color.setHex(c); tailGlow.forEach(function (g) { g.material.color.setHex(c); });
        ring.rotation.z = t * 1.4; ring2.rotation.y = t * 1.9; ring2.rotation.x = t * .6;
        ring.scale.setScalar(1 + .04 * Math.sin(t * 4)); ringMat.color.setHex(hsl(THREE, h + .05, 1, .6));
        sparks.forEach(function (p, i) {
          var a = p.a + t * 1.7; p.s.position.set(Math.cos(a) * p.r, p.y + Math.sin(t * 3 + i) * .25, Math.sin(a) * p.r * .8);
          var k = .55 + .35 * Math.sin(t * 6 + i * 1.7); p.s.scale.set(k, k, 1);
        });
        halo.scale.setScalar(6 + .5 * Math.sin(t * 3));
      });
    }

    /* ======================= IMO ======================= */
    else {
      var gold = pho(0xffd86b, { emissive: 0xffa800, emissiveIntensity: .45, shininess: 200 }), pearl = pho(0xfffaf0, { emissive: 0xfff0c0, emissiveIntensity: .4, shininess: 200 });
      var red = pho(0xe0182d, { emissive: 0xc0001a, emissiveIntensity: .5, shininess: 160 });
      var layer = [pho(0xffe9a0, { emissive: 0xffc100, emissiveIntensity: .5, shininess: 200 }), pho(0xffffff, { emissive: 0xffffff, emissiveIntensity: .35, shininess: 200 }), pho(0xffd24a, { emissive: 0xff9d00, emissiveIntensity: .55, shininess: 200 })];
      twoSided(gold); twoSided(pearl); twoSided(red); layer.forEach(twoSided);
      var glassI = pho(0x07101f, { emissive: 0xffd24a, emissiveIntensity: .6, shininess: 220, transparent: true, opacity: .95 });
      cyl(.46, .6, 5, 18, 0, 0, 0, pearl, Math.PI / 2);
      cyl(0, .6, 2.2, 18, 0, 0, -3.5, gold, -Math.PI / 2);
      box(1.1, .08, 3.6, 0, .5, .2, red);                                   // garis merah putih di punggung
      // sayap bulu garuda — 3 lapis
      wing([[.4, 1.6], [4.6, -.8], [5.2, -1.9], [4.1, -1.7], [.4, -.6]], layer[0], .14, .0);
      wing([[.4, 1.0], [5.6, -1.6], [6.0, -2.6], [4.8, -2.4], [.4, -1.4]], layer[1], .12, .06);
      wing([[.4, .3], [6.5, -2.6], [6.9, -3.5], [5.5, -3.2], [.4, -2.1]], layer[2], .1, .12);
      wing([[.4, 3.0], [2.2, 1.9], [2.2, 1.4], [.4, 1.7]], gold, .1, .05);
      [-1, 1].forEach(function (s) {
        box(.12, 2.1, 1.2, s * 1.1, 1.05, 2.4, gold, 0, 0, s * -.25);
        cyl(.26, .34, 2.0, 12, s * 1.6, -.28, .7, gold, Math.PI / 2);
        tailGlow.push(sprite(tx.dot, 0xffe27a, 2.0, s * 1.6, -.28, 1.8, .95));
      });
      // mahkota di ekor
      for (var cI = -2; cI <= 2; cI++) box(.1, .9 - Math.abs(cI) * .15, .3, 0, 1.0 + (cI === 0 ? .2 : 0), 2.1 - Math.abs(cI) * .05, gold, cI * .12, 0, cI * .22);
      sph(.46, 0, .46, -1.5, glassI, 1, .75, 2.3);
      var haloI = sprite(tx.dot, 0xffe9a0, 8, 0, 0, 0, .35);
      tailGlow.push(sprite(tx.dot, 0xfff2b0, 3.6, 0, 0, 3.0, .9));
      // dua cincin yang saling menyilang
      var ringA = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: .85 }); disposables.push(ringA);
      var r1 = new THREE.Mesh(new THREE.TorusGeometry(4.2, .08, 8, 72), ringA), r2 = new THREE.Mesh(new THREE.TorusGeometry(3.5, .06, 8, 64), ringA);
      G.add(r1); G.add(r2); disposables.push(r1.geometry, r2.geometry);
      // 5 bintang Pancasila mengorbit
      var stars = [];
      for (var sI = 0; sI < 5; sI++) stars.push({ s: sprite(tx.star, 0xffffff, 1.5, 0, 0, 0, 1), a: sI * Math.PI * 2 / 5 });
      // percikan kecil
      var spk = [];
      for (var kI = 0; kI < 10; kI++) spk.push({ s: sprite(tx.star, 0xffffff, .5, 0, 0, 0, .9), a: Math.random() * 6.28, r: 4 + Math.random() * 2.5, y: (Math.random() - .5) * 2.5, sp: .8 + Math.random() * 1.6 });
      // petir: beberapa polyline yang berkedip
      var bolts = [], boltMat = new THREE.LineBasicMaterial({ color: 0xfff6c8, transparent: true, opacity: .95 }); disposables.push(boltMat);
      for (var bI = 0; bI < 4; bI++) {
        var geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
        var ln2 = new THREE.Line(geo, boltMat); ln2.frustumCulled = false; G.add(ln2); disposables.push(geo); bolts.push({ l: ln2, t: Math.random() });
      }
      function rebolt(b) {
        var p = b.l.geometry.attributes.position, a = Math.random() * 6.28, r0 = 1.2, r1b = 4.3, y0 = (Math.random() - .5) * .8;
        for (var i = 0; i < 8; i++) {
          var u = i / 7, rr = r0 + (r1b - r0) * u, jit = i === 0 || i === 7 ? 0 : (Math.random() - .5) * .9;
          p.setXYZ(i, Math.cos(a + jit * .15) * rr, y0 + jit * .8 + u * (Math.random() - .5), Math.sin(a + jit * .15) * rr);
        }
        p.needsUpdate = true;
      }
      bolts.forEach(rebolt);
      trail = Trail(THREE, { n: 90, rate: 100, life: 1.1, jit: .35, drift: .9, s0: 1.7, s1: .3, alpha: .95,
        color: function (u, h, clk) { return hsl(THREE, clk * .35 + u * .9 + h * .15, 1, .58); } });
      anim.push(function (t, dt) {
        r1.rotation.set(t * 1.1, t * .7, 0); r2.rotation.set(Math.PI / 2 + t * .5, t * 1.3, 0);
        ringA.color.setHex(hsl(THREE, t * .25, 1, .72));
        stars.forEach(function (p, i) {
          var a = p.a + t * 1.4; p.s.position.set(Math.cos(a) * 4.8, Math.sin(t * 2 + i * 1.3) * .6 + .3, Math.sin(a) * 3.6);
          var k = 1.3 + .4 * Math.sin(t * 5 + i); p.s.scale.set(k, k, 1); p.s.material.color.setHex(hsl(THREE, t * .3 + i / 5, 1, .72));
        });
        spk.forEach(function (p) {
          var a = p.a + t * p.sp; p.s.position.set(Math.cos(a) * p.r, p.y + Math.sin(t * 4 + p.a) * .3, Math.sin(a) * p.r * .8);
          var k = .3 + .3 * Math.abs(Math.sin(t * 7 + p.a * 3)); p.s.scale.set(k, k, 1);
        });
        bolts.forEach(function (b) { b.t -= dt; if (b.t <= 0) { b.t = .06 + Math.random() * .22; rebolt(b); } b.l.visible = Math.random() > .12; });
        haloI.scale.setScalar(8 + .7 * Math.sin(t * 2.5)); haloI.material.color.setHex(hsl(THREE, t * .12, .9, .78));
        tailGlow.forEach(function (g) { var k = 1 + .12 * Math.sin(t * 8); g.scale.set(g.userData.s * k, g.userData.s * k, 1); });
      });
    }

    if (tier === "imo") G.scale.setScalar(.85); else if (tier === "mythic") G.scale.setScalar(.92);
    tailGlow.forEach(function (g) { g.userData.s = g.scale.x; });
    if (tier === "epic") anim.push(function (t) { tailGlow.forEach(function (g) { var k = 1 + .18 * Math.sin(t * 10); g.scale.set(g.userData.s * k, g.userData.s * k, 1); }); });

    inst.trail = trail ? trail.group : null;
    inst.update = function (t, dt, V, origin) {
      for (var i = 0; i < anim.length; i++) anim[i](t, dt);
      if (trail) trail.update(dt, V, origin, t);
    };
    inst.dispose = function () {
      disposables.forEach(function (d) { if (d.dispose) d.dispose(); });
      if (trail) trail.dispose();
    };
    return inst;
  }

  /* ---------------- pemasangan ke game ---------------- */
  var cur = null, clock = 0, tmp = null;
  function mount(THREE, scene, plane, id) {
    if (cur) {
      plane.remove(cur.group);
      if (cur.trail) scene.remove(cur.trail);
      cur.dispose();
    }
    cur = build(THREE, id);
    plane.add(cur.group);
    if (cur.trail) scene.add(cur.trail);
    cur._plane = plane; cur._THREE = THREE;
    if (!tmp) tmp = new THREE.Vector3();
    return cur;
  }
  function tick(dt, V) {
    if (!cur) return;
    clock += dt;
    cur._plane.updateMatrixWorld(true);
    tmp.set(0, 0, 2.3); cur._plane.localToWorld(tmp);
    cur.update(clock, dt, V, tmp);
  }

  /* ---------------- thumbnail (render sekali, di-cache) ---------------- */
  var cache = {}, BGS = { elite: ["#24334f", "#0d1526"], epic: ["#3a2467", "#120b25"], legend: ["#6a4510", "#1d1206"], mythic: ["#6b1230", "#1b0610"], imo: ["#6d5a1c", "#241a05"] };
  function thumb(R, THREE, id, w, h) {
    var key = id + "@" + w + "x" + h;
    if (cache[key]) return cache[key];
    var url = "";
    try {
      var scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, w / h, .1, 100);
      var tier = id.split("-")[0], bg = BGS[tier];
      var bc = document.createElement("canvas"); bc.width = 4; bc.height = 128; var bg2 = bc.getContext("2d"), gr = bg2.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]); bg2.fillStyle = gr; bg2.fillRect(0, 0, 4, 128);
      var bt = new THREE.CanvasTexture(bc); scene.background = bt;
      scene.add(new THREE.HemisphereLight(0xffffff, 0x7799bb, .9)); var dl = new THREE.DirectionalLight(0xffffff, .7); dl.position.set(5, 10, 8); scene.add(dl);
      var holder = new THREE.Group(); scene.add(holder);
      var inst = build(THREE, id); holder.add(inst.group);
      if (inst.trail) { scene.add(inst.trail); }
      // "prewarm": jalankan beberapa frame supaya jejak partikel terbentuk
      holder.updateMatrixWorld(true);
      var o = new THREE.Vector3(0, 0, 2.3);
      for (var i = 0; i < 40; i++) {
        holder.updateMatrixWorld(true);
        var wo = o.clone(); inst.group.localToWorld(wo);
        inst.update(1.3 + i / 30, 1 / 30, 9, wo);   // kecepatan kecil → jejak pendek & rapat
      }
      // kamera mengitari pesawat (tampak 3/4 dari belakang-atas) supaya jejak partikel tetap searah badan pesawat
      var size = { elite: 12, epic: 12.5, legend: 14.5, mythic: 18, imo: 23 }[tier], yaw = .62, d = size * 1.3;
      cam.position.set(Math.sin(yaw) * d, size * .42, Math.cos(yaw) * d); cam.lookAt(0, 0, tier === "imo" ? 1.5 : 1);
      var rt = new THREE.WebGLRenderTarget(w, h), buf = new Uint8Array(w * h * 4);
      var prevT = R.getRenderTarget();
      R.setRenderTarget(rt); R.render(scene, cam); R.readRenderTargetPixels(rt, 0, 0, w, h, buf); R.setRenderTarget(prevT);
      var c = document.createElement("canvas"); c.width = w; c.height = h; var g = c.getContext("2d"), img = g.createImageData(w, h);
      for (var y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      g.putImageData(img, 0, 0); url = c.toDataURL("image/png");
      rt.dispose(); bt.dispose(); inst.dispose();
    } catch (e) { url = ""; if (root.console) console.warn("thumb gagal", id, e); }
    cache[key] = url; return url;
  }

  root.PKNSkins = { mount: mount, tick: tick, thumb: thumb, SPEC: SPEC, build: build };
})(window);
