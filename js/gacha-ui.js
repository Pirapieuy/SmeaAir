/*
 * gacha-ui.js — Layar Gacha, animasi draw, Menu Koleksi, dan audio draw.
 * Bergantung pada: GachaCore (gacha-core.js), PKNSkins (skins.js).
 *
 *   GachaUI.init({ app, THREE, renderer, onEquip(skinId) })
 *   GachaUI.refresh()                 // perbarui chip Poin / progres di menu
 *   GachaUI.showEarned(info)          // tampilkan "+N Poin" di layar akhir
 */
(function (root) {
  "use strict";
  var GC = root.GachaCore, CF = GC.CONFIG, TIERS = CF.tiers;
  var ctx = null, panels = {}, busy = false, skipFx = false, lastN = 10, collTab = "all", muted = false;

  function $(s, e) { return (e || document).querySelector(s); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function fmt(n) { return Number(n).toLocaleString("id-ID"); }
  function tierOf(id) { return GC.TIER_BY_ID[id]; }
  function pct(x) { return (Math.round(x * 100) / 100).toString().replace(".", ","); }
  function now() { return performance.now(); }

  /* ======================= AUDIO ======================= */
  var AUD = {}, FILES = { bgm: "draw-bgm", charge: "draw-charge", elite: "draw-reveal-elite", epic: "draw-reveal-epic",
    legend: "draw-reveal-legend", mythic: "draw-reveal-mythic", imo: "draw-reveal-imo", coin: "draw-coin", tick: "draw-tick" };
  var BGM_VOL = .38, bgmTimer = null, chargeEl = null;
  try { muted = localStorage.getItem("pkn.mute") === "1"; } catch (e) { }

  function audioInit() {
    if (AUD.bgm) return;
    for (var k in FILES) { var a = new Audio("audio/" + FILES[k] + ".mp3"); a.preload = "auto"; AUD[k] = a; }
    AUD.bgm.loop = true;
  }
  function fadeBgm(target, ms, then) {
    var a = AUD.bgm; if (!a) return;
    clearInterval(bgmTimer);
    var from = a.volume, t0 = now();
    bgmTimer = setInterval(function () {
      var u = Math.min(1, (now() - t0) / ms);
      a.volume = Math.max(0, Math.min(1, from + (target - from) * u));
      if (u >= 1) { clearInterval(bgmTimer); bgmTimer = null; if (then) then(); }
    }, 40);
  }
  function bgmOn() {
    audioInit(); var a = AUD.bgm; if (muted) return;
    try { if (a.paused) { a.volume = 0; a.currentTime = 0; var p = a.play(); if (p && p.catch) p.catch(function () { }); } } catch (e) { }
    fadeBgm(BGM_VOL, 900);
  }
  function bgmOff() {
    var a = AUD.bgm; if (!a) return;
    fadeBgm(0, 500, function () { try { a.pause(); } catch (e) { } });
  }
  function duck(on) { if (AUD.bgm && !AUD.bgm.paused) fadeBgm(on ? .1 : BGM_VOL, 400); }
  function play(k, vol, delay) {
    if (muted) return null; audioInit();
    var a = AUD[k]; if (!a) return null;
    function go() { try { var c = a.cloneNode(); c.volume = vol == null ? .8 : vol; var p = c.play(); if (p && p.catch) p.catch(function () { }); return c; } catch (e) { return null; } }
    if (delay) { setTimeout(go, delay); return null; }
    return go();
  }
  function setMuted(m) {
    muted = m; try { localStorage.setItem("pkn.mute", m ? "1" : "0"); } catch (e) { }
    if (m) { bgmOff(); if (chargeEl) try { chargeEl.pause(); } catch (e) { } } else if (panels.gacha && !panels.gacha.hidden) bgmOn();
    document.querySelectorAll(".gx-mute").forEach(function (b) { b.textContent = m ? "🔇" : "🔊"; });
  }
  document.addEventListener("visibilitychange", function () {
    var a = AUD.bgm; if (!a) return;
    if (document.hidden) { try { a.pause(); } catch (e) { } }
    else if (!muted && panels.gacha && !panels.gacha.hidden) { try { a.play().catch(function () { }); } catch (e) { } }
  });

  /* ======================= PANEL: GACHA ======================= */
  function buildGacha() {
    var p = el("div", "gx", "");
    p.id = "gacha"; p.hidden = true;
    p.innerHTML =
      '<div class="gx-top"><button class="gx-ic" data-a="back" aria-label="Kembali">←</button><h2>Gacha Pesawat</h2>' +
      '<button class="gx-ic gx-mute" data-a="mute" aria-label="Suara">🔊</button></div>' +
      '<div class="gx-body">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:2px 0 8px">' +
      '<span class="gx-chip">💎 <span class="g-pts">0</span> Poin</span><span class="gx-chip">🧩 <span class="g-prog">0/26</span></span></div>' +
      '<div class="gx-hero t-imo"><span class="tg">IMO · ' + pct(TIERS[4].rate) + '%</span><img class="g-hero" alt="Garuda Pancasila"><h3>Garuda Pancasila</h3>' +
      '<p>Skin IMO paling eksklusif — cincin cahaya, bintang Pancasila &amp; jejak pelangi.</p></div>' +
      '<div class="gx-btns"><button data-a="d1"><span>Spin 1×</span><small>💎 ' + CF.cost1 + '</small></button>' +
      '<button class="ten" data-a="d10"><span>Spin 10×</span><small>💎 ' + CF.cost10 + ' · hemat ' + (CF.cost1 * 10 - CF.cost10) + '</small></button></div>' +
      '<p class="gx-note g-msg"></p>' +
      '<div style="text-align:center"><button class="gx-link" data-a="coll">🎒 Buka Koleksi</button></div>' +
      '</div>';
    return p;
  }
  function refreshGacha() {
    var p = panels.gacha, s = GC.get();
    $(".g-pts", p).textContent = fmt(s.pts);
    $(".g-prog", p).textContent = GC.ownedCount() + "/" + GC.TOTAL;
    var b1 = $('[data-a="d1"]', p), b10 = $('[data-a="d10"]', p);
    b1.disabled = !GC.canAfford(1); b10.disabled = !GC.canAfford(10);
    var msg = $(".g-msg", p), left = GC.dailyLeft();
    msg.className = "gx-note g-msg";
    msg.innerHTML = '<b>' + CF.scorePerPoint + ' Score = 1 Poin</b> · Poin hari ini dari permainan: <b>' + (CF.dailyCap - left) + '/' + CF.dailyCap + '</b>' +
      (left === 0 ? '<br>Batas harian tercapai — Poin dari bermain terisi lagi besok.' : '');
    if (!GC.canAfford(1)) msg.innerHTML += '<br>Poin belum cukup. Main dulu untuk kumpulkan Poin (kurang <b>' + (CF.cost1 - s.pts) + '</b> untuk 1× Spin).';
  }

  /* ======================= PANEL: KOLEKSI ======================= */
  function buildColl() {
    var p = el("div", "gx", ""); p.id = "coll"; p.hidden = true;
    p.innerHTML =
      '<div class="gx-top"><button class="gx-ic" data-a="back" aria-label="Kembali">←</button><h2>Koleksi Pesawat</h2><button class="gx-ic" data-a="gacha" aria-label="Gacha">🎰</button></div>' +
      '<div class="gx-prog"><div class="row"><span style="font-size:17px;color:#fff">Total Progress <b class="c-total">0/26</b> Skin</span><span class="c-pct">0%</span></div><div class="bar"><i class="c-bar" style="width:0"></i></div></div>' +
      '<div class="gx-tabs"></div>' +
      '<div class="gx-body"><div class="gx-grid"></div><p class="gx-note c-eq" style="margin-top:12px"></p></div>' +
      '<div class="gx-sheet" hidden><div class="pn"></div></div>';
    return p;
  }
  function thumbURL(id, w, h) {
    return PKNSkins.thumb(ctx.renderer, ctx.THREE, id, w || 288, h || 216);
  }
  function refreshColl() {
    var p = panels.coll, s = GC.get(), total = GC.TOTAL, own = GC.ownedCount();
    $(".c-total", p).textContent = own + "/" + total;
    $(".c-pct", p).textContent = Math.round(own / total * 100) + "%";
    $(".c-bar", p).style.width = (own / total * 100) + "%";
    var tabs = $(".gx-tabs", p);
    var th = '<button data-t="all" class="' + (collTab === "all" ? "on" : "") + '">Semua ' + own + '/' + total + '</button>';
    TIERS.forEach(function (t) {
      th += '<button data-t="' + t.id + '" class="t-' + t.id + (collTab === t.id ? " on" : "") + '">' + t.name + ' ' + GC.ownedInTier(t.id) + '/' + t.count + '</button>';
    });
    tabs.innerHTML = th;
    var grid = $(".gx-grid", p); grid.innerHTML = "";
    GC.SKINS.forEach(function (sk) {
      if (collTab !== "all" && sk.tier !== collTab) return;
      var st = GC.status(sk.id), t = tierOf(sk.tier);
      var c = el("button", "cc t-" + sk.tier + (st === "equipped" ? " owned eq" : st === "owned" ? " owned" : " lock"));
      c.dataset.id = sk.id;
      var img = thumbURL(sk.id);
      c.innerHTML = '<img alt="" src="' + img + '">' + (st === "locked" ? '<span class="lk">🔒</span>' : '') +
        (st === "equipped" ? '<span class="bd">✔ Dipakai</span>' : '') + (GC.isNewBadge(sk.id) ? '<span class="new">BARU</span>' : '') +
        '<span class="nm">' + (st === "locked" ? "???" : sk.name) + '</span><span class="tr">' + t.name.toUpperCase() + '</span>';
      grid.appendChild(c);
    });
    $(".c-eq", p).innerHTML = 'Pesawat aktif: <b>' + GC.BY_ID[s.equipped].name + '</b> (' + tierOf(GC.BY_ID[s.equipped].tier).name + ')';
  }
  function openSheet(id) {
    var p = panels.coll, sh = $(".gx-sheet", p), pn = $(".pn", sh), sk = GC.BY_ID[id], t = tierOf(sk.tier), st = GC.status(id);
    GC.markSeen(id);
    sh.className = "gx-sheet t-" + sk.tier + (st === "locked" ? " lock" : "");
    var act;
    if (st === "equipped") act = '<button disabled>✔ Sedang dipakai</button>';
    else if (st === "owned") act = '<button data-a="equip" data-id="' + id + '">Pakai Skin</button>';
    else act = '<button data-a="gacha">🎰 Dapatkan lewat Gacha</button>';
    pn.innerHTML = '<img alt="" src="' + thumbURL(id) + '"><h3>' + (st === "locked" ? "???" : sk.name) + '</h3><div class="tr">' + t.name.toUpperCase() + ' · ' + pct(t.rate / t.count) + '% per draw</div>' +
      '<p>' + (st === "locked" ? "Skin ini belum terbuka. " : "") + sk.desc + '</p>' +
      '<p style="font-size:13px;color:#8fa0c8">Status: ' + (st === "equipped" ? "Dipakai" : st === "owned" ? "Dimiliki" : "Terkunci") + ' · Jika duplikat → +' + t.dup + ' Poin</p>' +
      '<div class="acts">' + act + '<button class="sec" data-a="closesheet">Tutup</button></div>';
    sh.hidden = false;
  }

  /* ======================= LAYAR DRAW ======================= */
  function buildDraw() {
    var p = el("div", "gx", ""); p.id = "draw"; p.hidden = true;
    p.innerHTML = '<canvas id="dfx"></canvas><div id="dtxt"></div><button id="dskip">Lewati ⏭</button><div id="dflash"></div>' +
      '<div id="dres" hidden><div class="rgrid"></div><div class="dsum"></div><div class="dbtns"></div></div>';
    return p;
  }
  function tierColor(id, t) {
    if (id === "imo") return "hsl(" + ((t * 120) % 360) + ",100%,70%)";
    return tierOf(id).color;
  }
  function runCharge(bestId, done) {
    var d = panels.draw, cv = $("#dfx", d), g = cv.getContext("2d"), txt = $("#dtxt", d), flash = $("#dflash", d), res = $("#dres", d);
    res.hidden = true; flash.style.transition = "none"; flash.style.opacity = 0;
    $("#dskip", d).hidden = false; d.hidden = false;
    var dpr = Math.min(window.devicePixelRatio || 1, 2), W = d.clientWidth, H = d.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#05070f"; g.fillRect(0, 0, W, H);
    var DUR = 2500, t0 = now(), cx = W / 2, cy = H * .46, maxR = Math.hypot(W, H) / 2, P = [], i;
    for (i = 0; i < 110; i++) P.push({ a: Math.random() * 6.283, r: maxR * (.35 + Math.random() * .8), w: .6 + Math.random() * 1.6, l: 10 + Math.random() * 40 });
    skipFx = false; txt.textContent = "MEMANGGIL PESAWAT…";
    duck(true);
    chargeEl = play("charge", .9);
    var finished = false;
    function finish() {
      if (finished) return; finished = true;
      if (chargeEl && skipFx) try { chargeEl.pause(); } catch (e) { }
      flash.style.transition = "none"; flash.style.opacity = 1;
      requestAnimationFrame(function () { requestAnimationFrame(function () { flash.style.transition = "opacity .7s ease-out"; flash.style.opacity = 0; }); });
      txt.textContent = ""; $("#dskip", d).hidden = true;
      done();
    }
    function frame() {
      if (finished) return;
      var t = now() - t0, u = Math.min(1, t / DUR);
      if (skipFx || u >= 1) { finish(); return; }
      g.fillStyle = "rgba(5,7,15,.28)"; g.fillRect(0, 0, W, H);
      var e = u * u, col = u < .55 ? "hsl(" + (210 + u * 140) + ",100%,68%)" : tierColor(bestId, t / 1000);
      for (var k = 0; k < P.length; k++) {
        var p = P[k]; p.r -= (maxR * .012 + e * maxR * .09); if (p.r < 6) { p.r = maxR * (.6 + Math.random() * .5); p.a = Math.random() * 6.283; }
        var x = cx + Math.cos(p.a + u * 1.5) * p.r, y = cy + Math.sin(p.a + u * 1.5) * p.r, x2 = cx + Math.cos(p.a + u * 1.5) * (p.r + p.l * (.4 + e * 3)), y2 = cy + Math.sin(p.a + u * 1.5) * (p.r + p.l * (.4 + e * 3));
        g.strokeStyle = col; g.globalAlpha = .25 + .6 * u; g.lineWidth = p.w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      }
      g.globalAlpha = 1;
      var R = 18 + e * 70 + Math.sin(t / 70) * 3 * u;
      var gr = g.createRadialGradient(cx, cy, 0, cx, cy, R * 2.6); gr.addColorStop(0, "#fff"); gr.addColorStop(.25, col); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R * 2.6, 0, 6.283); g.fill();
      g.strokeStyle = col; g.lineWidth = 2 + 3 * u; g.beginPath(); g.arc(cx, cy, R * 1.5 + (1 - u) * 40, 0, 6.283); g.stroke();
      if (u > .86) { d.style.transform = "translate(" + ((Math.random() - .5) * 8) + "px," + ((Math.random() - .5) * 8) + "px)"; } else d.style.transform = "";
      requestAnimationFrame(frame);
    }
    frame();
    // pastikan aman bila rAF tertahan (tab disembunyikan)
    setTimeout(function () { if (!finished) { skipFx = true; } }, DUR + 2500);
  }

  function cardHTML(r) {
    var t = tierOf(r.tier);
    return '<div class="in"><div class="bk">✈️</div><div class="fr"><img alt="" src="' + thumbURL(r.skin.id) + '"><div class="nm">' + r.skin.name + '</div><div class="tg">' + t.name.toUpperCase() + '</div>' +
      '<div class="st ' + (r.isNew ? 'new">✨ BARU!' : 'dup">Duplikat → +' + r.refund + ' 💎') + '</div></div></div>';
  }
  function showResults(res, n, shownPts) {
    var d = panels.draw, box = $("#dres", d), grid = $(".rgrid", box), sum = $(".dsum", box), btns = $(".dbtns", box);
    grid.innerHTML = ""; grid.className = "rgrid" + (res.length === 1 ? " one" : ""); sum.innerHTML = ""; btns.innerHTML = "";
    var cards = res.map(function (r) {
      var c = el("div", "rc t-" + r.tier + (res.length === 1 ? " big" : ""), cardHTML(r)); grid.appendChild(c); return c;
    });
    box.hidden = false;
    var idx = 0, timer = null, all = false;
    function flip(i) {
      var r = res[i], c = cards[i]; c.classList.add("on");
      if (r.tier === "elite") play("tick", .7); else play(r.tier, r.tier === "epic" ? .7 : .95);
      if (!r.isNew) play("coin", .6, r.tier === "elite" ? 150 : 500);
    }
    function finishAll() {
      all = true; clearTimeout(timer);
      var newCount = res.filter(function (r) { return r.isNew; }).length, back = res.reduce(function (s, r) { return s + r.refund; }, 0);
      sum.innerHTML = (newCount ? '✨ <b>' + newCount + '</b> skin baru' : 'Tidak ada skin baru') + (back ? ' · Duplikat dikonversi <b>+' + back + ' 💎</b>' : '') +
        '<br>Poin sekarang: <b>' + fmt(GC.get().pts) + ' 💎</b>';
      btns.innerHTML = '<button class="sec" data-a="dclose">OK</button><button data-a="dagain"' + (GC.canAfford(n) ? '' : ' disabled') + '>Spin ' + n + '× lagi</button>';
      var pc = $(".g-pts", panels.gacha); if (pc) pc.textContent = fmt(GC.get().pts);
      busy = false; duck(false);
    }
    sum.innerHTML = '<span style="opacity:.7">Ketuk untuk lanjut cepat</span>';
    btns.innerHTML = '<button class="sec" data-a="dreveal">Buka semua ⏭</button>';
    function step() {
      if (all) return;
      if (idx >= cards.length) { finishAll(); return; }
      var i = idx++; flip(i);
      var gap = res.length === 1 ? 400 : (res[i].tier === "legend" || res[i].tier === "mythic" || res[i].tier === "imo") ? 1100 : 430;
      timer = setTimeout(step, gap);
    }
    box._reveal = function () {
      if (all) return; clearTimeout(timer);
      for (; idx < cards.length; idx++) cards[idx].classList.add("on");
      finishAll();
    };
    timer = setTimeout(step, 450);
  }

  function doDraw(n) {
    if (busy) return;
    var p = panels.gacha;
    var before = GC.get().pts;
    var res = GC.draw(n);
    if (!res) {
      var b = $('[data-a="d' + n + '"]', p); b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake");
      var m = $(".g-msg", p); m.className = "gx-note warn g-msg";
      m.innerHTML = 'Poin belum cukup untuk ' + n + '× Spin (butuh <b>' + GC.cost(n) + '</b>, kamu punya <b>' + before + '</b>).<br>Main dulu: ' + CF.scorePerPoint + ' Score = 1 Poin.';
      return;
    }
    lastN = n; busy = true;
    var refunds = res.reduce(function (s, r) { return s + r.refund; }, 0);
    $(".g-pts", p).textContent = fmt(GC.get().pts - refunds);   // jangan bocorkan duplikat sebelum dibuka
    res.sort(function (a, b) { return a.skin.tierIndex - b.skin.tierIndex; });
    var best = res[res.length - 1].tier;
    runCharge(best, function () { showResults(res, n); });
  }

  /* ======================= NAVIGASI ======================= */
  function show(name) {
    ["gacha", "coll"].forEach(function (k) { panels[k].hidden = k !== name; });
    if (name === "gacha") { refreshGacha(); bgmOn(); $(".g-hero", panels.gacha).src = thumbURL("imo-1", 320, 240); }
    else bgmOff();
    if (name === "coll") { refreshColl(); }
    var mb = $(".gx-mute", panels[name]); if (mb) mb.textContent = muted ? "🔇" : "🔊";
  }
  function openGacha() { audioInit(); show("gacha"); }
  function openColl() { audioInit(); show("coll"); }
  function closeAll() { panels.gacha.hidden = true; panels.coll.hidden = true; bgmOff(); refresh(); }

  function onClick(e) {
    var t = e.target.closest("[data-a],.cc,[data-t]"); if (!t) return;
    var a = t.dataset.a;
    if (t.classList.contains("cc") && !a) { openSheet(t.dataset.id); return; }
    if (t.dataset.t) { collTab = t.dataset.t; refreshColl(); return; }
    switch (a) {
      case "back": closeAll(); break;
      case "mute": setMuted(!muted); break;
      case "d1": doDraw(1); break;
      case "d10": doDraw(10); break;
      case "coll": openColl(); break;
      case "gacha": openGacha(); break;
      case "equip":
        if (GC.equip(t.dataset.id)) { if (ctx.onEquip) ctx.onEquip(t.dataset.id); $(".gx-sheet", panels.coll).hidden = true; refreshColl(); }
        break;
      case "closesheet": $(".gx-sheet", panels.coll).hidden = true; refreshColl(); break;
      case "dskip": skipFx = true; break;
      case "dreveal": var bx = $("#dres", panels.draw); if (bx._reveal) bx._reveal(); break;
      case "dclose": panels.draw.hidden = true; panels.draw.style.transform = ""; refreshGacha(); break;
      case "dagain": panels.draw.hidden = true; panels.draw.style.transform = ""; refreshGacha(); doDraw(lastN); break;
    }
  }

  /* ======================= API PUBLIK ======================= */
  function refresh() {
    var s = GC.get();
    document.querySelectorAll(".gp-pts").forEach(function (e) { e.textContent = fmt(s.pts); });
    document.querySelectorAll(".gp-prog").forEach(function (e) { e.textContent = GC.ownedCount() + "/" + GC.TOTAL; });
  }
  function showEarned(info) {
    var e = document.getElementById("ep"); if (!e) return;
    var s = GC.get();
    var line = '💎 <b>+' + info.gained + ' Poin Gacha</b>';
    if (info.gained === 0 && !info.capped) line = '💎 Skor kurang dari ' + CF.scorePerPoint + ' — sisanya dibawa ke permainan berikutnya';
    if (info.capped) line += '<br><small>Batas harian ' + info.cap + ' Poin tercapai</small>';
    e.innerHTML = line + '<br><small>Total: ' + fmt(s.pts) + ' Poin · Hari ini ' + (info.cap - info.capLeft) + '/' + info.cap + '</small>';
    refresh();
  }
  function init(c) {
    ctx = c;
    GC.load(window.localStorage);
    var app = c.app;
    panels.gacha = buildGacha(); panels.coll = buildColl(); panels.draw = buildDraw();
    [panels.gacha, panels.coll, panels.draw].forEach(function (p) { app.appendChild(p); p.addEventListener("click", onClick); });
    $("#dskip", panels.draw).dataset.a = "dskip";
    ["mGacha", "eGacha"].forEach(function (i) { var b = document.getElementById(i); if (b) b.addEventListener("click", openGacha); });
    ["mColl", "eColl"].forEach(function (i) { var b = document.getElementById(i); if (b) b.addEventListener("click", openColl); });
    refresh();
    if (c.onEquip) c.onEquip(GC.get().equipped);
  }

  root.GachaUI = { init: init, refresh: refresh, showEarned: showEarned, open: openGacha, openCollection: openColl };
})(window);
