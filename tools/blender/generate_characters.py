"""
V3.1 Procedural + Astra Photorealistic Portrait Blender 4.3.2 Character & Entity Generator
for THE NEW WORLD MART (Chilla's Art / Kopdes True Immersion Overhaul).

Integrates GPT Astra's 2048x2048 photorealistic & uncanny Indonesian portrait atlas:
    C:/Users/bryan/Downloads/NewWorldMart_Astra_Pack/tex_faces_human_and_uncanny_atlas.png
across all 12 smooth-sculpted, rigged, 1024x1024 PBR .glb models with 5 embedded
keyframed AnimationClips into:
    C:/Users/bryan/Documents/WebGames/the-new-world-mart/public/models/

Coordinate convention:
    - Built in Blender Z-up, facing -Y forward, soles grounded at Z=0.
    - Exported with glTF Y-up (export_yup=True) -> facing +Z forward, soles at Y=0.
    - Exact 14-bone Armature hierarchy:
      Root -> Hips -> Spine -> Chest -> Neck -> Head
                   -> UpperLeg_L -> LowerLeg_L
                   -> UpperLeg_R -> LowerLeg_R
              Chest -> UpperArm_L -> LowerArm_L
                    -> UpperArm_R -> LowerArm_R
    - 5 Embedded AnimationClips per .glb:
      idle, walk, carry_basket, place_basket, lunge
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import numpy as np


OUT_DIR = r"C:\Users\bryan\Documents\WebGames\the-new-world-mart\public\models"
ASTRA_ATLAS_PATH = r"C:\Users\bryan\Downloads\NewWorldMart_Astra_Pack\tex_faces_human_and_uncanny_atlas.png"
ASTRA_FABRIC_PATH = r"C:\Users\bryan\Downloads\NewWorldMart_Astra_V3_2_Pack\tex_clothing_fabric_atlas.png"

BONE_NAMES = [
    "Root",
    "Hips",
    "Spine",
    "Chest",
    "Neck",
    "Head",
    "UpperArm_L",
    "LowerArm_L",
    "UpperArm_R",
    "LowerArm_R",
    "UpperLeg_L",
    "LowerLeg_L",
    "UpperLeg_R",
    "LowerLeg_R",
]

# 1024x1024 UV Atlas regions: (x0_norm, y0_norm, x1_norm, y1_norm)
# Bottom-left 512x512 dedicated to Astra 512x512 portrait face/head skin!
# Top-left 512x512 dedicated to primary coat/jacket/vest/suit
# Right half split into eight 256x256 detail swatches
TILE_FACE = (0.00, 0.00, 0.50, 0.50)     # 512x512
TILE_COAT = (0.00, 0.50, 0.50, 1.00)     # 512x512
TILE_SKIN = (0.50, 0.00, 0.75, 0.25)     # 256x256
TILE_HAIR = (0.75, 0.00, 1.00, 0.25)     # 256x256
TILE_SHIRT = (0.50, 0.25, 0.75, 0.50)    # 256x256
TILE_PANTS = (0.75, 0.25, 1.00, 0.50)    # 256x256
TILE_SHOES = (0.50, 0.50, 0.75, 0.75)    # 256x256
TILE_ACCENT1 = (0.75, 0.50, 1.00, 0.75)  # 256x256 (scarf / vest / apron / backpack)
TILE_ACCENT2 = (0.50, 0.75, 0.75, 1.00)  # 256x256 (badge / tie / visor)
TILE_SHADOW = (0.75, 0.75, 1.00, 1.00)   # 256x256 (drenched void / inner cloth)

_ASTRA_CACHE_NP = None
_ASTRA_FABRIC_CACHE_NP = None


def get_astra_atlas_np():
    """Load 2048x2048 Astra portrait atlas once into a bottom-up float32 RGBA NumPy array."""
    global _ASTRA_CACHE_NP
    if _ASTRA_CACHE_NP is None:
        if not os.path.exists(ASTRA_ATLAS_PATH):
            raise FileNotFoundError(f"Missing Astra portrait atlas: {ASTRA_ATLAS_PATH}")
        img = bpy.data.images.load(ASTRA_ATLAS_PATH)
        w, h = img.size[0], img.size[1]
        arr = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4)).copy()
        bpy.data.images.remove(img)
        _ASTRA_CACHE_NP = arr
    return _ASTRA_CACHE_NP


def get_astra_fabric_np():
    """Load 2048x2048 Astra V3.2 macro clothing fabric atlas once into a bottom-up float32 RGBA array."""
    global _ASTRA_FABRIC_CACHE_NP
    if _ASTRA_FABRIC_CACHE_NP is None:
        if not os.path.exists(ASTRA_FABRIC_PATH):
            raise FileNotFoundError(f"Missing Astra fabric atlas: {ASTRA_FABRIC_PATH}")
        img = bpy.data.images.load(ASTRA_FABRIC_PATH)
        w, h = img.size[0], img.size[1]
        arr = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4)).copy()
        bpy.data.images.remove(img)
        _ASTRA_FABRIC_CACHE_NP = arr
    return _ASTRA_FABRIC_CACHE_NP


def sample_astra_fabric_quad(quad_col, quad_row_top, out_h, out_w, sub_box=(0.03, 0.03, 0.97, 0.97)):
    """
    Extract and anti-alias-resample a crop from one of the 4 1024x1024 quadrants of
    tex_clothing_fabric_atlas.png (accounting for Blender's bottom-up Y axis!).
    Returns (rgb_crop [out_h, out_w, 3], v_quad_grid [out_h, out_w]).
    """
    fab = get_astra_fabric_np()
    qs = 1024
    q_row_bot = 1 - quad_row_top  # row_top=0 -> [1024:2048], row_top=1 -> [0:1024]
    qx0, qx1 = quad_col * qs, (quad_col + 1) * qs
    qy0, qy1 = q_row_bot * qs, (q_row_bot + 1) * qs
    quad = fab[qy0:qy1, qx0:qx1, :3]

    u0, v0, u1, v1 = sub_box
    px0 = max(0, min(qs - 2, int(round(u0 * qs))))
    px1 = max(px0 + 2, min(qs, int(round(u1 * qs))))
    py0 = max(0, min(qs - 2, int(round(v0 * qs))))
    py1 = max(py0 + 2, min(qs, int(round(v1 * qs))))
    sub = quad[py0:py1, px0:px1, :]
    sh, sw = sub.shape[0], sub.shape[1]

    # Pre-filter slightly when downsampling > 1.5x to prevent moire while keeping crisp threads/droplets
    if sh > int(out_h * 1.45):
        sub = np.stack([box_blur_2d(sub[..., c], radius=1) for c in range(3)], axis=-1)

    ys = np.linspace(0.0, sh - 1.001, out_h, dtype=np.float32)
    xs = np.linspace(0.0, sw - 1.001, out_w, dtype=np.float32)
    yi = ys.astype(np.int32)
    xi = xs.astype(np.int32)
    yf = (ys - yi)[:, None, None]
    xf = (xs - xi)[None, :, None]

    p00 = sub[yi[:, None], xi[None, :]]
    p10 = sub[yi[:, None], xi[None, :] + 1]
    p01 = sub[yi[:, None] + 1, xi[None, :]]
    p11 = sub[yi[:, None] + 1, xi[None, :] + 1]
    out_rgb = (p00 * (1.0 - xf) + p10 * xf) * (1.0 - yf) + (p01 * (1.0 - xf) + p11 * xf) * yf
    v_quad = np.linspace(v0, v1, out_h, dtype=np.float32)[:, None] * np.ones((1, out_w), dtype=np.float32)
    return out_rgb, v_quad


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def tile_uv_bounds(tile, pad_px=6.0):
    u0, v0, u1, v1 = tile
    p = pad_px / 1024.0
    return u0 + p, v0 + p, u1 - p, v1 - p


def head_unit_to_face_local_uv(lx, ly, lz):
    """
    Calibrated orthographic-front + smooth peripheral-wrap UV projection from unit skull
    (lx, ly, lz) onto [0, 1]^2 of the 512x512 Astra portrait tile!

    Orientation (NEVER mirrored, NEVER upside down!):
    - Camera looking at character front (-Y) has +X on screen RIGHT (u -> 1) and -X on screen LEFT (u -> 0).
    - +Z is UP (v -> 1), -Z is CHIN/NECK (v -> 0).
    - Across the front face (|az| <= 1.12 rad), u is linear in lx (0.50 + lx * 0.345), reversing
      the exact telephoto portrait projection with ZERO horizontal stretch and ZERO fish-eye!
    - Past the temples/ears (|az| > 1.12 rad), u wraps monotonically outward into the skin-toned
      peripheral margin [0.03..0.14] / [0.86..0.97] so no second face appears on the back of the head!
    - Vertically, chin (-0.90) -> v=0.10, mouth (-0.56) -> v=0.26, nose tip (-0.27) -> v=0.396,
      eyes (+0.09) -> v=0.565, brows (+0.30) -> v=0.664, hairline (+0.70) -> v=0.852!
    """
    az = math.atan2(lx, -ly)  # [-pi, pi], 0 at front (-Y), + at +X (screen right)
    abs_az = abs(az)
    sign_x = 1.0 if az >= 0.0 else -1.0

    if abs_az <= 1.02:
        # Calibrated orthographic front projection: anatomical eyes (lx=±0.36) -> u=0.50±0.157!
        u_off = lx * 0.435
    else:
        # Smooth C1 continuation from cheekbone/temple edge into matching skin-toned margin
        edge_lx = math.sqrt(max(0.0, 1.0 - lz * lz)) * math.sin(1.02)
        base_off = min(0.39, edge_lx * 0.435)
        t_back = (abs_az - 1.02) / (math.pi - 1.02)
        u_off = sign_x * (base_off + (0.468 - base_off) * (t_back ** 0.85))

    u = 0.50 + u_off
    # Calibrated vertical eye-line: chin(-0.88)->0.13, mouth(-0.58)->0.28, nose(-0.32)->0.41, eyes(-0.01)->0.565, brows(+0.20)->0.67, hairline(+0.60)->0.87!
    v = 0.13 + (lz + 0.88) * 0.50
    return max(0.02, min(0.98, u)), max(0.02, min(0.98, v))


def box_blur_2d(arr, radius=3):
    """Fast separable 2D box blur using cumulative sums for high-pass Sobel relief."""
    k = 2 * radius + 1
    pad_y = np.pad(arr, ((radius, radius), (0, 0)), mode="edge")
    cs_y = np.cumsum(np.pad(pad_y, ((1, 0), (0, 0)), mode="constant"), axis=0)
    blur_y = (cs_y[k:, :] - cs_y[:-k, :]) / float(k)

    pad_x = np.pad(blur_y, ((0, 0), (radius, radius)), mode="edge")
    cs_x = np.cumsum(np.pad(pad_x, ((0, 0), (1, 0)), mode="constant"), axis=1)
    return (cs_x[:, k:] - cs_x[:, :-k]) / float(k)


def sobel_normal_from_height(height, strength=2.0):
    """Compute tangent-space normal map (H, W, 3) in [0, 1] from 2D heightfield."""
    h = np.pad(height.astype(np.float32), 1, mode="edge")
    gx = (
        (h[:-2, 2:] + 2.0 * h[1:-1, 2:] + h[2:, 2:])
        - (h[:-2, :-2] + 2.0 * h[1:-1, :-2] + h[2:, :-2])
    )
    gy = (
        (h[2:, :-2] + 2.0 * h[2:, 1:-1] + h[2:, 2:])
        - (h[:-2, :-2] + 2.0 * h[:-2, 1:-1] + h[:-2, 2:])
    )
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(nx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nx /= norm
    ny /= norm
    nz /= norm
    out = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, nz * 0.5 + 0.5], axis=-1)
    return np.clip(out, 0.0, 1.0)


def make_noise(h, w, seed, octaves=3, min_step=3):
    """Band-limited multi-octave coherent noise for gritty Chilla's Art / PSX grain."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 1.0
    total = 0.0
    for o in range(octaves):
        step = max(min_step, min_step * (2 ** (octaves - 1 - o)))
        gh = max(3, h // step + 2)
        gw = max(3, w // step + 2)
        grid = rng.random((gh, gw), dtype=np.float32)
        ys = np.linspace(0, gh - 1.001, h, dtype=np.float32)
        xs = np.linspace(0, gw - 1.001, w, dtype=np.float32)
        yi = ys.astype(np.int32)
        xi = xs.astype(np.int32)
        yf = (ys - yi)[:, None]
        xf = (xs - xi)[None, :]
        yf = yf * yf * (3.0 - 2.0 * yf)
        xf = xf * xf * (3.0 - 2.0 * xf)
        v00 = grid[yi[:, None], xi[None, :]]
        v10 = grid[yi[:, None], xi[None, :] + 1]
        v01 = grid[yi[:, None] + 1, xi[None, :]]
        v11 = grid[yi[:, None] + 1, xi[None, :] + 1]
        interp = (v00 * (1.0 - xf) + v10 * xf) * (1.0 - yf) + (v01 * (1.0 - xf) + v11 * xf) * yf
        acc += interp * amp
        total += amp
        amp *= 0.5
    return acc / total


def extract_astra_face_and_skin(spec, seed_base):
    """
    Extract the assigned 512x512 Astra portrait tile (col, row_top), sample true skin RGB
    from clean lit cheek/forehead regions, feather out dark studio background & bottom shirt
    collar corners into matching grained skin/hair tone, and derive high-pass Sobel height & roughness!
    """
    atlas = get_astra_atlas_np()
    col, row_top = spec["astra_tile"]
    fs = 512
    row_bot = 3 - row_top  # Blender image pixels are bottom-up!
    x0, x1 = col * fs, (col + 1) * fs
    y0, y1 = row_bot * fs, (row_bot + 1) * fs

    raw_rgb = atlas[y0:y1, x0:x1, :3].copy()

    # Sample true lit skin tone from left cheek, right cheek, and central forehead (bottom-up coords!)
    p_cheek_l = raw_rgb[int(fs * 0.32) : int(fs * 0.44), int(fs * 0.27) : int(fs * 0.38)]
    p_cheek_r = raw_rgb[int(fs * 0.32) : int(fs * 0.44), int(fs * 0.62) : int(fs * 0.73)]
    p_fore = raw_rgb[int(fs * 0.70) : int(fs * 0.77), int(fs * 0.42) : int(fs * 0.58)]
    samples = np.concatenate([p_cheek_l.reshape(-1, 3), p_cheek_r.reshape(-1, 3), p_fore.reshape(-1, 3)], axis=0)
    lum_s = 0.299 * samples[:, 0] + 0.587 * samples[:, 1] + 0.114 * samples[:, 2]
    lit = samples[lum_s > 0.20]
    if len(lit) < 16:
        lit = samples
    # 58th percentile captures clean warm mid-tone skin even on half-shadowed faces (e.g. watcher!)
    sampled_skin = np.percentile(lit, 58.0, axis=0).astype(np.float32)

    # Optional subtle horror pallor tint only if requested, default 1.0 true photo skin match!
    skin_tint = np.array(spec.get("skin_tint", (1.0, 1.0, 1.0)), dtype=np.float32)
    skin_rgb = np.clip(sampled_skin * skin_tint, 0.05, 0.96)
    raw_tinted = np.clip(raw_rgb * skin_tint[None, None, :], 0.0, 1.0)

    yy, xx = np.mgrid[0:fs, 0:fs].astype(np.float32)
    u = (xx + 0.5) / float(fs)
    v = (yy + 0.5) / float(fs)

    n_macro = make_noise(fs, fs, seed_base + 515, octaves=3, min_step=8)
    n_pore = make_noise(fs, fs, seed_base + 919, octaves=2, min_step=3)

    # Build seamless grained skin/hair peripheral fill canvas for back-of-head wrap & corners
    shade_v = 0.88 + 0.14 * np.clip(v / 0.65, 0.0, 1.0)
    grain = 0.97 + 0.05 * n_macro + (n_pore - 0.5) * 0.03
    skin_canvas = np.clip(skin_rgb[None, None, :] * (shade_v * grain)[:, :, None], 0.0, 1.0)

    hair_rgb = np.array(spec["hair_rgb"], dtype=np.float32)
    hair_canvas = np.clip(hair_rgb[None, None, :] * (0.85 + 0.25 * n_macro)[:, :, None], 0.0, 1.0)
    top_hair_blend = np.clip((v - 0.78) / 0.12, 0.0, 1.0)
    top_hair_blend = top_hair_blend * top_hair_blend * (3.0 - 2.0 * top_hair_blend)
    bg_canvas = skin_canvas * (1.0 - top_hair_blend[:, :, None]) + hair_canvas * top_hair_blend[:, :, None]

    # Oval foreground mask keeping 100% of face, eyes, brows, nose, mouth, chin
    rx_f = spec.get("face_oval_rx", 0.355)
    ry_f = spec.get("face_oval_ry", 0.425)
    vc_f = spec.get("face_oval_vc", 0.505)
    d_oval = np.sqrt(((u - 0.50) / rx_f) ** 2 + ((v - vc_f) / ry_f) ** 2)
    fg = np.clip((1.08 - d_oval) / 0.20, 0.0, 1.0)
    fg = fg * fg * (3.0 - 2.0 * fg)

    # Surgically erase bottom-left & bottom-right shirt-collar corners (v < 0.155, |u - 0.5| > 0.165)
    c_v = np.clip((0.160 - v) / 0.065, 0.0, 1.0)
    c_u = np.clip((np.abs(u - 0.50) - 0.160) / 0.075, 0.0, 1.0)
    fg *= 1.0 - (c_v * c_u)

    # Erase dark studio backdrop pixels outside the inner face core (d_oval > 0.74 and v < 0.74)
    lum = 0.299 * raw_rgb[..., 0] + 0.587 * raw_rgb[..., 1] + 0.114 * raw_rgb[..., 2]
    outer_ring = np.clip((d_oval - 0.72) / 0.16, 0.0, 1.0) * np.clip((0.76 - v) / 0.10, 0.0, 1.0)
    dark_bg = np.clip((0.155 - lum) / 0.065, 0.0, 1.0)
    fg *= 1.0 - outer_ring * dark_bg

    # Guarantee outermost 3% UV border is pure matching skin/hair canvas so back-skull wrap has 0 seams
    border_fade = (
        np.clip((u - 0.02) / 0.05, 0.0, 1.0)
        * np.clip((0.98 - u) / 0.05, 0.0, 1.0)
        * np.clip((v - 0.02) / 0.05, 0.0, 1.0)
    )
    fg *= border_fade

    face_rgb_out = raw_tinted * fg[:, :, None] + bg_canvas * (1.0 - fg[:, :, None])

    # Band-pass Sobel heightfield (filters out 1px photo grain so skin is silky smooth & PNG compresses <1.45MB!)
    lum_out = 0.299 * face_rgb_out[..., 0] + 0.587 * face_rgb_out[..., 1] + 0.114 * face_rgb_out[..., 2]
    lum_denoise = box_blur_2d(lum_out, radius=1)
    lum_smooth = box_blur_2d(lum_denoise, radius=5)
    high_pass = lum_denoise - lum_smooth
    h_face = np.clip(0.5 + high_pass * 0.68, 0.12, 0.88)

    # Clean natural skin roughness (avoids milky area-light glare over dark irises while keeping damp sheen)
    base_r = spec.get("face_rough", 0.58 if not spec.get("damp_face", False) else 0.46)
    r_face = np.clip(base_r + (n_macro - 0.5) * 0.05 - np.clip(high_pass * 0.35, -0.06, 0.10), 0.32, 0.88)

    # Neck/ear/hand skin tone matched smoothly to the lower-cheek/jaw ambient luminance of the portrait!
    body_skin_rgb = tuple(float(x) for x in np.clip(skin_rgb * 0.93, 0.05, 0.95))
    return face_rgb_out, h_face, r_face, body_skin_rgb


def generate_atlas_textures(name, spec):
    """
    Generate packed 1024x1024 Chilla's Art / Kopdes PBR Albedo, Sobel Normal, and Roughness PNGs:
    - [0..512, 0..512]: Full-fidelity 512x512 Astra portrait face (unquantized so 0 skin banding!)
    - Remaining regions: Gritty 1024x1024 procedural cloth, raincoats, wet stains, hair, badges!
    """
    size = 1024
    albedo = np.ones((size, size, 4), dtype=np.float32)
    height = np.full((size, size), 0.5, dtype=np.float32)
    rough = np.full((size, size), 0.76, dtype=np.float32)

    seed_base = sum(ord(c) * (i + 7) for i, c in enumerate(name))

    # 1. Extract Astra 512x512 portrait & exact matching skin_rgb!
    face_rgb_tile, h_face, r_face, matched_skin_rgb = extract_astra_face_and_skin(spec, seed_base)

    def fill_region(tile, rgb, r_val=0.76, pattern="cloth", strength=0.08, extra=None):
        x0 = int(round(tile[0] * size))
        y0 = int(round(tile[1] * size))
        x1 = int(round(tile[2] * size))
        y1 = int(round(tile[3] * size))
        tw = x1 - x0
        th = y1 - y0
        yy, xx = np.mgrid[0:th, 0:tw].astype(np.float32)
        u = xx / float(tw)
        v = yy / float(th)

        n_macro = make_noise(th, tw, seed_base + x0 * 13 + y0 * 37, octaves=3, min_step=8)
        n_grain = make_noise(th, tw, seed_base + x0 * 29 + y0 * 71, octaves=2, min_step=4)

        base = np.zeros((th, tw, 3), dtype=np.float32)
        base[..., 0] = rgb[0]
        base[..., 1] = rgb[1]
        base[..., 2] = rgb[2]
        h_tile = 0.5 + (n_macro - 0.5) * 0.10
        r_tile = np.full((th, tw), r_val, dtype=np.float32)

        if pattern == "photo_raincoat":
            # Astra Quadrant (0, top=0): Wet Vinyl/Cotton Raincoat with real water droplets, streaks & storm splatters!
            sub_box = extra.get("sub_box", (0.04, 0.04, 0.96, 0.96)) if extra else (0.04, 0.04, 0.96, 0.96)
            crop, _vq = sample_astra_fabric_quad(0, 0, th, tw, sub_box=sub_box)
            lum = 0.299 * crop[..., 0] + 0.587 * crop[..., 1] + 0.114 * crop[..., 2]
            med = float(max(0.10, np.median(lum)))
            rel = 1.0 + (lum / med - 1.0) * 1.08
            target = np.array(rgb, dtype=np.float32)
            # Preserve achromatic glistening white water-droplet highlights even on dark/crimson/yellow coats!
            droplet_glint = np.clip((lum - 0.53) / 0.14, 0.0, 1.0)
            splatter_dark = np.clip((0.37 - lum) / 0.14, 0.0, 1.0)
            base = target[None, None, :] * rel[:, :, None] + droplet_glint[:, :, None] * 0.22
            base *= (0.93 + 0.09 * v)[:, :, None]

            lum_s1 = box_blur_2d(lum, radius=1)
            lum_s6 = box_blur_2d(lum_s1, radius=6)
            h_tile = np.clip(0.5 + (lum - lum_s1) * 0.95 + (lum_s1 - lum_s6) * 1.35, 0.08, 0.92)
            r_tile = np.clip(r_val - 0.20 * droplet_glint + 0.14 * splatter_dark, 0.10, 0.68)

            if extra and extra.get("hem_stain_rgb"):
                srgb = np.array(extra["hem_stain_rgb"], dtype=np.float32)
                hem_h = extra.get("hem_height", 0.30)
                irregular_top = hem_h + (n_macro - 0.5) * 0.11 + (n_grain - 0.5) * 0.04
                stain_mask = np.clip((irregular_top - v) / max(0.06, hem_h * 0.65), 0.0, 1.0)
                stain_mask = stain_mask * stain_mask * (0.80 + 0.20 * n_grain)
                # Multiplicative + tint blend so photographic water droplets & folds remain visible inside the mossy stain!
                stained = srgb[None, None, :] * rel[:, :, None] + droplet_glint[:, :, None] * 0.14
                base = base * (1.0 - 0.86 * stain_mask[:, :, None]) + stained * (0.86 * stain_mask[:, :, None])
                r_tile = np.clip(r_tile * (1.0 - 0.40 * stain_mask) + 0.16 * (0.40 * stain_mask), 0.10, 0.72)

        elif pattern == "photo_ripstop_reflective":
            # Astra Quadrant (1, top=0): Ripstop Courier Jacket with stitched seam & horizontal silver reflective stripe!
            sub_box = extra.get("sub_box", (0.04, 0.18, 0.92, 0.90)) if extra else (0.04, 0.18, 0.92, 0.90)
            crop, vq = sample_astra_fabric_quad(1, 0, th, tw, sub_box=sub_box)
            lum = 0.299 * crop[..., 0] + 0.587 * crop[..., 1] + 0.114 * crop[..., 2]
            # Isolate the real weathered silver reflective stripe (y_bot 599..663 -> v_quad 0.582..0.650)
            in_band = np.exp(-(((vq - 0.616) / 0.036) ** 4))
            tape_mask = np.clip(in_band * np.clip((lum - 0.27) / 0.11, 0.0, 1.0) * 1.25, 0.0, 1.0)
            cloth_med = float(max(0.08, np.median(lum[vq < 0.52])))
            rel = np.clip(1.0 + (lum / cloth_med - 1.0) * 1.05, 0.35, 1.85)
            target = np.array(rgb, dtype=np.float32)
            cloth_col = target[None, None, :] * rel[:, :, None]
            # Preserve real weathered scuffs & stitched borders on the silver-grey reflective tape!
            tape_rel = np.clip(lum / 0.46, 0.55, 1.30)
            tape_col = np.array([0.82, 0.85, 0.84], dtype=np.float32)[None, None, :] * tape_rel[:, :, None]
            base = cloth_col * (1.0 - tape_mask[:, :, None]) + tape_col * tape_mask[:, :, None]

            lum_s1 = box_blur_2d(lum, radius=1)
            lum_s5 = box_blur_2d(lum_s1, radius=5)
            h_tile = np.clip(0.5 + (lum - lum_s1) * 0.90 + (lum_s1 - lum_s5) * 1.25 + tape_mask * 0.08, 0.08, 0.92)
            r_tile = np.clip(r_val * (1.0 - tape_mask) + 0.18 * tape_mask - (lum - cloth_med) * 0.12, 0.16, 0.88)

        elif pattern == "photo_ripstop":
            # Astra Quadrant (1, top=0, clean lower half below tape): Stitched Ripstop Work Uniform / Vest / Apron!
            sub_box = extra.get("sub_box", (0.04, 0.04, 0.94, 0.54)) if extra else (0.04, 0.04, 0.94, 0.54)
            crop, _vq = sample_astra_fabric_quad(1, 0, th, tw, sub_box=sub_box)
            lum = 0.299 * crop[..., 0] + 0.587 * crop[..., 1] + 0.114 * crop[..., 2]
            med = float(max(0.08, np.median(lum)))
            rel = np.clip(1.0 + (lum / med - 1.0) * 0.98, 0.42, 1.65)
            target = np.array(rgb, dtype=np.float32)
            base = target[None, None, :] * rel[:, :, None] * (0.92 + 0.10 * v)[:, :, None]
            lum_s1 = box_blur_2d(lum, radius=1)
            lum_s5 = box_blur_2d(lum_s1, radius=5)
            h_tile = np.clip(0.5 + (lum - lum_s1) * 0.95 + (lum_s1 - lum_s5) * 1.20, 0.10, 0.90)
            r_tile = np.clip(r_val - (rel - 1.0) * 0.10, 0.28, 0.90)

        elif pattern == "photo_suit":
            # Astra Quadrant (0, bottom=1): Tailored Dark Pinstripe Wool Suit with fine twill & drape folds!
            sub_box = extra.get("sub_box", (0.04, 0.04, 0.96, 0.96)) if extra else (0.04, 0.04, 0.96, 0.96)
            crop, _vq = sample_astra_fabric_quad(0, 1, th, tw, sub_box=sub_box)
            lum = 0.299 * crop[..., 0] + 0.587 * crop[..., 1] + 0.114 * crop[..., 2]
            med = float(max(0.06, np.median(lum)))
            lum_blur = box_blur_2d(lum, radius=4)
            pinstripe = np.clip((lum - lum_blur) * 4.8, 0.0, 1.0)
            pinstripe_amt = extra.get("pinstripe_boost", 0.075) if extra else 0.075
            rel = np.clip(1.0 + (lum / med - 1.0) * 0.88, 0.42, 1.75)
            target = np.array(rgb, dtype=np.float32)
            base = target[None, None, :] * rel[:, :, None] + pinstripe[:, :, None] * pinstripe_amt
            if extra and extra.get("tattered_hem"):
                fray = np.clip((0.24 + (n_macro - 0.5) * 0.12 - v) / 0.16, 0.0, 1.0)
                base *= (1.0 - 0.35 * fray)[:, :, None]
            lum_s1 = box_blur_2d(lum, radius=1)
            lum_s6 = box_blur_2d(lum_s1, radius=6)
            h_tile = np.clip(0.5 + (lum - lum_s1) * 0.85 + (lum_s1 - lum_s6) * 1.30, 0.10, 0.90)
            r_tile = np.clip(r_val - 0.08 * pinstripe - (rel - 1.0) * 0.08, 0.26, 0.88)

        elif pattern == "photo_knit":
            # Astra Quadrant (1, bottom=1): Heavy Ribbed Knit Sweater / Hoodie Fleece with real yarn loops & fuzz!
            sub_box = extra.get("sub_box", (0.04, 0.04, 0.96, 0.96)) if extra else (0.04, 0.04, 0.96, 0.96)
            crop, _vq = sample_astra_fabric_quad(1, 1, th, tw, sub_box=sub_box)
            lum = 0.299 * crop[..., 0] + 0.587 * crop[..., 1] + 0.114 * crop[..., 2]
            med = float(max(0.08, np.median(lum)))
            rel = np.clip(1.0 + (lum / med - 1.0) * 1.05, 0.40, 1.75)
            target = np.array(rgb, dtype=np.float32)
            if extra and extra.get("alt_rgb"):
                # Striped knit scarf (e.g. customer_wattan rust-terracotta + warm ochre yarn bands!)
                alt = np.array(extra["alt_rgb"], dtype=np.float32)
                stripe = 0.5 + 0.5 * np.tanh(np.sin(v * math.pi * 6.0) * 4.5)
                yarn_tint = target[None, None, :] * (0.68 + 0.32 * stripe[:, :, None]) + alt[None, None, :] * ((1.0 - stripe[:, :, None]) * 0.32)
                base = yarn_tint * rel[:, :, None]
            else:
                base = target[None, None, :] * rel[:, :, None] * (0.92 + 0.10 * v)[:, :, None]
            lum_s1 = box_blur_2d(lum, radius=1)
            lum_s4 = box_blur_2d(lum_s1, radius=4)
            h_tile = np.clip(0.5 + (lum - lum_s1) * 1.10 + (lum_s1 - lum_s4) * 1.25, 0.08, 0.92)
            r_tile = np.clip(r_val + (1.0 - rel) * 0.10, 0.55, 0.95)

        elif pattern == "cloth":
            folds = np.sin(u * math.pi * 6.0 + n_macro * 1.8) * 0.5 + 0.5
            weave = (n_grain - 0.5) * 0.055
            grad = 0.88 + 0.15 * v
            damp_bottom = 0.86 + 0.14 * np.clip(v / 0.35, 0.0, 1.0)
            shade = ((1.0 - strength) + strength * folds + weave) * grad * damp_bottom
            base *= shade[:, :, None]
            h_tile = 0.5 + (folds - 0.5) * 0.18 + (n_grain - 0.5) * 0.08
            r_tile = np.clip(r_val + (n_macro - 0.5) * 0.08, 0.25, 0.95)
        elif pattern == "raincoat":
            folds = np.sin(u * math.pi * 7.0 + n_macro * 1.9) * 0.5 + 0.5
            crinkle = np.sin((u * 9.0 + v * 5.0 + n_macro * 2.5) * math.pi) * 0.5 + 0.5
            seam = np.exp(-(((u - 0.5) / 0.012) ** 2))
            grad = 0.90 + 0.12 * v
            rain_streak = make_noise(th, tw, seed_base + 911, octaves=2, min_step=6)
            base *= ((0.92 + 0.11 * folds + 0.04 * crinkle) * (1.0 - 0.16 * seam) * grad)[:, :, None]
            h_tile = 0.5 + (folds - 0.5) * 0.22 + (crinkle - 0.5) * 0.07 - seam * 0.28
            r_tile = np.clip(r_val - 0.10 * rain_streak + 0.05 * folds, 0.18, 0.68)

            if extra and extra.get("hem_stain_rgb"):
                srgb = np.array(extra["hem_stain_rgb"], dtype=np.float32)
                hem_h = extra.get("hem_height", 0.26)
                irregular_top = hem_h + (n_macro - 0.5) * 0.11 + (n_grain - 0.5) * 0.04
                stain_mask = np.clip((irregular_top - v) / max(0.06, hem_h * 0.65), 0.0, 1.0)
                stain_mask = stain_mask * stain_mask * (0.78 + 0.22 * n_grain)
                base = base * (1.0 - 0.85 * stain_mask[:, :, None]) + srgb[None, None, :] * (0.85 * stain_mask[:, :, None])
                r_tile = np.clip(r_tile * (1.0 - 0.45 * stain_mask) + 0.18 * (0.45 * stain_mask), 0.16, 0.75)
                h_tile -= 0.06 * stain_mask
        elif pattern == "tattered_coat":
            folds = np.sin(u * math.pi * 9.0 + n_macro * 2.6) * 0.5 + 0.5
            grime = make_noise(th, tw, seed_base + 404, octaves=3, min_step=5)
            hem_fray = np.clip((0.24 + (grime - 0.5) * 0.14 - v) / 0.16, 0.0, 1.0)
            base *= (0.78 + 0.26 * folds - 0.18 * hem_fray + (n_grain - 0.5) * 0.07)[:, :, None]
            h_tile = 0.5 + (folds - 0.5) * 0.28 + (grime - 0.5) * 0.12
            r_tile = np.clip(r_val - 0.18 * hem_fray + (grime - 0.5) * 0.12, 0.24, 0.94)
        elif pattern == "suit":
            pinstripe = np.sin(u * math.pi * 42.0) * 0.5 + 0.5
            folds = np.sin(u * math.pi * 5.0 + n_macro * 1.1) * 0.5 + 0.5
            lapel = np.exp(-(((np.abs(u - 0.5) - 0.11) / 0.012) ** 2)) * (v > 0.45).astype(np.float32)
            base *= (0.93 + 0.08 * folds + 0.025 * pinstripe - 0.12 * lapel)[:, :, None]
            h_tile = 0.5 + (folds - 0.5) * 0.14 + lapel * 0.16 + (pinstripe - 0.5) * 0.03
            r_tile = np.clip(r_val + (n_macro - 0.5) * 0.05, 0.36, 0.80)
        elif pattern == "knit":
            rib = np.sin(u * math.pi * 26.0) * 0.5 + 0.5
            purl = np.sin(v * math.pi * 30.0 + np.sin(u * math.pi * 26.0) * 0.6) * 0.5 + 0.5
            stripe = 0.5 + 0.5 * np.tanh(np.sin(v * math.pi * 6.0) * 5.0)
            alt = extra.get("alt_rgb", (rgb[0] * 0.72, rgb[1] * 0.68, rgb[2] * 0.62)) if extra else (rgb[0] * 0.75, rgb[1] * 0.7, rgb[2] * 0.65)
            for c_i in range(3):
                base[..., c_i] = base[..., c_i] * (0.68 + 0.32 * stripe) + alt[c_i] * (1.0 - stripe) * 0.32
            base *= (0.89 + 0.15 * rib * purl)[:, :, None]
            h_tile = 0.5 + (rib - 0.5) * 0.28 + (purl - 0.5) * 0.14
            r_tile = np.clip(r_val + (rib - 0.5) * 0.06, 0.65, 0.95)
        elif pattern == "hair":
            strands_a = np.sin(u * math.pi * 44.0 + n_macro * 3.2) * 0.5 + 0.5
            strands_b = np.sin(u * math.pi * 86.0 + n_grain * 2.4) * 0.5 + 0.5
            strands = 0.65 * strands_a + 0.35 * strands_b
            halo = np.exp(-(((v - 0.60) / 0.16) ** 2)) * 0.10
            root_dark = 0.84 + 0.16 * np.sin(v * math.pi)
            base = base * ((0.78 + 0.30 * strands) * root_dark)[:, :, None] + halo[:, :, None] * np.array([0.10, 0.10, 0.11], dtype=np.float32)
            h_tile = 0.5 + (strands - 0.5) * 0.32
            r_tile = np.clip(r_val + (1.0 - strands) * 0.14 - halo * 0.30, 0.20, 0.85)
        elif pattern == "hivis":
            band = ((np.abs(v - 0.28) < 0.065) | (np.abs(v - 0.64) < 0.065) | (np.abs(u - 0.26) < 0.048) | (np.abs(u - 0.74) < 0.048)).astype(np.float32)
            refl = np.array([0.86, 0.90, 0.82], dtype=np.float32)
            base = base * (1.0 - band[:, :, None]) + refl[None, None, :] * band[:, :, None]
            base *= (0.93 + 0.09 * n_macro)[:, :, None]
            h_tile = 0.5 + band * 0.18 + (n_grain - 0.5) * 0.06
            r_tile = np.clip(r_val * (1.0 - band) + 0.22 * band, 0.20, 0.88)
        elif pattern == "badge":
            border = ((u < 0.06) | (u > 0.94) | (v < 0.08) | (v > 0.92)).astype(np.float32)
            base = base * (1.0 - 0.28 * border[:, :, None])
            if extra and extra.get("silver_plate"):
                brushed = np.sin(v * math.pi * 36.0 + n_grain * 0.8) * 0.04
                engrave = ((v > 0.38) & (v < 0.56) & (u > 0.16) & (u < 0.84)).astype(np.float32)
                base = np.clip(base + brushed[:, :, None] - 0.42 * engrave[:, :, None], 0.0, 1.0)
                r_tile = np.full((th, tw), 0.24, dtype=np.float32) + engrave * 0.25
            elif extra and extra.get("stripe_rgb"):
                srgb = np.array(extra["stripe_rgb"], dtype=np.float32)
                top_bar = (v > 0.66).astype(np.float32)
                base = base * (1.0 - top_bar[:, :, None]) + srgb[None, None, :] * top_bar[:, :, None]
                photo_box = ((u > 0.12) & (u < 0.36) & (v > 0.20) & (v < 0.58)).astype(np.float32)
                text_l1 = ((v > 0.44) & (v < 0.52) & (u > 0.42) & (u < 0.86)).astype(np.float32)
                text_l2 = ((v > 0.26) & (v < 0.33) & (u > 0.42) & (u < 0.78)).astype(np.float32)
                base *= (1.0 - 0.35 * photo_box - 0.60 * text_l1 - 0.45 * text_l2)[:, :, None]
            h_tile = 0.5 + (1.0 - border) * 0.14
        elif pattern == "skin":
            subsurf = np.array([0.020, -0.004, -0.006], dtype=np.float32) * (n_macro - 0.5)[:, :, None]
            base = base * (0.96 + 0.06 * n_macro + (n_grain - 0.5) * 0.025)[:, :, None] + subsurf
            h_tile = 0.5 + (n_grain - 0.5) * 0.045
            r_tile = np.clip(r_val + (n_macro - 0.5) * 0.06, 0.30, 0.82)
        elif pattern == "leather":
            sole_band = (v < 0.18).astype(np.float32)
            scuff = np.clip(n_macro * 1.3 - 0.65, 0.0, 1.0) * 0.14
            base = base * (0.90 + 0.14 * n_macro + scuff)[:, :, None] * (1.0 - 0.32 * sole_band[:, :, None])
            h_tile = 0.5 + (n_grain - 0.5) * 0.14 - sole_band * 0.16
            r_tile = np.clip(r_val + scuff * 1.2 + sole_band * 0.22, 0.22, 0.88)

        albedo[y0:y1, x0:x1, :3] = np.clip(base, 0.0, 1.0)
        albedo[y0:y1, x0:x1, 3] = 1.0
        height[y0:y1, x0:x1] = h_tile
        rough[y0:y1, x0:x1] = r_tile

    # Populate V3.2 photographic fabric & Astra-sampled skin swatches!
    fill_region(
        TILE_COAT,
        spec["coat_rgb"],
        r_val=spec.get("coat_rough", 0.72),
        pattern=spec.get("coat_pattern", "photo_knit"),
        extra=spec.get("coat_extra"),
    )
    fill_region(TILE_SKIN, matched_skin_rgb, r_val=spec.get("skin_rough", 0.52), pattern="skin")
    fill_region(TILE_HAIR, spec["hair_rgb"], r_val=spec.get("hair_rough", 0.44), pattern="hair")
    fill_region(
        TILE_SHIRT,
        spec["shirt_rgb"],
        r_val=spec.get("shirt_rough", 0.72),
        pattern=spec.get("shirt_pattern", "photo_knit"),
        extra=spec.get("shirt_extra"),
    )
    fill_region(
        TILE_PANTS,
        spec["pants_rgb"],
        r_val=spec.get("pants_rough", 0.72),
        pattern=spec.get("pants_pattern", "photo_suit"),
        extra=spec.get("pants_extra"),
    )
    fill_region(TILE_SHOES, spec["shoes_rgb"], r_val=spec.get("shoes_rough", 0.44), pattern="leather")
    fill_region(
        TILE_ACCENT1,
        spec.get("accent1_rgb", (0.45, 0.45, 0.46)),
        r_val=spec.get("accent1_rough", 0.70),
        pattern=spec.get("accent1_pattern", "photo_ripstop"),
        extra=spec.get("accent1_extra"),
    )
    fill_region(
        TILE_ACCENT2,
        spec.get("accent2_rgb", (0.86, 0.87, 0.88)),
        r_val=spec.get("accent2_rough", 0.36),
        pattern=spec.get("accent2_pattern", "badge"),
        extra=spec.get("accent2_extra"),
    )
    fill_region(
        TILE_SHADOW,
        spec.get("shadow_rgb", (0.05, 0.06, 0.07)),
        r_val=spec.get("shadow_rough", 0.36),
        pattern=spec.get("shadow_pattern", "photo_raincoat" if spec.get("drenched_shadow", False) else "photo_suit"),
        extra=spec.get("shadow_extra"),
    )

    # Write full-precision 512x512 Astra portrait onto bottom-left TILE_FACE [0:512, 0:512]!
    albedo[0:512, 0:512, :3] = np.clip(face_rgb_tile, 0.0, 1.0)
    albedo[0:512, 0:512, 3] = 1.0
    height[0:512, 0:512] = h_face
    rough[0:512, 0:512] = r_face

    normal_rgb = sobel_normal_from_height(height, strength=1.28)
    met_val = min(0.15, spec.get("metallic", 0.03))

    normal_rgba = np.concatenate([normal_rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)
    rough_rgba = np.stack(
        [
            np.ones_like(rough),
            rough,
            np.full_like(rough, met_val),
            np.ones_like(rough),
        ],
        axis=-1,
    )

    def np_to_packed_image(img_name, arr, is_color=True):
        img = bpy.data.images.new(img_name, width=size, height=size, alpha=False)
        img.colorspace_settings.name = "sRGB" if is_color else "Non-Color"
        img.pixels.foreach_set(arr.ravel())
        img.pack()
        return img

    img_albedo = np_to_packed_image(f"{name}_albedo", albedo, is_color=True)
    img_normal = np_to_packed_image(f"{name}_normal", normal_rgba, is_color=False)
    img_rough = np_to_packed_image(f"{name}_orm", rough_rgba, is_color=False)
    return img_albedo, img_normal, img_rough


def build_pbr_material(name, spec):
    img_albedo, img_normal, img_rough = generate_atlas_textures(name, spec)
    mat = bpy.data.materials.new(name=f"{name}_mat")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = min(0.15, spec.get("metallic", 0.03))
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_alb = nt.nodes.new("ShaderNodeTexImage")
    tex_alb.image = img_albedo
    nt.links.new(tex_alb.outputs["Color"], bsdf.inputs["Base Color"])

    tex_rgh = nt.nodes.new("ShaderNodeTexImage")
    tex_rgh.image = img_rough
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_rgh.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])

    tex_nrm = nt.nodes.new("ShaderNodeTexImage")
    tex_nrm.image = img_normal
    nrm_map = nt.nodes.new("ShaderNodeNormalMap")
    nrm_map.inputs["Strength"].default_value = spec.get("normal_strength", 0.52)
    nt.links.new(tex_nrm.outputs["Color"], nrm_map.inputs["Color"])
    nt.links.new(nrm_map.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


class MeshBuilder:
    """Accumulates high-segment smooth organic bmesh parts with seamless UVs & skin weights."""

    def __init__(self):
        self.bm = bmesh.new()
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")
        self.deform_layer = self.bm.verts.layers.deform.new()
        self.bone_index = {b: i for i, b in enumerate(BONE_NAMES)}

    def _assign_weights(self, verts, weights):
        total = sum(w for w in weights.values() if w > 1e-4)
        if total <= 0:
            return
        for v in verts:
            d = v[self.deform_layer]
            for bname, w in weights.items():
                if w > 1e-4:
                    d[self.bone_index[bname]] = w / total

    def _dome_cap(self, ring_verts, center_offset, weights, uv_center, uv_r, reverse=False):
        """Smooth triangle-fan dome cap (NEVER flat n-gon caps!) so shading stays 100% smooth."""
        n = len(ring_verts)
        c_pos = sum((v.co for v in ring_verts), Vector((0.0, 0.0, 0.0))) / float(n) + Vector(center_offset)
        cv = self.bm.verts.new(c_pos)
        self._assign_weights([cv], weights)
        uc, vc = uv_center
        for i in range(n):
            inext = (i + 1) % n
            ang0 = (i / n) * math.tau
            ang1 = ((i + 1) / n) * math.tau
            va, vb = ring_verts[i], ring_verts[inext]
            tri = (vb, va, cv) if reverse else (va, vb, cv)
            f = self.bm.faces.new(tri)
            f.smooth = True
            uva = (uc + math.cos(ang0) * uv_r, vc + math.sin(ang0) * uv_r)
            uvb = (uc + math.cos(ang1) * uv_r, vc + math.sin(ang1) * uv_r)
            uvc = (uc, vc)
            uvs = (uvb, uva, uvc) if reverse else (uva, uvb, uvc)
            for loop, uv in zip(f.loops, uvs):
                loop[self.uv_layer].uv = uv

    def add_tube(
        self,
        rings,
        tile,
        weights_per_ring,
        closed_bottom=True,
        closed_top=True,
        segs=24,
        fold_freq=0,
        fold_amp=0.0,
    ):
        u0, v0, u1, v1 = tile_uv_bounds(tile)
        ring_verts = []
        n_rings = len(rings)
        for ri, ring in enumerate(rings):
            rot_x = 0.0
            f_scale = 1.0
            if len(ring) == 3:
                center, rx, ry = ring
            elif len(ring) == 4:
                center, rx, ry, rot_x = ring
            else:
                center, rx, ry, rot_x, f_scale = ring
            c = Vector(center)
            rot_m = Matrix.Rotation(rot_x, 3, "X")
            verts = []
            for si in range(segs):
                ang = (si / segs) * math.tau
                wave = 1.0
                if fold_freq > 0 and fold_amp > 0.0:
                    wave += fold_amp * f_scale * (
                        0.65 * math.sin(ang * fold_freq + 0.7)
                        + 0.35 * math.cos(ang * (fold_freq + 2) - 0.4)
                    )
                local = Vector((math.cos(ang) * rx * wave, math.sin(ang) * ry * wave, 0.0))
                pos = c + (rot_m @ local)
                verts.append(self.bm.verts.new(pos))
            self._assign_weights(verts, weights_per_ring[ri])
            ring_verts.append(verts)

        for ri in range(n_rings - 1):
            va = ring_verts[ri]
            vb = ring_verts[ri + 1]
            va_v = v0 + (ri / max(1, n_rings - 1)) * (v1 - v0)
            vb_v = v0 + ((ri + 1) / max(1, n_rings - 1)) * (v1 - v0)
            for si in range(segs):
                sn = (si + 1) % segs
                f = self.bm.faces.new((va[si], va[sn], vb[sn], vb[si]))
                f.smooth = True
                ua = u0 + abs(1.0 - 2.0 * (si / segs)) * (u1 - u0)
                ub = u0 + abs(1.0 - 2.0 * ((si + 1) / segs)) * (u1 - u0)
                for loop, uv in zip(f.loops, [(ua, va_v), (ub, va_v), (ub, vb_v), (ua, vb_v)]):
                    loop[self.uv_layer].uv = uv

        uv_mid = ((u0 + u1) * 0.5, (v0 + v1) * 0.5)
        uv_rad = min(u1 - u0, v1 - v0) * 0.22
        if closed_bottom:
            self._dome_cap(ring_verts[0], (0, 0, -0.004), weights_per_ring[0], uv_mid, uv_rad, reverse=True)
        if closed_top:
            self._dome_cap(ring_verts[-1], (0, 0, 0.004), weights_per_ring[-1], uv_mid, uv_rad, reverse=False)

    def add_limb_chain(
        self,
        p0,
        p1,
        p2,
        r0,
        r1,
        r2,
        tile,
        bone_upper,
        bone_lower,
        segs=18,
        parent_bone=None,
        cuff_flare=1.0,
    ):
        p0, p1, p2 = Vector(p0), Vector(p1), Vector(p2)
        d01 = p1 - p0
        d12 = p2 - p1
        w0 = {parent_bone: 0.38, bone_upper: 0.62} if parent_bone else {bone_upper: 1.0}
        rmid1 = (r0 + r1) * 0.52
        rmid2 = (r1 + r2) * 0.53
        pts = [
            (p0, r0 * 1.05, r0 * 1.02, w0),
            (p0.lerp(p1, 0.22), r0 * 0.98, r0 * 0.96, {bone_upper: 1.0}),
            (p0.lerp(p1, 0.55), rmid1 * 1.02, rmid1 * 0.98, {bone_upper: 0.94, bone_lower: 0.06}),
            (p0.lerp(p1, 0.85), r1 * 1.03, r1 * 1.01, {bone_upper: 0.72, bone_lower: 0.28}),
            (p1, r1 * 0.98, r1 * 1.03, {bone_upper: 0.50, bone_lower: 0.50}),
            (p1.lerp(p2, 0.18), r1 * 1.02, r1 * 1.00, {bone_upper: 0.25, bone_lower: 0.75}),
            (p1.lerp(p2, 0.55), rmid2, rmid2 * 0.97, {bone_upper: 0.05, bone_lower: 0.95}),
            (p1.lerp(p2, 0.88), r2 * 1.03 * cuff_flare, r2 * 1.01 * cuff_flare, {bone_lower: 1.0}),
            (p2, r2 * 0.96 * cuff_flare, r2 * 0.95 * cuff_flare, {bone_lower: 1.0}),
        ]
        u0, v0, u1, v1 = tile_uv_bounds(tile)
        ring_verts = []
        n_pts = len(pts)
        for idx, (pt, rx, ry, wdict) in enumerate(pts):
            if idx <= 3:
                tangent = d01.normalized()
            elif idx == 4:
                tangent = (d01.normalized() + d12.normalized()).normalized()
            else:
                tangent = d12.normalized()
            ref = Vector((0, 1, 0)) if abs(tangent.y) < 0.88 else Vector((1, 0, 0))
            side = tangent.cross(ref).normalized()
            fwd = side.cross(tangent).normalized()
            verts = []
            for si in range(segs):
                ang = (si / segs) * math.tau
                fold = 1.0 + 0.025 * math.sin(ang * 3.0 + idx * 0.7)
                pos = pt + side * (math.cos(ang) * rx * fold) + fwd * (math.sin(ang) * ry * fold)
                verts.append(self.bm.verts.new(pos))
            self._assign_weights(verts, wdict)
            ring_verts.append(verts)

        for ri in range(n_pts - 1):
            va, vb = ring_verts[ri], ring_verts[ri + 1]
            va_v = v0 + (ri / (n_pts - 1)) * (v1 - v0)
            vb_v = v0 + ((ri + 1) / (n_pts - 1)) * (v1 - v0)
            for si in range(segs):
                sn = (si + 1) % segs
                f = self.bm.faces.new((va[si], va[sn], vb[sn], vb[si]))
                f.smooth = True
                ua = u0 + abs(1.0 - 2.0 * (si / segs)) * (u1 - u0)
                ub = u0 + abs(1.0 - 2.0 * ((si + 1) / segs)) * (u1 - u0)
                for loop, uv in zip(f.loops, [(ua, va_v), (ub, va_v), (ub, vb_v), (ua, vb_v)]):
                    loop[self.uv_layer].uv = uv

        uv_mid = ((u0 + u1) * 0.5, (v0 + v1) * 0.5)
        uv_rad = min(u1 - u0, v1 - v0) * 0.18
        self._dome_cap(ring_verts[0], -d01.normalized() * 0.005, w0, uv_mid, uv_rad, reverse=True)
        self._dome_cap(ring_verts[-1], d12.normalized() * 0.005, {bone_lower: 1.0}, uv_mid, uv_rad, reverse=False)

    def add_ellipsoid(self, center, radii, tile, weights, rot_euler=(0.0, 0.0, 0.0), u_segs=20, v_segs=14, uv_v_range=(0.0, 1.0)):
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=u_segs, v_segments=v_segs, radius=1.0)
        verts = res["verts"]
        c = Vector(center)
        rx, ry, rz = radii
        rot_m = Euler(rot_euler, "XYZ").to_matrix()
        local_pos = {}
        for v in verts:
            lp = v.co.copy()
            local_pos[v] = lp
            v.co = c + (rot_m @ Vector((lp.x * rx, lp.y * ry, lp.z * rz)))
        self._assign_weights(verts, weights)

        u0, v0_raw, u1, v1_raw = tile_uv_bounds(tile)
        v0 = v0_raw + uv_v_range[0] * (v1_raw - v0_raw)
        v1 = v0_raw + uv_v_range[1] * (v1_raw - v0_raw)
        vset = set(verts)
        for f in self.bm.faces:
            if all(v in vset for v in f.verts):
                f.smooth = True
                for loop in f.loops:
                    lp = local_pos[loop.vert]
                    ang = abs((math.atan2(lp.y, lp.x) / math.pi))
                    vv = max(0.0, min(1.0, lp.z * 0.5 + 0.5))
                    loop[self.uv_layer].uv = (u0 + ang * (u1 - u0), v0 + vv * (v1 - v0))

    def add_smooth_box(self, center, dims, tile, weights, rot_euler=(0.0, 0.0, 0.0), bevel_frac=0.18, segs=2):
        res = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = res["verts"]
        c = Vector(center)
        sx, sy, sz = dims
        rot_m = Euler(rot_euler, "XYZ").to_matrix()
        for v in verts:
            v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
        vset = set(verts)
        edges = [e for e in self.bm.edges if e.verts[0] in vset and e.verts[1] in vset]
        b_off = min(sx, sy, sz) * bevel_frac
        if b_off > 1e-5:
            bres = bmesh.ops.bevel(
                self.bm,
                geom=edges,
                offset=b_off,
                segments=segs,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )
            verts = [v for v in (set(verts) | set(bres.get("verts", []))) if v.is_valid]
        local_pos = {}
        for v in verts:
            lp = v.co.copy()
            local_pos[v] = Vector((lp.x / max(sx, 1e-4), lp.y / max(sy, 1e-4), lp.z / max(sz, 1e-4)))
            v.co = c + (rot_m @ lp)
        self._assign_weights(verts, weights)

        u0, v0, u1, v1 = tile_uv_bounds(tile)
        vset = set(verts)
        for f in self.bm.faces:
            if all(v in vset for v in f.verts):
                f.smooth = True
                n = f.normal
                for loop in f.loops:
                    lp = local_pos[loop.vert]
                    if abs(n.y) >= abs(n.x) and abs(n.y) >= abs(n.z):
                        u, vv = lp.x + 0.5, lp.z + 0.5
                    elif abs(n.x) >= abs(n.z):
                        u, vv = lp.y + 0.5, lp.z + 0.5
                    else:
                        u, vv = lp.x + 0.5, lp.y + 0.5
                    u = max(0.0, min(1.0, u))
                    vv = max(0.0, min(1.0, vv))
                    loop[self.uv_layer].uv = (u0 + u * (u1 - u0), v0 + vv * (v1 - v0))

    def add_curved_strand(self, ctrl_pts, radii_xy, tile, weights, segs=10, uv_v_range=(0.0, 1.0)):
        n_pts = len(ctrl_pts)
        u0, v0_raw, u1, v1_raw = tile_uv_bounds(tile)
        v0 = v0_raw + uv_v_range[0] * (v1_raw - v0_raw)
        v1 = v0_raw + uv_v_range[1] * (v1_raw - v0_raw)
        ring_verts = []
        pts = [Vector(p) for p in ctrl_pts]
        for i, pt in enumerate(pts):
            if i == 0:
                tang = (pts[1] - pts[0]).normalized()
            elif i == n_pts - 1:
                tang = (pts[-1] - pts[-2]).normalized()
            else:
                tang = (pts[i + 1] - pts[i - 1]).normalized()
            ref = Vector((0, 1, 0)) if abs(tang.y) < 0.88 else Vector((1, 0, 0))
            side = tang.cross(ref).normalized()
            fwd = side.cross(tang).normalized()
            rx, ry = radii_xy[i]
            verts = []
            for si in range(segs):
                ang = (si / segs) * math.tau
                pos = pt + side * (math.cos(ang) * rx) + fwd * (math.sin(ang) * ry)
                verts.append(self.bm.verts.new(pos))
            w = weights[i] if isinstance(weights, list) else weights
            self._assign_weights(verts, w)
            ring_verts.append(verts)

        for ri in range(n_pts - 1):
            va = ring_verts[ri]
            vb = ring_verts[ri + 1]
            va_v = v0 + (ri / (n_pts - 1)) * (v1 - v0)
            vb_v = v0 + ((ri + 1) / (n_pts - 1)) * (v1 - v0)
            for si in range(segs):
                sn = (si + 1) % segs
                f = self.bm.faces.new((va[si], va[sn], vb[sn], vb[si]))
                f.smooth = True
                ua = u0 + abs(1.0 - 2.0 * (si / segs)) * (u1 - u0)
                ub = u0 + abs(1.0 - 2.0 * ((si + 1) / segs)) * (u1 - u0)
                for loop, uv in zip(f.loops, [(ua, va_v), (ub, va_v), (ub, vb_v), (ua, vb_v)]):
                    loop[self.uv_layer].uv = uv

        w_start = weights[0] if isinstance(weights, list) else weights
        w_end = weights[-1] if isinstance(weights, list) else weights
        uv_mid = ((u0 + u1) * 0.5, (v0 + v1) * 0.5)
        self._dome_cap(ring_verts[0], (pts[0] - pts[1]).normalized() * 0.004, w_start, uv_mid, 0.01, reverse=True)
        self._dome_cap(ring_verts[-1], (pts[-1] - pts[-2]).normalized() * 0.006, w_end, uv_mid, 0.01, reverse=False)

    def add_open_shell_hood(self, head_center, head_radii, tile_outer, tile_inner, weights, rim_open_az=1.18, brim_drop=0.0):
        """
        Build a thick, smooth double-sided OPEN C-shell hood or helmet around the back, sides,
        and crown of the head so the front Astra portrait face is 100% open & unobstructed!
        """
        hc = Vector(head_center)
        rx, ry, rz = head_radii
        u_steps = 24
        v_steps = 14
        uo0, vo0, uo1, vo1 = tile_uv_bounds(tile_outer)
        ui0, vi0, ui1, vi1 = tile_uv_bounds(tile_inner)

        outer_grid = []
        inner_grid = []

        for vi in range(v_steps + 1):
            tv = vi / v_steps
            el = -0.72 + tv * (math.pi * 0.5 + 0.72)
            cur_open = rim_open_az * (1.0 - 0.72 * (tv ** 2.2))
            cur_span = (math.pi - cur_open) * 2.0
            row_out = []
            row_in = []
            for ui in range(u_steps + 1):
                tu = ui / u_steps
                az = cur_open + tu * cur_span
                lx = math.cos(el) * math.sin(az)
                ly = -math.cos(el) * math.cos(az)
                lz = math.sin(el)
                if tv > 0.78:
                    lz -= brim_drop * ((tv - 0.78) / 0.22) * max(0.0, -ly)
                flare = 1.0 + 0.14 * max(0.0, -lz)
                p_out = hc + Vector((lx * rx * 1.26 * flare, ly * ry * 1.25 * flare, lz * rz * 1.20))
                p_in = hc + Vector((lx * rx * 1.13 * flare, ly * ry * 1.12 * flare, lz * rz * 1.09))
                vo = self.bm.verts.new(p_out)
                vin = self.bm.verts.new(p_in)
                w_row = weights if tv > 0.25 else {"Head": 0.55, "Neck": 0.45}
                self._assign_weights([vo, vin], w_row)
                row_out.append(vo)
                row_in.append(vin)
            outer_grid.append(row_out)
            inner_grid.append(row_in)

        def emit_grid(grid, u0, v0, u1, v1, flip=False):
            for vi in range(v_steps):
                for ui in range(u_steps):
                    a = grid[vi][ui]
                    b = grid[vi][ui + 1]
                    c = grid[vi + 1][ui + 1]
                    d = grid[vi + 1][ui]
                    quad = (d, c, b, a) if flip else (a, b, c, d)
                    f = self.bm.faces.new(quad)
                    f.smooth = True
                    ua = u0 + (ui / u_steps) * (u1 - u0)
                    ub = u0 + ((ui + 1) / u_steps) * (u1 - u0)
                    va = v0 + (vi / v_steps) * (v1 - v0)
                    vb = v0 + ((vi + 1) / v_steps) * (v1 - v0)
                    uvs = [(ua, vb), (ub, vb), (ub, va), (ua, va)] if flip else [(ua, va), (ub, va), (ub, vb), (ua, vb)]
                    for loop, uv in zip(f.loops, uvs):
                        loop[self.uv_layer].uv = uv

        emit_grid(outer_grid, uo0, vo0, uo1, vo1, flip=False)
        emit_grid(inner_grid, ui0, vi0, ui1, vi1, flip=True)

        def stitch_strip(strip_o, strip_i):
            n = len(strip_o)
            for k in range(n - 1):
                f = self.bm.faces.new((strip_o[k], strip_o[k + 1], strip_i[k + 1], strip_i[k]))
                f.smooth = True
                for loop in f.loops:
                    loop[self.uv_layer].uv = ((uo0 + uo1) * 0.5, (vo0 + vo1) * 0.5)

        stitch_strip([outer_grid[v][0] for v in range(v_steps + 1)], [inner_grid[v][0] for v in range(v_steps + 1)])
        stitch_strip([inner_grid[v][u_steps] for v in range(v_steps + 1)], [outer_grid[v][u_steps] for v in range(v_steps + 1)])
        stitch_strip(outer_grid[v_steps], inner_grid[v_steps])
        stitch_strip(list(reversed(outer_grid[0])), list(reversed(inner_grid[0])))

    def add_sculpted_head(self, center, radii, spec, weights):
        """
        Smooth, continuous anatomical 3D portrait head (u=56, v=40, use_smooth=True) calibrated 1:1
        to GPT Astra's 512x512 portraits:
        - ZERO separate 3D eyeball spheres or open socket cutouts fighting the portrait!
        - Subtle 3D brow ridge (+0.30), gentle orbital plane concavity (+0.09, ±0.44),
          smooth 3D nose bridge + tip (+0.12 down to -0.27), gentle zygomatic cheek & lip (+0.0 -> -0.56)
          volume, contoured chin & jawline (-0.84), and matching 3D sculpted ears!
        """
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=56, v_segments=40, radius=1.0)
        verts = res["verts"]
        c = Vector(center)
        rx, ry, rz = radii
        gaunt = 0.75 if spec.get("gaunt_head", False) else 0.0

        unit_uv = {}
        for v in verts:
            u_pt = v.co.normalized()
            lx, ly, lz = u_pt.x, u_pt.y, u_pt.z
            unit_uv[v] = head_unit_to_face_local_uv(lx, ly, lz)

            sx = lx * rx
            sy = ly * ry
            sz = lz * rz

            front = max(0.0, -ly)
            # 1. Realistic cranial breadth & smooth mandible/jaw taper toward chin
            if lz < 0.08:
                jaw_t = min(1.0, (0.08 - lz) / 0.98)
                sx *= 1.0 - (0.21 + 0.06 * gaunt) * (jaw_t ** 1.35)
                if ly > -0.20:
                    sy *= 1.0 - 0.16 * (jaw_t ** 1.4)

            if front > 0.05:
                # Flatten front facial plane subtly so portrait features sit on a natural human facial plane
                sy *= 1.0 - 0.06 * (front ** 2.0)

                # 2. Gentle zygomatic cheekbone volume
                cheek = math.exp(-(((abs(lx) - 0.58) / 0.22) ** 2 + ((lz + 0.06) / 0.18) ** 2)) * front
                sx += math.copysign(0.042 * rx * cheek, lx)
                sy -= 0.032 * ry * cheek
                if gaunt > 0.0:
                    hollow = math.exp(-(((abs(lx) - 0.48) / 0.20) ** 2 + ((lz + 0.34) / 0.20) ** 2)) * front
                    sx -= math.copysign(0.048 * rx * gaunt * hollow, lx)
                    sy += 0.032 * ry * gaunt * hollow

                # 3. Subtle supraorbital brow ridge aligned with v=0.67 (lz=+0.20)
                brow = math.exp(-(((lz - 0.20) / 0.085) ** 2)) * math.exp(-((lx / 0.58) ** 4)) * (front ** 1.5)
                sy -= 0.032 * ry * brow

                # 4. Gentle smooth orbital recess aligned with v=0.565 (lz=-0.01, lx=±0.36) — NO eyeball domes!
                for ex in (-0.36, 0.36):
                    orb = math.exp(-(((lx - ex) / 0.18) ** 2 + ((lz + 0.01) / 0.12) ** 2)) * (front ** 1.4)
                    sy += 0.022 * ry * orb

                # 5. Smooth 3D Nose bridge & tip aligned 1:1 with portrait nose (lz=+0.05 root -> -0.32 tip!)
                if -0.40 < lz < 0.12 and abs(lx) < 0.25:
                    nt = max(0.0, min(1.0, (0.06 - lz) / 0.38))
                    bridge_prof = math.sin(nt * math.pi * 0.84) ** 0.90
                    bridge_w = 0.070 + 0.035 * nt
                    nose_ridge = math.exp(-((lx / bridge_w) ** 2)) * bridge_prof * math.exp(-(((lz + 0.13) / 0.24) ** 6))
                    tip_bulb = math.exp(-((lx / 0.095) ** 2 + ((lz + 0.32) / 0.070) ** 2))
                    sy -= (0.095 * nose_ridge + 0.058 * tip_bulb) * ry * (front ** 1.5)

                # 6. Gentle lip volume aligned with v=0.28 (lz=-0.58) & contoured chin (lz=-0.84)
                mouth_vol = math.exp(-(((lz + 0.58) / 0.085) ** 2)) * math.exp(-((lx / 0.24) ** 4)) * (front ** 1.4)
                chin = math.exp(-((lx / 0.24) ** 2 + ((lz + 0.84) / 0.14) ** 2)) * (front ** 1.2)
                sy -= (0.032 * mouth_vol + 0.052 * chin) * ry

            v.co = c + Vector((sx, sy, sz))

        self._assign_weights(verts, weights)

        # Zero extra inner padding needed since extract_astra_face_and_skin guarantees skin-toned borders!
        fu0, fv0, fu1, fv1 = tile_uv_bounds(TILE_FACE, pad_px=2.0)
        vset = set(verts)
        for f in self.bm.faces:
            if all(v in vset for v in f.verts):
                f.smooth = True
                for loop in f.loops:
                    lu, lv = unit_uv[loop.vert]
                    loop[self.uv_layer].uv = (fu0 + lu * (fu1 - fu0), fv0 + lv * (fv1 - fv0))

        # Sculpted 3D Ears on left (+X) & right (-X) mapped to matching Astra-sampled TILE_SKIN!
        for sign_x in (-1.0, 1.0):
            ear_c = c + Vector((sign_x * rx * 0.95, ry * 0.03, rz * 0.02))
            self.add_ellipsoid(
                center=ear_c,
                radii=(rx * 0.13, ry * 0.19, rz * 0.26),
                tile=TILE_SKIN,
                weights=weights,
                rot_euler=(0.10, sign_x * 0.22, -sign_x * 0.16),
                u_segs=14,
                v_segs=10,
            )

    def finalize(self, name, material):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        for f in self.bm.faces:
            f.smooth = True
        mesh = bpy.data.meshes.new(f"{name}_mesh")
        self.bm.to_mesh(mesh)
        self.bm.free()
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(material)
        for bname in BONE_NAMES:
            obj.vertex_groups.new(name=bname)
        return obj


def build_armature(name, joints):
    """Create the exact 14-bone Armature matching joint positions & consistent +Z forward roll."""
    arm_data = bpy.data.armatures.new(f"{name}_armature")
    arm_obj = bpy.data.objects.new("Armature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones
    created = {}

    def add_bone(bname, head, tail, parent=None):
        b = eb.new(bname)
        b.head = Vector(head)
        t = Vector(tail)
        if (t - b.head).length < 0.02:
            t = b.head + Vector((0, 0, 0.05))
        b.tail = t
        b.align_roll(Vector((0.0, -1.0, 0.0)))
        if parent:
            b.parent = created[parent]
        created[bname] = b

    add_bone("Root", (0, 0, 0), (0, 0, joints["hips"][2] * 0.25))
    add_bone("Hips", joints["hips"], joints["spine"], "Root")
    add_bone("Spine", joints["spine"], joints["chest"], "Hips")
    add_bone("Chest", joints["chest"], joints["neck"], "Spine")
    add_bone("Neck", joints["neck"], joints["head"], "Chest")
    add_bone("Head", joints["head"], joints["head_top"], "Neck")

    add_bone("UpperArm_L", joints["shoulder_L"], joints["elbow_L"], "Chest")
    add_bone("LowerArm_L", joints["elbow_L"], joints["hand_L"], "UpperArm_L")
    add_bone("UpperArm_R", joints["shoulder_R"], joints["elbow_R"], "Chest")
    add_bone("LowerArm_R", joints["elbow_R"], joints["hand_R"], "UpperArm_R")

    add_bone("UpperLeg_L", joints["hip_L"], joints["knee_L"], "Hips")
    add_bone("LowerLeg_L", joints["knee_L"], joints["foot_L"], "UpperLeg_L")
    add_bone("UpperLeg_R", joints["hip_R"], joints["knee_R"], "Hips")
    add_bone("LowerLeg_R", joints["knee_R"], joints["foot_R"], "UpperLeg_R")

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def compute_standard_joints(height, stoop=0.0, shoulder_w=0.19, hip_w=0.102, arm_len_mult=1.0, head_scale=1.0):
    """Compute anatomical rest joints in Blender space (Z-up, -Y forward, soles at Z=0)."""
    s = height / 1.72
    z_foot = 0.065 * s
    z_knee = 0.48 * s
    z_hips = 0.90 * s
    z_spine = 1.08 * s
    z_chest = 1.28 * s
    z_neck = 1.425 * s
    z_head = 1.488 * s
    z_top = height

    y_hips = 0.018 * stoop
    y_spine = -0.02 * stoop
    y_chest = -0.055 * stoop
    y_neck = -0.095 * stoop
    y_head = -0.115 * stoop

    sh_x = shoulder_w * s
    hp_x = hip_w * s
    z_sh = 1.385 * s

    upper_arm_len = 0.285 * s * arm_len_mult
    lower_arm_len = 0.265 * s * arm_len_mult

    elbow_L = (sh_x + 0.052 * s, y_chest + 0.028 * s, z_sh - upper_arm_len)
    elbow_R = (-sh_x - 0.052 * s, y_chest + 0.028 * s, z_sh - upper_arm_len)
    hand_L = (sh_x + 0.044 * s, y_chest - 0.045 * s, elbow_L[2] - lower_arm_len * 0.985)
    hand_R = (-sh_x - 0.044 * s, y_chest - 0.045 * s, elbow_R[2] - lower_arm_len * 0.985)

    return {
        "hips": (0.0, y_hips, z_hips),
        "spine": (0.0, y_spine, z_spine),
        "chest": (0.0, y_chest, z_chest),
        "neck": (0.0, y_neck, z_neck),
        "head": (0.0, y_head, z_head),
        "head_top": (0.0, y_head, z_top),
        "shoulder_L": (sh_x, y_chest, z_sh),
        "shoulder_R": (-sh_x, y_chest, z_sh),
        "elbow_L": elbow_L,
        "elbow_R": elbow_R,
        "hand_L": hand_L,
        "hand_R": hand_R,
        "hip_L": (hp_x, y_hips, z_hips - 0.03 * s),
        "hip_R": (-hp_x, y_hips, z_hips - 0.03 * s),
        "knee_L": (hp_x, -0.015 * s, z_knee),
        "knee_R": (-hp_x, -0.015 * s, z_knee),
        "foot_L": (hp_x, 0.0, z_foot),
        "foot_R": (-hp_x, 0.0, z_foot),
        "scale": s,
        "head_scale": head_scale,
    }


def add_sculpted_shoes(mb, joints, s, high_boot=False):
    for side, bone in (("L", "LowerLeg_L"), ("R", "LowerLeg_R")):
        fx, fy, fz = joints[f"foot_{side}"]
        top_z = fz * (1.75 if high_boot else 1.15)
        rings = [
            ((fx, fy - 0.042 * s, 0.004 * s), 0.050 * s, 0.118 * s),
            ((fx, fy - 0.044 * s, 0.022 * s), 0.052 * s, 0.122 * s),
            ((fx, fy - 0.036 * s, fz * 0.68), 0.048 * s, 0.108 * s),
            ((fx, fy - 0.010 * s, fz * 1.02), 0.044 * s, 0.068 * s),
            ((fx, fy - 0.004 * s, top_z), 0.046 * s, 0.058 * s),
        ]
        mb.add_tube(rings, TILE_SHOES, [{bone: 1.0}] * len(rings), segs=16)


def add_sculpted_hands(mb, joints, s, long_hands=False, pale_tips=False):
    scale_len = 1.48 if long_hands else 1.0
    palm_len = 0.082 * s * scale_len
    palm_w = 0.042 * s
    palm_t = 0.022 * s
    base_tile = TILE_SHADOW if pale_tips else TILE_SKIN
    digit_tile = TILE_SKIN

    for side, bone in (("L", "LowerArm_L"), ("R", "LowerArm_R")):
        sign_x = 1.0 if side == "L" else -1.0
        hx, hy, hz = joints[f"hand_{side}"]
        palm_rings = [
            ((hx, hy, hz + 0.008 * s), palm_t * 1.15, palm_w * 0.78),
            ((hx, hy - 0.006 * s, hz - palm_len * 0.48), palm_t * 1.0, palm_w * 1.02),
            ((hx, hy - 0.010 * s, hz - palm_len * 0.95), palm_t * 0.88, palm_w * 0.96),
        ]
        mb.add_tube(palm_rings, base_tile, [{bone: 1.0}] * 3, segs=14)

        thumb_pts = [
            (hx - sign_x * palm_t * 0.35, hy - palm_w * 0.55, hz - palm_len * 0.25),
            (hx - sign_x * palm_t * 0.85, hy - palm_w * 0.98, hz - palm_len * 0.62),
            (hx - sign_x * palm_t * 0.95, hy - palm_w * 1.18, hz - palm_len * 1.02),
        ]
        mb.add_curved_strand(
            thumb_pts,
            [(0.015 * s, 0.016 * s), (0.013 * s, 0.014 * s), (0.010 * s, 0.011 * s)],
            digit_tile,
            {bone: 1.0},
            segs=8,
        )

        f_offsets = [(-0.72, 0.92), (-0.24, 1.04), (0.24, 0.98), (0.70, 0.80)]
        f_len = 0.078 * s * scale_len
        for y_fac, l_fac in f_offsets:
            fy0 = hy - 0.010 * s + y_fac * palm_w * 0.78
            fz0 = hz - palm_len * 0.92
            fl = f_len * l_fac
            f_pts = [
                (hx, fy0, fz0),
                (hx - sign_x * 0.008 * s, fy0 - 0.004 * s, fz0 - fl * 0.52),
                (hx - sign_x * 0.022 * s, fy0 - 0.006 * s, fz0 - fl * 0.98),
            ]
            r_f = (0.0105 if not long_hands else 0.0095) * s
            mb.add_curved_strand(
                f_pts,
                [(r_f, r_f * 1.08), (r_f * 0.88, r_f * 0.92), (r_f * 0.68, r_f * 0.72)],
                digit_tile,
                {bone: 1.0},
                segs=8,
            )


def build_humanoid_body(mb, joints, spec):
    """Build smooth-shaded anatomical V3.1 body, detailed garments, hands, Astra portrait head & framing hair."""
    s = joints["scale"]
    hs = joints["head_scale"]
    garment = spec.get("garment", "coat_mid")
    thin = spec.get("thin", 1.0)

    # 1. Legs with trouser drape + sculpted shoes/boots
    leg_r0 = 0.078 * s * thin
    leg_r1 = 0.058 * s * thin
    leg_r2 = 0.048 * s * thin
    for side, bu, bl in (("L", "UpperLeg_L", "LowerLeg_L"), ("R", "UpperLeg_R", "LowerLeg_R")):
        hip_pt = Vector(joints[f"hip_{side}"]) + Vector((0.0, 0.0, 0.03 * s))
        mb.add_limb_chain(
            hip_pt,
            joints[f"knee_{side}"],
            joints[f"foot_{side}"],
            leg_r0,
            leg_r1,
            leg_r2,
            TILE_PANTS,
            bu,
            bl,
            segs=18,
            parent_bone="Hips",
            cuff_flare=1.08,
        )
    add_sculpted_shoes(mb, joints, s, high_boot=(garment in ("child_raincoat", "polite_raincoat")))

    # 2. Torso & Garments
    hips = Vector(joints["hips"])
    spine = Vector(joints["spine"])
    chest = Vector(joints["chest"])
    neck = Vector(joints["neck"])
    sh_l = Vector(joints["shoulder_L"])
    sh_w = abs(sh_l.x)
    sh_z = sh_l.z
    collar_tile = TILE_COAT

    if garment in ("raincoat_long", "polite_raincoat", "coat_mid", "overcoat_long", "crimson_coat", "child_raincoat", "tattered_coat"):
        hem_drop = {
            "raincoat_long": 0.45,
            "polite_raincoat": 0.48,
            "coat_mid": 0.35,
            "overcoat_long": 0.70,
            "crimson_coat": 0.56,
            "child_raincoat": 0.30,
            "tattered_coat": 0.62,
        }[garment] * s
        flare = 1.36 if garment == "child_raincoat" else (1.28 if garment in ("crimson_coat", "polite_raincoat", "raincoat_long", "tattered_coat") else 1.18)
        waist_cinch = 0.90 if garment == "crimson_coat" else 0.96
        rings = [
            ((0, hips.y, hips.z - hem_drop), 0.195 * s * flare * thin, 0.148 * s * flare * thin, 0.0, 1.35),
            ((0, hips.y, hips.z - hem_drop * 0.66), 0.184 * s * (flare * 0.95) * thin, 0.140 * s * (flare * 0.95) * thin, 0.0, 1.05),
            ((0, hips.y, hips.z - hem_drop * 0.32), 0.172 * s * (flare * 0.88) * thin, 0.130 * s * (flare * 0.88) * thin, 0.0, 0.75),
            ((0, hips.y, hips.z), 0.166 * s * thin, 0.125 * s * thin, 0.0, 0.50),
            ((0, spine.y, spine.z), 0.156 * s * waist_cinch * thin, 0.116 * s * waist_cinch * thin, 0.0, 0.35),
            ((0, chest.y, chest.z - 0.04 * s), 0.174 * s * thin, 0.124 * s * thin, 0.0, 0.25),
            ((0, chest.y, chest.z + 0.02 * s), max(0.186 * s * thin, sh_w * 0.98), 0.130 * s * thin, 0.0, 0.20),
            ((0, chest.y, sh_z - 0.004 * s), sh_w * 1.00, 0.116 * s * thin, 0.0, 0.12),
            ((0, neck.y, neck.z - 0.006 * s), 0.106 * s * thin, 0.092 * s * thin, 0.0, 0.05),
        ]
        weights = [
            {"Hips": 0.36, "UpperLeg_L": 0.32, "UpperLeg_R": 0.32},
            {"Hips": 0.54, "UpperLeg_L": 0.23, "UpperLeg_R": 0.23},
            {"Hips": 0.74, "UpperLeg_L": 0.13, "UpperLeg_R": 0.13},
            {"Hips": 0.86, "Spine": 0.14},
            {"Hips": 0.20, "Spine": 0.66, "Chest": 0.14},
            {"Spine": 0.35, "Chest": 0.65},
            {"Spine": 0.12, "Chest": 0.88},
            {"Chest": 0.92, "Neck": 0.08},
            {"Chest": 0.68, "Neck": 0.32},
        ]
        f_amp = 0.085 if garment == "tattered_coat" else 0.045
        mb.add_tube(rings, TILE_COAT, weights, segs=30, fold_freq=7, fold_amp=f_amp)

        mb.add_tube(
            [
                ((0, neck.y, neck.z - 0.025 * s), 0.104 * s * thin, 0.090 * s * thin),
                ((0, neck.y, neck.z + 0.024 * s), 0.112 * s * thin, 0.096 * s * thin),
            ],
            TILE_COAT,
            [{"Chest": 0.65, "Neck": 0.35}, {"Chest": 0.32, "Neck": 0.68}],
            closed_top=False,
            segs=20,
        )
        for sign_l in (-1.0, 1.0):
            mb.add_curved_strand(
                [
                    (sign_l * 0.078 * s * thin, neck.y - 0.064 * s * thin, neck.z + 0.015 * s),
                    (sign_l * 0.064 * s * thin, chest.y - 0.122 * s * thin, chest.z + 0.04 * s),
                    (sign_l * 0.022 * s * thin, spine.y - 0.118 * s * thin, spine.z + 0.03 * s),
                ],
                [(0.026 * s, 0.009 * s), (0.032 * s, 0.010 * s), (0.020 * s, 0.008 * s)],
                TILE_COAT,
                [{"Chest": 0.5, "Neck": 0.5}, {"Chest": 1.0}, {"Spine": 0.6, "Chest": 0.4}],
                segs=10,
                uv_v_range=(0.58, 0.95),
            )
        if garment == "crimson_coat":
            mb.add_tube(
                [
                    ((0, spine.y, spine.z - 0.022 * s), 0.152 * s * thin, 0.116 * s * thin),
                    ((0, spine.y, spine.z + 0.022 * s), 0.152 * s * thin, 0.116 * s * thin),
                ],
                TILE_COAT,
                [{"Spine": 0.85, "Hips": 0.15}, {"Spine": 0.85, "Chest": 0.15}],
                segs=24,
            )
        if garment == "tattered_coat":
            for i in range(6):
                ang = (i / 6.0) * math.tau + 0.3
                bx = math.cos(ang) * 0.19 * s * flare * thin
                by = hips.y + math.sin(ang) * 0.14 * s * flare * thin
                bz = hips.z - hem_drop
                mb.add_curved_strand(
                    [
                        (bx, by, bz + 0.04 * s),
                        (bx * 1.06, by * 1.04, bz - 0.10 * s),
                        (bx * 1.02, by * 1.02, bz - (0.20 + (i % 2) * 0.08) * s),
                    ],
                    [(0.032 * s, 0.012 * s), (0.024 * s, 0.010 * s), (0.008 * s, 0.006 * s)],
                    TILE_COAT,
                    {"Hips": 0.4, "UpperLeg_L": 0.3, "UpperLeg_R": 0.3},
                    segs=8,
                )

    elif garment in ("hoodie_jacket", "clerk_vest", "delivery_vest", "manager_suit"):
        torso_tile = TILE_ACCENT1 if garment == "delivery_vest" else TILE_COAT
        collar_tile = TILE_SHIRT if garment in ("clerk_vest", "manager_suit") else torso_tile
        narrow = 0.90 if garment == "manager_suit" else 1.0
        pelvis_rings = [
            ((0, hips.y, hips.z - 0.19 * s), 0.162 * s * narrow * thin, 0.112 * s * thin),
            ((0, hips.y, hips.z - 0.09 * s), 0.165 * s * narrow * thin, 0.120 * s * thin),
            ((0, hips.y, hips.z + 0.02 * s), 0.156 * s * narrow * thin, 0.115 * s * thin),
        ]
        mb.add_tube(
            pelvis_rings,
            TILE_PANTS,
            [
                {"Hips": 0.50, "UpperLeg_L": 0.25, "UpperLeg_R": 0.25},
                {"Hips": 0.78, "UpperLeg_L": 0.11, "UpperLeg_R": 0.11},
                {"Hips": 0.92, "Spine": 0.08},
            ],
            segs=24,
        )
        rings = [
            ((0, hips.y, hips.z - 0.12 * s), 0.168 * s * narrow * thin, 0.126 * s * thin, 0.0, 0.6),
            ((0, hips.y, hips.z + 0.01 * s), 0.158 * s * narrow * thin, 0.118 * s * thin, 0.0, 0.4),
            ((0, spine.y, spine.z), 0.156 * s * narrow * thin, 0.116 * s * thin, 0.0, 0.35),
            ((0, chest.y, chest.z - 0.03 * s), 0.174 * s * narrow * thin, 0.124 * s * thin, 0.0, 0.25),
            ((0, chest.y, chest.z + 0.03 * s), max(0.192 * s * narrow * thin, sh_w * 0.99), 0.128 * s * thin, 0.0, 0.2),
            ((0, chest.y, sh_z - 0.004 * s), sh_w * 1.01, 0.116 * s * thin, 0.0, 0.1),
            ((0, neck.y, neck.z - 0.006 * s), 0.098 * s * narrow * thin, 0.084 * s * thin, 0.0, 0.05),
        ]
        mb.add_tube(
            rings,
            torso_tile,
            [
                {"Hips": 0.90, "Spine": 0.10},
                {"Hips": 0.75, "Spine": 0.25},
                {"Spine": 0.75, "Chest": 0.25},
                {"Spine": 0.35, "Chest": 0.65},
                {"Spine": 0.12, "Chest": 0.88},
                {"Chest": 0.92, "Neck": 0.08},
                {"Chest": 0.68, "Neck": 0.32},
            ],
            segs=28,
            fold_freq=6,
            fold_amp=0.032,
        )

        if garment == "hoodie_jacket":
            mb.add_tube(
                [
                    ((0, neck.y + 0.022 * s, neck.z - 0.035 * s), 0.132 * s, 0.122 * s),
                    ((0, neck.y + 0.036 * s, neck.z + 0.028 * s), 0.145 * s, 0.136 * s),
                ],
                TILE_COAT,
                [{"Chest": 0.65, "Neck": 0.35}, {"Chest": 0.35, "Neck": 0.65}],
                segs=20,
                fold_freq=5,
                fold_amp=0.05,
            )

        if garment == "clerk_vest":
            apron_rings = [
                ((0, hips.y, hips.z - 0.34 * s), 0.180 * s, 0.136 * s, 0.0, 0.8),
                ((0, hips.y, hips.z - 0.16 * s), 0.172 * s, 0.130 * s, 0.0, 0.5),
                ((0, hips.y, hips.z + 0.02 * s), 0.164 * s, 0.124 * s, 0.0, 0.2),
            ]
            mb.add_tube(
                apron_rings,
                TILE_ACCENT1,
                [
                    {"Hips": 0.45, "UpperLeg_L": 0.275, "UpperLeg_R": 0.275},
                    {"Hips": 0.72, "UpperLeg_L": 0.14, "UpperLeg_R": 0.14},
                    {"Hips": 0.88, "Spine": 0.12},
                ],
                segs=24,
                fold_freq=6,
                fold_amp=0.035,
            )

        if garment in ("clerk_vest", "manager_suit"):
            if garment == "manager_suit":
                mb.add_smooth_box(
                    center=(0.0, chest.y - 0.104 * s * thin, chest.z + 0.052 * s),
                    dims=(0.072 * s, 0.016 * s, 0.145 * s),
                    tile=TILE_SHIRT,
                    weights={"Chest": 0.88, "Neck": 0.12},
                )
            for sign_l in (-1.0, 1.0):
                mb.add_curved_strand(
                    [
                        (sign_l * 0.072 * s * narrow, neck.y - 0.068 * s, neck.z + 0.01 * s),
                        (sign_l * 0.058 * s * narrow, chest.y - 0.126 * s, chest.z + 0.04 * s),
                        (sign_l * 0.016 * s * narrow, spine.y - 0.118 * s, spine.z + 0.05 * s),
                    ],
                    [(0.022 * s, 0.010 * s), (0.028 * s, 0.011 * s), (0.016 * s, 0.008 * s)],
                    TILE_COAT,
                    [{"Chest": 0.6, "Neck": 0.4}, {"Chest": 1.0}, {"Chest": 0.7, "Spine": 0.3}],
                    segs=8,
                )
            if garment == "manager_suit":
                mb.add_curved_strand(
                    [
                        (0.0, neck.y - 0.076 * s, neck.z - 0.015 * s),
                        (0.0, chest.y - 0.132 * s, chest.z + 0.03 * s),
                        (0.0, spine.y - 0.124 * s, spine.z + 0.02 * s),
                    ],
                    [(0.020 * s, 0.010 * s), (0.026 * s, 0.010 * s), (0.018 * s, 0.008 * s)],
                    TILE_SHADOW,
                    [{"Chest": 0.7, "Neck": 0.3}, {"Chest": 1.0}, {"Chest": 0.6, "Spine": 0.4}],
                    segs=8,
                )
            mb.add_smooth_box(
                center=(0.088 * s * narrow, chest.y - 0.128 * s * thin, chest.z + 0.058 * s),
                dims=(0.068 * s, 0.014 * s, 0.040 * s),
                tile=TILE_ACCENT2,
                weights={"Chest": 1.0},
            )

    # 3. Arms + smooth integrated deltoid shoulders + sculpted hands
    arm_tile = TILE_SHIRT if garment in ("clerk_vest", "delivery_vest") else TILE_COAT
    ar0 = 0.058 * s * thin
    ar1 = 0.047 * s * thin
    ar2 = 0.038 * s * thin
    for side, bu, bl in (("L", "UpperArm_L", "LowerArm_L"), ("R", "UpperArm_R", "LowerArm_R")):
        sign = 1.0 if side == "L" else -1.0
        sh_pt = Vector(joints[f"shoulder_{side}"])
        mb.add_ellipsoid(
            center=(sh_pt.x - sign * 0.028 * s, sh_pt.y, sh_pt.z - 0.016 * s),
            radii=(ar0 * 1.15, ar0 * 1.12, ar0 * 1.14),
            tile=arm_tile,
            weights={"Chest": 0.52, bu: 0.48},
            u_segs=18,
            v_segs=12,
            uv_v_range=(0.55, 0.95) if arm_tile == TILE_COAT else (0.0, 1.0),
        )
        p0_in = sh_pt + Vector((-sign * 0.026 * s, 0.0, 0.004 * s))
        mb.add_limb_chain(
            p0_in,
            joints[f"elbow_{side}"],
            joints[f"hand_{side}"],
            ar0,
            ar1,
            ar2,
            arm_tile,
            bu,
            bl,
            segs=18,
            parent_bone="Chest",
            cuff_flare=1.10 if arm_tile == TILE_COAT else 1.02,
        )
    add_sculpted_hands(mb, joints, s, long_hands=spec.get("long_hands", False), pale_tips=False)

    # 4. Natural Trapezius-to-Neck & Collar transition (matching Astra-sampled TILE_SKIN!)
    head_pt = Vector(joints["head"])
    mid_neck = neck.lerp(head_pt, 0.5)
    mb.add_tube(
        [
            ((0, neck.y, neck.z - 0.030 * s), 0.098 * s * thin, 0.088 * s * thin),
            ((0, neck.y, neck.z + 0.008 * s), 0.082 * s * thin, 0.074 * s * thin),
        ],
        collar_tile,
        [{"Chest": 0.72, "Neck": 0.28}, {"Chest": 0.35, "Neck": 0.65}],
        segs=20,
    )
    mb.add_tube(
        [
            ((0, neck.y, neck.z - 0.018 * s), 0.075 * s * thin, 0.068 * s * thin),
            ((0, mid_neck.y, mid_neck.z), 0.064 * s * thin, 0.059 * s * thin),
            ((0, head_pt.y, head_pt.z + 0.048 * s), 0.066 * s * thin, 0.062 * s * thin),
        ],
        TILE_SKIN,
        [
            {"Chest": 0.35, "Neck": 0.65},
            {"Neck": 0.72, "Head": 0.28},
            {"Neck": 0.18, "Head": 0.82},
        ],
        segs=20,
    )

    # 5. Sculpted Anatomical Astra Portrait Head (proportionally seated over neck!)
    hx, hy, hz = joints["head"]
    ht = joints["head_top"][2]
    head_rz = (ht - hz) * 0.54
    head_center = (hx, hy - 0.008 * s, hz + head_rz * 0.64)
    head_rx = 0.094 * s * hs * (0.90 if spec.get("gaunt_head", False) else 1.0)
    head_ry = 0.105 * s * hs
    mb.add_sculpted_head(head_center, (head_rx, head_ry, head_rz), spec, {"Head": 1.0})

    # 6. 3D Hair Volumes, Buns, Open Hoods & Accessories (framing crown/temples/sides/back, NEVER blocking face!)
    acc = spec.get("accessories", [])
    hc = Vector(head_center)

    def add_cranial_hair_cap(scale_xyz=(1.08, 1.03, 0.90), shift_yz=(0.032, 0.036)):
        """3D hair volume tucked cleanly behind forehead hairline so Astra portrait face is 100% clear."""
        mb.add_ellipsoid(
            center=(hx, hy + shift_yz[0] * s, hc.z + shift_yz[1] * s),
            radii=(head_rx * scale_xyz[0], head_ry * scale_xyz[1], head_rz * scale_xyz[2]),
            tile=TILE_HAIR,
            weights={"Head": 1.0},
            u_segs=26,
            v_segs=18,
        )

    if "scarf" in acc:
        mb.add_tube(
            [
                ((0, neck.y, neck.z - 0.048 * s), 0.128 * s, 0.116 * s),
                ((0, neck.y, neck.z + 0.042 * s), 0.120 * s, 0.108 * s),
            ],
            TILE_ACCENT1,
            [{"Chest": 0.5, "Neck": 0.5}, {"Chest": 0.2, "Neck": 0.8}],
            segs=20,
            fold_freq=5,
            fold_amp=0.04,
        )
        for sx_off, tail_l in ((0.040, 0.27), (-0.032, 0.20)):
            mb.add_curved_strand(
                [
                    (sx_off * s, neck.y - 0.098 * s, neck.z - 0.01 * s),
                    (sx_off * 1.05 * s, chest.y - 0.132 * s, chest.z + 0.04 * s - tail_l * 0.45 * s),
                    (sx_off * 0.95 * s, chest.y - 0.128 * s, chest.z + 0.04 * s - tail_l * s),
                ],
                [(0.032 * s, 0.015 * s), (0.036 * s, 0.015 * s), (0.028 * s, 0.012 * s)],
                TILE_ACCENT1,
                [{"Chest": 0.7, "Neck": 0.3}, {"Chest": 0.95, "Spine": 0.05}, {"Chest": 0.85, "Spine": 0.15}],
                segs=10,
            )

    if "elderly_hair" in acc:
        add_cranial_hair_cap((1.07, 1.01, 0.86), (0.034, 0.032))
        for sign_s in (-1.0, 1.0):
            mb.add_curved_strand(
                [
                    (hx + sign_s * head_rx * 0.62, hy - head_ry * 0.45, hc.z + head_rz * 0.68),
                    (hx + sign_s * head_rx * 0.98, hy - head_ry * 0.18, hc.z + head_rz * 0.34),
                    (hx + sign_s * head_rx * 1.02, hy + head_ry * 0.18, hc.z - head_rz * 0.05),
                ],
                [(0.022 * s, 0.012 * s), (0.024 * s, 0.015 * s), (0.016 * s, 0.012 * s)],
                TILE_HAIR,
                {"Head": 1.0},
                segs=10,
            )

    if "tousled_hair" in acc:
        # Frames crown, temples, and nape cleanly while letting Astra's tousled forehead bangs shine!
        add_cranial_hair_cap((1.11, 1.05, 0.92), (0.030, 0.038))
        for sign_s in (-1.0, 1.0):
            mb.add_curved_strand(
                [
                    (hx + sign_s * head_rx * 0.58, hy - head_ry * 0.52, hc.z + head_rz * 0.76),
                    (hx + sign_s * head_rx * 1.02, hy - head_ry * 0.22, hc.z + head_rz * 0.36),
                    (hx + sign_s * head_rx * 0.98, hy + head_ry * 0.15, hc.z - head_rz * 0.18),
                ],
                [(0.026 * s, 0.010 * s), (0.024 * s, 0.016 * s), (0.014 * s, 0.012 * s)],
                TILE_HAIR,
                {"Head": 1.0},
                segs=10,
            )

    if "neat_bob" in acc:
        add_cranial_hair_cap((1.12, 1.06, 0.94), (0.030, 0.034))
        for sign_s in (-1.0, 1.0):
            mb.add_curved_strand(
                [
                    (hx + sign_s * head_rx * 0.72, hy - head_ry * 0.35, hc.z + head_rz * 0.64),
                    (hx + sign_s * head_rx * 1.03, hy - head_ry * 0.16, hc.z + head_rz * 0.08),
                    (hx + sign_s * head_rx * 0.90, hy - head_ry * 0.12, hc.z - head_rz * 0.62),
                ],
                [(0.022 * s, 0.038 * s), (0.020 * s, 0.046 * s), (0.012 * s, 0.028 * s)],
                TILE_HAIR,
                [{"Head": 1.0}, {"Head": 0.92, "Neck": 0.08}, {"Head": 0.78, "Neck": 0.22}],
                segs=12,
            )

    if "tired_bun" in acc:
        add_cranial_hair_cap((1.10, 1.05, 0.90), (0.032, 0.034))
        mb.add_ellipsoid(
            center=(hx, hy + head_ry * 1.16, hc.z - 0.015 * s),
            radii=(0.052 * s, 0.048 * s, 0.050 * s),
            tile=TILE_HAIR,
            weights={"Head": 1.0},
            u_segs=18,
            v_segs=12,
        )
        for sign_s in (-1.0, 1.0):
            mb.add_curved_strand(
                [
                    (hx + sign_s * head_rx * 0.68, hy - head_ry * 0.42, hc.z + head_rz * 0.66),
                    (hx + sign_s * head_rx * 1.00, hy - head_ry * 0.18, hc.z + head_rz * 0.18),
                    (hx + sign_s * head_rx * 0.90, hy + head_ry * 0.20, hc.z - head_rz * 0.28),
                ],
                [(0.020 * s, 0.012 * s), (0.018 * s, 0.014 * s), (0.010 * s, 0.010 * s)],
                TILE_HAIR,
                {"Head": 1.0},
                segs=8,
            )

    if "clerk_hair" in acc:
        add_cranial_hair_cap((1.10, 1.05, 0.90), (0.032, 0.036))
        for sign_s in (-1.0, 1.0):
            mb.add_curved_strand(
                [
                    (hx + sign_s * head_rx * 0.58, hy - head_ry * 0.48, hc.z + head_rz * 0.72),
                    (hx + sign_s * head_rx * 0.98, hy - head_ry * 0.22, hc.z + head_rz * 0.30),
                    (hx + sign_s * head_rx * 0.94, hy + head_ry * 0.25, hc.z - head_rz * 0.22),
                ],
                [(0.022 * s, 0.010 * s), (0.020 * s, 0.014 * s), (0.014 * s, 0.012 * s)],
                TILE_HAIR,
                {"Head": 1.0},
                segs=8,
            )

    if "manager_hair" in acc:
        add_cranial_hair_cap((1.09, 1.05, 0.89), (0.034, 0.036))
        for sign_s in (-1.0, 1.0):
            mb.add_curved_strand(
                [
                    (hx + sign_s * head_rx * 0.62, hy - head_ry * 0.48, hc.z + head_rz * 0.72),
                    (hx + sign_s * head_rx * 0.98, hy - head_ry * 0.20, hc.z + head_rz * 0.36),
                    (hx + sign_s * head_rx * 1.00, hy + head_ry * 0.24, hc.z + head_rz * 0.02),
                ],
                [(0.024 * s, 0.008 * s), (0.022 * s, 0.010 * s), (0.016 * s, 0.008 * s)],
                TILE_HAIR,
                {"Head": 1.0},
                segs=8,
            )

    if "red_guest_hair" in acc:
        add_cranial_hair_cap((1.14, 1.08, 0.95), (0.030, 0.034))
        for sign_s in (-1.0, 1.0):
            mb.add_curved_strand(
                [
                    (hx + sign_s * head_rx * 0.68, hy - head_ry * 0.40, hc.z + head_rz * 0.72),
                    (hx + sign_s * head_rx * 1.04, hy - head_ry * 0.24, hc.z + head_rz * 0.14),
                    (hx + sign_s * head_rx * 0.98, hy - head_ry * 0.20, hc.z - head_rz * 0.75),
                    (hx + sign_s * head_rx * 0.86, hy - head_ry * 0.16, hc.z - head_rz * 1.50),
                ],
                [(0.026 * s, 0.022 * s), (0.026 * s, 0.034 * s), (0.022 * s, 0.028 * s), (0.010 * s, 0.014 * s)],
                TILE_HAIR,
                [{"Head": 1.0}, {"Head": 0.95, "Neck": 0.05}, {"Head": 0.65, "Chest": 0.35}, {"Head": 0.35, "Chest": 0.65}],
                segs=10,
            )
        mb.add_curved_strand(
            [
                (hx, hy + head_ry * 0.88, hc.z + head_rz * 0.35),
                (hx, hy + head_ry * 1.06, hc.z - head_rz * 0.65),
                (hx, hy + head_ry * 0.96, hc.z - head_rz * 1.80),
            ],
            [(0.092 * s, 0.030 * s), (0.095 * s, 0.028 * s), (0.070 * s, 0.018 * s)],
            TILE_HAIR,
            [{"Head": 1.0}, {"Head": 0.65, "Chest": 0.35}, {"Head": 0.25, "Chest": 0.75}],
            segs=12,
        )

    if "hood" in acc:
        add_cranial_hair_cap((1.04, 1.01, 0.86), (0.032, 0.028))
        mb.add_open_shell_hood(
            head_center=hc,
            head_radii=(head_rx, head_ry, head_rz),
            tile_outer=TILE_COAT,
            tile_inner=TILE_SHIRT,
            weights={"Head": 0.90, "Neck": 0.10},
            rim_open_az=1.24,
            brim_drop=0.05,
        )

    if "helmet" in acc:
        mb.add_open_shell_hood(
            head_center=hc,
            head_radii=(head_rx * 1.04, head_ry * 1.04, head_rz * 1.02),
            tile_outer=TILE_COAT,
            tile_inner=TILE_SHADOW,
            weights={"Head": 1.0},
            rim_open_az=1.20,
            brim_drop=0.0,
        )
        mb.add_curved_strand(
            [
                (hx - head_rx * 1.12, hy - head_ry * 0.68, hc.z + head_rz * 0.58),
                (hx, hy - head_ry * 1.28, hc.z + head_rz * 0.78),
                (hx + head_rx * 1.12, hy - head_ry * 0.68, hc.z + head_rz * 0.58),
            ],
            [(0.026 * s, 0.012 * s), (0.042 * s, 0.014 * s), (0.026 * s, 0.012 * s)],
            TILE_ACCENT2,
            {"Head": 1.0},
            segs=10,
        )

    if "backpack" in acc:
        mb.add_smooth_box(
            center=(0.0, chest.y + 0.188 * s, chest.z - 0.04 * s),
            dims=(0.27 * s, 0.145 * s, 0.34 * s),
            tile=TILE_ACCENT1,
            weights={"Chest": 0.75, "Spine": 0.25},
            bevel_frac=0.22,
            segs=3,
        )
        mb.add_smooth_box(
            center=(0.0, chest.y + 0.262 * s, chest.z - 0.11 * s),
            dims=(0.21 * s, 0.048 * s, 0.14 * s),
            tile=TILE_ACCENT1,
            weights={"Chest": 0.70, "Spine": 0.30},
            bevel_frac=0.25,
            segs=2,
        )
        for sx in (-1.0, 1.0):
            mb.add_curved_strand(
                [
                    (sx * 0.105 * s, neck.y + 0.04 * s, neck.z - 0.01 * s),
                    (sx * 0.118 * s, chest.y - 0.118 * s, chest.z + 0.04 * s),
                    (sx * 0.125 * s, spine.y - 0.095 * s, spine.z + 0.02 * s),
                ],
                [(0.020 * s, 0.010 * s), (0.022 * s, 0.010 * s), (0.018 * s, 0.009 * s)],
                TILE_ACCENT1,
                [{"Chest": 0.8, "Neck": 0.2}, {"Chest": 1.0}, {"Chest": 0.6, "Spine": 0.4}],
                segs=8,
            )

    if "outside_hood_shadow" in acc:
        # Tightly frames the uncanny sideways-glaring Astra face (1, 3) inside drenched dark hood!
        mb.add_open_shell_hood(
            head_center=hc,
            head_radii=(head_rx * 0.98, head_ry * 1.00, head_rz * 0.98),
            tile_outer=TILE_COAT,
            tile_inner=TILE_SHADOW,
            weights={"Head": 0.90, "Neck": 0.10},
            rim_open_az=1.00,
            brim_drop=0.06,
        )


def build_watcher_entity(mb, spec):
    """
    Drenched dark horror silhouette (entity_watcher.glb, 1.85m) with crouched stalking limbs
    and mustached half-shadowed sunken-stare Astra portrait face (2, 2)!
    """
    height = spec["height"]
    s = height / 1.85
    joints = {
        "hips": (0.0, 0.14 * s, 0.92 * s),
        "spine": (0.0, 0.03 * s, 1.16 * s),
        "chest": (0.0, -0.09 * s, 1.43 * s),
        "neck": (0.0, -0.20 * s, 1.55 * s),
        "head": (0.0, -0.28 * s, 1.56 * s),
        "head_top": (0.0, -0.28 * s, 1.81 * s),
        "shoulder_L": (0.23 * s, -0.09 * s, 1.50 * s),
        "shoulder_R": (-0.23 * s, -0.09 * s, 1.50 * s),
        "elbow_L": (0.46 * s, 0.02 * s, 1.78 * s),
        "elbow_R": (-0.46 * s, 0.02 * s, 1.78 * s),
        "hand_L": (0.40 * s, -0.30 * s, 0.86 * s),
        "hand_R": (-0.40 * s, -0.30 * s, 0.86 * s),
        "hip_L": (0.14 * s, 0.14 * s, 0.88 * s),
        "hip_R": (-0.14 * s, 0.14 * s, 0.88 * s),
        "knee_L": (0.34 * s, -0.16 * s, 0.68 * s),
        "knee_R": (-0.34 * s, -0.16 * s, 0.68 * s),
        "foot_L": (0.24 * s, 0.03 * s, 0.06 * s),
        "foot_R": (-0.24 * s, 0.03 * s, 0.06 * s),
        "scale": s,
        "head_scale": 1.0,
    }

    rings = [
        ((0.0, 0.16 * s, 0.72 * s), 0.17 * s, 0.11 * s, 0.0, 1.2),
        (joints["hips"], 0.15 * s, 0.095 * s, 0.0, 0.8),
        (joints["spine"], 0.135 * s, 0.088 * s, 0.0, 0.6),
        (joints["chest"], 0.215 * s, 0.105 * s, 0.0, 0.4),
        (joints["neck"], 0.095 * s, 0.072 * s, 0.0, 0.2),
    ]
    mb.add_tube(
        rings,
        TILE_SHADOW,
        [
            {"Hips": 0.6, "UpperLeg_L": 0.2, "UpperLeg_R": 0.2},
            {"Hips": 0.9, "Spine": 0.1},
            {"Hips": 0.15, "Spine": 0.75, "Chest": 0.10},
            {"Spine": 0.15, "Chest": 0.85},
            {"Chest": 0.65, "Neck": 0.35},
        ],
        segs=26,
        fold_freq=7,
        fold_amp=0.06,
    )

    for side, bu, bl in (("L", "UpperLeg_L", "LowerLeg_L"), ("R", "UpperLeg_R", "LowerLeg_R")):
        mb.add_limb_chain(
            joints[f"hip_{side}"],
            joints[f"knee_{side}"],
            joints[f"foot_{side}"],
            0.062 * s,
            0.045 * s,
            0.035 * s,
            TILE_SHADOW,
            bu,
            bl,
            segs=16,
            parent_bone="Hips",
        )
    add_sculpted_shoes(mb, joints, s, high_boot=False)

    for side, bu, bl in (("L", "UpperArm_L", "LowerArm_L"), ("R", "UpperArm_R", "LowerArm_R")):
        sign = 1.0 if side == "L" else -1.0
        sh_pt = Vector(joints[f"shoulder_{side}"])
        mb.add_ellipsoid(
            center=(sh_pt.x - sign * 0.015 * s, sh_pt.y, sh_pt.z),
            radii=(0.065 * s, 0.060 * s, 0.062 * s),
            tile=TILE_SHADOW,
            weights={"Chest": 0.45, bu: 0.55},
            u_segs=16,
            v_segs=12,
        )
        mb.add_limb_chain(
            sh_pt + Vector((-sign * 0.02 * s, 0.0, 0.0)),
            joints[f"elbow_{side}"],
            joints[f"hand_{side}"],
            0.050 * s,
            0.038 * s,
            0.030 * s,
            TILE_SHADOW,
            bu,
            bl,
            segs=16,
            parent_bone="Chest",
        )
    add_sculpted_hands(mb, joints, s, long_hands=True, pale_tips=True)

    mb.add_tube(
        [
            (joints["neck"], 0.074 * s, 0.064 * s),
            (joints["head"], 0.064 * s, 0.060 * s),
        ],
        TILE_SKIN,
        [{"Chest": 0.4, "Neck": 0.6}, {"Neck": 0.35, "Head": 0.65}],
        segs=16,
    )

    hx, hy, hz = joints["head"]
    hc = (hx, hy, hz + 0.11 * s)
    hr = (0.098 * s, 0.108 * s, 0.126 * s)
    mb.add_sculpted_head(hc, hr, spec, {"Head": 1.0})
    mb.add_open_shell_hood(
        head_center=hc,
        head_radii=hr,
        tile_outer=TILE_SHADOW,
        tile_inner=TILE_SHADOW,
        weights={"Head": 0.90, "Neck": 0.10},
        rim_open_az=1.16,
        brim_drop=0.06,
    )
    return joints


def author_animations(arm_obj, spec):
    """
    Author 5 embedded keyframed AnimationClips on the 14-bone Armature via NLA tracks:
        idle, walk, carry_basket, place_basket, lunge
    """
    bpy.context.scene.render.fps = 24
    arm_obj.animation_data_create()
    pb = arm_obj.pose.bones
    for b in pb:
        b.rotation_mode = "XYZ"

    is_watcher = spec.get("special") == "watcher"
    s = spec["height"] / 1.72

    def reset_pose():
        for b in pb:
            b.location = (0.0, 0.0, 0.0)
            b.rotation_euler = (0.0, 0.0, 0.0)
            b.scale = (1.0, 1.0, 1.0)

    def key_pose(action, frame, rot_dict, hips_loc=None):
        arm_obj.animation_data.action = action
        reset_pose()
        if hips_loc is not None:
            pb["Hips"].location = hips_loc
            pb["Hips"].keyframe_insert(data_path="location", frame=frame)
        else:
            pb["Hips"].keyframe_insert(data_path="location", frame=frame)
        for bname in BONE_NAMES:
            rx, ry, rz = rot_dict.get(bname, (0.0, 0.0, 0.0))
            pb[bname].rotation_euler = (rx, ry, rz)
            pb[bname].keyframe_insert(data_path="rotation_euler", frame=frame)

    def finalize_nla(clip_name, action):
        for fc in action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"
                kp.handle_left_type = "AUTO_CLAMPED"
                kp.handle_right_type = "AUTO_CLAMPED"
        track = arm_obj.animation_data.nla_tracks.new()
        track.name = clip_name
        strip = track.strips.new(clip_name, int(action.frame_range[0]), action)
        strip.name = clip_name

    elb_idle = 0.16 if is_watcher else 0.42
    uarm_idle_x = 0.05 if is_watcher else 0.08
    uarm_idle_z = 0.02 if is_watcher else 0.02

    # 1. IDLE (48 frames = 2.0s seamless loop)
    act_idle = bpy.data.actions.new("idle")
    idle_keys = [
        (
            0,
            {
                "Hips": (0.0, 0.0, 0.010),
                "Spine": (0.015, 0.0, -0.008),
                "Chest": (0.018, 0.008, 0.0),
                "Neck": (0.010, -0.015, 0.0),
                "Head": (-0.012, -0.025, 0.010),
                "UpperArm_L": (uarm_idle_x, 0.0, uarm_idle_z),
                "LowerArm_L": (elb_idle, 0.0, -0.09),
                "UpperArm_R": (uarm_idle_x + 0.02, 0.0, -uarm_idle_z),
                "LowerArm_R": (elb_idle + 0.03, 0.0, 0.09),
                "UpperLeg_L": (0.02, 0.0, 0.0),
                "LowerLeg_L": (-0.04, 0.0, 0.0),
                "UpperLeg_R": (-0.01, 0.0, 0.0),
                "LowerLeg_R": (-0.02, 0.0, 0.0),
            },
            (0.0, 0.0, 0.0),
        ),
        (
            16,
            {
                "Hips": (0.0, 0.0, -0.008),
                "Spine": (-0.012, 0.0, 0.008),
                "Chest": (-0.018, -0.010, 0.0),
                "Neck": (-0.008, 0.018, 0.0),
                "Head": (0.015, 0.032, -0.012),
                "UpperArm_L": (uarm_idle_x + 0.03, 0.0, uarm_idle_z + 0.015),
                "LowerArm_L": (elb_idle + 0.04, 0.0, -0.10),
                "UpperArm_R": (uarm_idle_x - 0.01, 0.0, -uarm_idle_z - 0.015),
                "LowerArm_R": (elb_idle - 0.02, 0.0, 0.10),
                "UpperLeg_L": (0.01, 0.0, 0.0),
                "LowerLeg_L": (-0.03, 0.0, 0.0),
                "UpperLeg_R": (0.01, 0.0, 0.0),
                "LowerLeg_R": (-0.03, 0.0, 0.0),
            },
            (0.0, 0.004 * s, 0.0),
        ),
        (
            32,
            {
                "Hips": (0.0, 0.0, 0.004),
                "Spine": (0.006, 0.0, -0.004),
                "Chest": (0.008, 0.004, 0.0),
                "Neck": (0.004, 0.010, 0.008),
                "Head": (-0.006, 0.012, 0.016),
                "UpperArm_L": (uarm_idle_x + 0.01, 0.0, uarm_idle_z + 0.008),
                "LowerArm_L": (elb_idle + 0.02, 0.0, -0.09),
                "UpperArm_R": (uarm_idle_x + 0.03, 0.0, -uarm_idle_z - 0.008),
                "LowerArm_R": (elb_idle + 0.05, 0.0, 0.09),
                "UpperLeg_L": (0.015, 0.0, 0.0),
                "LowerLeg_L": (-0.035, 0.0, 0.0),
                "UpperLeg_R": (-0.005, 0.0, 0.0),
                "LowerLeg_R": (-0.025, 0.0, 0.0),
            },
            (0.0, 0.001 * s, 0.0),
        ),
    ]
    for fr, rd, hl in idle_keys:
        key_pose(act_idle, fr, rd, hl)
    key_pose(act_idle, 48, idle_keys[0][1], idle_keys[0][2])
    finalize_nla("idle", act_idle)

    # 2. WALK (28 frames)
    act_walk = bpy.data.actions.new("walk")
    walk_phases = [
        (0, 0.36, -0.10, -0.32, -0.22, -0.22, 0.34, 0.28, 0.54, -0.012 * s, 0.032, 0.045),
        (7, 0.14, -0.24, -0.06, -0.68, -0.06, 0.38, 0.10, 0.44, -0.022 * s, 0.018, 0.020),
        (14, -0.32, -0.22, 0.36, -0.10, 0.28, 0.54, -0.22, 0.34, -0.012 * s, -0.032, -0.045),
        (21, -0.06, -0.68, 0.14, -0.24, 0.10, 0.44, -0.06, 0.38, -0.022 * s, -0.018, -0.020),
        (28, 0.36, -0.10, -0.32, -0.22, -0.22, 0.34, 0.28, 0.54, -0.012 * s, 0.032, 0.045),
    ]
    for fr, llu, lll, lru, lrl, alu, all_, aru, arl, hy_off, hrz, cry in walk_phases:
        key_pose(
            act_walk,
            fr,
            {
                "Hips": (0.02, -cry * 0.6, hrz),
                "Spine": (0.035, cry * 0.4, -hrz * 0.5),
                "Chest": (0.035, cry, 0.0),
                "Neck": (-0.02, -cry * 0.4, 0.0),
                "Head": (-0.02, -cry * 0.3, 0.0),
                "UpperArm_L": (alu, 0.0, uarm_idle_z),
                "LowerArm_L": (all_, 0.0, -0.08),
                "UpperArm_R": (aru, 0.0, -uarm_idle_z),
                "LowerArm_R": (arl, 0.0, 0.08),
                "UpperLeg_L": (llu, 0.0, 0.0),
                "LowerLeg_L": (lll, 0.0, 0.0),
                "UpperLeg_R": (lru, 0.0, 0.0),
                "LowerLeg_R": (lrl, 0.0, 0.0),
            },
            (0.0, hy_off, 0.0),
        )
    finalize_nla("walk", act_walk)

    # 3. CARRY_BASKET (28 frames)
    act_carry = bpy.data.actions.new("carry_basket")
    for fr, llu, lll, lru, lrl, alu, all_, aru, _arl, hy_off, hrz, cry in walk_phases:
        sway_r = aru * 0.12
        key_pose(
            act_carry,
            fr,
            {
                "Hips": (0.02, -cry * 0.5, hrz),
                "Spine": (0.04, cry * 0.35, -0.025),
                "Chest": (0.04, cry * 0.7, -0.02),
                "Neck": (-0.02, -cry * 0.35, 0.015),
                "Head": (-0.02, -cry * 0.25, 0.01),
                "UpperArm_L": (alu, 0.0, uarm_idle_z),
                "LowerArm_L": (all_, 0.0, -0.08),
                "UpperArm_R": (0.26 + sway_r, 0.0, 0.14),
                "LowerArm_R": (1.22 - sway_r * 0.6, 0.0, 0.20),
                "UpperLeg_L": (llu, 0.0, 0.0),
                "LowerLeg_L": (lll, 0.0, 0.0),
                "UpperLeg_R": (lru, 0.0, 0.0),
                "LowerLeg_R": (lrl, 0.0, 0.0),
            },
            (0.0, hy_off, 0.0),
        )
    finalize_nla("carry_basket", act_carry)

    # 4. PLACE_BASKET (24 frames)
    act_place = bpy.data.actions.new("place_basket")
    key_pose(
        act_place,
        0,
        {
            "Spine": (0.03, 0.0, 0.0),
            "Chest": (0.03, 0.0, 0.0),
            "UpperArm_L": (0.12, 0.0, uarm_idle_z),
            "LowerArm_L": (0.42, 0.0, -0.10),
            "UpperArm_R": (0.28, 0.0, 0.14),
            "LowerArm_R": (1.18, 0.0, 0.18),
        },
    )
    key_pose(
        act_place,
        10,
        {
            "Spine": (0.16, 0.0, 0.0),
            "Chest": (0.18, -0.06, 0.0),
            "Neck": (0.06, 0.03, 0.0),
            "Head": (0.08, 0.03, 0.0),
            "UpperArm_L": (0.56, 0.0, -0.12),
            "LowerArm_L": (0.58, 0.0, -0.16),
            "UpperArm_R": (0.88, 0.0, 0.18),
            "LowerArm_R": (0.48, 0.0, 0.16),
            "UpperLeg_L": (0.05, 0.0, 0.0),
            "LowerLeg_L": (-0.09, 0.0, 0.0),
            "UpperLeg_R": (-0.04, 0.0, 0.0),
            "LowerLeg_R": (-0.05, 0.0, 0.0),
        },
        (0.0, -0.015 * s, 0.0),
    )
    key_pose(act_place, 24, idle_keys[0][1], idle_keys[0][2])
    finalize_nla("place_basket", act_place)

    # 5. LUNGE (16 frames)
    act_lunge = bpy.data.actions.new("lunge")
    lunge_phases = [
        (0, 0.52, -0.18, -0.44, -0.35, 1.12, 0.52, 0.92, 0.68, 0.14, -0.025 * s),
        (4, 0.18, -0.32, -0.10, -0.85, 1.02, 0.60, 1.04, 0.58, 0.18, -0.040 * s),
        (8, -0.44, -0.35, 0.52, -0.18, 0.92, 0.68, 1.12, 0.52, -0.14, -0.025 * s),
        (12, -0.10, -0.85, 0.18, -0.32, 1.04, 0.58, 1.02, 0.60, -0.18, -0.040 * s),
        (16, 0.52, -0.18, -0.44, -0.35, 1.12, 0.52, 0.92, 0.68, 0.14, -0.025 * s),
    ]
    uarm_lunge_scale = 0.45 if is_watcher else 1.0
    for fr, llu, lll, lru, lrl, alu, all_, aru, arl, h_tilt, hy_off in lunge_phases:
        key_pose(
            act_lunge,
            fr,
            {
                "Hips": (0.10, 0.0, h_tilt * 0.25),
                "Spine": (0.30, 0.0, -h_tilt * 0.15),
                "Chest": (0.28, h_tilt * 0.35, 0.0),
                "Neck": (0.12, 0.0, h_tilt * 0.4),
                "Head": (-0.24, -h_tilt * 0.25, h_tilt),
                "UpperArm_L": (alu * uarm_lunge_scale, 0.0, -0.14),
                "LowerArm_L": (all_ * uarm_lunge_scale, 0.0, -0.18),
                "UpperArm_R": (aru * uarm_lunge_scale, 0.0, 0.14),
                "LowerArm_R": (arl * uarm_lunge_scale, 0.0, 0.18),
                "UpperLeg_L": (llu, 0.0, 0.0),
                "LowerLeg_L": (lll, 0.0, 0.0),
                "UpperLeg_R": (lru, 0.0, 0.0),
                "LowerLeg_R": (lrl, 0.0, 0.0),
            },
            (0.0, hy_off, 0.0),
        )
    finalize_nla("lunge", act_lunge)

    arm_obj.animation_data.action = None
    reset_pose()


# Exact V3.2 12-Character Specs with Astra Portrait Tiles + Astra Macro Clothing Fabrics:
CHARACTERS = [
    # --- HUMANS (Rows 0-1) ---
    {
        "filename": "customer_wattan.glb",
        "astra_tile": (3, 1),  # Elderly grey-haired Bapak, natural warm tired eyes
        "height": 1.68,
        "stoop": 0.85,
        "garment": "raincoat_long",
        "hair_rgb": (0.38, 0.38, 0.40),
        "coat_rgb": (0.64, 0.56, 0.42),         # Wet Raincoat (0, top) warm beige-tan trenchcoat
        "coat_pattern": "photo_raincoat",
        "coat_rough": 0.34,
        "shirt_rgb": (0.46, 0.42, 0.36),
        "shirt_pattern": "photo_knit",
        "pants_rgb": (0.18, 0.17, 0.17),        # Pinstripe Wool (0, bottom) dark trousers
        "pants_pattern": "photo_suit",
        "pants_extra": {"pinstripe_boost": 0.045},
        "shoes_rgb": (0.21, 0.14, 0.10),
        "accent1_rgb": (0.58, 0.23, 0.16),      # Knit Sweater (1, bottom) rust-terracotta scarf
        "accent1_pattern": "photo_knit",
        "accent1_rough": 0.86,
        "accent1_extra": {"alt_rgb": (0.76, 0.58, 0.36), "sub_box": (0.12, 0.12, 0.72, 0.72)},
        "accessories": ["scarf", "elderly_hair"],
    },
    {
        "filename": "customer_delivery.glb",
        "astra_tile": (0, 1),  # Young night courier man, natural human face
        "height": 1.78,
        "stoop": 0.10,
        "shoulder_w": 0.208,
        "garment": "delivery_vest",
        "hair_rgb": (0.09, 0.08, 0.08),
        "coat_rgb": (0.86, 0.36, 0.08),         # Wet Raincoat shell gloss on helmet
        "coat_pattern": "photo_raincoat",
        "coat_rough": 0.26,
        "shirt_rgb": (0.24, 0.27, 0.30),        # Dark-slate Ripstop courier sleeves with reflective band!
        "shirt_pattern": "photo_ripstop_reflective",
        "shirt_rough": 0.56,
        "pants_rgb": (0.20, 0.22, 0.25),        # Ripstop cargo pants
        "pants_pattern": "photo_ripstop",
        "shoes_rgb": (0.15, 0.14, 0.14),
        "accent1_rgb": (0.90, 0.40, 0.07),      # Courier orange Ripstop Jacket + crisp silver reflective stripe!
        "accent1_pattern": "photo_ripstop_reflective",
        "accent1_rough": 0.52,
        "accent2_rgb": (0.12, 0.15, 0.19),
        "accent2_pattern": "leather",
        "accent2_rough": 0.20,
        "metallic": 0.12,
        "accessories": ["helmet"],
    },
    {
        "filename": "customer_mother.glb",
        "astra_tile": (3, 0),  # Older tired Indonesian Ibu/mother, natural human face
        "height": 1.65,
        "stoop": 0.40,
        "shoulder_w": 0.174,
        "garment": "coat_mid",
        "hair_rgb": (0.10, 0.08, 0.08),
        "coat_rgb": (0.33, 0.39, 0.47),         # Heavy Knit Cardigan (1, bottom) muted slate-blue
        "coat_pattern": "photo_knit",
        "coat_rough": 0.80,
        "shirt_rgb": (0.24, 0.25, 0.28),
        "shirt_pattern": "photo_knit",
        "pants_rgb": (0.15, 0.16, 0.19),        # Dark wool skirt/pants
        "pants_pattern": "photo_suit",
        "pants_extra": {"pinstripe_boost": 0.03},
        "shoes_rgb": (0.14, 0.13, 0.13),
        "accessories": ["tired_bun"],
    },
    {
        "filename": "customer_child.glb",
        "astra_tile": (1, 0),  # Young gentle human face
        "height": 1.05,
        "stoop": 0.05,
        "shoulder_w": 0.188,
        "head_scale": 1.22,
        "garment": "child_raincoat",
        "hair_rgb": (0.09, 0.08, 0.08),
        "coat_rgb": (0.92, 0.73, 0.11),         # Wet Raincoat (0, top) bright yellow slicker + glistening droplets!
        "coat_pattern": "photo_raincoat",
        "coat_rough": 0.26,
        "shirt_rgb": (0.74, 0.60, 0.12),
        "shirt_pattern": "photo_knit",
        "pants_rgb": (0.18, 0.22, 0.30),
        "pants_pattern": "photo_ripstop",
        "shoes_rgb": (0.86, 0.67, 0.10),
        "shoes_rough": 0.28,
        "accessories": ["hood"],
    },
    # --- ANOMALIES & HORROR ENTITIES (Rows 2-3) ---
    {
        "filename": "customer_student.glb",
        "astra_tile": (0, 2),  # Tousled-hair young student with uncanny sideways eye-dart!
        "height": 1.72,
        "stoop": 0.30,
        "garment": "hoodie_jacket",
        "hair_rgb": (0.08, 0.08, 0.09),
        "hair_rough": 0.34,
        "coat_rgb": (0.14, 0.19, 0.30),         # Heavy Knit Fleece (1, bottom) deep navy hoodie
        "coat_pattern": "photo_knit",
        "coat_rough": 0.78,
        "shirt_rgb": (0.82, 0.84, 0.86),
        "shirt_pattern": "photo_knit",
        "pants_rgb": (0.13, 0.15, 0.20),        # Dark wool trousers
        "pants_pattern": "photo_suit",
        "pants_extra": {"pinstripe_boost": 0.035},
        "shoes_rgb": (0.18, 0.19, 0.22),
        "accent1_rgb": (0.22, 0.25, 0.29),      # Stitched Ripstop backpack
        "accent1_pattern": "photo_ripstop",
        "accent1_rough": 0.74,
        "accessories": ["tousled_hair", "backpack"],
    },
    {
        "filename": "customer_polite.glb",
        "astra_tile": (1, 2),  # Young woman with subtle uncanny too-wide eerie smile!
        "height": 1.67,
        "stoop": 0.0,
        "shoulder_w": 0.174,
        "garment": "polite_raincoat",
        "damp_face": True,
        "skin_rough": 0.34,
        "hair_rgb": (0.07, 0.07, 0.08),
        "hair_rough": 0.28,
        "coat_rgb": (0.85, 0.83, 0.78),         # Wet Raincoat (0, top) pale damp off-white + mossy wet-hem stain!
        "coat_pattern": "photo_raincoat",
        "coat_rough": 0.26,
        "coat_extra": {
            "hem_stain_rgb": (0.09, 0.23, 0.12),
            "hem_height": 0.30,
        },
        "shirt_rgb": (0.82, 0.80, 0.75),
        "shirt_pattern": "photo_ripstop",
        "pants_rgb": (0.13, 0.14, 0.16),
        "pants_pattern": "photo_suit",
        "pants_extra": {"pinstripe_boost": 0.03},
        "shoes_rgb": (0.11, 0.14, 0.12),
        "shoes_rough": 0.26,
        "accessories": ["neat_bob"],
    },
    {
        "filename": "entity_clerk.glb",
        "astra_tile": (0, 3),  # Young clerk with tilted dead-eyed half-lidded stare!
        "height": 1.75,
        "stoop": 0.0,
        "garment": "clerk_vest",
        "face_rough": 0.38,
        "hair_rgb": (0.08, 0.08, 0.09),
        "coat_rgb": (0.08, 0.54, 0.55),         # Ripstop Work Uniform (1, top) teal store vest
        "coat_pattern": "photo_ripstop",
        "coat_rough": 0.62,
        "shirt_rgb": (0.88, 0.90, 0.92),        # Crisp white shirt weave
        "shirt_pattern": "photo_suit",
        "shirt_extra": {"sub_box": (0.20, 0.20, 0.70, 0.70), "pinstripe_boost": 0.02},
        "pants_rgb": (0.13, 0.14, 0.17),
        "pants_pattern": "photo_suit",
        "pants_extra": {"pinstripe_boost": 0.04},
        "shoes_rgb": (0.10, 0.10, 0.12),
        "accent1_rgb": (0.06, 0.40, 0.43),      # Ripstop Work Uniform deep-teal store apron
        "accent1_pattern": "photo_ripstop",
        "accent1_rough": 0.66,
        "accent2_rgb": (0.94, 0.95, 0.95),
        "accent2_pattern": "badge",
        "accent2_extra": {"stripe_rgb": (0.06, 0.52, 0.54)},
        "accessories": ["clerk_hair"],
    },
    {
        "filename": "entity_red_guest.glb",
        "astra_tile": (3, 2),  # Woman with eerie pale reflective Night-Vision tapetum eyes!
        "height": 1.74,
        "stoop": 0.15,
        "shoulder_w": 0.176,
        "garment": "crimson_coat",
        "damp_face": True,
        "skin_rough": 0.36,
        "hair_rgb": (0.06, 0.05, 0.06),
        "hair_rough": 0.26,
        "coat_rgb": (0.56, 0.06, 0.08),         # Wet Raincoat (0, top) deep crimson wet trenchcoat + real rain droplets!
        "coat_pattern": "photo_raincoat",
        "coat_rough": 0.26,
        "shirt_rgb": (0.24, 0.04, 0.06),
        "shirt_pattern": "photo_suit",
        "pants_rgb": (0.08, 0.06, 0.07),
        "pants_pattern": "photo_suit",
        "shoes_rgb": (0.08, 0.05, 0.06),
        "shoes_rough": 0.26,
        "long_hands": True,
        "accessories": ["red_guest_hair"],
    },
    {
        "filename": "entity_watcher.glb",
        "astra_tile": (2, 2),  # Mustached man with eerie half-shadowed sunken stare!
        "special": "watcher",
        "height": 1.85,
        "gaunt_head": True,
        "damp_face": True,
        "drenched_shadow": True,
        "hair_rgb": (0.06, 0.06, 0.07),
        "coat_rgb": (0.07, 0.08, 0.09),
        "coat_pattern": "photo_raincoat",
        "shirt_rgb": (0.06, 0.07, 0.08),
        "shirt_pattern": "photo_suit",
        "pants_rgb": (0.06, 0.07, 0.08),
        "pants_pattern": "photo_suit",
        "shoes_rgb": (0.04, 0.05, 0.06),
        "shadow_rgb": (0.07, 0.08, 0.10),       # Drenched Raincoat (0, top) midnight charcoal/black with wet sheen!
        "shadow_pattern": "photo_raincoat",
        "shadow_rough": 0.26,
    },
    {
        "filename": "entity_outside.glb",
        "astra_tile": (1, 3),  # Uncanny sideways-glaring night figure!
        "face_oval_rx": 0.265,
        "face_oval_ry": 0.365,
        "face_oval_vc": 0.485,
        "height": 2.25,
        "stoop": 0.08,
        "shoulder_w": 0.205,
        "gaunt_head": True,
        "damp_face": True,
        "drenched_shadow": True,
        "garment": "overcoat_long",
        "skin_rough": 0.34,
        "hair_rgb": (0.06, 0.06, 0.07),
        "coat_rgb": (0.08, 0.09, 0.11),         # Drenched Raincoat (0, top) midnight charcoal/black + water beads!
        "coat_pattern": "photo_raincoat",
        "coat_rough": 0.25,
        "shirt_rgb": (0.06, 0.07, 0.08),
        "shirt_pattern": "photo_suit",
        "pants_rgb": (0.06, 0.07, 0.09),
        "pants_pattern": "photo_suit",
        "shoes_rgb": (0.05, 0.05, 0.06),
        "shadow_rgb": (0.06, 0.07, 0.08),
        "shadow_pattern": "photo_raincoat",
        "shadow_rough": 0.28,
        "long_hands": True,
        "accessories": ["outside_hood_shadow"],
    },
    {
        "filename": "entity_unfolder.glb",
        "astra_tile": (3, 3),  # Gaunt figure with milky-white blind tapetum eyes & hollow sockets!
        "height": 2.35,
        "stoop": 0.38,
        "shoulder_w": 0.162,
        "hip_w": 0.082,
        "thin": 0.72,
        "arm_len_mult": 1.24,
        "gaunt_head": True,
        "garment": "tattered_coat",
        "hair_rgb": (0.30, 0.30, 0.32),
        "coat_rgb": (0.09, 0.10, 0.11),         # Dark Pinstripe Wool (0, bottom) midnight charcoal + wet sheen!
        "coat_pattern": "photo_suit",
        "coat_rough": 0.38,
        "coat_extra": {"pinstripe_boost": 0.055, "tattered_hem": True},
        "shirt_rgb": (0.06, 0.07, 0.08),
        "shirt_pattern": "photo_suit",
        "pants_rgb": (0.06, 0.07, 0.08),
        "pants_pattern": "photo_suit",
        "shoes_rgb": (0.05, 0.05, 0.06),
        "long_hands": True,
        "accessories": ["elderly_hair"],
    },
    {
        "filename": "boss_manager.glb",
        "astra_tile": (2, 3),  # Corporate manager in wireframe glasses with uncanny eerie wide smile!
        "height": 2.30,
        "stoop": 0.0,
        "shoulder_w": 0.168,
        "arm_len_mult": 1.15,
        "gaunt_head": True,
        "garment": "manager_suit",
        "face_rough": 0.42,
        "hair_rgb": (0.08, 0.08, 0.09),
        "hair_rough": 0.32,
        "coat_rgb": (0.11, 0.15, 0.18),         # Tailored Dark Pinstripe Suit (0, bottom) rich crisp contrast!
        "coat_pattern": "photo_suit",
        "coat_rough": 0.54,
        "coat_extra": {"pinstripe_boost": 0.095},
        "shirt_rgb": (0.90, 0.92, 0.94),
        "shirt_pattern": "photo_suit",
        "shirt_extra": {"sub_box": (0.20, 0.20, 0.70, 0.70), "pinstripe_boost": 0.02},
        "pants_rgb": (0.10, 0.14, 0.17),        # Matching Pinstripe Suit trousers!
        "pants_pattern": "photo_suit",
        "pants_extra": {"pinstripe_boost": 0.085},
        "shoes_rgb": (0.06, 0.06, 0.07),
        "shoes_rough": 0.24,
        "accent2_rgb": (0.86, 0.89, 0.92),
        "accent2_pattern": "badge",
        "accent2_extra": {"silver_plate": True},
        "metallic": 0.12,
        "shadow_rgb": (0.06, 0.09, 0.13),
        "shadow_pattern": "photo_suit",
        "long_hands": True,
        "accessories": ["manager_hair"],
    },
]


def export_character(spec):
    clear_scene()
    name = os.path.splitext(spec["filename"])[0]
    mat = build_pbr_material(name, spec)
    mb = MeshBuilder()

    if spec.get("special") == "watcher":
        joints = build_watcher_entity(mb, spec)
    else:
        joints = compute_standard_joints(
            height=spec["height"],
            stoop=spec.get("stoop", 0.0),
            shoulder_w=spec.get("shoulder_w", 0.19),
            hip_w=spec.get("hip_w", 0.102),
            arm_len_mult=spec.get("arm_len_mult", 1.0),
            head_scale=spec.get("head_scale", 1.0),
        )
        build_humanoid_body(mb, joints, spec)

    mesh_obj = mb.finalize(name, mat)
    arm_obj = build_armature(name, joints)

    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj

    zs = [v.co.z for v in mesh_obj.data.vertices]
    min_z = min(zs)
    if abs(min_z) > 1e-4:
        for v in mesh_obj.data.vertices:
            v.co.z -= min_z
        bpy.context.view_layer.objects.active = arm_obj
        bpy.ops.object.mode_set(mode="EDIT")
        for b in arm_obj.data.edit_bones:
            b.head.z -= min_z
            b.tail.z -= min_z
        bpy.ops.object.mode_set(mode="OBJECT")

    author_animations(arm_obj, spec)

    out_path = os.path.join(OUT_DIR, spec["filename"])
    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_image_quality=88,
        export_skins=True,
        export_def_bones=False,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_optimize_animation_size=True,
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    max_z = max(v.co.z for v in mesh_obj.data.vertices)
    tris = sum(len(p.vertices) - 2 for p in mesh_obj.data.polygons)
    print(
        f"[EXPORTED V3.2] {spec['filename']:24s} | astra={spec['astra_tile']} | tris={tris:5d} | height={max_z:.2f}m | size={size_kb:6.1f} KB"
    )


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for spec in CHARACTERS:
        export_character(spec)
    print(f"Done! Exported {len(CHARACTERS)} V3.2 Astra-Fabric+Portrait models to {OUT_DIR}")


if __name__ == "__main__":
    main()
