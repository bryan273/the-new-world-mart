# GPT Astra Prompt Pack: Penguin Mart V5 Horror Overhaul

**Target Proyek:** `C:\Users\bryan\Documents\WebGames\the-new-world-mart`
**Acuan Kualitas:** Standar horor, animasi *uncanny*, sound design berlayer, dan *face-lunge jumpscare* ala *Kopdes Shift Anomalies*.
**Aturan Teknis Keras (`craft.qq.com` / WebGL):**
- Total ukuran build `dist/` wajib **`<= 32.00 MB`**. Saat ini `dist/` sudah **`24.34 MB`** (`public/models/` `11.40 MB`, `public/models/props/` `6.23 MB`, `public/audio/` `2.81 MB`, `public/media/` `2.86 MB`, `JS+CSS` `1.05 MB`). Sisa ruang bersih hanya **`7.66 MB`**.
- Oleh karena itu, **Pack 1** wajib mengonsolidasikan tekstur `char_*.glb` (yang saat ini membengkak karena 15-18 gambar WebP terpisah per file) menjadi **1-2 atlas WebP Q80 (`1024x1024`) per model**, sehingga meski ditambah 5 animasi baru, ukuran Pack 1 justru **lebih ramping** dari kondisi awal.
- Semua aset bebas request eksternal, bebas `em-dash`, wajib **glTF Y-up (`+Z` forward, telapak kaki di `Y = 0`)**, `metallic <= 0.25`, dan target performa `60 FPS` pada desktop & mobile landscape (`844x390`).

---

## Ringkasan Alokasi Budget Per Pack (Target Akhir `dist <= 27.5 MB`)

| Pack | Isi Paket | Target Ukuran Aset | Dampak ke `dist/` |
| :--- | :--- | :--- | :--- |
| **Pack 1** | Upgrade 12 karakter `.glb` (rig standar + *uncanny tells* + *face-lunge jumpscare*) + `cashier_viewmodel_hands.glb` | `<= 780 KB` / karakter, `<= 420 KB` hands | **`-1.80 MB` s/d `-1.20 MB`** (turun dari `11.8 MB` ke `~10.0 MB`!) |
| **Pack 2** | 12 horror props & pengganti primitif `StoreWorld.ts` (`512x512` WebP Q80, low-mid poly) | `55 - 125 KB` / prop | **`+1.05 MB`** |
| **Pack 3** | 26+ SFX horor berlayer, jumpscare stems & voice lines (`Ogg Vorbis Mono 44.1kHz -q 3`) | `12 - 55 KB` / SFX, `25 - 45 KB` / VO | **`+1.65 MB`** |
| **Bonus Media** | 2 Atlas kartu ending WebP untuk `E11-E25` (`1024x1024` grid 4x2 WebP Q78) | `<= 450 KB` / atlas | **`+0.90 MB`** |
| **Total Proyeksi V5** | Semua Pack terpasang + JS/CSS kode baru (`+0.20 MB`) | **Proyeksi `dist/` = `~26.9 MB`** | **Sisa Margin Aman = `~5.1 MB`** |

---

## PACK 1: Upgrade 3D Character Rig & Animasi `.glb` (Normal, Uncanny Tells & Face-Lunge Jumpscare)

### Kontrak Rig & Engine yang Wajib Dipatuhi GPT Astra (`ActorManager.ts` + `CashierHands.ts`)
1. **Nama Bone Wajib (case-sensitive di Three.js):**
   - Hirarki tubuh: `Root` -> `Hips` -> `Spine` -> `Chest` -> `Neck` -> `Head`
   - Tangan: `Chest` -> `UpperArm_L` -> `LowerArm_L` -> `Hand_L`, `Chest` -> `UpperArm_R` -> `LowerArm_R` -> `Hand_R`
   - Kaki: `Hips` -> `UpperLeg_L` -> `LowerLeg_L` -> `Foot_L`, `Hips` -> `UpperLeg_R` -> `LowerLeg_R` -> `Foot_R`
   - **Socket Wajib Pembeli:** `BasketMount_R` (atau `BasketGripSocket_R`) terpasang di `Hand_R` / `LowerArm_R` agar `prop_shopping_basket.glb` menempel pada posisi `(0,0,0)` lokal.
   - **Socket Wajib Viewmodel Tangan Kasir:** `RightPalmGripSocket` dan `LeftHandUVSocket`.
2. **Daftar Nama AnimationClip Wajib (`export_animation_mode="NLA_TRACKS"`, 24 FPS):**
   - `idle` (3.0s loop)
   - `talk` (3.0s loop - gestur bicara ringan & ekspresif)
   - `walk` (1.15s loop - ayunan bahu & pinggul natural, tangan rapat bukan A-pose)
   - `carry_basket` (1.15s loop - tangan kanan menekuk membawa keranjang)
   - `place_basket` (1.2s one-shot - membungkuk tipis menaruh barang ke meja kasir)
   - `turn_leave` (1.4s one-shot - berbalik 180 derajat saat diusir atau selesai belanja)
   - `uncanny_idle` (3.2s loop - tubuh terlalu kaku membeku, hanya kepala sedikit bergetar/miring)
   - `neck_twitch` (1.0s one-shot/loop - kedutan leher mendadak 20-32 deg ke samping lalu patah kembali)
   - `hover_glide` (2.4s loop - kaki lurus menggantung/diam, hanya tubuh bagian atas sedikit melayang horisontal)
   - `lunge` (0.65s loop - posisi lari mengejar bungkuk agresif dengan lengan menggapai ke depan)
   - `face_lunge` (1.0s one-shot @ 24 frames - **KRITIS UNTUK TRUE JUMPSCARE**: 0-4 frame mundur pendek [*anticipation*], 5-12 frame menerjang maju ke `-Z/+Z` depan lensa dengan kepala condong ke kamera, bahu naik, kedua tangan mencakar ke arah depan kiri/kanan frame kamera, dan tulang `Head` mendongak sedikit agar mata/wajah mengisi frame `0.55m` di depan kamera!).

---

### Prompt 1A: 8 Customer & Clerk `.glb` (Copy-Paste ke GPT Astra)

```text
ROLE & OBJECTIVE:
You are a Senior 3D Character Technical Artist using Blender 4.3.2 to upgrade the 8 existing humanoid customer/clerk GLB characters for our WebGL Three.js convenience-store horror game "PENGUIN MART" (inspired by Roblox "Kopdes Shift Anomalies").

TARGET FILES TO UPDATE IN-PLACE (C:\Users\bryan\Documents\WebGames\the-new-world-mart\public\models\):
1. char_wattan.glb (height 1.74m, elderly man in beige raincoat & scarf - human)
2. char_delivery.glb (height 1.78m, night courier in orange reflective jacket & visor helmet - human)
3. char_mother.glb (height 1.68m, tired mother in slate knit cardigan - human)
4. char_child.glb (height 1.08m, silent child in yellow raincoat - phantom/human)
5. char_nv_student.glb (height 1.72m, wet hoodie student with subtle uncanny eye-stare & backpack)
6. char_polite_leaf.glb (height 1.73m, pale damp raincoat woman with frozen uncanny smile & mossy hem)
7. char_red_guest.glb (height 1.84m, tall crimson raincoat woman with long black hair partially veiling face, pale tapetum eyes, elongated fingers)
8. char_clerk_linmo.glb (height 1.75m, teal Penguin Mart vest clerk - used for both intro supervisor & 180-deg head-twist doppelganger)

MANDATORY BUDGET & OPTIMIZATION CONSTRAINT:
- Currently each char_*.glb embeds 15-18 separate WebP images totaling 990 KB to 1,193 KB per file.
- You MUST consolidate/bake textures per character into MAXIMUM 2 packed 1024x1024 WebP images (albedo + packed roughness/normal, WebP quality 78-82) and decimate unseen/redundant micro-polys cleanly while keeping smooth silhouettes (target 6,500 - 9,500 triangles per character).
- STRICT FILE SIZE CAP: Every exported .glb MUST be <= 780 KB (total for all 8 <= 6.2 MB).

MANDATORY SKELETON & SOCKETS:
- Export glTF 2.0 binary (.glb), export_yup=True (+Z forward, soles grounded at Y=0.0).
- Preserve exact bone names required by Three.js ActorManager:
  Root -> Hips -> Spine -> Chest -> Neck -> Head
  Chest -> UpperArm_L -> LowerArm_L -> Hand_L
  Chest -> UpperArm_R -> LowerArm_R -> Hand_R
  Hips -> UpperLeg_L -> LowerLeg_L -> Foot_L
  Hips -> UpperLeg_R -> LowerLeg_R -> Foot_R
- Preserve exact empty/socket node "BasketMount_R" (or "BasketGripSocket_R") parented to Hand_R / LowerArm_R so prop_shopping_basket.glb attaches cleanly at local (0,0,0).
- Enforce PBR safety: metalness <= 0.20 on all materials, no raw flat cubes, smooth normals on organic surfaces.

MANDATORY EMBEDDED ANIMATION CLIPS (NLA_TRACKS @ 24 fps):
Author ALL 10 clips cleanly on every char_*.glb (do NOT skip "lunge" or "face_lunge"!):
1. "idle" (72 frames / 3.0s loop): relaxed natural breathing weight shift, arms tucked comfortably at sides (ZERO stiff A-pose splay).
2. "talk" (72 frames / 3.0s loop): subtle head nod and gentle right-hand conversational gesture.
3. "walk" (28 frames / 1.17s loop): natural human stride with counter-rotating hips/chest and elbow swing.
4. "carry_basket" (28 frames / 1.17s loop): walk cycle with Right upper/lower arm bent holding basket steady beside hip.
5. "place_basket" (30 frames / 1.25s one-shot): leans forward slightly, extends both hands smoothly over counter height (~1.03m), returns to idle.
6. "turn_leave" (34 frames / 1.42s one-shot): weight shifts onto front foot and turns 180 degrees smoothly to leave counter; for anomaly chars (polite, red_guest, clerk), add a lingering backward head-glance over shoulder at frame 24-34!
7. "uncanny_idle" (72 frames / 3.0s loop): unnaturally frozen torso/arms with zero breathing sway; head slowly tilts 12 degrees while shoulders stay rigid.
8. "neck_twitch" (24 frames / 1.0s one-shot): frames 0-6 still, frames 7-10 sudden violent 28-deg Neck/Head snap + slight shoulder hunch, frames 11-16 twitch micro-oscillation, frames 17-24 snaps stiffly back to neutral.
9. "lunge" (16 frames / 0.67s loop): aggressive hunched stalk/sprint toward player with clawed hands reaching forward.
10. "face_lunge" (24 frames / 1.0s one-shot - TRUE JUMPSCARE CLIP): frames 0-3 coil back (-0.12m Hips crouch), frames 4-10 explosive forward strike (+0.32m root/Hips thrust forward toward camera, Chest pitches forward, Head tilts slightly down looking straight up into lens, UpperArm_L/R & LowerArm_L/R burst wide toward left/right edges of camera frame like grabbing player's shoulders/face), frames 11-24 violent trembling claw/head shake hold.

DELIVERY & VALIDATION:
- Export via Blender Python script with export_animation_mode="NLA_TRACKS", export_optimize_animation_size=True, export_image_format="WEBP", export_image_quality=80.
- Run gltf-validator (0 errors) and verify every file prints exact KB size (<= 780 KB) and all 10 clip names in the glTF animations array.
```

---

### Prompt 1B: 4 Horror Entities `.glb` untuk True Face-Lunge & Peeking (Copy-Paste ke GPT Astra)

```text
ROLE & OBJECTIVE:
You are a Senior Horror Creature Artist using Blender 4.3.2 upgrading our 4 dedicated supernatural horror entity GLBs for "PENGUIN MART V5" to match the terrifying close-up jumpscare framing and uncanny silhouettes of "Kopdes Shift Anomalies".

TARGET FILES TO UPDATE (C:\Users\bryan\Documents\WebGames\the-new-world-mart\public\models\):
1. entity_watcher.glb (1.85m crouched shadow stalker; gaunt sunken dark face, pale milky eyes, long clawed fingers, dark wet trenchcoat)
2. entity_outside.glb (2.25m towering faceless/hooded threshold entity; unnaturally tall proportions, hollow dark eye sockets under hood, dangling wet sleeves & long hands)
3. entity_unfolder.glb (2.35m hyper-thin distorted limb entity; reversed elbow bend feel, tattered dark pinstripe coat, stretched gaunt skull/jaw)
4. boss_manager.glb (2.30m towering Store Manager in dark pinstripe suit, wireframe glasses glinting, uncanny hyper-wide frozen smile, silver name badge, long slender fingers)

STRICT BUDGET & FORMAT:
- Target file size: <= 780 KB per model (total <= 3.1 MB for all 4).
- Use 1 packed 1024x1024 WebP Q80 albedo atlas + 1 packed 512x512 WebP ORM/Normal map per entity (keep face tile crisp at 512x512 inside the albedo atlas so close-up 0.55m jumpscares look razor sharp!).
- glTF Y-up, +Z forward, grounded at Y=0, metalness <= 0.22, smooth-shaded organic meshes, ZERO raw primitive look.

MANDATORY RIG ENHANCEMENTS:
- Keep exact 14 core bones (Root, Hips, Spine, Chest, Neck, Head, UpperArm_L/R, LowerArm_L/R, UpperLeg_L/R, LowerLeg_L/R) + OPTIONAL child "Jaw" bone under Head if helpful for jaw-drop during jumpscare (or sculpt stretched uncanny expression + subtle Jaw vertex group).
- Ensure vertices around Neck/Head deform cleanly even at 180-degree Y rotation (no collapsed neck candy-wrapper pinch!).

MANDATORY EMBEDDED ANIMATION CLIPS (NLA_TRACKS @ 24 fps):
Include ALL clips expected by ActorManager + new Kopdes-style horror clips:
1. "idle" (48 frames / 2.0s loop): heavy unnatural breathing or unsettling stillness.
2. "walk" (28 frames / 1.17s loop): predatory stalking stride (unfolder/outside have eerie asymmetrical shoulder drag).
3. "carry_basket" (28 frames / 1.17s loop): compatibility clip.
4. "place_basket" (24 frames / 1.0s one-shot): compatibility clip.
5. "hover_glide" (48 frames / 2.0s loop): legs hang motionless slightly off ground/sweeping coat while Spine/Head bob gently like floating Kuntilanak/wraith.
6. "neck_twitch" (24 frames / 1.0s one-shot): violent 35-deg sideways head crack + jaw tension twitch.
7. "window_peek" (48 frames / 2.0s loop): torso leans 25 degrees sideways from right/left edge, one hand pressed flat forward as if pressing against store window glass, head tilted glaring straight ahead.
8. "lunge" (16 frames / 0.67s loop): high-speed hunched chase sprint.
9. "face_lunge" (24 frames / 1.0s one-shot - CRITICAL JUMPSCARE):
   - Frames 0-3: quick crouch coil.
   - Frames 4-10: explosive lunge forward toward camera lens, Spine/Neck craned forward so Head lands centered at chest/eye level (~1.62m) facing dead ahead, BOTH arms/clawed hands flare outward then snap toward the sides of the camera lens as if grabbing the viewer's head.
   - Frames 11-24: frantic 24fps micro-spasm shudder on Head, Chest, and claws holding peak terror pose!

VALIDATION:
- Verify 0 gltf-validator errors, check file size <= 780 KB each, and render a Blender front-camera 0.58m close-up preview of frame 12 of "face_lunge" with a single cold rim light to prove zero clipping and maximum terror readability.
```

---

### Prompt 1C: Upgrade `cashier_viewmodel_hands.glb` (Copy-Paste ke GPT Astra)

```text
ROLE & OBJECTIVE:
Upgrade the first-person cashier hands viewmodel:
C:\Users\bryan\Documents\WebGames\the-new-world-mart\public\models\props\cashier_viewmodel_hands.glb

PROBLEM TO FIX:
- Currently CashierHands.ts attaches raw CylinderGeometry patches ("attachRearSleeveExtensions") because the existing forearm cuffs end too early and show open cylinder rims during walking/punch_card.
- Also we need horror-reaction clips for Kopdes-style tension (trembling hands when composure drops, defensive flinch during jumpscare, peeking posture inside the louver cabinet).

REQUIREMENTS:
- Keep exact socket node names: "RightPalmGripSocket" (right palm grip) and "LeftHandUVSocket" (left hand UV penlight).
- Extend both teal convenience-store uniform sleeves naturally backward by +0.30m past the elbow (closed smooth mesh, zero open rim holes, zero extra code cylinders needed).
- Target size: <= 420 KB (1024x1024 WebP Q80 packed textures).
- Keep all 6 existing AnimationClips: "idle_low", "pickup", "scan_bag", "polite_bow_flip", "uv_aim", "punch_card".
- ADD 3 new AnimationClips (24 fps):
  7. "fear_tremble" (36 frames / 1.5s loop): hands held slightly higher in tense defensive crouch with rapid 18 Hz micro-tremor in forearms and fingers.
  8. "hide_peek" (48 frames / 2.0s loop): both hands raised close near lower edge of frame gripping wooden cabinet louver frame while holding breath.
  9. "jumpscare_recoil" (18 frames / 0.75s one-shot): both palms burst upward into peripheral sides of view in sudden shock/defense as camera locks onto monster.
```

---

## PACK 2: Varian Visual Anomali & Horror Props (`public/models/props/*.glb`)

Pack 2 menyelesaikan dua tugas sekaligus:
1. Menghapus semua sisa geometri primitif mentah (`BoxGeometry` / `CylinderGeometry` / `SphereGeometry` / `CapsuleGeometry`) di `StoreWorld.ts` (`receiptHand`, `fridgeFingers`, `reflectionGhost`, `lightningSilhouette`, `serviceBell`, `cashTray`, `fuseBreaker`, `mopBucket`).
2. Menambah prop horor & varian visual anomali khas *Kopdes Shift Anomalies* dengan batas ketat **`55 - 125 KB` per file** (total Pack 2 **`<= 1.15 MB`**).

### Prompt 2: Batch Horror Props & Anomaly Visual Variants (Copy-Paste ke GPT Astra)

```text
ROLE & OBJECTIVE:
You are a 3D Prop Artist using Blender 4.3.2 creating stylized-realistic wet-night horror props & anomaly visual variants for "PENGUIN MART V5" (WebGL Three.js, target 60 FPS).

OUTPUT DIRECTORY:
C:\Users\bryan\Documents\WebGames\the-new-world-mart\public\models\props\

STRICT FILE SIZE & QUALITY RULES:
- Every prop MUST stay between 45 KB and 125 KB (TOTAL across all 12 props <= 1.15 MB).
- Texture budget per prop: single 512x512 WebP Q78 albedo + optional 256x256 roughness/normal map (or shared material).
- Triangle budget: 400 to 2,800 triangles per prop.
- Real-world metric scale, glTF Y-up (+Z forward), base grounded at Y=0 (or centered at grip pivot for handheld props), metalness <= 0.28, smooth shading + weighted bevels (ZERO raw un-beveled cubes or cylinders).

BUILD & EXPORT THESE 12 PROPS:

[A. Replace Remaining Raw Primitives in StoreWorld.ts]
1. prop_cursed_receipt_hand.glb (<= 85 KB):
   - Replaces primitive Sphere/Capsule hand inside receipt printer.
   - Sculpted corpse-pale slender grey-blue forearm & 5 crooked long-nailed fingers emerging downward/upward from curled thermal receipt paper strip. Include subtle wet specular veins.
2. prop_fridge_frozen_hand.glb (<= 75 KB):
   - Replaces 4 grey BoxGeometry sticks on chiller door.
   - Sculpted frostbitten pale-cyan hand & splayed fingernails gripping frosted glass edge with icy condensation rim.
3. prop_reflection_ghost.glb (<= 110 KB):
   - Replaces red CylinderGeometry reflection ghost.
   - Semi-spectral crimson raincoat silhouette with long dripping black hair strands veiling a hollow pale face and sunken eyes, posed leaning slightly forward.
4. prop_lightning_watcher.glb (<= 120 KB):
   - Replaces 8 primitive shapes for street lightning watcher.
   - 2.15m tall drenched hooded raincoat silhouette across the rainy street, crisp coat folds, wet shoulder sheen, deep hood void with subtle sunken glinting eyes when backlit by lightning.
5. prop_service_bell.glb (<= 65 KB):
   - Brushed brass & dark bakelite counter service bell with central plunger pin and rubber base ring.
6. prop_cash_tray.glb (<= 75 KB):
   - Molded dark navy retail cash tray with raised coin lip, rubber non-slip mat pattern, and subtle Penguin Mart corner stamp.
7. prop_mop_bucket.glb (<= 95 KB):
   - Yellow industrial janitorial wringer bucket on caster wheels with angled wooden/aluminum mop handle and wet cotton mop head.
8. prop_fuse_breaker.glb (<= 95 KB):
   - Industrial grey steel electrical breaker box with hinged door, caution high-voltage decal, red main cut-off lever (separate child node "BreakerLever" pivoted for toggle rotation), and status LED bezel.

[B. New Kopdes-Inspired Horror & Anomaly Variants]
9. prop_leaf_money_blood.glb (<= 110 KB):
   - Upgraded anomaly payment bundle: 3 curled wet dark banana/banyan leaves shaped loosely like folded banknotes, stained with dark crimson glowing spirit veins (visible starkly under UV light) and damp soil droplets.
10. prop_blackout_flashlight.glb (<= 120 KB):
    - Heavy-duty yellow/black rubberized convenience-store guard flashlight with knurled grip, recessed parabolic reflector lens, and side thumb switch (origin at handle grip for CashierHands attachment during 02:00 AM blackout).
11. prop_cursed_mask_face.glb (<= 100 KB):
    - Modular uncanny facial overlay masks/variants (can be parented onto Head socket at runtime for random anomaly generation): set of 2 lightweight sub-meshes named "Mask_BlankVoid" (smooth featureless wax-like pale face with faint nose ridge) and "Mask_WideSmileBlackEyes" (unnaturally stretched toothy grin + pitch-black hollowed eye sockets).
12. prop_anomaly_wet_clump.glb (<= 85 KB):
    - Horrifying wet black hair clump & dark ichor puddle decal mesh sized to sit inside "prop_shopping_basket" when a mimic shopper tries to pass cursed/spoiled goods.

DELIVERY & VALIDATION:
- Export all 12 GLBs with WebP Q78 compression.
- Validate with gltf-validator (0 errors) and print a size report proving sum <= 1,150 KB.
```

---

## PACK 3: Paket Audio / SFX / Jumpscare Sting Berlayer & Voice Lines

Untuk menjaga `dist <= 32 MB`, seluruh file `.ogg` baru pada Pack 3 **wajib** memakai:
- Format: **Ogg Vorbis (`.ogg`), Mono (1 channel) untuk semua SFX/VO spasial WebAudio `PannerNode`, 44.1 kHz, Vorbis quality `-q 3` (~64-80 kbps)**.
- Keuntungan Mono: `PannerNode` HRTF di `Soundscape.ts` bekerja 2x lebih akurat dengan file mono dan menghemat ukuran file hampir 50%!

### Prompt 3A: Spesifikasi & Prompt Audio Generator (Jumpscare Stems & Horror SFX)

```text
ROLE & OBJECTIVE:
You are a Senior Horror Sound Designer creating multi-layered, high-dynamic-contrast Ogg Vorbis audio assets for "PENGUIN MART V5" (Three.js WebAudio), modeled after "Kopdes Shift Anomalies" (quiet rural store tension -> dead-air drop -> bone-rattling layered jumpscare).

OUTPUT DIRECTORY:
C:\Users\bryan\Documents\WebGames\the-new-world-mart\public\audio\

ENCODING & SIZE BUDGET SPEC (MANDATORY):
- Format: OGG Vorbis (.ogg), 44100 Hz, MONO (for spatial PannerNode clarity & size savings), VBR -q 3 (~64-80 kbps), normalized to -1.0 dBFS peak (except risers/ambience at -12 to -6 dBFS).
- Trim silence tightly at start (< 5ms lead-in for punchy hits) and clean fade-out tails.
- TOTAL PACK 3 BUDGET (3A + 3B + 3C): <= 1.75 MB total!

GENERATE THESE 15 SFX / JUMPSCARE LAYER FILES:

[Layer Stems for True Face-Lock Jumpscare]
1. sfx_pre_scare_riser.ogg (0.8s, <= 18 KB):
   - Sharp reverse-cymbal / sucking breath + rising metallic tension sweep (200 Hz -> 2400 Hz) leading into sudden dead-air cut.
2. sfx_jumpscare_impact_sub.ogg (1.4s, <= 24 KB):
   - Massive cinematic sub-bass slam (48 Hz -> 26 Hz) + heavy chest-thump transient at t=0.00s. Zero clipping distortion, deep physical weight.
3. sfx_jumpscare_shriek_layer.ogg (1.3s, <= 26 KB):
   - Layered horror sting: dissonant bowed brass/metal screech (1.8 kHz - 4.2 kHz) blended with distorted inhuman banshee/kuntilanak shriek.
4. sfx_jumpscare_tinnitus_ring.ogg (3.0s, <= 32 KB):
   - Post-hit ear-ringing high sine tone (~3650 Hz) + muffled low heartbeat fading slowly during black-screen aftermath.
5. sfx_heartbeat_fast_loop.ogg (2.0s seamless loop, <= 24 KB):
   - Panic-rate lub-dub heartbeat (~130 BPM) with muffled lowpass body resonance for close-proximity entity hiding & chase.

[Kopdes Spatial & Scripted Event SFX]
6. sfx_footstep_tile_crisp.ogg (2.2s multi-step sequence or 4 spaced taps, <= 22 KB):
   - Clean normal rubber/sneaker footsteps on glossy convenience-store ceramic tile (replaces duplicate mapping on footstep_tile).
7. sfx_footstep_entity_heavy.ogg (2.4s sequence, <= 26 KB):
   - Heavy dragging wet boots / bare wet feet slapping cold tile with sinister low thud (dedicated to footstep_heavy & stalkers).
8. sfx_footstep_entity_wet_drag.ogg (2.0s sequence, <= 24 KB):
   - Slow eerie slither + dripping water droplets on tile for hovering/elongated entities (unfolder/outside).
9. sfx_blackout_power_down.ogg (1.8s, <= 24 KB):
   - Heavy breaker trip clunk followed by fluorescent tube flicker pop and cooling chiller compressor winding down in pitch (180 Hz -> 35 Hz -> silence).
10. sfx_breaker_clunk_power_up.ogg (1.6s, <= 22 KB):
    - Heavy mechanical steel switch throw + electrical relay buzz + chiller motor spinning back up.
11. sfx_glass_slam_window.ogg (1.1s, <= 18 KB):
    - Sudden violent palm/face slam against tempered storefront plate glass + low glass panel vibration boom (for Window Peeker scare).
12. sfx_shelf_creak_rustle.ogg (1.2s, <= 18 KB):
    - Subtle snack-bag crinkle + metal gondola shelf groan when watcher peeks from behind aisle.
13. sfx_kick_out_angry_slap.ogg (1.3s, <= 20 KB):
    - Sharp desk counter slap / harsh wooden placard thud + angry sharp hiss when kicking out an anomaly.
14. sfx_whisper_behind_ear_1.ogg (1.4s, <= 20 KB):
    - Uncanny close-mic wet breath + reversed whispering syllable right behind player's neck (no language lock).
15. sfx_whisper_behind_ear_2.ogg (1.5s, <= 20 KB):
    - Creepy soft child-like giggle / breathy rasp fading into static (for phantom child / tuyul tell).
```

---

### Prompt 3B: Paket Voice Line Ekspresif Pelanggan, Anomali & Pengumuman Lokal (`id` / `en` / `zh`)

*Catatan:* Di `Soundscape.ts` baris 479, `playLocalizedVo()` saat ini baru mendukung `zh` dan `en`, dan dialog pelanggan di `playVoiceCadence('customer')` masih memakai synthesizer `triangle` wave! Paket 3B menyiapkan file suara lokal (Bahasa Indonesia + variasi bilingual ringkas) dan efek suara kontras **Manusia Natural vs Anomali Uncanny** agar total ukuran tetap **<= 1.25 MB**.

```text
ROLE & OBJECTIVE:
Generate compact, expressive Ogg Vorbis Voiceover & Character Dialogue clips (Mono 44.1 kHz, Vorbis -q 3, 25-45 KB per clip, TOTAL <= 1.25 MB) for "PENGUIN MART V5" to capture the viral Indonesian horror-comedy & uncanny contrast of "Kopdes Shift Anomalies".

OUTPUT DIRECTORY:
C:\Users\bryan\Documents\WebGames\the-new-world-mart\public\audio\

AUDIO DIRECTION & CONTRAST RULES:
- HUMAN CUSTOMERS: Warm, slightly tired, natural conversational Indonesian (or clear colloquial tone), clean close-mic room tone, normal pacing.
- ANOMALY CUSTOMERS: Start normal for the first half-second, then apply subtle unsettling artifacts (unnatural flat cadence, slight -12% pitch dip, faint backwards reverb tail, or subtle double-voice chorus) so sharp-eared players catch the tell!
- BOSS / PAK KADES / MANAGER: Commanding, dry, slightly distorted over store intercom or eerily calm up close.

REQUIRED VOICE FILES:
[1. Core Indonesian Localized Story VO (Matching existing en/zh keys for id.ts!)]
1. vo_id_intro_narrator.ogg (~6-7s, <= 55 KB):
   - "Shift tengah malam di Penguin Mart Cabang Empat. Tiga belas kasir menghilang sebelum fajar. Percayai sinar UV, dan jangan tatap mata mereka."
2. vo_id_phone_briefing.ogg (~5-6s, <= 48 KB):
   - "Kasir empat belas? Baca lima aturan kasir tiga belas di meja. Jangan percaya perintah lewat telepon setelah jam dua pagi."
3. vo_id_phone_2am_trap.ogg (~5-6s, <= 48 KB):
   - [Static crackle + calm eerie lure] "Halo, ini Pak Vale... aturan baru ditambahkan: jika ada yang memanggil namamu, tersenyum dan jawablah."
4. vo_id_pa_3am_warning.ogg (~4-5s, <= 42 KB):
   - [Store PA speaker bandpass filter] "Perhatian. Pukul tiga pagi. Kunci pintu depan dan masuk ke lemari kisi jika lampu merah menyala."
5. vo_id_polite_excuse.ogg (~2.5s, <= 24 KB):
   - "Maaf, sistem kasir sedang perawatan. Silakan keluar dulu ya."

[2. Expressive Customer & Anomaly Reaction Barks (Short 1.5 - 3.0s barks, reusable across shifts)]
6. vo_cust_human_greet_m.ogg (<= 24 KB):
   - Pria lelah/warga: "Malam Mas... hujan deras banget di luar. Tolong hitung ini ya."
7. vo_cust_human_greet_f.ogg (<= 24 KB):
   - Ibu/pelanggan wanita: "Permisi, maaf malam-malam. Cuma beli ini sebentar ya."
8. vo_cust_human_angry_kick.ogg (<= 26 KB):
   - Manusia salah diusir (marah/kaget): "Loh, kok saya diusir?! Saya manusia beneran, Mas! Awas ya saya lapor Pak Manajer!"
9. vo_cust_anomaly_lure_1.ogg (<= 26 KB):
   - Suara manis tapi datar/dingin & sedikit gema: "Uangnya pas kok... ambil saja di bawah meja... jangan dilihat."
10. vo_cust_anomaly_lure_2.ogg (<= 28 KB):
    - Bisikan ganda dingin menyebut Lin Mo: "Lin Mo... kenapa nunduk terus? Lihat sini... saya cuma mau bayar..."
11. vo_cust_anomaly_hiss_kick.ogg (<= 28 KB):
    - Geraman/desisan marah saat anomali ditolak/diusir: [Sharp metallic hiss + low distorted snarl] "Kau tahu... aku bukan manusia..."
12. vo_cust_boss_audit_calm.ogg (<= 32 KB):
    - Suara Manajer berwibawa/dingin berlayer tipis: "Kerja bagus bertahan sampai pagi. Sekarang... pindai kartu pegawaimu."
13. vo_cust_monster_scream_tall.ogg (<= 30 KB):
    - Raungan horor berat + distorsi parau untuk entity_outside / entity_unfolder / boss_manager saat face_lunge jumpscare.
14. vo_cust_monster_scream_fem.ogg (<= 30 KB):
    - Jeritan melengking menyeramkan ala Kuntilanak (tanpa clipping digital) untuk red_guest / polite_leaf / reflection jumpscare.
```

### Panduan Penambahan ke `public/audio/manifest.json` (Referensi untuk Implementasi Slice 3)
Setelah semua `.ogg` Pack 3 dibuat, daftarkan key baru ke `public/audio/manifest.json` dan `SampleKey` di `src/audio/Soundscape.ts`:
- `pre_scare_riser`, `jumpscare_sub`, `jumpscare_shriek`, `jumpscare_tinnitus`, `heartbeat_fast`
- `footstep_tile` -> `sfx_footstep_tile_crisp.ogg`, `footstep_heavy` -> `sfx_footstep_entity_heavy.ogg`, `footstep_wet_drag` -> `sfx_footstep_entity_wet_drag.ogg`
- `power_down`, `power_up`, `glass_slam`, `shelf_creak`, `kick_slap`, `whisper_ear_1`, `whisper_ear_2`
- `vo_id_*` (5 file) dan `vo_cust_*` (9 file).

---

## BONUS PACK (Opsional untuk Slice 5): Ending Cards Atlas `E11-E25`

Agar tambahan 15 ending baru (`E11-E25`) pada Slice 5 tidak memakan 2.5 - 3.0 MB seperti gambar individual `ending_01..10.webp`, gunakan **2 WebP Sprite Atlas** alih-alih 15 file terpisah:

```text
ROLE & OBJECTIVE:
Generate 2 compact 4x2 grid Ending Art Atlases (1024x512 px each, WebP quality 76, <= 450 KB per atlas, total <= 900 KB) matching the dark rainy midnight convenience store aesthetic of Penguin Mart.

OUTPUT PATHS:
1. C:\Users\bryan\Documents\WebGames\the-new-world-mart\public\media\endings_atlas_v5_a.webp (Tiles for E11..E18)
2. C:\Users\bryan\Documents\WebGames\the-new-world-mart\public\media\endings_atlas_v5_b.webp (Tiles for E19..E25 + 1 Mystery Seal Emblem)

TILE SUBJECTS (256x256 per cell, dark teal/crimson moody horror art, zero text inside image):
- Atlas A Row 0: [E11] Dawn bus stop shift-5 survivor | [E12] Golden overtime badge on rain counter | [E13] Emergency exit door flung into storm | [E14] Blurred CCTV printouts scattered on floor
- Atlas A Row 1: [E15] Open empty cash drawer with red deficit slip | [E16] Empty counter under blinking red lights & long queue shadows | [E17] Red dress silhouette right behind clerk shoulder in reflection | [E18] Unblinking wide eyes filling CRT static screen
- Atlas B Row 0: [E19] Tall shadow pressing hands on foggy glass front door | [E20] Flashlight beam dropped on wet dark aisle floor | [E21] Pile of blood-veined leaves inside cash drawer | [E22] Old man Wattan shielding store door under warm lantern
- Atlas B Row 1: [E23] Looking out through wooden louver cabinet slats at boots outside | [E24] Old 2019 Polaroid staff photo pinned on rusted locker | [E25] Storefront padlock chains sealed permanently at sunny dawn | [SEAL] Penguin Mart #04 Red Archive Seal
```
