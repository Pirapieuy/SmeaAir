/*
 * gacha-core.js  —  Logika murni sistem Gacha (tanpa DOM, tanpa Three.js).
 * Semua angka ekonomi ada di CONFIG di bawah, jadi mudah di-tuning.
 * Bisa dites di Node:  node tests/gacha-core.test.js
 */
(function (root) {
  "use strict";

  /* ------------------------------------------------------------------ *
   *  CONFIG  (ubah angka di sini untuk balancing)
   * ------------------------------------------------------------------ */
  var CONFIG = {
    storageKey: "pkn.gacha.v1",

    /* Score -> Gacha Points */
    scorePerPoint: 100,   // 100 Score = 1 Poin (sisa Score dibawa ke run berikutnya)
    dailyCap: 150,        // maksimum Poin dari gameplay per hari (reset 00:00 waktu lokal)

    /* Harga draw */
    cost1: 40,            // 1x Spin
    cost10: 360,          // 10x Spin (diskon 10%)

    /* Tier: rate = persen drop dasar (total 100), dup = Poin saat skin duplikat */
    tiers: [
      { id: "elite",  name: "Elite",  rate: 60, dup: 5,   color: "#6ec1ff" },
      { id: "epic",   name: "Epic",   rate: 25, dup: 15,  color: "#b968ff" },
      { id: "legend", name: "Legend", rate: 10, dup: 50,  color: "#ffb21f" },
      { id: "mythic", name: "Mythic", rate: 4,  dup: 150, color: "#ff3d6e" },
      { id: "imo",    name: "IMO",    rate: 1,  dup: 500, color: "#fff2b0" }
    ],

    /* Pity: jumlah draw maksimum tanpa mendapat tier tersebut (atau lebih tinggi).
       Draw ke-N dijamin >= tier itu. Counter reset saat tier itu / lebih tinggi keluar. */
    pity: { epic: 10, legend: 20, mythic: 50, imo: 100 }
  };

  /* ------------------------------------------------------------------ *
   *  KATALOG SKIN (10 + 7 + 5 + 3 + 1 = 26)
   * ------------------------------------------------------------------ */
  var NAMES = {
    elite:  ["Merah Putih", "Biru Samudra", "Hijau Rimba", "Jingga Senja", "Kuning Kunyit",
             "Ungu Anggrek", "Merah Jambu", "Hitam Arang", "Abu Merapi", "Tosca Karang"],
    epic:   ["Safir Bening", "Zamrud Khatulistiwa", "Rubi Merapi", "Ametis Senja",
             "Topaz Surya", "Obsidian Malam", "Mutiara Laut"],
    legend: ["Phoenix Jingga", "Glasial Biru", "Petir Kuning", "Naga Zamrud", "Ninja Bayangan"],
    mythic: ["Garuda Api", "Naga Samudra", "Rajawali Petir"],
    imo:    ["Garuda Pancasila"]
  };
  var DESC = {
    elite:  "Warna baru untuk pesawatmu.",
    epic:   "Cat mengkilap, kokpit kaca, dan lampu sayap menyala.",
    legend: "Sayap baru, ekor ganda, dan jejak partikel di belakang pesawat.",
    mythic: "Aura berputar, warna berubah-ubah, dan jejak api yang dahsyat.",
    imo:    "Skin paling eksklusif: lima bintang Pancasila, cincin cahaya, petir, dan jejak pelangi."
  };

  var SKINS = [], BY_ID = {}, TIER_IDX = {};
  CONFIG.tiers.forEach(function (t, ti) {
    TIER_IDX[t.id] = ti;
    t.count = NAMES[t.id].length;
    t.skins = [];
    NAMES[t.id].forEach(function (name, i) {
      var s = { id: t.id + "-" + (i + 1), tier: t.id, tierIndex: ti, index: i, name: name, desc: DESC[t.id] };
      SKINS.push(s); BY_ID[s.id] = s; t.skins.push(s);
    });
  });
  var DEFAULT_SKIN = "elite-1";   // skin awal (gratis) — sudah dimiliki sejak pertama main
  var TIER_BY_ID = {};
  CONFIG.tiers.forEach(function (t) { TIER_BY_ID[t.id] = t; });

  /* ------------------------------------------------------------------ *
   *  STATE & PENYIMPANAN
   * ------------------------------------------------------------------ */
  function today(now) {
    var d = now ? new Date(now) : new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  function freshState() {
    var owned = {}; owned[DEFAULT_SKIN] = 1;
    return {
      v: 1, pts: 0, rem: 0,
      owned: owned, equipped: DEFAULT_SKIN, seen: {},
      pity: { epic: 0, legend: 0, mythic: 0, imo: 0 },
      pulls: 0, day: today(), earned: 0
    };
  }

  var state = freshState(), storage = null;

  function sanitize(raw) {
    var s = freshState();
    if (!raw || typeof raw !== "object") return s;
    s.pts = Math.max(0, raw.pts | 0);
    s.rem = Math.max(0, Math.min(CONFIG.scorePerPoint - 1, raw.rem | 0));
    if (raw.owned && typeof raw.owned === "object") {
      for (var k in raw.owned) if (BY_ID[k] && raw.owned[k]) s.owned[k] = 1;
    }
    s.owned[DEFAULT_SKIN] = 1;
    s.equipped = (raw.equipped && s.owned[raw.equipped]) ? raw.equipped : DEFAULT_SKIN;
    if (raw.seen && typeof raw.seen === "object") for (var q in raw.seen) if (BY_ID[q]) s.seen[q] = 1;
    if (raw.pity) for (var t in s.pity) s.pity[t] = Math.max(0, Math.min(CONFIG.pity[t] - 1, raw.pity[t] | 0));
    s.pulls = Math.max(0, raw.pulls | 0);
    s.day = typeof raw.day === "string" ? raw.day : today();
    s.earned = Math.max(0, raw.earned | 0);
    return s;
  }

  function load(store) {
    storage = store || null;
    var raw = null;
    try { if (storage) raw = JSON.parse(storage.getItem(CONFIG.storageKey)); } catch (e) { raw = null; }
    state = sanitize(raw);
    rollDay();
    return state;
  }
  function save() {
    try { if (storage) storage.setItem(CONFIG.storageKey, JSON.stringify(state)); } catch (e) { /* storage penuh / diblokir */ }
  }
  function rollDay(now) {
    var d = today(now);
    if (state.day !== d) { state.day = d; state.earned = 0; }
  }
  function reset() { state = freshState(); save(); return state; }

  /* ------------------------------------------------------------------ *
   *  SCORE -> POIN
   * ------------------------------------------------------------------ */
  function earnFromScore(score, now) {
    rollDay(now);
    score = Math.max(0, Math.floor(score) || 0);
    var total = state.rem + score;
    var pts = Math.floor(total / CONFIG.scorePerPoint);
    var room = Math.max(0, CONFIG.dailyCap - state.earned);
    var gained = Math.min(pts, room);
    var capped = gained < pts;
    state.rem = capped ? 0 : total % CONFIG.scorePerPoint;   // Score berlebih saat cap tidak disimpan
    state.pts += gained;
    state.earned += gained;
    save();
    return { gained: gained, capped: capped, capLeft: Math.max(0, CONFIG.dailyCap - state.earned), cap: CONFIG.dailyCap, score: score };
  }

  /* ------------------------------------------------------------------ *
   *  DRAW
   * ------------------------------------------------------------------ */
  function pickWeighted(list, rnd) {
    var sum = 0, i;
    for (i = 0; i < list.length; i++) sum += list[i].rate;
    var r = rnd() * sum;
    for (i = 0; i < list.length; i++) { r -= list[i].rate; if (r < 0) return list[i]; }
    return list[list.length - 1];
  }

  // Menentukan tier 1 kali draw + update pity. Mengembalikan {tier, pity}
  function rollTier(rnd) {
    var forced = null, order = ["imo", "mythic", "legend", "epic"], i;
    for (i = 0; i < order.length; i++) {
      if (state.pity[order[i]] + 1 >= CONFIG.pity[order[i]]) { forced = order[i]; break; }
    }
    var pool = CONFIG.tiers;
    if (forced) pool = CONFIG.tiers.filter(function (t) { return TIER_IDX[t.id] >= TIER_IDX[forced]; });
    var t = pickWeighted(pool, rnd);
    for (var k in CONFIG.pity) {
      if (TIER_IDX[t.id] >= TIER_IDX[k]) state.pity[k] = 0; else state.pity[k]++;
    }
    return { tier: t, pity: forced && TIER_IDX[t.id] >= TIER_IDX[forced] && forced };
  }

  function cost(n) { return n >= 10 ? CONFIG.cost10 : CONFIG.cost1 * n; }

  /* n = 1 atau 10. Mengembalikan null bila Poin kurang. */
  function draw(n, rnd) {
    rnd = rnd || Math.random;
    var price = cost(n);
    if (state.pts < price) return null;
    state.pts -= price;
    var out = [], i;
    for (i = 0; i < n; i++) {
      var r = rollTier(rnd), t = r.tier;
      var skin = t.skins[Math.min(t.skins.length - 1, Math.floor(rnd() * t.skins.length))];
      var isNew = !state.owned[skin.id];
      var refund = 0;
      if (isNew) { state.owned[skin.id] = 1; }
      else { refund = t.dup; state.pts += refund; }
      state.pulls++;
      out.push({ skin: skin, tier: t.id, isNew: isNew, refund: refund, pityHit: r.pity || null });
    }
    save();
    return out;
  }

  /* ------------------------------------------------------------------ *
   *  KOLEKSI
   * ------------------------------------------------------------------ */
  function equip(id) {
    if (!BY_ID[id] || !state.owned[id]) return false;
    state.equipped = id; save(); return true;
  }
  function markSeen(id) { if (state.owned[id] && !state.seen[id]) { state.seen[id] = 1; save(); } }
  function ownedCount() { var n = 0; for (var k in state.owned) if (BY_ID[k]) n++; return n; }
  function ownedInTier(tid) { return TIER_BY_ID[tid].skins.filter(function (s) { return state.owned[s.id]; }).length; }
  function status(id) { return state.equipped === id ? "equipped" : state.owned[id] ? "owned" : "locked"; }
  function isNewBadge(id) { return !!state.owned[id] && !state.seen[id] && id !== DEFAULT_SKIN; }

  var API = {
    CONFIG: CONFIG, SKINS: SKINS, BY_ID: BY_ID, TIER_BY_ID: TIER_BY_ID, TIER_IDX: TIER_IDX, DEFAULT_SKIN: DEFAULT_SKIN,
    TOTAL: SKINS.length,
    load: load, save: save, reset: reset, get: function () { return state; },
    earnFromScore: earnFromScore, draw: draw, cost: cost,
    canAfford: function (n) { return state.pts >= cost(n); },
    equip: equip, markSeen: markSeen, ownedCount: ownedCount, ownedInTier: ownedInTier, status: status, isNewBadge: isNewBadge,
    pityLeft: function (tid) { return CONFIG.pity[tid] - state.pity[tid]; },
    dailyLeft: function () { rollDay(); return Math.max(0, CONFIG.dailyCap - state.earned); },
    _today: today
  };

  if (typeof module !== "undefined" && module.exports) module.exports = API;
  root.GachaCore = API;
})(typeof window !== "undefined" ? window : globalThis);
