// Jalankan:  node tests/gacha-core.test.js
const assert = require("assert");
const GC = require("../js/gacha-core.js");
const CF = GC.CONFIG;
function mem() { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; }
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };
// RNG berseed supaya hasil deterministik
function seeded(s) { return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

t("katalog: 10+7+5+3+1 = 26 skin & drop rate total 100%", () => {
  assert.strictEqual(GC.TOTAL, 26);
  assert.deepStrictEqual(CF.tiers.map(x => x.count), [10, 7, 5, 3, 1]);
  assert.strictEqual(CF.tiers.reduce((s, x) => s + x.rate, 0), 100);
  assert.strictEqual(new Set(GC.SKINS.map(s => s.id)).size, 26);
});
t("rate makin tinggi tier makin kecil, poin duplikat makin besar", () => {
  for (let i = 1; i < CF.tiers.length; i++) { assert(CF.tiers[i].rate < CF.tiers[i - 1].rate); assert(CF.tiers[i].dup > CF.tiers[i - 1].dup); }
});
t("state awal: skin default dimiliki & dipakai, progres 1/26", () => {
  GC.load(mem()); assert.strictEqual(GC.ownedCount(), 1); assert.strictEqual(GC.status("elite-1"), "equipped"); assert.strictEqual(GC.status("imo-1"), "locked");
});
t("Score -> Poin: 100 Score = 1 Poin, sisa dibawa", () => {
  GC.load(mem()); let r = GC.earnFromScore(250); assert.strictEqual(r.gained, 2); assert.strictEqual(GC.get().rem, 50);
  r = GC.earnFromScore(60); assert.strictEqual(r.gained, 1); assert.strictEqual(GC.get().rem, 10); assert.strictEqual(GC.get().pts, 3);
});
t("daily cap membatasi Poin dari gameplay & Score berlebih tidak disimpan", () => {
  GC.load(mem()); let tot = 0;
  for (let i = 0; i < 10; i++) tot += GC.earnFromScore(5400).gained;   // skor maksimum teoretis per run
  assert.strictEqual(tot, CF.dailyCap); assert.strictEqual(GC.get().pts, CF.dailyCap); assert.strictEqual(GC.get().rem, 0);
  const r = GC.earnFromScore(5000); assert.strictEqual(r.gained, 0); assert(r.capped);
});
t("daily cap reset di hari berikutnya", () => {
  GC.load(mem()); GC.earnFromScore(99999); const s = GC.get(); assert.strictEqual(s.earned, CF.dailyCap);
  const tomorrow = Date.now() + 36 * 3600 * 1000; const r = GC.earnFromScore(300, tomorrow); assert.strictEqual(r.gained, 3);
});
t("draw ditolak jika Poin kurang & tidak mengubah state", () => {
  GC.load(mem()); assert.strictEqual(GC.draw(1), null); assert.strictEqual(GC.get().pulls, 0);
});
t("harga: 1x = 40, 10x = 360 dan Poin terpotong", () => {
  GC.load(mem()); GC.get().pts = 400; const r = GC.draw(10, seeded(1)); assert.strictEqual(r.length, 10);
  const refund = r.reduce((s, x) => s + x.refund, 0); assert.strictEqual(GC.get().pts, 400 - 360 + refund);
});
t("duplikat dikonversi ke Poin sesuai tier & tidak menambah koleksi", () => {
  GC.load(mem()); GC.get().pts = 40; GC.get().owned = Object.assign({}, GC.get().owned);
  const rnd = () => 0;                          // tier paling umum, skin pertama = skin default (sudah dimiliki)
  const r = GC.draw(1, rnd)[0]; assert.strictEqual(r.skin.id, "elite-1"); assert(!r.isNew); assert.strictEqual(r.refund, CF.tiers[0].dup);
  assert.strictEqual(GC.get().pts, CF.tiers[0].dup); assert.strictEqual(GC.ownedCount(), 1);
});
t("pity: Epic+ dijamin paling lambat di draw ke-10 (RNG terburuk)", () => {
  GC.load(mem()); GC.get().pts = 1e6; const worst = () => 0;   // selalu Elite bila tidak dipaksa
  const seq = []; for (let i = 0; i < 10; i++) seq.push(GC.draw(1, worst)[0].tier);
  assert.deepStrictEqual(seq.slice(0, 9), Array(9).fill("elite")); assert.notStrictEqual(seq[9], "elite");
});
t("pity: Legend+ ≤20, Mythic+ ≤50, IMO ≤100 draw (RNG terburuk)", () => {
  GC.load(mem()); GC.get().pts = 1e9; const worst = () => 0; let since = { legend: 0, mythic: 0, imo: 0 }, max = { legend: 0, mythic: 0, imo: 0 };
  const idx = GC.TIER_IDX;
  for (let i = 0; i < 400; i++) {
    const tier = GC.draw(1, worst)[0].tier;
    for (const k in since) { if (idx[tier] >= idx[k]) since[k] = 0; else since[k]++; max[k] = Math.max(max[k], since[k]); }
  }
  assert(max.legend < CF.pity.legend); assert(max.mythic < CF.pity.mythic); assert(max.imo < CF.pity.imo);
});
t("simulasi 200k draw: peluang efektif mendekati konfigurasi (+ efek pity kecil)", () => {
  GC.load(mem()); const rnd = seeded(42); const cnt = {}; GC.get().pts = 1e12;
  for (let i = 0; i < 200000; i++) { const x = GC.draw(1, rnd)[0].tier; cnt[x] = (cnt[x] || 0) + 1; }
  const eff = k => cnt[k] / 2000;
  assert(Math.abs(eff("elite") - 60) < 3.5); assert(Math.abs(eff("epic") - 25) < 2.5); assert(Math.abs(eff("legend") - 10) < 1.5);
  assert(eff("mythic") >= 4 && eff("mythic") < 5); assert(eff("imo") >= 1 && eff("imo") < 2.2);
  console.log("   efektif:", Object.fromEntries(Object.keys(cnt).map(k => [k, eff(k).toFixed(2) + "%"])));
});
t("ekonomi: duplikat TIDAK pernah membuat spin gratis (refund rata-rata < harga)", () => {
  const ev = CF.tiers.reduce((s, x) => s + x.rate / 100 * x.dup, 0); assert(ev < CF.cost1 * .6, "EV refund=" + ev);
  console.log("   refund rata-rata/draw saat koleksi lengkap:", ev.toFixed(2), "(" + (ev / CF.cost1 * 100).toFixed(0) + "% dari harga)");
});
t("equip hanya untuk skin yang dimiliki; tersimpan lewat save/load", () => {
  const store = mem(); GC.load(store); assert(!GC.equip("imo-1")); GC.get().owned["epic-3"] = 1; assert(GC.equip("epic-3")); GC.save();
  GC.load(store); assert.strictEqual(GC.get().equipped, "epic-3");
});
t("data tersimpan yang rusak/dimanipulasi dibersihkan", () => {
  const store = mem(); store.setItem(CF.storageKey, JSON.stringify({ pts: -5, owned: { "xx-1": 1, "epic-2": 1 }, equipped: "imo-1", pity: { epic: 9999 } }));
  GC.load(store); const s = GC.get(); assert.strictEqual(s.pts, 0); assert(!s.owned["xx-1"]); assert(s.owned["epic-2"]); assert.strictEqual(s.equipped, "elite-1"); assert(s.pity.epic < CF.pity.epic);
  store.setItem(CF.storageKey, "{bukan json"); GC.load(store); assert.strictEqual(GC.ownedCount(), 1);
});
t("kelengkapan: 26/26 tercapai & semua draw berikutnya jadi duplikat", () => {
  GC.load(mem()); GC.get().pts = 1e9; const rnd = seeded(9); let i = 0;
  while (GC.ownedCount() < 26 && i++ < 5000) GC.draw(1, rnd);
  assert.strictEqual(GC.ownedCount(), 26); console.log("   selesai 26/26 setelah", GC.get().pulls, "draw (1 sampel)");
  assert(GC.draw(10, rnd).every(x => !x.isNew));
});
console.log("\n" + n + " tes lulus");
