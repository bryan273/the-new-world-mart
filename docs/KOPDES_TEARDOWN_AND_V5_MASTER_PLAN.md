# Penguin Mart V5: Teardown "Kopdes Shift Anomalies", Audit Gap Kode, dan Master Plan Overhaul

**Target Proyek:** `C:\Users\bryan\Documents\WebGames\the-new-world-mart` (`PENGUIN MART · 企鹅便利店`)
**Referensi Utama:** *Kopdes Shift Anomalies* (Roblox - Imaginature Interactive)
**Status Dokumen:** Audit READ-ONLY & Blueprint Arsitektur V5 (Zero perubahan pada `src/` di tahap ini)
**Batas Platform Wajib (`craft.qq.com` / `js3d`):** `dist/ <= 32.0 MB`, `base: './'`, 0 external HTTP(S) requests, >= 50-60 FPS WebGL, Desktop + Mobile Landscape, 0 em-dash (U+2014) & 0 HUD emojis.

---

## Bagian 1: Bedah Referensi "Kopdes Shift Anomalies" (Roblox - Imaginature Interactive)

*Catatan Metodologi Riset:* Ringkasan fakta publik pada bagian ini dikumpulkan dari halaman resmi Roblox *Kopdes Shift Anomalies*, dokumentasi komunitas `kopdesshiftanomalies.wiki`, dan rangkuman playthrough kreator Indonesia (termasuk MiawAug) melalui `search_web`. Spesifikasi parameter engine V5 (angka milidetik, kurva FOV, gain audio WebAudio) pada Bagian 3 merupakan desain rekayasa untuk mereplikasi *feel* dan ritme horor tersebut di Three.js.

### 1.1 Struktur Loop Kasir yang Tegang dan Tegas
Inti daya tarik *Kopdes Shift Anomalies* terletak pada kontras antara pekerjaan kasir minimarket/koperasi desa yang repetitif dan dekat dengan wajah pelanggan, melawan paranoia bahwa salah satu dari mereka bukan manusia:
1. **Pendekatan & Observasi Jarak Dekat:** Pelanggan berjalan masuk dari malam desa yang gelap menuju meja kasir. Kasir harus mengamati wajah, mata, postur leher, cara berjalan, hingga dialog awal secara langsung dari jarak dekat sebelum menyentuh barang atau menerima uang.
2. **Alur Transaksi Kasir (Scan & Kembalian):** Untuk pelanggan manusia normal, pemain memindai barang belanjaan satu per satu, memeriksa uang tunai yang disodorkan, dan menghitung/memberikan kembalian secara akurat. Aktivitas menunduk ke meja kasir/mesin POS sengaja menyita perhatian visual pemain selama beberapa detik sehingga menciptakan celah psikologis (*vulnerability window*).
3. **Aturan Buku Panduan (`G`), Telepon, & Radio:** Pemain dibekali buku aturan (dibuka dengan tombol seperti `G`) yang perlu dicek berkala karena aturan malam terus berubah/bertambah. Telepon toko dan radio berperan sebagai sumber peringatan jam malam sekaligus jebakan tengah malam (misalnya larangan mengangkat/mematuhi panggilan tertentu lewat tengah malam).
4. **Keputusan Biner Tegas: Layani vs Usir (Kick Out):** Tidak ada area abu-abu yang lambat. Jika pelanggan normal, layani hingga selesai. Jika terdeteksi sebagai anomali, pemain wajib langsung menekan opsi **Usir / Kick Out**.
5. **Sistem Strike & Hukuman Instan:** Salah melayani anomali atau salah mengusir warga normal langsung memicu **jumpscare** brutal atau akumulasi **Strike** (peringatan). Mencapai batas 3 strike langsung mengakhiri shift (dimarahi dan dipecat oleh **Pak Kades**).

### 1.2 Daftar Entitas Folklore & *Uncanny Tells*
Kekuatan horor *Kopdes Shift Anomalies* memadukan entitas urban legend Indonesia dengan *uncanny valley* halus di antara warga desa biasa:

| Kategori / Entitas | Ciri Visual & Fisik (*Visual Tells*) | Gaya Gerak (*Locomotion Tells*) | Audio, Dialog & Barang (*Audio/Item Tells*) |
| :--- | :--- | :--- | :--- |
| **Pocong** | Terbungkus kain kafan putih dengan ikatan kepala dan kaki; wajah pucat/cekung atau muncul mendadak di sudut gelap. | Melompat (*hop-bound*) kaku atau muncul berdiri diam mematung di tempat yang tidak seharusnya. | Suara kain bergesekan, bisikan lirih, permintaan aneh terkait kain kafan. |
| **Kuntilanak** | Sosok perempuan berambut hitam panjang menjuntai menutupi sebagian wajah, gaun putih lusuh. | Melayang pelan (*hover*) tanpa ayunan langkah kaki normal; sering muncul mendadak di belakang atau jendela. | Tawa melengking jauh lalu mendekat, suara nyanyian/tangis samar, dialog dingin tidak sinkron. |
| **Genderuwo** | Tubuh sangat besar, tinggi menjulang, gelap berbulu, siluet memenuhi ambang pintu atau bayangan rak. | Langkah berat menggetarkan; memaksa momen sembunyi (*hide-or-die*) saat listrik padam atau bersembunyi di sudut. | Geraman rendah sub-bass, napas berat di dekat rak/gudang. |
| **Tuyul** | Sosok kecil mirip anak-anak berkulit pucat/botak yang mencoba menyelinap di dekat meja kasir atau di bawah garis pandang. | Lari cepat menyelinap, berjongkok, atau menghilang dari sudut kamera tertentu. | Cekikikan anak kecil di ruang kosong, pencurian/perubahan uang kasir. |
| **Mimic / Warga Terkontaminasi (Uncanny Tells)** | Wajah kosong rata (*blank/missing face*), mata hitam pekat atau putih tanpa pupil (*hollow/black eyes*), senyum terlalu lebar membeku, atau **kepala berputar 180 derajat ke belakang** menghadap pintu saat tubuh menghadap kasir. | Tubuh diam membeku saat suara keluar, leher berkedut tidak wajar (*neck twitch*), atau tatapan mata mengunci kamera tanpa berkedip. | Suara robotik/echoing/ganda tidak cocok dengan wajah; **Uang Daun** (*leaf money* alih-alih uang rupiah); barang melayang atau keranjang basah/menetes; datang di jam terlarang (`03:00 AM`). |

### 1.3 Anatomi **True Jumpscare** (Mengapa Terasa Menyeramkan)
Jumpscare di *Kopdes Shift Anomalies* dan game horor Roblox modern bekerja bukan karena "gambar muncul + bunyi keras" semata, melainkan karena **6 fase koreografi kamera dan audio yang merampas kendali pemain**:
1. **Build-Up & Trap Window (1.0 - 2.5 detik):** Pemain baru saja melakukan kesalahan (misalnya menekan selesai melayani anomali, menoleh saat microwave/suara memanggil, atau membuka pintu/kulkas yang salah).
2. **Pre-Scare Silence Drop / *Dead Air* (0.25 - 0.65 detik):** Semua suara ambien (hujan, dengung kulkas, musik latar toko) **diputus mendadak ke hampir nol**. Keheningan mendadak ini memicu adrenalin sebelum benturan suara.
3. **Forced Camera Lock & FOV Snap:** Kontrol mouse/WASD pemain dikunci total (`inputLock = true`). Kamera dipaksa berputar cepat (`0.08 - 0.14s`) menghadap tepat ke wajah entitas, disertai *FOV snap* (menyempit ke sekitar `44-48 deg` lalu menghantam lebar `78-84 deg` saat menerkam).
4. **Face-Lunge Animation & Close-Up Rim Light:** Entitas melakukan animasi *lunge* menerkam langsung ke `0.42 - 0.60m` di depan lensa kamera dengan rahang terbuka/cakar/mata melotot, diterangi lampu darurat/senter kontras tinggi sehingga detail wajah terlihat penuh di layar.
5. **Visual Distortion & Micro-Shake:** Kamera bergetar berfrekuensi tinggi (`18-28 Hz`), ditambah *chromatic aberration* / vignette merah gelap / *screen flash* singkat (harus menyediakan opsi pengaman `reducedIntensity` untuk kenyamanan).
6. **Hard Blackout Cut & Aftermath (`1.0 - 1.5s`):** Potongan layar hitam pekat total secara tiba-tiba, hanya menyisakan denging telinga (*tinnitus ring*) atau suara tawa/napas jauh sebelum kartu kekalahan / strike / ending muncul.

### 1.4 Sound Design & Atmosfer
*Kopdes Shift Anomalies* membangun ketegangan lewat **kontras dinamis**:
- **Baseline Sunyi Malam Desa:** Suara jangkrik/angin malam, hujan di atap seng/kaca, dengung lemari pendingin (*fridge hum*), dan bel pintu masuk yang terdengar jelas karena minimnya musik latar yang ramai.
- **Spatial Audio Fungsional:** Langkah kaki pelanggan yang mendekat dari luar menuju kasir, ketukan pada kaca/pintu gudang, dan bisikan dari arah tertentu berfungsi sebagai *gameplay cue* (pemain tahu ancaman datang dari belakang atau samping bahkan sebelum melihatnya).
- **Voice Acting Lokal Ekspresif vs Suara Anomali:** Pelanggan manusia memiliki suara Bahasa Indonesia yang natural dan kasual (kadang lucu/akrab), sedangkan anomali memiliki suara terdistorsi, gema terbalik, monoton datar, atau jeda tidak wajar. Kontras ini membuat pemain langsung curiga lewat telinga.
- **Jumpscare Sting Berlayer:** Bukan satu file pendek, melainkan tumpukan: (1) *sub-bass slam* (40-80 Hz), (2) *metallic screech / dissonant chord* (1.5-4 kHz), (3) *vocal monster shriek/growl*, dan (4) *ear-ringing tinnitus* yang memudar pelan.

### 1.5 Horror Scenarios & Replayability (5 Malam, Overtime, & 25 Endings)
- **Eskalasi Multi-Shift (Shift 1 - Shift 5 + Overtime hingga Night 10):** Malam pertama memperkenalkan alur kasir dan anomali visual ringan. Malam 2-5 dan *Overtime* mempercepat tempo kedatangan, menggabungkan dua anomali/event sekaligus, menyamarkan tell lebih halus, serta memendekkan jendela reaksi.
- **Scripted Horror Events:** Mati lampu (*Blackout*) yang memaksa perbaikan generator/sekring dalam gelap; sosok mengintip dari balik rak atau luar jendela kaca (*window/shelf peek*); pelanggan jebakan pukul `03:00 AM`; serta gangguan radio/telepon palsu.
- **Struktur 25 Endings:** Mendorong eksperimen dan *replayability* tinggi lewat 4 cabang besar: (1) Ending Selamat & Gajian (Normal, Perfect S-Rank, Overtime Clear), (2) Ending Kegagalan Manajemen (Dipecat Pak Kades 3 strike, viral di grup WhatsApp warga karena salah kelola), (3) Ending Kematian/Penculikan Spesifik Entitas (tertangkap Kuntilanak saat pulang cepat, disergap Genderuwo saat blackout, masuk jebakan Tuyul/Pocong), dan (4) Ending Rahasia & Lore (investigasi foto di kulkas/gudang, membongkar rahasia Pak Kades, melanggar aturan jam 3 pagi dengan cara khusus).

---

## Bagian 2: Audit Gap Jujur Kode Penguin Mart Saat Ini (READ-ONLY)

Audit berikut didasarkan pada pemeriksaan langsung berkas sumber di `C:\Users\bryan\Documents\WebGames\the-new-world-mart\src\`, ukuran aset aktual di `public/`, serta inspeksi struktur biner 12 model karakter `.glb` dan 35 prop `.glb`.

### 2.1 Ringkasan Anggaran Memori & Aset Saat Ini (`dist <= 32 MB`)
Hasil pengukuran langsung folder proyek:
- **`dist/` total saat ini:** **`24.34 MB`** (batas keras `craft.qq.com`: **`32.00 MB`** -> sisa headroom tinggal **`7.66 MB`**!)
  - `dist/assets/` (JS + CSS bundle): **`1.05 MB`**
  - `public/models/` (12 karakter & entitas `.glb`): **`11.40 MB`**
  - `public/models/props/` (35 prop & item `.glb`): **`6.23 MB`**
  - `public/audio/` (31 `.ogg` + `manifest.json`): **`2.81 MB`**
  - `public/media/` (19 `.webp` ending & poster): **`2.86 MB`**

**Temuan Penting pada 12 Model Karakter `.glb`:**
Inspeksi header glTF pada `public/models/*.glb` mengungkap ketidaksinkronan dua generasi aset:
1. **8 model `char_*.glb`** (`char_child.glb` `1053.0 KB`, `char_clerk_linmo.glb` `1053.8 KB`, `char_delivery.glb` `993.3 KB`, `char_mother.glb` `1193.4 KB`, `char_nv_student.glb` `1028.9 KB`, `char_polite_leaf.glb` `1041.6 KB`, `char_red_guest.glb` `932.9 KB`, `char_wattan.glb` `1018.7 KB`) menggunakan **17 joints**, menyematkan **15 hingga 18 gambar `image/webp` terpisah** (total hampir 1 MB lebih per model!), dan hanya memiliki klip: `['idle', 'walk', 'carry_walk', 'reach_counter', 'turn_leave']` (khusus `char_clerk_linmo.glb` ditambah `'talk'`).
2. **4 model `boss_manager.glb` (`916.1 KB`), `entity_outside.glb` (`795.8 KB`), `entity_unfolder.glb` (`868.5 KB`), `entity_watcher.glb` (`773.4 KB`)** dibangun oleh `tools/blender/generate_characters.py` dengan **14 joints**, **3 gambar `image/jpeg`**, dan klip: `['idle', 'walk', 'carry_basket', 'place_basket', 'lunge']`.

### 2.2 Akar Masalah 1: Mengapa Animasi Terasa Kaku (`ActorManager.ts` & `CashierHands.ts`)
1. **Klip `'lunge'` Hilang pada 8 dari 12 Karakter (Silent No-Op saat Kejaran!):**
   - Pada `src/core/GameEngine.ts` (baris 1594-1626), `triggerRuleViolation()` memanggil `this.actors.setTelegraphing(entity, true)` untuk `'red_guest'`, `'duplicate_clerk'`, dan `'polite'`, lalu `activeChase` menggerakkan mereka dengan animasi `'lunge'`.
   - Pada `src/entities/ActorManager.ts` (baris 386-389 & 207-209), `resolveLocomotionClip()` meminta `'lunge'`, tetapi `fadeToAction()` mengecek `if (!nextAction) return;`. Karena 8 file `char_*.glb` **sama sekali tidak memiliki klip `'lunge'`**, pemanggilan tersebut gagal diam-diam! Akibatnya `red_guest`, `polite`, dan `duplicate_clerk` mengejar pemain dalam kondisi kaku/memutar klip `walk`/`idle` biasa tanpa pose menerkam.
   - Bahkan pada 4 file yang memiliki `'lunge'` (`generate_characters.py` baris 2233-2264), `'lunge'` hanya berupa animasi lari condong 16 frame (`0.67s`) yang di-loop (`LoopRepeat`), bukan animasi menerkam wajah (*face-lunge*).
2. **Klip `'turn_leave'` Tersedia di 8 Model tetapi Tidak Pernah Dipetakan:**
   - `CLIP_NAMES` di `ActorManager.ts` (baris 56) hanya berisi `['idle', 'talk', 'walk', 'carry_basket', 'place_basket', 'lunge']`. Klip `turn_leave` (`2.1s`) di semua `char_*.glb` diabaikan total oleh loader (baris 340-350).
   - Saat shopper disuruh pergi (`walkShopperOutAndAdvance`), `ActorManager.ts` (baris 618) melakukan `a.root.rotation.y = Math.atan2(dx, dz)` secara **instan tanpa angular interpolation (slerp)** sehingga karakter berputar patah seperti pion catur.
3. **Tidak Ada *Uncanny Animation* Real-Time di Dunia Utama:**
   - `headTwist` di `ActorManager.ts` (baris 652-661) hanya menerapkan kemiringan statis `eerieTilt = 0.14` rad saat `telegraphing`. Putaran kepala 180 derajat (`dupClerk.headBone.rotation.y += Math.PI`) di `GameEngine.ts` (baris 1915-1916) hanya disuntik saat `onBeforeCctvRender`, sehingga pemain di balik kasir tidak pernah melihat leher berkedut, kepala miring patah bertahap, atau rahang turun secara real-time di viewport 3D utama.
   - Semua pelanggan normal dan anomali berbagi gerak `idle` 3.6 detik yang identik tanpa variasi ketegangan (*shiver*, *twitch*, *hover*).
4. **`CashierHands.ts` Statis terhadap Emosi Horor & Mengandung Tambalan Primitif:**
   - `CashierHands.ts` hanya memiliki 6 klip (`idle_low`, `pickup`, `scan_bag`, `polite_bow_flip`, `uv_aim`, `punch_card`) dan memakai `CylinderGeometry` mentah pada `attachRearSleeveExtensions()` (baris 190). Tidak ada pose/animasi gemetar saat `composure` turun, *flinch/recoil* saat diterkam, atau animasi mengintip di balik lemari kisi.

### 2.3 Akar Masalah 2: Mengapa Belum Ada Jumpscare Beneran (`GameEngine.ts`, `PlayerController.ts`, `UIManager.ts`, `StoreWorld.ts`)
1. **Kegagalan Memicu True Jumpscare di `GameEngine.ts`:**
   - Ketika pemain teledor melayani anomali (`handleCompleteHandBag` baris 848-857) atau tertangkap entitas saat dikejar (`activeChase` `dist < 0.85` baris 2625-2636), engine hanya memanggil `addStrike()`, memutar `playScareSting('high')`, mengguncang kamera singkat (`addCameraShake(0.085, 0.55)`), lalu melakukan `player.teleport(-5.0, 1.65, ...)` atau langsung memanggil `triggerV2Ending('E03')` ke overlay HTML.
   - **Tidak ada** sistem *Camera Lock* di `PlayerController.ts` (kamera tetap bebas digerakkan atau langsung diteleport).
   - **Tidak ada** perubahan FOV kamera (`camera.fov` terkunci di `68` sejak konstruktor `GameEngine.ts` baris 130 dan tidak pernah dianimasikan untuk *dolly zoom* / *FOV snap*).
2. **5 "Scare" di `triggerScare()` (baris 1715-1740) Hanya Kosmetik & Teks:**
   - `microwaveLunge` dan `ceilingDrop` hanya menampilkan teks `#subtitle-box` + goyangan kamera `0.075`!
   - `receiptHand` memunculkan tangan abu-abu dari 1 `SphereGeometry` + 5 `CapsuleGeometry` (`StoreWorld.ts` baris 1536-1558) yang naik `0.24m` pelan selama `1.8s`.
   - `reflectionMismatch` memunculkan `CylinderGeometry` merah transparan (`StoreWorld.ts` baris 2668-2674).
   - `lightningSilhouette` (baris 3478-3515) dan `fridgeFingers` (baris 2652-2663) juga masih berupa primitif `Box/Cylinder/Sphere/ConeGeometry`.
3. **Tidak Ada Blackout Cut & Overlay Jumpscare:**
   - `UIManager.ts` hanya memiliki `.horror-vignette` merah lembut (opacity maks `0.54`, baris 748-752) dan `.stealth-vignette`. Belum ada layer DOM untuk flash kilat, retak/distorsi optik, atau *hard blackout cut* berdurasi 1-1.5 detik sebelum layar ending/reset.

### 2.4 Akar Masalah 3: Mengapa Audio Terasa Datar (`Soundscape.ts` & `public/audio/`)
1. **`playScareSting()` Ter-Bypass Sepenuhnya oleh 1 File `.ogg` (`43.3 KB`):**
   - Pada `Soundscape.ts` baris 1603-1605:
     ```ts
     if (this.playSampleOneShot('scare_sting', this.sfxGain, 0.36 * scale)) {
       return;
     }
     ```
     Begitu `sfx_anomaly_jumpscare_sting.ogg` termuat dari `manifest.json`, fungsi langsung `return`! Seluruh layer sub-bass `52->31 Hz`, dissonant cluster `233/247/311/622 Hz`, dan shimmer noise burst di baris 1607-1656 menjadi **dead code** yang tidak pernah terdengar. Hasilnya hanya 1 file sting pendek bervolume rendah (`0.36`).
2. **Tidak Ada *Pre-Scare Dead Air* (`dropSilence` Terlambat):**
   - `this.dropSilence(1.3)` dipanggil pada saat yang sama dengan `playScareSting()`, sehingga tidak ada jeda keheningan `0.3s - 0.6s` sebelum hantaman jumpscare. Selain itu `dropSilence()` (baris 820-829) hanya menurunkan `ambienceGain` dan tidak menghentikan BGM `bgm_penguin_mart_loop.ogg` secara tajam (*hard cut*), juga tidak memicu *tinnitus ring* pasca-scare.
3. **BGM & Ambien Monoton Tanpa Dinamika Ketegangan:**
   - `bgm_penguin_mart_loop.ogg` terus berjalan sepanjang gameplay dan hanya melakukan sedikit detune (`playbackRate = 0.945`) di `setAnomalyDetune()`. Tidak ada *tension ramp* (misalnya filter membuka, sub-drone naik, atau BGM mati total saat memasuki fase jam 3 pagi / saat ada pengejaran).
4. **Langkah Kaki Tidak Bunyi saat Pembeli Berjalan & Asset Duplikat:**
   - Di `public/audio/manifest.json` (baris 13-14), `footstep_tile` dan `footstep_heavy` menunjuk file **yang sama persis**: `"sfx_wet_footsteps_slow.ogg"`.
   - `ActorManager.ts` tidak memutar `playSpatialFootstep()` saat pembeli berjalan melewati koridor pada `walkPath()`. Pemain tidak pernah mendengar langkah kaki basah mendekat dari pintu kaca menuju meja kasir saat membelakangi pintu.
5. **Voiceover Pelanggan Tidak Ekspresif & Belum Mendukung Locale `id`:**
   - `playLocalizedVo()` (baris 479) hanya memilih `'zh'` atau `'en'`. Meski `src/i18n/id.ts` sudah lengkap, belum ada file `vo_id_*.ogg`. Dialog pelanggan reguler hanya memanggil `playVoiceCadence('customer')` berupa 3 pulsa synthesizer `triangle` (`baseFreq = 172 Hz`), bukan akting suara manusia vs distorsi anomali.

### 2.5 Akar Masalah 4: Mengapa Skenario Horor Kurang Tegang (`AnomalyRegistry.ts` & `GameEngine.ts`)
1. **Antrean Linear Tetap (Hanya 8 Pembeli, Urutan Statis):**
   - `KOPDES_SHIFT_QUEUE` di `AnomalyRegistry.ts` berisi tepat 8 entri statis (`q1_wattan` hingga `q8_back_head_clerk`) dalam 1 malam tunggal `00:00 - 06:00`. Pemain yang bermain dua kali langsung menghafal urutannya (Pembeli ke-2 selalu `student`, ke-4 selalu `polite_leaf`, dst.).
2. **UI Terlalu Membantu / Menghilangkan Paranoia (*Anti-Spoiler Gap*):**
   - Di `GameEngine.ts` (baris 2073) & `UIManager.ts` (baris 474), `getActivePinboardRuleIndex()` **otomatis menyalakan sorotan glowing (`glow-active`) pada aturan yang cocok dengan anomali aktif di kasir!**
   - Di `GameEngine.ts` (baris 2296-2302), penunjuk waypoint bahkan menuliskan secara gamblang instruksi di layar saat pelanggan biasa maupun anomali tiba. Ini membuat pemain tidak perlu mengamati wajah atau mencurigai pelanggan dari dekat.
3. **Konsekuensi Penolakan Terlalu Pasif & Tidak Ada Interaksi Inspeksi Dekat:**
   - Menekan `[R] Tolak Sopan` pada anomali selalu membuat mereka mundur sopan dan berjalan keluar dengan tenang (`walkShopperOutAndAdvance`, baris 671-713). Tidak ada mekanik di mana anomali yang diusir malah membenturkan diri ke kaca, mengintip balik dari luar jendela, atau menerjang jika pemain terlambat memutuskan.
   - Tidak ada tombol/aksi khusus untuk **mencondongkan kamera / zoom inspeksi dekat** ke wajah & barang pelanggan (*Close-Up Inspection*).
4. **Ketiadaan Event Horor Berbasis Jam & Jangkauan Ending Baru 10 dari 25:**
   - Tidak ada *mid-shift blackout* (hanya ada di `boss_lockdown`), tidak ada intipan dari balik rak gondola (`aisle1/2/3`), dan tidak ada entitas menempel di jendela depan yang mengetuk secara tak terduga saat kasir sedang memindai barang.
   - `ShiftState.ts` baru memiliki 10 ending (`E01-E10`), belum mencapai kedalaman 25 ending dengan variasi kesalahan kasir, multi-shift, dan jalur rahasia ala Kopdes.

---

## Bagian 3: Master Plan Overhaul Penguin Mart V5 (Per-Slice Blueprint)

Overhaul dirancang dalam **5 Slice berurutan**, masing-masing harus melewati Gate build (`tsc --noEmit && vite build`), cek batas `dist <= 32 MB`, dan verifikasi QA Playwright Desktop (`1280x720`) + Mobile Landscape (`844x390`).

### Slice 1: True Face-Lock Jumpscare Engine & Camera Director
**Tujuan:** Mengganti teleportasi/subtitle datar dengan koreografi True Jumpscare berstandar *Kopdes Shift Anomalies*.

1. **Tambahkan `JumpscareDirector.ts` (atau modul di `src/core/`) & Camera Lock di `PlayerController.ts`:**
   - State mesin 5 tahap dengan timer presisi (`dt` loop):
     - `LOCK_AND_SILENCE (0.00s - 0.35s)`: Input gerak/mouse/sentuh dikunci (`input.setCameraLocked(true)`). Semua UI non-esensial (crosshair, quickbar, pinboard) disembunyikan. `Soundscape.triggerDeadAir(0.35)` memutus BGM dan ambien ke `0.001`.
     - `SNAP_AND_LUNGE (0.35s - 0.52s)`: Kamera berputar slerp cepat (`18 rad/s`) mengunci target ke posisi tulang `Head` entitas (`entity.getHeadWorldPos()`). Entitas dipindahkan/ditempatkan tepat `0.58m` di depan kamera di bidang horizontal (memastikan tidak tembus meja/tembok via raycast atau offset kamera) dan memicu klip `face_lunge` (one-shot). `camera.fov` melakukan snap `68 -> 46 -> 80`.
     - `PEAK_STRIKE (0.52s - 1.35s)`: Lampu darurat `SpotLight` terpasang di kamera (`intensity = 16`, jarak `2.5m`, warna putih dingin/merah pucat) menyinari penuh wajah entitas yang sedang menerkam. Camera shake frekuensi tinggi (`amplitude = 0.065` normal / `0.018` jika `reducedIntensity = true`). `Soundscape.playLayeredJumpscare(entityId)` meledakkan 4 layer suara. Overlay CSS `.jumpscare-fx-layer` menampilkan vignette merah pekat + scanline glitch/chromatic pulse.
     - `HARD_BLACKOUT (1.35s - 2.65s)`: Layar dipotong mendadak ke hitam pekat `#000000` selama `1.3s`. Suara terpotong menyisakan `tinnitus_ring` + napas/tawa memudar.
     - `OUTCOME_RESOLVE (2.65s+)`: Menambah 1 strike + respawn di titik aman (jika strike < 3) ATAU membuka kartu Ending kematian/pemecatan spesifik (`E03`, `E11-E18`).
2. **Integrasi Titik Pemicu Jumpscare di `GameEngine.ts`:**
   - Salah melayani anomali pada `handleCompleteHandBag()` -> langsung panggil `jumpscare.trigger(shopper.actorId, 'served_anomaly')`.
   - Salah mengusir manusia biasa pada `handlePoliteRefusal()` -> mode *Strike Warning* dramatis (atau jika mode *Hardcore/Overtime*, langsung `boss_manager` muncul di belakang untuk *termination jumpscare*).
   - Tertangkap pada `activeChase` (`dist < 0.95`), gagal menahan napas di hadapan `red_guest`, salah membuka kulkas saat diketuk (`R06`), atau menoleh saat `microwaveRunning` (`R03`) -> panggil `jumpscare.trigger(entityId, reason)` alih-alih `triggerScare()` teks!
3. **Aksesibilitas & Mobile Safety:**
   - Patuhi `settingsStore.get().reducedIntensity`: mengurangi FOV snap ke `68 -> 60`, shake `0.015`, menonaktifkan strobo flash putih, dan menurunkan gain sub/screech sebesar `-8 dB`.
   - Pada mobile landscape (`844x390`), pastikan tombol virtual joystick & tombol sentuh disembunyikan selama jumpscare dan kembali normal setelah blackout selesai.

---

### Slice 2: Uncanny Animation State Machine & Rig Standardization
**Tujuan:** Membuat setiap pelanggan bergerak hidup, memiliki transisi halus, dan memancarkan ketegangan *uncanny* yang terlihat langsung oleh kasir.

1. **Penyeragaman Kontrak Klip di `ActorManager.ts`:**
   - Perbarui `ActorClipName` menjadi:
     `'idle' | 'talk' | 'walk' | 'carry_basket' | 'place_basket' | 'turn_leave' | 'uncanny_idle' | 'twitch' | 'lunge' | 'face_lunge' | 'window_peek'`
   - Tambahkan fallback cerdas pada `loadGlbAsync()` agar model yang belum punya klip spesifik tidak pernah silent no-op (misal `face_lunge` -> fallback `lunge` -> fallback procedural *neck-snap + lunging root lunge* jika diperlukan sementara, sebelum aset GPT Astra Pack 1 masuk).
2. **Smooth Angular Slerp & Animasi Berbalik (`turn_leave`):**
   - Ganti `a.root.rotation.y = Math.atan2(dx, dz)` dengan interpolasi sudut terpendek (`lerpAngle`) pada kecepatan `7.5 rad/s` (atau `14 rad/s` saat mengejar).
   - Aktifkan klip `turn_leave` (`LoopOnce`) saat memulai `walkShopperOutAndAdvance()`, baru transisi ke `walk` setelah karakter berputar menghadap pintu keluar.
3. **Procedural + Skeletal *Uncanny Tell Controller* di `ActorManager.ts`:**
   - Tambahkan properti `uncannyProfile` per `ActorInstance` (aktif hanya jika `profile.isAnomaly` dan sesuai `tell`):
     - `neck_twitch`: Setiap `2.5 - 5.5s`, tulang `Head` dan `Neck` berkedut cepat `0.28 rad` selama `90ms` lalu kembali datar (atau miring `0.35 rad` bertahan 1.5s).
     - `head_snap_180`: Di layar kasir maupun CCTV, saat pemain menunduk memindai barang (`lookingAtCounter`), kepala anomali bisa berputar perlahan atau *snap* menghadap ke arah yang salah, lalu kembali ke depan begitu kamera pemain naik kembali (`dot(lookDir, toFace) > 0.90`).
     - `hover_glide`: Mematikan ayunan bobbing kaki (`walk` diganti `hover_glide` / bobbing melayang halus `sin(t*2)*0.03` pada `Hips`) untuk entitas tipe hantu/Kuntilanak.
     - `eye_lock_stare`: Mengarahkan `Head` bone untuk terus mengikuti posisi kamera pemain secara halus bahkan saat pemain bergeser ke kiri/kanan di belakang meja kasir.
4. **Upgrade `CashierHands.ts`:**
   - Tambah klip `fear_tremble` (atau layer blend procedural getaran tangan halus proporsional dengan `1 - composure/100`), `hide_peek` (tangan merapat ke kisi lemari saat `playerHiding`), dan `jumpscare_recoil` (tangan terangkat defensif sesaat sebelum blackout).
   - Hapus tambalan `CylinderGeometry` di `attachRearSleeveExtensions()` setelah `cashier_viewmodel_hands.glb` diperbaiki via Pack 1 GPT Astra.

---

### Slice 3: Dynamic Tension Soundscape, Silence Drop & Multi-Layer Audio
**Tujuan:** Membangun dinamika suara horor ala Kopdes dengan kontras tinggi antara sunyi toko malam, suara manusia/anomali lokal, dan ledakan jumpscare berlayer.

1. **Perbaikan Fatal `playScareSting()` & 4-Layer Jumpscare Audio:**
   - Hapus early `return` pada `Soundscape.ts` baris 1603-1605!
   - Ubah menjadi fungsi `playLayeredJumpscare(entityType)` yang memadukan:
     - **Layer 1 (Sub-Bass Punch):** `sfx_jumpscare_impact_sub.ogg` + oscillator sub `55->28 Hz`.
     - **Layer 2 (Dissonant Sting):** `sfx_anomaly_jumpscare_sting.ogg` / `sfx_jumpscare_shriek_layer.ogg`.
     - **Layer 3 (Entity Vocal Scream):** Monster shriek/distorted scream sesuai tipe entitas (tinggi melengking untuk `red_guest`/`kuntilanak`, berat menggeram untuk `boss_manager`/`outside`/`unfolder`).
     - **Layer 4 (Post-Hit Tinnitus):** `sfx_jumpscare_tinnitus_ring.ogg` (atau 3.4 kHz sine lembut `-24 dB` dengan decay `3.5s`) yang berbunyi selama `HARD_BLACKOUT`.
2. **Tension State Machine (`TensionAudioDirector`) di `Soundscape.ts`:**
   - Parameter kontinyu `tensionLevel` (`0.0` tenang -> `0.5` curiga/anomali masuk -> `0.85` kejaran/blackout -> `1.0` pre-scare).
   - **Pre-Scare Dead Air (`triggerDeadAir(sec)`):** Memotong `bgmGain`, `ambienceGain`, dan `fridgeGain` ke `0.001` dalam `25ms`, menyisakan kekosongan akustik mencekam sebelum jumpscare atau event mengetuk kaca meledak.
   - **BGM Adaptif:** Ketika `tensionLevel > 0.65` (atau jam >= `03:00`), `bgm_penguin_mart_loop.ogg` berhenti/ditarik ke belakang `lowpass 260 Hz` sehingga yang tersisa hanyalah dengung kulkas, tetesan hujan, dan langkah kaki.
3. **Pemisahan Audio Spasial Langkah Kaki & Event:**
   - Pisahkan `footstep_tile` (`sfx_footstep_tile_crisp.ogg`, suara sepatu kasir/pembeli normal) dan `footstep_heavy` (`sfx_footstep_entity_heavy.ogg`, langkah berat basah entitas).
   - Tambahkan trigger `playSpatialFootstep(actor.position)` otomatis di `ActorManager.update()` berbasis fase siklus jalan (`walk` / `carry_basket`), sehingga pemain mendengar langkah kaki pelanggan berjalan di belakang rak atau mendekati kasir secara 3D (HRTF `PannerNode`).
   - Tambah `playProximityHeartbeat(distMeters)` saat entitas mengejar/berada di dekat lemari sembunyi.
   - Tambah `playPowerDown()` (pitch-drop motor kulkas + lampu neon padam) & `playPowerUp()` saat event mati lampu.
4. **Dukungan Voice Line Ekspresif (`id` / `zh` / `en`):**
   - Perbarui `playLocalizedVo()` di `Soundscape.ts` agar mendukung `id`, `zh`, `en`.
   - Ganti bunyi synthesizer 3-pulsa pada `playVoiceCadence('customer')` menjadi bank klip suara pelanggan pendek (`vo_cust_normal_*`, `vo_cust_uncanny_*` dengan pitch jitter + reversed reverb tail ringan) sehingga dialog terasa hidup seperti dubbing lokal Kopdes.

---

### Slice 4: Fair-Tension Cashier Loop, Close-Up Inspection & Scripted Horror Events
**Tujuan:** Mengembalikan paranoia investigasi pemain (tanpa *auto-spoiler* HUD) dan memperkaya variasi ketegangan di luar meja kasir.

1. **Menghilangkan *Auto-Spoiler* HUD & Menambah Close-Up Inspection (`[Q]` / Klik Kanan):**
   - Pada mode Standard/Night 2+, nonaktifkan sorotan otomatis `glow-active` di `hud-rule-pinboard` (`getActivePinboardRuleIndex()` hanya menyala pada Shift 1 Tutorial atau jika mode `Assist` diaktifkan di Settings).
   - Sembunyikan waypoint penuntun langkah checkout (`[V] UV Check Cash...`) setelah pelanggan pertama selesai, sehingga pemain benar-benar berpikir: *"Pembeli ini normal atau anomali?"*.
   - Tambahkan **Close-Up Inspection (`[Q]` atau tahan Klik Kanan)**: FOV menyempit halus `68 -> 48 deg` selama ditahan, kamera condong maju `+0.18m` ke arah pelanggan/meja agar pemain bisa memeriksa detail mata, urat leher, bercak di keranjang, atau noda di uang secara dekat (menambah risiko jumpscare jika menatap terlalu lama pada entitas tertentu!).
2. **Mekanik Tegas Layani `[E]` vs Usir / Kick Out `[R]`:**
   - Mempertegas tombol/aksi **Usir (`[R]` - Kick Out)**: tidak lagi selalu berakhir "mundur sopan". Pelanggan manusia yang salah diusir akan marah/protes dengan suara keras (`+1 Strike`, bila strike = 3 -> *Fired Jumpscare* oleh Manajer). Anomali yang diusir bisa bereaksi menjadi: (a) mundur mendesis, (b) berbalik di pintu lalu menatap kaca selama 3 detik, atau (c) khusus tipe agresif di Shift tinggi, tetap mencoba mengetuk kaca/kembali menyamar.
   - Tambahkan variasi transaksi **Hitung Kembalian Dinamis**: total belanja acak `$5 - $35`, uang bayar `$10 / $20 / $50` dengan 4 tombol nominal kembalian cepat (`[1]-[4]`), ditambah **jebakan mata uang** (uang daun, uang terbakar/robek bernomor pegawai, atau uang yang berubah wujud saat disorot UV).
3. **Scripted Horror Events Berbasis Jam (`00:00 - 06:00`):**
   - **01:00 AM - Shelf Peek (`Aisle 1/2/3`):** Saat pemain menoleh ke rak atau mengecek stok, entitas `entity_watcher` mengintip sebagian kepala/bahu dari ujung rak gondola, lalu cepat bersembunyi saat disorot atau di-zoom (`[Q]`).
   - **02:00 AM - Mid-Shift Blackout & Sekring:** Lampu utama padam mendadak disertai suara `power_down`. Pemain harus menyalakan senter / UV dan berjalan ke kotak sekring (`Security Nook`) sementara suara langkah basah terdengar di lorong gelap (harus waspada jangan berlari jika `polite` atau entitas pendengar sedang berkeliaran).
   - **02:30 AM - Window Glass Slam / Peeker:** Saat pemain sedang menunduk men-scan barang, `entity_outside` menempel mendadak di kaca depan toko disertai bunyi benturan kaca (`sfx_glass_slam_window.ogg`) dan siluet wajah di bawah cahaya neon cyan.
   - **03:00 AM - Trap Customer & Bait-Switch:** Pembeli yang awalnya tampak biasa pada saat masuk mengalami *phase shift* di tengah proses scan/bagging (lampu lorong berkedip, wajahnya berubah di pantulan kaca kulkas atau di CCTV NV, dan suaranya berubah berlayer ganda).
   - **04:30 AM - Doppelganger / Radio & Phone Sabotage:** Panggilan suara manajer palsu di telepon toko + radio menyala sendiri memutar suara hitungan mundur atau napas kasir sendiri.

---

### Slice 5: Multi-Shift Escalation (Shift 1-5 + Overtime) & 25 Endings Matrix
**Tujuan:** Membuka struktur *replayability* penuh ala *Kopdes Shift Anomalies*.

1. **Sistem Shift 1 sampai Shift 5 + Overtime Mode:**
   - **Shift 1 (00:00 - 06:00, "Malam Pertama"):** 6 pembeli, 2 anomali jelas (`leaf_money`, `nv_invisible`), panduan pinboard aktif penuh, event blackout ringan.
   - **Shift 2 ("Hujan Tak Reda"):** 8 pembeli dari pool acak, pengenalan *Shelf Peek* dan *Window Peeker*, hilangnya auto-highlight di pinboard.
   - **Shift 3 ("Pukul Tiga Pagi"):** 10 pembeli acak, blackout wajib di `02:00`, anomali `phantom_child` & `bait_switch`, aturan berubah lewat memo terminal.
   - **Shift 4 ("Kesalahan Arsip"):** 11 pembeli, kemunculan `duplicate_clerk` & `red_guest`, jendela reaksi sempit (`7s` untuk deteksi & usir/sembunyi), panggilan telepon jebakan.
   - **Shift 5 ("Audit Terakhir Manajer"):** 12 pembeli intensitas tinggi + konfrontasi 3 Fase melawan `boss_manager`.
   - **Overtime Mode (Shift 6 - Shift 10 / Endless Challenge):** Terbuka setelah menamatkan Shift 5; aturan acak berotasi tiap 2 jam, double-threat event (blackout saat ada pelanggan di kasir), batas strike turun menjadi 2 pada Shift 8-10, bonus upah x2 untuk membuka ending S-Rank Overtime.
2. **Matriks 25 Endings (`E01` - `E25`) untuk Galeri UI:**
   Menambahkan 15 ending baru di atas `E01-E10` yang sudah ada (menggunakan aset kartu ending komposit/varian `.webp` super ringan atau shader/crop dari atlas agar hemat MB):
   - **A. Survival & Karier (`E01`, `E02`, `E10`, `E11`, `E12`, `E13`):**
     - `E01` Gajian Bersih (Lolos Shift biasa <3 strike).
     - `E02` Siklus Terputus (0 strike + Bukti lengkap + Arsip 2019).
     - `E10` Inspektur S-Rank (Perfect Shift + semua rak terisi).
     - `E11` Veteran Lembur (Menyelesaikan Shift 5 dengan selamat).
     - `E12` Penguasa Overtime (Menamatkan Shift 10 Overtime).
     - `E13` Resign Sebelum Fajar (Memilih kabur lewat pintu depan sebelum jam 06:00 setelah menyalakan alarm).
   - **B. Kegagalan & Kekacauan Layanan (`E03`, `E14`, `E15`, `E16`):**
     - `E03` Dipecat: 3 Strike (Dihukum Manajer saat 3 strike).
     - `E14` Viral di Grup Staf / Warga (Salah mengusir 3 manusia berturut-turut, rekaman CCTV bocor).
     - `E15` Kasir Bangkrut (Salah memberi kembalian berkali-kali hingga kasir minus parah saat audit).
     - `E16` Mengabaikan Pelanggan (Membiarkan antrean penuh tak dilayani sampai batas waktu shift).
   - **C. Kematian Jumpscare Spesifik Entitas (`E05`, `E08`, `E09`, `E17`, `E18`, `E19`, `E20`):**
     - `E05` Pelanggaran Gudang 03:00 (Membuka paket terlarang / tertangkap `unfolder`).
     - `E08` Shift Palsu (Diterkam dan digantikan `duplicate_clerk` setelah meninggalkan kasir > 3 menit).
     - `E09` Lemari Beku (Ditarik masuk ke dalam chiller kaca oleh sosok dingin).
     - `E17` Panggilan Nama Terlarang (Menoleh/menjawab `red_guest` di bawah lampu merah).
     - `E18` Tatapan Tanpa Kedip (Composure habis 0% saat menatap mata `nv_student`/anomali wajah).
     - `E19` Ketukan Pintu Kaca (Membuka kunci pintu depan saat bel berbunyi 3x kosong -> diterkam `entity_outside`).
     - `E20` Mangsa Gelap (Terciduk `watcher` di lorong saat blackout tanpa memperbaiki sekring tepat waktu).
   - **D. Jalur Rahasia, Lore & Rule-Breaking (`E04`, `E06`, `E07`, `E21`, `E22`, `E23`, `E24`, `E25`):**
     - `E04` Manajer Berikutnya (Memindai badge sendiri / absen keluar 2x).
     - `E06` Gelombang Mati (Memainkan radio tua 3x).
     - `E07` Salah Sambung (Mematuhi telepon 02:00 AM tanpa cek terminal).
     - `E21` Pembeli Uang Daun (Secara sadar menerima dan menyimpan 3 uang daun hingga akhir shift).
     - `E22` Pengawal Pak Wattan (Membuka seluruh clue Pak Wattan & menyelamatkannya dari penguncian toko).
     - `E23` Terjebak di Lemari Kisi (Kehabisan stamina napas berkali-kali saat entitas menunggu tepat di depan kisi).
     - `E24` Rahasia Loker Staf & Foto 2019 (Menemukan anomali identitas diri di loker + memicu konfrontasi terminal sebelum jam 03:00).
     - `E25` True Hidden Ending: Akhir Cabang #04 (Menamatkan Overtime dengan 0 strike, memusnahkan seluruh arsip palsu, dan menyegel toko secara permanen).

---

## Bagian 4: Peta Kepatuhan Budget `dist <= 32 MB` & Target 60 FPS WebGL

Saat ini `dist/` berukuran **`24.34 MB`**, menyisakan **`7.66 MB`**. Agar penambahan V5 (animasi baru, horror props, audio jumpscare & voice lines, serta kartu ending 25 buah) tidak pernah melanggar batas `32.00 MB`, berlaku **Strategi Anggaran Ketat**:

| Komponen Aset | Ukuran Saat Ini | Target Setelah V5 | Strategi Penghematan & Batas Tambahan |
| :--- | :--- | :--- | :--- |
| **`public/models/` (12 karakter)** | `11.40 MB` | **`<= 9.60 MB`** (Hemat `~1.8 MB`!) | 8 model `char_*.glb` saat ini membengkak (~1.05 MB/file) karena menyimpan 15-18 tekstur `image/webp` terpisah. Pada GPT Astra Pack 1, tekstur wajib di-bake ke **max 1-2 atlas 1024x1024 WebP Q80** (seperti `entity_*.glb` yang cuma ~800 KB) sehingga total 12 karakter + animasi baru (`lunge`, `face_lunge`, `turn_leave`, `twitch`) justru **turun** menjadi ~750-820 KB/model! |
| **`public/models/props/` (35+ props)** | `6.23 MB` | **`<= 7.35 MB`** (+`1.12 MB`) | Tambah Pack 2 props (8-10 model horor & pengganti primitif) dengan target ketat **45-130 KB/prop** (atlas 512x512 WebP, max 1.2k-3.5k tris). |
| **`public/audio/` (31 -> ~58 `.ogg`)** | `2.81 MB` | **`<= 4.60 MB`** (+`1.79 MB`) | Encode seluruh audio baru via `ffmpeg` ke **Mono 44.1 kHz, Vorbis `-q 3` (~64-80 kbps)**. SFX 1-2s hanya `12-30 KB`, VO 2-5s hanya `20-45 KB`. |
| **`public/media/` (Endings & UI)** | `2.86 MB` | **`<= 3.80 MB`** (+`0.94 MB`) | Untuk `E11-E25`, jangan simpan 15 file gambar terpisah 200 KB! Gunakan **2 Sprite Sheet / Atlas WebP** (`endings_atlas_b.webp`, `endings_atlas_c.webp`, @ `~450 KB`) atau `512x288` WebP Q75 (`~45-60 KB/kartu`). |
| **Bundle JS + CSS (`dist/assets`)** | `1.05 MB` | **`<= 1.25 MB`** (+`0.20 MB`) | Kode pure TypeScript (`JumpscareDirector`, `TensionAudio`, `ShiftQueueV5`, data 25 Endings). |
| **TOTAL `dist/` PROYEKSI V5** | **`24.34 MB`** | **`~26.60 MB`** | **Aman di bawah batas 32.00 MB dengan margin cadangan > 5.4 MB!** |

### Jaminan Performa 60 FPS WebGL & Mobile Landscape (`844x390`)
- **Zero Per-Frame Material Allocation:** Lampu sorot jumpscare (`SpotLight`) dibuat sekali di konstruktor dan hanya di-toggle `intensity = 0` saat tidak aktif (zero shader recompile lag saat jumpscare!).
- **Single Canvas Overlay untuk Efek Jumpscare:** Gunakan transform GPU CSS (`opacity`, `transform: scale()`, `filter`) alih-alih canvas pixel-readback di CPU.
- **Animasi & Instancing:** Pertahankan `InstancedMesh` pada rak gondola dan kulkas (`StoreWorld.ts`), serta pastikan jumlah `PointLight` aktif tetap <= 6 pada satu frame saat mode normal maupun blackout.
