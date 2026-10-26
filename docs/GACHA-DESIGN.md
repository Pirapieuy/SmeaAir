# Terbang PKN — Desain Ekosistem Gacha, Ekonomi & Koleksi

Semua angka di bawah berasal langsung dari `js/gacha-core.js` (objek `CONFIG`). Ubah di satu tempat itu untuk balancing.
Angka "efektif" dan "rata-rata" diukur dengan simulasi 200.000 draw dan 4.000 akun penuh memakai logika yang sama dengan game.

---

## 1. Drop rate

| Tier | Jumlah skin | Peluang dasar | Per skin | Peluang efektif* |
|---|---:|---:|---:|---:|
| Elite | 10 | **60%** | 6,00% | 58,97% |
| Epic | 7 | **25%** | 3,57% | 24,71% |
| Legend | 5 | **10%** | 2,00% | 10,38% |
| Mythic | 3 | **4%** | 1,33% | 4,31% |
| **IMO** | 1 | **1%** | 1,00% | 1,62% |
| **Total** | **26** | **100%** | | |

\* Efektif = peluang dasar + dorongan kecil dari sistem pity (bagian 5). Pemain melihat peluang dasar di dalam game (tombol "Peluang & aturan").

Skin di dalam satu tier dipilih acak seragam. Skin **Merah Putih** (Elite) dimiliki sejak awal supaya pemain punya pesawat dan progres awal 1/26.

## 2. Ekonomi: Score → Gacha Points

| Parameter | Nilai |
|---|---|
| Konversi | **100 Score = 1 Poin** (sisa Score di bawah 100 dibawa ke permainan berikutnya) |
| 1× Spin | **40 Poin** (≈ 4.000 Score) |
| 10× Spin | **360 Poin** (diskon 10%, hemat 40) |
| Batas harian dari gameplay | **150 Poin / hari** (reset 00:00 waktu lokal perangkat) |

Dasar angka: skor maksimum teoretis satu run (15 soal, semua benar, streak ×2) = **5.400 → 54 Poin**. Run biasa 2.000–3.000 Score = 20–30 Poin.

**Pagar anti-spam (sudah ada di kode):**

1. **Daily cap 150 Poin.** Sekitar 6–7 run biasa. Score berlebih setelah cap tidak disimpan, jadi tidak ada gunanya menumpuk run.
2. **Skor dibatasi desain soal.** Score hanya bisa naik lewat jawaban benar dan cepat (15 soal, 10 detik), jadi tidak ada cara "farming" skor tanpa batas.
3. **Duplikat tidak pernah membuat spin gratis.** Saat koleksi lengkap, refund rata-rata hanya 22,75 Poin per draw (57% dari harga 40).
4. **Hemat 10× hanya 10%**, bukan diskon besar, jadi tidak mendorong menimbun Poin untuk satu ledakan.

**Dampak ke retensi (hasil simulasi):**

| Target | Perkiraan |
|---|---|
| 10× Spin pertama | ± 2,4 hari bermain (360 ÷ 150) |
| Skin IMO pertama | rata-rata draw ke-61, **maks. 100** (pity) |
| Koleksi 26/26 | rata-rata ± 160 draw, median 144, 90% pemain ≤ 246 draw; ≈ 3.650 Poin bersih ≈ **± 24 hari** di cap harian |

**Saran penyesuaian difficulty (opsional, belum diubah):** bila pemain terlalu cepat memenuhi cap, naikkan `scorePerPoint` ke 120–150 atau turunkan `dailyCap` ke 100. Bila terlalu lambat, turunkan `cost1`/`cost10` (mis. 30/270) tanpa menyentuh rate. Jangan menaikkan skor per soal tanpa menaikkan `scorePerPoint`, karena ekonomi ikut membengkak.

## 3. Konversi skin duplikat

Skin yang sudah dimiliki otomatis menjadi Poin, langsung saat kartu dibuka.

| Tier | Poin duplikat | Setara spin 1× |
|---|---:|---:|
| Elite | +5 | 0,13 |
| Epic | +15 | 0,38 |
| Legend | +50 | 1,25 |
| Mythic | +150 | 3,75 |
| IMO | +500 | 12,5 |

Makin tinggi tier, makin besar poinnya. Layar hasil draw menampilkan "Duplikat → +N 💎" pada kartu dan total refund di ringkasan.

## 4. Menu Koleksi (Collection Menu)

Bisa dibuka dari **menu utama** dan **layar akhir** (tombol 🎒 Koleksi), dan dari layar Gacha.

```
┌──────────────────────────────────────┐
│ ←        Koleksi Pesawat          🎰  │  ← kembali / pintasan ke Gacha
├──────────────────────────────────────┤
│ Total Progress 13/26 Skin        50%  │  ← indikator koleksi
│ ▓▓▓▓▓▓▓▓▓░░░░░░░░░                    │
├──────────────────────────────────────┤
│ [Semua 13/26][Elite 8/10][Epic 2/7]…  │  ← tab filter per tier + progres tier
├──────────────────────────────────────┤
│ ┌────────┐ ┌────────┐ ┌────────┐      │
│ │ ✔Dipakai│ │ BARU   │ │ 🔒      │     │  ← kartu skin (3 kolom)
│ │ gambar │ │ gambar │ │ gelap   │      │
│ │Merah Pu│ │Biru Sam│ │ ???     │      │
│ │ ELITE  │ │ ELITE  │ │ ELITE   │      │
│ └────────┘ └────────┘ └────────┘      │
│  …                                    │
│ Pesawat aktif: Merah Putih (Elite)    │
└──────────────────────────────────────┘
```

| Status | Tampilan | Aksi |
|---|---|---|
| **Equipped** | Bingkai warna tier + glow, lencana ✔ Dipakai | Tombol "Sedang dipakai" (nonaktif) |
| **Owned** | Bingkai tier, gambar penuh, lencana BARU sampai dilihat | Tombol **Pakai Skin** |
| **Locked** | Gambar siluet gelap, 🔒, nama "???" | Tombol **Dapatkan lewat Gacha** |

Alur: ketuk kartu → panel detail (gambar besar, tier, peluang per draw, deskripsi, status, poin jika duplikat) → **Pakai Skin** → pesawat di game langsung berganti dan pilihan tersimpan.

## 5. Pity system & simulasi

Pity = jumlah draw maksimum **tanpa** mendapat tier itu (atau yang lebih tinggi). Draw ke-N dijamin. Counter tersimpan permanen (tidak reset saat game ditutup) dan reset hanya saat tier tersebut atau yang lebih tinggi keluar.

| Jaminan | Hard pity |
|---|---:|
| Epic atau lebih tinggi | **10 draw** (10× Spin selalu berisi ≥ 1 Epic+) |
| Legend atau lebih tinggi | **20 draw** |
| Mythic atau lebih tinggi | **50 draw** |
| **IMO** | **100 draw** |

Saat pity aktif, tier diundi hanya di antara tier yang dijamin ke atas, memakai bobot peluang dasar. Contoh: pity Mythic+ menghasilkan Mythic 80% dan IMO 20%. Status pity ditampilkan sebagai bar di layar Gacha.

### Contoh simulasi (akun baru, hasil nyata dari kode game)

**Bermain → Poin.** 3 hari, 7 run per hari, skor rata-rata ± 2.600 per run.

| Hari | Total skor | Poin masuk | Saldo |
|---|---:|---:|---:|
| 1 | 18.150 | +150 (kena cap) | 150 |
| 2 | 18.150 | +150 (kena cap) | 300 |
| 3 | 18.300 | +150 (kena cap) | 450 |

**Tukar Poin → 10× Spin (−360, sisa 90):**

| # | Tier | Skin | Hasil |
|---:|---|---|---|
| 1 | Elite | Jingga Senja | BARU |
| 2 | Elite | Hitam Arang | BARU |
| 3 | Elite | Jingga Senja | **Duplikat → +5** |
| 4 | Epic | Ametis Senja | BARU |
| 5 | Elite | Merah Jambu | BARU |
| 6 | Elite | Kuning Kunyit | BARU |
| 7 | Elite | Abu Merapi | BARU |
| 8 | Elite | Tosca Karang | BARU |
| 9 | Legend | Glasial Biru | BARU |
| 10 | Epic | Ametis Senja | **Duplikat → +15** |

**Konversi duplikat:** +5 +15 = **+20 Poin** → saldo 110. Koleksi **9/26** (termasuk skin awal).

**Draw lagi:** 2× Spin 1× (−80, saldo 30): Elite Biru Samudra (BARU), lalu Elite Jingga Senja (duplikat, +5) → saldo 35, koleksi **10/26**. Saldo 35 belum cukup untuk spin ke-3 (butuh 40), jadi pemain main lagi besok.

---

## Desain visual skin

| Tier | Gaya | Efek |
|---|---|---|
| **Elite** (10) | Model asli, **hanya ganti warna** | — |
| **Epic** (7) | Cat mengkilap dua warna | Garis balap ganda, kokpit kaca, lampu ujung sayap, nyala mesin berdenyut, jejak tipis |
| **Legend** (5) | Bentuk sayap baru (menyapu / delta / maju), ekor ganda, winglet, nacelle mesin | Strip neon di sayap, jejak partikel berwarna bergradasi |
| **Mythic** (3) | Badan lebih besar, canard + sayap menyapu | Warna **berubah-ubah**, 2 cincin aura berputar, 6 bintang mengorbit, halo, jejak api besar |
| **IMO** (1) | **Garuda Pancasila**: sayap bulu emas 3 lapis, mahkota di ekor, garis merah-putih | 2 cincin menyilang, **5 bintang Pancasila** mengorbit, petir berkedip, percikan, halo, **jejak pelangi** |

Nama 26 skin: lihat `NAMES` di `js/gacha-core.js`.

## Audio draw

Seluruh audio dihasilkan secara prosedural dan disimpan sebagai mp3 di `audio/` (total ± 600 KB):

| File | Dipakai saat |
|---|---|
| `draw-bgm.mp3` | Backsound loop (± 21 dtk) selama di layar Gacha; fade in/out, mengecil saat animasi draw |
| `draw-charge.mp3` | Animasi "memanggil" (riser + whoosh + benturan) sebelum kartu muncul |
| `draw-reveal-elite/epic/legend/mythic/imo.mp3` | Saat kartu dibuka — makin tinggi tier makin megah (IMO ± 6 dtk, fanfare) |
| `draw-coin.mp3` | Saat duplikat dikonversi jadi Poin |
| `draw-tick.mp3` | Membuka kartu Elite |

Tombol 🔊/🔇 di layar Gacha menyimpan pilihan suara. Ganti file mp3 dengan nama yang sama untuk memakai audio sendiri.

## Peta file

| File | Isi |
|---|---|
| `js/gacha-core.js` | Logika murni: config, drop, pity, konversi, daily cap, simpan ke `localStorage` |
| `js/skins.js` | Model 3D & efek 26 skin, thumbnail untuk menu |
| `js/gacha-ui.js` | Layar Gacha, animasi draw, Menu Koleksi, audio |
| `css/gacha.css` | Gaya semua layar baru |
| `tests/gacha-core.test.js` | 16 tes logika: `node tests/gacha-core.test.js` |
| `Terbang PKN.html` | Perubahan kecil: tombol menu/akhir, model pesawat diganti sistem skin, Poin dihitung di `fin()` |
