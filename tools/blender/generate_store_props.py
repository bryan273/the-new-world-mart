"""
Procedural Blender 4.3.2 Store Props, Furniture & Retail Item Generator
for THE NEW WORLD MART V2 Overhaul.

Exports 28 distinct, beveled, multi-part, UV-textured PBR .glb models into:
    C:/Users/bryan/Documents/WebGames/the-new-world-mart/public/models/props/

Coordinate & Material Conventions:
    - Authored in glTF Y-up space (X = right, Y = up with Y_min = 0.0, Z = front +Z)
      and transformed via proper rigid rotation (gx, gy, gz) -> Blender (gx, -gz, gy)
      before exporting with export_yup=True.
    - Every model is strictly grounded at Y_min = 0.0, centered on X = 0 and Z = 0,
      and faces +Z (or symmetric).
    - Every material strictly enforces metallicFactor <= 0.32.
    - Compact 256x256 4x4-tile procedural PBR textures (Albedo + Sobel Normal + Roughness)
      keep all 28 .glb files well within the <= 5.5 MB combined budget.
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import numpy as np

OUT_DIR = r"C:\Users\bryan\Documents\WebGames\the-new-world-mart\public\models\props"

# 4x4 UV Atlas Tiles (col, row), each 64x64 inside a 256x256 texture
T_MAIN = (0, 0)      # Primary chassis / body surface
T_SEC = (1, 0)       # Secondary body / trim / counter / cap
T_DARK = (2, 0)      # Dark rubber / shadow / cavity / base
T_METAL = (3, 0)     # Brushed stainless / chrome / aluminum (metallic <= 0.32)
T_ACCENT1 = (0, 1)   # Brand teal / crimson / safety orange / warm highlight
T_ACCENT2 = (1, 1)   # Secondary accent (gold / yellow / blue / green)
T_SPECIAL1 = (2, 1)  # Pegboard / louvers / hazard stripes / wood / weave
T_SPECIAL2 = (3, 1)  # Price strip / rubber belt / twine / tape / strap
T_GRAPHIC1 = (0, 2)  # Front product label / screen / dial / tag
T_GRAPHIC2 = (1, 2)  # Barcode / keypad / secondary graphic / back label
T_WARM = (2, 2)      # Bread crust / cardboard / wood / kraft paper
T_PALE = (3, 2)      # Cream / white / insulated cyan tub / paper / crumb
T_GLOW = (0, 3)      # Emissive header / LED / laser / phosphor / amber dial


# Mini 3x5 pixel bitmap glyphs (row top-to-bottom) for crisp procedural labels
FONT_3X5 = {
    "A": ["010", "101", "111", "101", "101"],
    "B": ["110", "101", "110", "101", "110"],
    "C": ["011", "100", "100", "100", "011"],
    "D": ["110", "101", "101", "101", "110"],
    "E": ["111", "100", "110", "100", "111"],
    "F": ["111", "100", "110", "100", "100"],
    "G": ["011", "100", "101", "101", "011"],
    "H": ["101", "101", "111", "101", "101"],
    "I": ["111", "010", "010", "010", "111"],
    "J": ["001", "001", "001", "101", "010"],
    "K": ["101", "101", "110", "101", "101"],
    "L": ["100", "100", "100", "100", "111"],
    "M": ["101", "111", "111", "101", "101"],
    "N": ["101", "111", "111", "111", "101"],
    "O": ["010", "101", "101", "101", "010"],
    "P": ["110", "101", "110", "100", "100"],
    "Q": ["010", "101", "101", "011", "001"],
    "R": ["110", "101", "110", "101", "101"],
    "S": ["011", "100", "010", "001", "110"],
    "T": ["111", "010", "010", "010", "010"],
    "U": ["101", "101", "101", "101", "011"],
    "V": ["101", "101", "101", "010", "010"],
    "W": ["101", "101", "111", "111", "101"],
    "X": ["101", "101", "010", "101", "101"],
    "Y": ["101", "101", "010", "010", "010"],
    "Z": ["111", "001", "010", "100", "111"],
    "0": ["111", "101", "101", "101", "111"],
    "1": ["010", "110", "010", "010", "111"],
    "2": ["111", "001", "111", "100", "111"],
    "3": ["111", "001", "011", "001", "111"],
    "4": ["101", "101", "111", "001", "001"],
    "5": ["111", "100", "111", "001", "111"],
    "6": ["111", "100", "111", "101", "111"],
    "7": ["111", "001", "010", "010", "010"],
    "8": ["111", "101", "111", "101", "111"],
    "9": ["111", "101", "111", "001", "111"],
    ":": ["000", "010", "000", "010", "000"],
    "-": ["000", "000", "111", "000", "000"],
    "$": ["011", "110", "010", "011", "110"],
    " ": ["000", "000", "000", "000", "000"],
}


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def tile_uv_bounds(tile, pad=0.016):
    col, row = tile
    u0 = col * 0.25 + pad
    u1 = (col + 1) * 0.25 - pad
    v0 = row * 0.25 + pad
    v1 = (row + 1) * 0.25 - pad
    return u0, v0, u1, v1


def draw_text_on_tile(buf_rgb, text, px, py_top, color, scale=1):
    """Stamp crisp 3x5 bitmap text onto a tile array (row 0 = bottom in Blender UV, so flip Y)."""
    h, w, _ = buf_rgb.shape
    cx = px
    for ch in text.upper():
        glyph = FONT_3X5.get(ch, FONT_3X5[" "])
        for gy, row_str in enumerate(glyph):
            for gx, bit in enumerate(row_str):
                if bit == "1":
                    for sy in range(scale):
                        for sx in range(scale):
                            ix = cx + gx * scale + sx
                            # py_top is measured from top of tile (visual reading order)
                            iy = (h - 1) - (py_top + gy * scale + sy)
                            if 0 <= ix < w and 0 <= iy < h:
                                buf_rgb[iy, ix, 0] = color[0]
                                buf_rgb[iy, ix, 1] = color[1]
                                buf_rgb[iy, ix, 2] = color[2]
        cx += 4 * scale


def make_smooth_noise(h, w, seed, grid_size=8):
    rng = np.random.default_rng(seed)
    gh = max(2, grid_size + 1)
    gw = max(2, grid_size + 1)
    grid = rng.random((gh, gw), dtype=np.float32)
    ys = np.linspace(0, gh - 1.001, h, dtype=np.float32)
    xs = np.linspace(0, gw - 1.001, w, dtype=np.float32)
    yi = ys.astype(np.int32)
    xi = xs.astype(np.int32)
    yf = (ys - yi)[:, None]
    xf = (xs - xi)[None, :]
    # Smoothstep interpolation for artifact-free gradients & compact PNG size
    yf = yf * yf * (3.0 - 2.0 * yf)
    xf = xf * xf * (3.0 - 2.0 * xf)
    v00 = grid[yi[:, None], xi[None, :]]
    v10 = grid[yi[:, None], xi[None, :] + 1]
    v01 = grid[yi[:, None] + 1, xi[None, :]]
    v11 = grid[yi[:, None] + 1, xi[None, :] + 1]
    return (v00 * (1.0 - xf) + v10 * xf) * (1.0 - yf) + (v01 * (1.0 - xf) + v11 * xf) * yf


def sobel_normal_from_height(height, strength=1.8):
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
    # Quantize lightly to 1/128 steps so flat normals compress super cleanly in PNG
    return np.clip(np.round(out * 128.0) / 128.0, 0.0, 1.0)


def generate_prop_textures(name, palette):
    """
    Generate compact 256x256 Albedo, Normal, and Roughness images for a prop.
    `palette` maps tile tuples (col, row) -> dict(rgb, rough, kind, ...).
    """
    size = 256
    ts = 64
    albedo = np.ones((size, size, 4), dtype=np.float32)
    albedo[..., :3] = 0.22
    height = np.full((size, size), 0.5, dtype=np.float32)
    rough = np.full((size, size), 0.65, dtype=np.float32)

    seed_base = sum(ord(c) * (i + 3) for i, c in enumerate(name))

    # Default fallback tiles
    defaults = {
        T_MAIN: {"rgb": (0.20, 0.27, 0.30), "rough": 0.55, "kind": "painted"},
        T_SEC: {"rgb": (0.76, 0.79, 0.78), "rough": 0.48, "kind": "painted"},
        T_DARK: {"rgb": (0.09, 0.11, 0.13), "rough": 0.80, "kind": "rubber"},
        T_METAL: {"rgb": (0.74, 0.78, 0.80), "rough": 0.32, "kind": "brushed"},
        T_ACCENT1: {"rgb": (0.14, 0.56, 0.60), "rough": 0.45, "kind": "painted"},
        T_ACCENT2: {"rgb": (0.86, 0.68, 0.24), "rough": 0.46, "kind": "painted"},
        T_SPECIAL1: {"rgb": (0.24, 0.32, 0.35), "rough": 0.58, "kind": "painted"},
        T_SPECIAL2: {"rgb": (0.85, 0.87, 0.84), "rough": 0.50, "kind": "painted"},
        T_GRAPHIC1: {"rgb": (0.90, 0.91, 0.89), "rough": 0.44, "kind": "painted"},
        T_GRAPHIC2: {"rgb": (0.93, 0.93, 0.91), "rough": 0.46, "kind": "barcode"},
        T_WARM: {"rgb": (0.62, 0.46, 0.30), "rough": 0.78, "kind": "cardboard"},
        T_PALE: {"rgb": (0.88, 0.92, 0.93), "rough": 0.46, "kind": "painted"},
        T_GLOW: {"rgb": (0.58, 0.93, 0.97), "rough": 0.24, "kind": "painted"},
    }
    merged = {**defaults, **palette}

    yy, xx = np.mgrid[0:ts, 0:ts].astype(np.float32)
    u = xx / ts
    v = yy / ts

    for tile, cfg in merged.items():
        col, row = tile
        x0, x1 = col * ts, (col + 1) * ts
        y0, y1 = row * ts, (row + 1) * ts
        rgb = cfg.get("rgb", (0.5, 0.5, 0.5))
        r_val = float(cfg.get("rough", 0.55))
        kind = cfg.get("kind", "painted")
        sub_seed = seed_base + col * 37 + row * 101

        n1 = make_smooth_noise(ts, ts, sub_seed, grid_size=6)
        n2 = make_smooth_noise(ts, ts, sub_seed + 19, grid_size=14)

        base = np.empty((ts, ts, 3), dtype=np.float32)
        base[..., 0] = rgb[0]
        base[..., 1] = rgb[1]
        base[..., 2] = rgb[2]
        h_tile = 0.5 + (n1 - 0.5) * 0.05
        r_tile = np.full((ts, ts), r_val, dtype=np.float32)

        if kind == "painted":
            grad = 0.94 + 0.10 * v + (n1 - 0.5) * 0.05
            base *= grad[:, :, None]
            h_tile = 0.5 + (n2 - 0.5) * 0.04
        elif kind == "brushed":
            streak = np.sin(v * math.pi * 24.0 + n1 * 1.5) * 0.035 + 0.98 + 0.06 * u
            base *= streak[:, :, None]
            h_tile = 0.5 + np.sin(v * math.pi * 24.0) * 0.04
            r_tile = np.clip(r_val + (n2 - 0.5) * 0.05, 0.18, 0.60)
        elif kind == "rubber":
            rib = 0.5 + 0.5 * np.sin(v * math.pi * 18.0)
            base *= (0.88 + 0.16 * rib)[:, :, None]
            h_tile = 0.42 + 0.18 * rib
            r_tile = np.full((ts, ts), max(0.75, r_val), dtype=np.float32)
        elif kind == "pegboard":
            gx = (xx % 8.0) - 4.0
            gy = (yy % 8.0) - 4.0
            hole = (gx * gx + gy * gy) < 3.4
            base[hole] *= 0.32
            h_tile[hole] = 0.22
            r_tile[hole] = 0.90
        elif kind == "louvers":
            slot = (yy % 8.0)
            in_slot = (slot >= 2.0) & (slot <= 4.5) & (xx >= 6) & (xx <= ts - 7)
            ridge = (slot >= 4.5) & (slot <= 6.2) & (xx >= 6) & (xx <= ts - 7)
            base[in_slot] *= 0.28
            base[ridge] *= 1.14
            h_tile[in_slot] = 0.20
            h_tile[ridge] = 0.72
        elif kind == "price_strip":
            # Cream rail with cyan top stripe and tiny price tags
            stripe = yy > ts * 0.72
            base[stripe] = cfg.get("accent", (0.14, 0.68, 0.74))
            tick = ((xx.astype(np.int32) % 16) < 11) & (yy > 12) & (yy < 40)
            base[tick] = (0.96, 0.96, 0.92)
            bars = tick & ((xx.astype(np.int32) % 3) == 0) & (yy < 26)
            base[bars] = (0.15, 0.18, 0.20)
            h_tile[tick] = 0.58
        elif kind == "hazard":
            diag = ((xx + yy) // 9.0).astype(np.int32) % 2 == 0
            base[diag] = (0.90, 0.74, 0.14)
            base[~diag] = (0.10, 0.11, 0.13)
            h_tile = 0.5 + (diag.astype(np.float32) - 0.5) * 0.06
        elif kind == "wood":
            grain = np.sin(u * math.pi * 10.0 + n1 * 3.5) * 0.5 + 0.5
            base *= (0.82 + 0.28 * grain)[:, :, None]
            h_tile = 0.45 + 0.12 * grain
        elif kind == "cardboard":
            flute = np.sin(v * math.pi * 22.0) * 0.035 + (n1 - 0.5) * 0.08
            base *= (0.96 + flute)[:, :, None]
            h_tile = 0.5 + np.sin(v * math.pi * 22.0) * 0.06 + (n2 - 0.5) * 0.06
        elif kind == "cursed_wrap":
            stain = make_smooth_noise(ts, ts, sub_seed + 77, grid_size=5)
            damp = stain > 0.54
            base *= (0.72 + 0.42 * (1.0 - stain))[:, :, None]
            base[damp, 0] *= 0.85
            base[damp, 1] *= 0.72
            base[damp, 2] *= 0.70
            h_tile = 0.42 + 0.22 * n2
            r_tile[damp] = 0.42
        elif kind == "weave":
            wx = np.sin(u * math.pi * 28.0)
            wy = np.sin(v * math.pi * 28.0)
            w_pat = 0.5 + 0.25 * wx * wy
            base *= (0.90 + 0.18 * w_pat)[:, :, None]
            h_tile = 0.40 + 0.24 * w_pat
        elif kind == "bread":
            # Golden top fade + warm crust pores
            crust = 0.78 + 0.30 * v + (n2 - 0.5) * 0.08
            base *= crust[:, :, None]
            h_tile = 0.46 + 0.16 * n2
        elif kind == "crinkle":
            # Crinkled convenience store bag / foil
            c1 = np.abs(np.sin((u * 7.0 + v * 5.0 + n1 * 2.2) * math.pi))
            c2 = np.abs(np.sin((u * 4.0 - v * 8.0 + n2 * 1.8) * math.pi))
            crease = 0.5 * (c1 + c2)
            base *= (0.90 + 0.14 * crease)[:, :, None]
            h_tile = 0.34 + 0.34 * crease
        elif kind == "leaf":
            # Wet dark-green/blackish jungle leaf with central midrib and herringbone veins
            du = np.abs(u - 0.5)
            vein_rib = du < 0.035
            herring = np.abs(np.sin((v * 11.0 - du * 9.0) * math.pi)) > 0.90
            veins = vein_rib | (herring & (du < 0.44))
            mottle = 0.75 + 0.40 * n1
            base *= mottle[:, :, None]
            base[veins] = np.clip(base[veins] * 1.38 + np.array([0.04, 0.09, 0.03]), 0.0, 1.0)
            h_tile = 0.44 + 0.14 * n2
            h_tile[veins] = 0.74
            r_tile = np.clip(0.20 + 0.12 * n1, 0.14, 0.38)  # eerie wet sheen!
        elif kind == "barcode":
            # Crisp white label sticker with black barcode bars
            border = (xx < 6) | (xx >= ts - 6) | (yy < 6) | (yy >= ts - 6)
            base[...] = (0.95, 0.95, 0.93)
            base[border] = cfg.get("border_rgb", (0.78, 0.78, 0.75))
            in_bars = (xx >= 10) & (xx < ts - 10) & (yy >= 12) & (yy < ts - 22)
            col_idx = xx.astype(np.int32)
            bar_mask = in_bars & (((col_idx * 7 + 3) % 5) < 2)
            base[bar_mask] = (0.10, 0.11, 0.13)
            if "text" in cfg:
                draw_text_on_tile(base, cfg["text"], 10, 8, (0.14, 0.16, 0.18), scale=1)
        elif kind == "label":
            # Banded retail label with header, middle graphic stripe, and text
            accent = cfg.get("accent", (0.85, 0.25, 0.20))
            band_hi = (yy >= ts * 0.62) & (yy < ts * 0.88)
            band_lo = (yy >= ts * 0.12) & (yy < ts * 0.26)
            base[band_hi] = accent
            base[band_lo] = cfg.get("sub_accent", accent)
            if "text" in cfg:
                draw_text_on_tile(
                    base,
                    cfg["text"],
                    cfg.get("text_x", 6),
                    cfg.get("text_y", 14),
                    cfg.get("text_rgb", (0.98, 0.97, 0.93)),
                    scale=cfg.get("text_scale", 2),
                )
            if "subtext" in cfg:
                draw_text_on_tile(
                    base,
                    cfg["subtext"],
                    cfg.get("sub_x", 8),
                    cfg.get("sub_y", 34),
                    cfg.get("sub_rgb", (0.18, 0.20, 0.22)),
                    scale=1,
                )
            h_tile = 0.5 + band_hi.astype(np.float32) * 0.05
        elif kind == "crt_screen":
            # Dark phosphor 4-cam security monitor grid with scanlines
            scan = 0.90 + 0.10 * ((yy.astype(np.int32) % 2) == 0)
            base *= scan[:, :, None]
            cross = (np.abs(xx - ts * 0.5) < 1.2) | (np.abs(yy - ts * 0.5) < 1.2)
            border = (xx < 4) | (xx >= ts - 4) | (yy < 4) | (yy >= ts - 4)
            base[cross] = (0.30, 0.72, 0.68)
            base[border] = (0.05, 0.08, 0.09)
            draw_text_on_tile(base, "CAM1", 7, 8, (0.48, 0.94, 0.86), scale=1)
            draw_text_on_tile(base, "CAM2", 36, 8, (0.48, 0.94, 0.86), scale=1)
            draw_text_on_tile(base, "CAM3", 7, 38, (0.48, 0.94, 0.86), scale=1)
            draw_text_on_tile(base, "REC", 38, 38, (0.95, 0.32, 0.30), scale=1)
            r_tile[...] = 0.16
        elif kind == "radio_dial":
            # Warm amber backlit analog scale with tick marks and red tuning needle
            base[...] = (0.92, 0.68, 0.26)
            ticks = ((xx.astype(np.int32) % 5) == 0) & (yy > 20) & (yy < 44)
            base[ticks] = (0.22, 0.14, 0.06)
            needle = (np.abs(xx - 41.0) < 1.3) & (yy > 10) & (yy < 54)
            base[needle] = (0.88, 0.16, 0.12)
            draw_text_on_tile(base, "FM 104", 8, 8, (0.20, 0.12, 0.05), scale=1)
            r_tile[...] = 0.22
        elif kind == "cursed_tag":
            # Crooked stained red/manila tag stamped NEXT MANAGER
            base[...] = (0.76, 0.18, 0.16)
            border = (xx < 4) | (xx >= ts - 4) | (yy < 4) | (yy >= ts - 4)
            base[border] = (0.38, 0.07, 0.07)
            draw_text_on_tile(base, "NEXT", 14, 14, (0.96, 0.90, 0.82), scale=2)
            draw_text_on_tile(base, "MANAGER", 8, 36, (0.96, 0.90, 0.82), scale=1)
            h_tile = 0.46 + 0.10 * n2
        elif kind == "banknote":
            # Crisp green-cyan currency note with guilloche border and denomination
            base[...] = (0.76, 0.88, 0.78)
            frame = (
                ((xx >= 5) & (xx < ts - 5) & ((yy == 6) | (yy == ts - 7)))
                | ((yy >= 6) & (yy < ts - 6) & ((xx == 5) | (xx == ts - 6)))
            )
            inner = (xx >= 10) & (xx < ts - 10) & (yy >= 12) & (yy < ts - 12)
            seal = ((xx - 32.0) ** 2 + (yy - 32.0) ** 2) < 110.0
            base[inner] = (0.56, 0.76, 0.64)
            base[seal] = (0.24, 0.52, 0.42)
            base[frame] = (0.18, 0.38, 0.28)
            draw_text_on_tile(base, "$10", 18, 25, (0.92, 0.97, 0.92), scale=2)
            h_tile = 0.48 + 0.08 * np.sin(u * math.pi * 30.0)
        elif kind == "receipt":
            # Thermal receipt paper strip with header, dotted separator, line items & mini barcode
            base[...] = (0.95, 0.94, 0.90)
            base *= (0.97 + 0.03 * n1)[:, :, None]
            draw_text_on_tile(base, "PENGUIN", 9, 6, (0.14, 0.16, 0.19), scale=1)
            draw_text_on_tile(base, "MART 04", 9, 13, (0.18, 0.22, 0.26), scale=1)
            dots = ((yy == 42) | (yy == 24)) & ((xx.astype(np.int32) % 4) < 2) & (xx >= 6) & (xx < ts - 6)
            base[dots] = (0.35, 0.36, 0.38)
            draw_text_on_tile(base, "TEA  3", 9, 25, (0.20, 0.22, 0.24), scale=1)
            draw_text_on_tile(base, "BREAD5", 9, 32, (0.20, 0.22, 0.24), scale=1)
            draw_text_on_tile(base, "TOT $8", 9, 42, (0.12, 0.14, 0.16), scale=1)
            bars = (xx >= 10) & (xx < ts - 10) & (yy >= 4) & (yy < 12) & (((xx.astype(np.int32) * 5 + 1) % 4) < 2)
            base[bars] = (0.15, 0.16, 0.18)
            h_tile = 0.50 + 0.03 * n2

        albedo[y0:y1, x0:x1, :3] = np.clip(np.round(base * 128.0) / 128.0, 0.0, 1.0)
        height[y0:y1, x0:x1] = np.clip(h_tile, 0.0, 1.0)
        rough[y0:y1, x0:x1] = np.clip(np.round(r_tile * 64.0) / 64.0, 0.08, 0.98)

    normal_rgb = sobel_normal_from_height(height, strength=1.7)
    normal_rgba = np.concatenate([normal_rgb, np.ones((size, size, 1), dtype=np.float32)], axis=-1)
    rough_rgba = np.stack([rough, rough, rough, np.ones_like(rough)], axis=-1)

    def pack_img(img_name, arr, is_color):
        img = bpy.data.images.new(img_name, width=size, height=size, alpha=False)
        img.colorspace_settings.name = "sRGB" if is_color else "Non-Color"
        img.pixels.foreach_set(arr.ravel())
        img.pack()
        return img

    return (
        pack_img(f"{name}_alb", albedo, True),
        pack_img(f"{name}_nrm", normal_rgba, False),
        pack_img(f"{name}_rgh", rough_rgba, False),
    )


def create_prop_materials(name, palette, metallic=0.14, glass_cfg=None, glow_cfg=None):
    """
    Create primary textured Principled BSDF material (index 0), plus optional
    translucent glass material (index 1) and emissive accent material (index 2).
    Strictly enforces metallic <= 0.32 on all materials!
    """
    img_alb, img_nrm, img_rgh = generate_prop_textures(name, palette)

    mat_main = bpy.data.materials.new(name=f"{name}_mat")
    mat_main.use_nodes = True
    nt = mat_main.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = min(0.32, max(0.0, float(metallic)))
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    t_alb = nt.nodes.new("ShaderNodeTexImage")
    t_alb.image = img_alb
    nt.links.new(t_alb.outputs["Color"], bsdf.inputs["Base Color"])

    t_rgh = nt.nodes.new("ShaderNodeTexImage")
    t_rgh.image = img_rgh
    nt.links.new(t_rgh.outputs["Color"], bsdf.inputs["Roughness"])

    t_nrm = nt.nodes.new("ShaderNodeTexImage")
    t_nrm.image = img_nrm
    nrm_node = nt.nodes.new("ShaderNodeNormalMap")
    nrm_node.inputs["Strength"].default_value = 0.55
    nt.links.new(t_nrm.outputs["Color"], nrm_node.inputs["Color"])
    nt.links.new(nrm_node.outputs["Normal"], bsdf.inputs["Normal"])

    mats = [mat_main]

    if glass_cfg is not None:
        mg = bpy.data.materials.new(name=f"{name}_glass")
        mg.use_nodes = True
        if hasattr(mg, "blend_method"):
            mg.blend_method = "BLEND"
        gnt = mg.node_tree
        gnt.nodes.clear()
        gout = gnt.nodes.new("ShaderNodeOutputMaterial")
        gbsdf = gnt.nodes.new("ShaderNodeBsdfPrincipled")
        col = glass_cfg.get("color", (0.62, 0.86, 0.92))
        gbsdf.inputs["Base Color"].default_value = (col[0], col[1], col[2], 1.0)
        gbsdf.inputs["Metallic"].default_value = min(0.32, float(glass_cfg.get("metallic", 0.18)))
        gbsdf.inputs["Roughness"].default_value = float(glass_cfg.get("roughness", 0.10))
        gbsdf.inputs["Alpha"].default_value = float(glass_cfg.get("alpha", 0.36))
        gnt.links.new(gbsdf.outputs["BSDF"], gout.inputs["Surface"])
        mats.append(mg)

    if glow_cfg is not None:
        me = bpy.data.materials.new(name=f"{name}_glow")
        me.use_nodes = True
        ent = me.node_tree
        ent.nodes.clear()
        eout = ent.nodes.new("ShaderNodeOutputMaterial")
        ebsdf = ent.nodes.new("ShaderNodeBsdfPrincipled")
        ecol = glow_cfg.get("color", (0.55, 0.94, 0.98))
        ebsdf.inputs["Base Color"].default_value = (ecol[0], ecol[1], ecol[2], 1.0)
        ebsdf.inputs["Metallic"].default_value = 0.04
        ebsdf.inputs["Roughness"].default_value = 0.22
        if "Emission Color" in ebsdf.inputs:
            ebsdf.inputs["Emission Color"].default_value = (ecol[0], ecol[1], ecol[2], 1.0)
        if "Emission Strength" in ebsdf.inputs:
            ebsdf.inputs["Emission Strength"].default_value = float(glow_cfg.get("strength", 1.35))
        ent.links.new(ebsdf.outputs["BSDF"], eout.inputs["Surface"])
        mats.append(me)

    return mats


class PropBuilder:
    """
    Accumulates multi-part beveled BMesh geometry in intuitive glTF Y-up coordinates:
        x = right (+X)
        y = up (+Y, floor at 0.0)
        z = forward (+Z front, -Z back)
    Internally maps (x, y, z) -> Blender (x, -z, y), a det=+1 proper rotation!
    """

    def __init__(self):
        self.bm = bmesh.new()
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")

    @staticmethod
    def to_blender(gx, gy, gz):
        return Vector((float(gx), -float(gz), float(gy)))

    @staticmethod
    def from_blender(vec):
        # Inverse of (gx, -gz, gy): gx = vec.x, gy = vec.z, gz = -vec.y
        return Vector((vec.x, vec.z, -vec.y))

    def _merge_temp_bm(self, temp_bm, tile, front_tile=None, top_tile=None, back_tile=None, mat_idx=0):
        """Copy temp_bm (still in glTF local space [-sx/2..sx/2] before world xform, or world glTF space) into self.bm."""
        pass

    def add_box(
        self,
        cx,
        cy,
        cz,
        sx,
        sy,
        sz,
        tile=T_MAIN,
        bevel=0.008,
        segments=2,
        rot_deg=(0.0, 0.0, 0.0),
        front_tile=None,
        back_tile=None,
        top_tile=None,
        side_tile=None,
        mat_idx=0,
    ):
        """Add a beveled box centered at (cx, cy, cz) with glTF sizes (sx, sy, sz)."""
        tbm = bmesh.new()
        bmesh.ops.create_cube(tbm, size=1.0)
        for v in tbm.verts:
            v.co.x *= sx
            v.co.y *= sy
            v.co.z *= sz

        max_bev = min(sx, sy, sz) * 0.32
        bev = min(bevel, max_bev)
        if bev > 1e-4 and segments >= 1:
            bmesh.ops.bevel(
                tbm,
                geom=list(tbm.edges),
                offset=bev,
                offset_type="OFFSET",
                segments=segments,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )

        tbm.normal_update()
        rot_m = Euler(
            (math.radians(rot_deg[0]), math.radians(rot_deg[1]), math.radians(rot_deg[2])),
            "XYZ",
        ).to_matrix()

        v_map = {}
        local_pos = {}
        for v in tbm.verts:
            lp = v.co.copy()
            local_pos[v] = lp
            wp = (rot_m @ lp) + Vector((cx, cy, cz))
            nv = self.bm.verts.new(self.to_blender(wp.x, wp.y, wp.z))
            v_map[v] = nv

        hx = max(sx * 0.5, 1e-5)
        hy = max(sy * 0.5, 1e-5)
        hz = max(sz * 0.5, 1e-5)

        for f in tbm.faces:
            nf = self.bm.faces.new([v_map[v] for v in f.verts])
            nf.smooth = bev > 1e-4
            nf.material_index = mat_idx
            n = f.normal
            # Choose tile by dominant local face normal
            chosen = tile
            if front_tile is not None and n.z > 0.68:
                chosen = front_tile
            elif back_tile is not None and n.z < -0.68:
                chosen = back_tile
            elif top_tile is not None and n.y > 0.68:
                chosen = top_tile
            elif side_tile is not None and abs(n.x) > 0.68:
                chosen = side_tile

            u0, v0, u1, v1 = tile_uv_bounds(chosen)
            anx, any_, anz = abs(n.x), abs(n.y), abs(n.z)
            for loop, orig_v in zip(nf.loops, f.verts):
                lp = local_pos[orig_v]
                if anz >= anx and anz >= any_:
                    su = (lp.x / (2.0 * hx)) + 0.5
                    if n.z < 0:
                        su = 1.0 - su
                    sv = (lp.y / (2.0 * hy)) + 0.5
                elif anx >= any_:
                    su = (lp.z / (2.0 * hz)) + 0.5
                    if n.x < 0:
                        su = 1.0 - su
                    sv = (lp.y / (2.0 * hy)) + 0.5
                else:
                    su = (lp.x / (2.0 * hx)) + 0.5
                    sv = (lp.z / (2.0 * hz)) + 0.5
                su = min(1.0, max(0.0, su))
                sv = min(1.0, max(0.0, sv))
                loop[self.uv_layer].uv = (u0 + su * (u1 - u0), v0 + sv * (v1 - v0))

        tbm.free()

    def add_hollow_box(
        self,
        cx,
        cy,
        cz,
        sx,
        sy,
        sz,
        wall_t=0.04,
        open_face="+Z",
        outer_tile=T_MAIN,
        inner_tile=T_PALE,
        bevel=0.006,
    ):
        """Build a 5-walled hollow rectangular enclosure open on one side (+Z, +Y, or -Z)."""
        t = wall_t
        if open_face == "+Z":
            # Back wall (-Z)
            self.add_box(cx, cy, cz - sz * 0.5 + t * 0.5, sx, sy, t, outer_tile, bevel=bevel, front_tile=inner_tile)
            # Left (-X) & Right (+X) walls
            self.add_box(cx - sx * 0.5 + t * 0.5, cy, cz + t * 0.5, t, sy, sz - t, outer_tile, bevel=bevel, side_tile=outer_tile)
            self.add_box(cx + sx * 0.5 - t * 0.5, cy, cz + t * 0.5, t, sy, sz - t, outer_tile, bevel=bevel, side_tile=outer_tile)
            # Bottom (-Y) & Top (+Y) walls
            self.add_box(cx, cy - sy * 0.5 + t * 0.5, cz + t * 0.5, sx - 2 * t, t, sz - t, inner_tile, bevel=bevel)
            self.add_box(cx, cy + sy * 0.5 - t * 0.5, cz + t * 0.5, sx - 2 * t, t, sz - t, outer_tile, bevel=bevel)
        elif open_face == "+Y":
            # Open-top basin / well / tub
            self.add_box(cx, cy - sy * 0.5 + t * 0.5, cz, sx, t, sz, inner_tile, bevel=bevel)
            self.add_box(cx - sx * 0.5 + t * 0.5, cy + t * 0.5, cz, t, sy - t, sz, outer_tile, bevel=bevel)
            self.add_box(cx + sx * 0.5 - t * 0.5, cy + t * 0.5, cz, t, sy - t, sz, outer_tile, bevel=bevel)
            self.add_box(cx, cy + t * 0.5, cz - sz * 0.5 + t * 0.5, sx - 2 * t, sy - t, t, outer_tile, bevel=bevel)
            self.add_box(cx, cy + t * 0.5, cz + sz * 0.5 - t * 0.5, sx - 2 * t, sy - t, t, outer_tile, bevel=bevel)

    def add_lathe(
        self,
        profile_ry,
        cx=0.0,
        cy=0.0,
        cz=0.0,
        tile=T_MAIN,
        wrap_tile=None,
        wrap_y_range=None,
        segs=20,
        scale_xz=(1.0, 1.0),
        rot_deg=(0.0, 0.0, 0.0),
        cap_bottom=True,
        cap_top=True,
        mat_idx=0,
    ):
        """
        Revolve a list of (radius, y_local) rings around glTF +Y axis.
        Front (+Z) corresponds to angle = 0 so cylindrical labels face +Z cleanly!
        """
        u0, v0, u1, v1 = tile_uv_bounds(tile)
        wu0, wv0, wu1, wv1 = tile_uv_bounds(wrap_tile if wrap_tile else tile)
        rot_m = Euler(
            (math.radians(rot_deg[0]), math.radians(rot_deg[1]), math.radians(rot_deg[2])),
            "XYZ",
        ).to_matrix()
        origin = Vector((cx, cy, cz))

        y_vals = [ry[1] for ry in profile_ry]
        y_min_p = min(y_vals)
        y_max_p = max(y_vals)
        y_span = max(1e-5, y_max_p - y_min_p)

        rings = []
        for r, yl in profile_ry:
            ring = []
            for s in range(segs):
                # s/segs = 0.5 -> angle = 0 -> +Z front!
                ang = ((s / segs) - 0.5) * math.tau
                lx = math.sin(ang) * r * scale_xz[0]
                lz = math.cos(ang) * r * scale_xz[1]
                wp = (rot_m @ Vector((lx, yl, lz))) + origin
                ring.append(self.bm.verts.new(self.to_blender(wp.x, wp.y, wp.z)))
            rings.append(ring)

        for i in range(len(rings) - 1):
            ra, rb = rings[i], rings[i + 1]
            ya, yb = profile_ry[i][1], profile_ry[i + 1][1]
            ymid = 0.5 * (ya + yb)
            in_wrap = (
                wrap_tile is not None
                and wrap_y_range is not None
                and wrap_y_range[0] <= ymid <= wrap_y_range[1]
            )
            if in_wrap:
                cu0, cv0, cu1, cv1 = wu0, wv0, wu1, wv1
                wspan = max(1e-5, wrap_y_range[1] - wrap_y_range[0])
                va_t = min(1.0, max(0.0, (ya - wrap_y_range[0]) / wspan))
                vb_t = min(1.0, max(0.0, (yb - wrap_y_range[0]) / wspan))
            else:
                cu0, cv0, cu1, cv1 = u0, v0, u1, v1
                va_t = (ya - y_min_p) / y_span
                vb_t = (yb - y_min_p) / y_span

            for s in range(segs):
                sn = (s + 1) % segs
                # Winding: ra[s] -> ra[sn] -> rb[sn] -> rb[s] has outward normal!
                f = self.bm.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
                f.smooth = True
                f.material_index = mat_idx
                ua = cu0 + (s / segs) * (cu1 - cu0)
                ub = cu0 + ((s + 1) / segs) * (cu1 - cu0)
                va = cv0 + va_t * (cv1 - cv0)
                vb = cv0 + vb_t * (cv1 - cv0)
                for loop, uv in zip(f.loops, ((ua, va), (ub, va), (ub, vb), (ua, vb))):
                    loop[self.uv_layer].uv = uv

        if cap_bottom and profile_ry[0][0] > 1e-5:
            cpos = (rot_m @ Vector((0.0, profile_ry[0][1], 0.0))) + origin
            cv = self.bm.verts.new(self.to_blender(cpos.x, cpos.y, cpos.z))
            r0 = rings[0]
            for s in range(segs):
                sn = (s + 1) % segs
                f = self.bm.faces.new((cv, r0[sn], r0[s]))
                f.smooth = False
                f.material_index = mat_idx
                for loop in f.loops:
                    loop[self.uv_layer].uv = ((u0 + u1) * 0.5, (v0 + v1) * 0.5)

        if cap_top and profile_ry[-1][0] > 1e-5:
            cpos = (rot_m @ Vector((0.0, profile_ry[-1][1], 0.0))) + origin
            cv = self.bm.verts.new(self.to_blender(cpos.x, cpos.y, cpos.z))
            rt = rings[-1]
            for s in range(segs):
                sn = (s + 1) % segs
                f = self.bm.faces.new((cv, rt[s], rt[sn]))
                f.smooth = False
                f.material_index = mat_idx
                for loop in f.loops:
                    loop[self.uv_layer].uv = ((u0 + u1) * 0.5, (v0 + v1) * 0.5)

    def add_pipe(self, points_xyz, radius, tile=T_METAL, segs=10, cap_ends=True, radii=None, mat_idx=0):
        """Sweep a circular tube along a 3D polyline in glTF coordinates using parallel transport."""
        pts = [Vector((float(p[0]), float(p[1]), float(p[2]))) for p in points_xyz]
        n = len(pts)
        if n < 2:
            return
        u0, v0, u1, v1 = tile_uv_bounds(tile)

        tangents = []
        for i in range(n):
            if i == 0:
                t = pts[1] - pts[0]
            elif i == n - 1:
                t = pts[-1] - pts[-2]
            else:
                t = pts[i + 1] - pts[i - 1]
            if t.length < 1e-6:
                t = Vector((0.0, 1.0, 0.0))
            tangents.append(t.normalized())

        # Initial normal perpendicular to tangents[0]
        up_ref = Vector((0.0, 0.0, 1.0)) if abs(tangents[0].z) < 0.85 else Vector((1.0, 0.0, 0.0))
        normal = tangents[0].cross(up_ref).normalized()

        rings = []
        for i in range(n):
            t = tangents[i]
            if i > 0:
                prev_t = tangents[i - 1]
                axis = prev_t.cross(t)
                if axis.length > 1e-6:
                    ang = math.acos(min(1.0, max(-1.0, prev_t.dot(t))))
                    rot = Matrix.Rotation(ang, 3, axis.normalized())
                    normal = (rot @ normal).normalized()
            binorm = t.cross(normal).normalized()
            r_here = radii[i] if radii is not None else radius
            ring = []
            for s in range(segs):
                a = (s / segs) * math.tau
                wp = pts[i] + (normal * math.cos(a) + binorm * math.sin(a)) * r_here
                ring.append(self.bm.verts.new(self.to_blender(wp.x, wp.y, wp.z)))
            rings.append(ring)

        for i in range(n - 1):
            ra, rb = rings[i], rings[i + 1]
            va = v0 + (i / max(1, n - 1)) * (v1 - v0)
            vb = v0 + ((i + 1) / max(1, n - 1)) * (v1 - v0)
            for s in range(segs):
                sn = (s + 1) % segs
                f = self.bm.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
                f.smooth = True
                f.material_index = mat_idx
                ua = u0 + (s / segs) * (u1 - u0)
                ub = u0 + ((s + 1) / segs) * (u1 - u0)
                for loop, uv in zip(f.loops, ((ua, va), (ub, va), (ub, vb), (ua, vb))):
                    loop[self.uv_layer].uv = uv

        if cap_ends:
            c0 = self.bm.verts.new(self.to_blender(pts[0].x, pts[0].y, pts[0].z))
            for s in range(segs):
                sn = (s + 1) % segs
                f = self.bm.faces.new((c0, rings[0][sn], rings[0][s]))
                f.material_index = mat_idx
                for loop in f.loops:
                    loop[self.uv_layer].uv = ((u0 + u1) * 0.5, v0)
            c1 = self.bm.verts.new(self.to_blender(pts[-1].x, pts[-1].y, pts[-1].z))
            for s in range(segs):
                sn = (s + 1) % segs
                f = self.bm.faces.new((c1, rings[-1][s], rings[-1][sn]))
                f.material_index = mat_idx
                for loop in f.loops:
                    loop[self.uv_layer].uv = ((u0 + u1) * 0.5, v1)

    def add_pillow_pouch(
        self,
        slices,
        tile=T_MAIN,
        front_tile=None,
        back_tile=None,
        segs=24,
        axis="Y",
        crinkle_amp=0.0,
        seed=7,
    ):
        """
        Loft a rounded superellipse pillow pouch!
        Each slice: (pos_along_axis, rad_a, rad_b, squareness, offset_a, offset_b)
        where squareness in (0.4..1.0): 1.0 = ellipse, 0.55 = rounded rectangle.
        axis="Y": vertical standing pouch (a=X, b=Z)
        axis="X": horizontal lying sack (a=Z, b=Y)
        """
        rng = np.random.default_rng(seed)
        u0, v0, u1, v1 = tile_uv_bounds(tile)
        fu0, fv0, fu1, fv1 = tile_uv_bounds(front_tile if front_tile else tile)
        bu0, bv0, bu1, bv1 = tile_uv_bounds(back_tile if back_tile else tile)

        rings = []
        n_s = len(slices)
        for si, sl in enumerate(slices):
            t_pos, ra, rb, sq, oa, ob = sl
            ring = []
            end_weight = math.sin((si / max(1, n_s - 1)) * math.pi)
            for k in range(segs):
                ang = ((k / segs) - 0.5) * math.tau  # k=segs/2 -> ang=0 -> +b (+Z for Y-axis)
                sa = math.sin(ang)
                cb = math.cos(ang)
                pa = math.copysign(abs(sa) ** sq, sa) * ra + oa
                pb = math.copysign(abs(cb) ** sq, cb) * rb + ob
                if crinkle_amp > 0.0:
                    jitter = (rng.random() - 0.5) * 2.0 * crinkle_amp * end_weight
                    pa += sa * jitter
                    pb += cb * jitter
                if axis == "Y":
                    gx, gy, gz = pa, t_pos, pb
                else:
                    gx, gy, gz = t_pos, pb, pa
                ring.append(self.bm.verts.new(self.to_blender(gx, gy, gz)))
            rings.append(ring)

        for i in range(n_s - 1):
            ra_ring, rb_ring = rings[i], rings[i + 1]
            t0 = i / max(1, n_s - 1)
            t1 = (i + 1) / max(1, n_s - 1)
            for k in range(segs):
                kn = (k + 1) % segs
                ang_mid = (((k + 0.5) / segs) - 0.5) * math.tau
                f = self.bm.faces.new((ra_ring[k], ra_ring[kn], rb_ring[kn], rb_ring[k]))
                f.smooth = True
                if front_tile is not None and math.cos(ang_mid) > 0.38 and 0.12 <= 0.5 * (t0 + t1) <= 0.88:
                    su0 = min(1.0, max(0.0, (math.sin(((k / segs) - 0.5) * math.tau) + 0.92) / 1.84))
                    su1 = min(1.0, max(0.0, (math.sin((((k + 1) / segs) - 0.5) * math.tau) + 0.92) / 1.84))
                    sv0 = min(1.0, max(0.0, (t0 - 0.12) / 0.76))
                    sv1 = min(1.0, max(0.0, (t1 - 0.12) / 0.76))
                    uvs = [
                        (fu0 + su0 * (fu1 - fu0), fv0 + sv0 * (fv1 - fv0)),
                        (fu0 + su1 * (fu1 - fu0), fv0 + sv0 * (fv1 - fv0)),
                        (fu0 + su1 * (fu1 - fu0), fv0 + sv1 * (fv1 - fv0)),
                        (fu0 + su0 * (fu1 - fu0), fv0 + sv1 * (fv1 - fv0)),
                    ]
                elif back_tile is not None and math.cos(ang_mid) < -0.55 and 0.20 <= 0.5 * (t0 + t1) <= 0.80:
                    uvs = [
                        (bu0 + (k / segs) * (bu1 - bu0), bv0 + t0 * (bv1 - bv0)),
                        (bu0 + ((k + 1) / segs) * (bu1 - bu0), bv0 + t0 * (bv1 - bv0)),
                        (bu0 + ((k + 1) / segs) * (bu1 - bu0), bv0 + t1 * (bv1 - bv0)),
                        (bu0 + (k / segs) * (bu1 - bu0), bv0 + t1 * (bv1 - bv0)),
                    ]
                else:
                    uvs = [
                        (u0 + (k / segs) * (u1 - u0), v0 + t0 * (v1 - v0)),
                        (u0 + ((k + 1) / segs) * (u1 - u0), v0 + t0 * (v1 - v0)),
                        (u0 + ((k + 1) / segs) * (u1 - u0), v0 + t1 * (v1 - v0)),
                        (u0 + (k / segs) * (u1 - u0), v0 + t1 * (v1 - v0)),
                    ]
                for loop, uv in zip(f.loops, uvs):
                    loop[self.uv_layer].uv = uv

        # Cap both ends cleanly
        for end_idx, flip in ((0, True), (-1, False)):
            sl = slices[end_idx]
            if axis == "Y":
                c_pt = self.to_blender(sl[4], sl[0], sl[5])
            else:
                c_pt = self.to_blender(sl[0], sl[5], sl[4])
            cv = self.bm.verts.new(c_pt)
            rr = rings[end_idx]
            for k in range(segs):
                kn = (k + 1) % segs
                verts = (cv, rr[kn], rr[k]) if flip else (cv, rr[k], rr[kn])
                f = self.bm.faces.new(verts)
                for loop in f.loops:
                    loop[self.uv_layer].uv = ((u0 + u1) * 0.5, (v0 + v1) * 0.5)

    def add_leaf_blade(self, length, width, arch_h, v_crease, pos_xyz, yaw_deg, pitch_deg, roll_deg, tile=T_SPECIAL1):
        """Sculpt a 3D double-sided curved botanical leaf blade with raised midrib & pointed tip."""
        u0, v0, u1, v1 = tile_uv_bounds(tile)
        rows = 9
        cols = 7  # center col 3 is the midrib
        thick = 0.0022
        rot_m = Euler(
            (math.radians(pitch_deg), math.radians(yaw_deg), math.radians(roll_deg)),
            "YXZ",
        ).to_matrix()
        origin = Vector(pos_xyz)

        top_grid = []
        bot_grid = []
        for r in range(rows):
            tv = r / (rows - 1)
            # Organic leaf silhouette: narrow stem -> full belly -> pointed tip
            profile_w = math.sin(tv * math.pi) ** 0.72 * (1.0 - 0.28 * tv)
            if tv < 0.08:
                profile_w = max(0.08, profile_w)
            s_wave = math.sin(tv * math.pi * 5.0) * 0.04 * width
            z_local = (tv - 0.5) * length
            y_arch = math.sin(tv * math.pi) * arch_h - (tv ** 2) * (arch_h * 0.35)

            t_row = []
            b_row = []
            for c in range(cols):
                tu = (c / (cols - 1)) * 2.0 - 1.0  # -1 .. +1
                x_local = tu * (width * 0.5 * profile_w) + s_wave * abs(tu)
                y_v = abs(tu) * v_crease * profile_w
                rib_bump = 0.0018 * max(0.0, 1.0 - abs(tu) * 3.5)
                p_top = (rot_m @ Vector((x_local, y_arch + y_v + thick * 0.5 + rib_bump, z_local))) + origin
                p_bot = (rot_m @ Vector((x_local, y_arch + y_v - thick * 0.5, z_local))) + origin
                t_row.append(self.bm.verts.new(self.to_blender(p_top.x, p_top.y, p_top.z)))
                b_row.append(self.bm.verts.new(self.to_blender(p_bot.x, p_bot.y, p_bot.z)))
            top_grid.append(t_row)
            bot_grid.append(b_row)

        for r in range(rows - 1):
            va0 = v0 + (r / (rows - 1)) * (v1 - v0)
            va1 = v0 + ((r + 1) / (rows - 1)) * (v1 - v0)
            for c in range(cols - 1):
                ua0 = u0 + (c / (cols - 1)) * (u1 - u0)
                ua1 = u0 + ((c + 1) / (cols - 1)) * (u1 - u0)
                # Top face (+Y normal in glTF: +X cross -Z = +Y, so (r,c)->(r+1,c)->(r+1,c+1)->(r,c+1))
                ft = self.bm.faces.new((top_grid[r][c], top_grid[r + 1][c], top_grid[r + 1][c + 1], top_grid[r][c + 1]))
                ft.smooth = True
                for lp, uv in zip(ft.loops, ((ua0, va0), (ua0, va1), (ua1, va1), (ua1, va0))):
                    lp[self.uv_layer].uv = uv
                # Bottom face
                fb = self.bm.faces.new((bot_grid[r][c], bot_grid[r][c + 1], bot_grid[r + 1][c + 1], bot_grid[r + 1][c]))
                fb.smooth = True
                for lp, uv in zip(fb.loops, ((ua0, va0), (ua1, va0), (ua1, va1), (ua0, va1))):
                    lp[self.uv_layer].uv = uv

        # Stitch outer perimeter edges so leaf is manifold solid
        for r in range(rows - 1):
            for c_edge, flip in ((0, False), (cols - 1, True)):
                a0, a1 = top_grid[r][c_edge], top_grid[r + 1][c_edge]
                b0, b1 = bot_grid[r][c_edge], bot_grid[r + 1][c_edge]
                quad = (a0, a1, b1, b0) if flip else (a1, a0, b0, b1)
                fe = self.bm.faces.new(quad)
                for lp in fe.loops:
                    lp[self.uv_layer].uv = (u0, v0)

    def finalize_and_normalize(self, name, materials, target_dims=None, lock_y_scale=False):
        """
        Recalculate normals, center X & Z on 0.0, ground Y_min = 0.0 (Blender Z_min = 0.0),
        optionally snap exact outer envelope to target_dims=(W, H, D), and build Blender Mesh Object.
        """
        bmesh.ops.recalc_face_normals(self.bm, faces=list(self.bm.faces))

        xs = [v.co.x for v in self.bm.verts]
        ys_bl = [v.co.y for v in self.bm.verts]  # -Z_gltf
        zs_bl = [v.co.z for v in self.bm.verts]  # +Y_gltf

        cx = 0.5 * (min(xs) + max(xs))
        cy_bl = 0.5 * (min(ys_bl) + max(ys_bl))
        min_z_bl = min(zs_bl)

        cur_w = max(1e-5, max(xs) - min(xs))
        cur_d = max(1e-5, max(ys_bl) - min(ys_bl))
        cur_h = max(1e-5, max(zs_bl) - min(zs_bl))

        sx = (target_dims[0] / cur_w) if target_dims else 1.0
        sy_gltf = (target_dims[1] / cur_h) if (target_dims and not lock_y_scale) else 1.0
        sz_gltf = (target_dims[2] / cur_d) if target_dims else 1.0

        for v in self.bm.verts:
            v.co.x = (v.co.x - cx) * sx
            v.co.y = (v.co.y - cy_bl) * sz_gltf
            v.co.z = (v.co.z - min_z_bl) * sy_gltf

        # Final precision snap so min_z_bl is strictly 0.0
        min_z2 = min(v.co.z for v in self.bm.verts)
        if abs(min_z2) > 1e-7:
            for v in self.bm.verts:
                v.co.z -= min_z2

        mesh = bpy.data.meshes.new(f"{name}_mesh")
        self.bm.to_mesh(mesh)
        self.bm.free()

        for m in materials:
            mesh.materials.append(m)

        if hasattr(mesh, "use_auto_smooth"):
            mesh.use_auto_smooth = True

        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


# ==============================================================================
# PART 2: 15 STORE FURNITURE, APPLIANCE & ARCHITECTURE BUILDERS
# ==============================================================================


def build_gondola_shelf():
    """1. prop_gondola_shelf.glb (~0.86m W x 2.05m H x 5.20m D)"""
    palette = {
        T_MAIN: {"rgb": (0.18, 0.27, 0.29), "rough": 0.56, "kind": "painted"},
        T_SEC: {"rgb": (0.76, 0.80, 0.79), "rough": 0.46, "kind": "painted"},
        T_DARK: {"rgb": (0.10, 0.13, 0.15), "rough": 0.76, "kind": "rubber"},
        T_METAL: {"rgb": (0.64, 0.70, 0.72), "rough": 0.36, "kind": "brushed"},
        T_SPECIAL1: {"rgb": (0.24, 0.34, 0.35), "rough": 0.60, "kind": "pegboard"},
        T_SPECIAL2: {"rgb": (0.93, 0.92, 0.86), "rough": 0.44, "kind": "price_strip", "accent": (0.12, 0.68, 0.74)},
    }
    mats = create_prop_materials("prop_gondola_shelf", palette, metallic=0.22)
    pb = PropBuilder()

    # Bottom recessed dark kickplate plinth (Y = 0..0.13)
    pb.add_box(0.0, 0.065, 0.0, 0.76, 0.13, 5.12, T_DARK, bevel=0.01)
    # Base shoe deck on both sides (Y = 0.12..0.16)
    pb.add_box(0.0, 0.145, 0.0, 0.86, 0.04, 5.18, T_MAIN, bevel=0.008)

    # Slotted dark-teal/charcoal vertical metal uprights (4 bays along Z)
    for z_post in (-2.55, -0.85, 0.85, 2.55):
        pb.add_box(0.0, 1.025, z_post, 0.09, 2.05, 0.065, T_MAIN, bevel=0.006, side_tile=T_METAL)
        # Slotted upright foot outriggers
        pb.add_box(0.0, 0.08, z_post, 0.82, 0.14, 0.055, T_MAIN, bevel=0.005)

    # Top canopy header rail & end trim caps (up to Y = 2.05)
    pb.add_box(0.0, 2.02, 0.0, 0.18, 0.06, 5.20, T_MAIN, bevel=0.008)
    for z_end in (-2.58, 2.58):
        pb.add_box(0.0, 1.04, z_end, 0.22, 1.98, 0.035, T_MAIN, bevel=0.006)

    # Perforated pegboard center backing panels (3 bay panels)
    for z_bay in (-1.70, 0.0, 1.70):
        pb.add_box(0.0, 1.08, z_bay, 0.036, 1.80, 1.64, T_SPECIAL1, bevel=0.004, side_tile=T_SPECIAL1)

    # 4 cantilevered metal shelf decks on BOTH left (-X) and right (+X) at Y = 0.38, 0.82, 1.26, 1.70
    shelf_ys = (0.38, 0.82, 1.26, 1.70)
    for sy in shelf_ys:
        for side in (-1.0, 1.0):
            # Thin cantilevered metal deck
            pb.add_box(side * 0.225, sy, 0.0, 0.39, 0.026, 5.16, T_SEC, bevel=0.005)
            # Angled front cream/cyan price-tag rail strip on outer edge
            tilt = -18.0 * side  # angled upward toward aisle shopper
            pb.add_box(
                side * 0.422,
                sy - 0.004,
                0.0,
                0.016,
                0.042,
                5.16,
                T_SPECIAL2,
                bevel=0.003,
                rot_deg=(0.0, 0.0, tilt),
                side_tile=T_SPECIAL2,
            )
            # Under-shelf cantilevered gusset brackets at each upright
            for z_post in (-2.52, -0.85, 0.85, 2.52):
                pb.add_box(side * 0.19, sy - 0.042, z_post, 0.30, 0.055, 0.018, T_METAL, bevel=0.003)

    return pb.finalize_and_normalize("prop_gondola_shelf", mats, target_dims=(0.86, 2.05, 5.20), lock_y_scale=True)


def build_glass_chiller():
    """
    2. prop_glass_chiller.glb (3.20m W across 3 +Z glass doors x 2.45m H x 1.05m D, front facing +Z!)
    Rotating by -90 deg Y places it flush on an East wall with 1.05m X depth and 3.20m Z span.
    """
    palette = {
        T_MAIN: {"rgb": (0.14, 0.21, 0.24), "rough": 0.48, "kind": "painted"},
        T_PALE: {"rgb": (0.76, 0.91, 0.94), "rough": 0.38, "kind": "painted"},
        T_DARK: {"rgb": (0.08, 0.11, 0.13), "rough": 0.72, "kind": "rubber"},
        T_METAL: {"rgb": (0.78, 0.82, 0.85), "rough": 0.26, "kind": "brushed"},
        T_SPECIAL1: {"rgb": (0.16, 0.23, 0.26), "rough": 0.55, "kind": "louvers"},
        T_GRAPHIC1: {
            "rgb": (0.84, 0.97, 0.99),
            "rough": 0.24,
            "kind": "label",
            "accent": (0.10, 0.58, 0.68),
            "text": "CHILLED",
            "subtext": "DRINKS 24H",
        },
    }
    mats = create_prop_materials(
        "prop_glass_chiller",
        palette,
        metallic=0.24,
        glass_cfg={"color": (0.64, 0.88, 0.94), "alpha": 0.30, "roughness": 0.08, "metallic": 0.20},
        glow_cfg={"color": (0.62, 0.95, 1.00), "strength": 1.45},
    )
    pb = PropBuilder()

    # Bottom compressor plinth + front louver grille (Y = 0..0.34)
    pb.add_box(0.0, 0.17, -0.02, 3.20, 0.34, 1.01, T_MAIN, bevel=0.012)
    for gx in (-1.02, 0.0, 1.02):
        pb.add_box(gx, 0.17, 0.495, 0.94, 0.24, 0.03, T_SPECIAL1, bevel=0.005, front_tile=T_SPECIAL1)

    # Recessed pale-cyan insulated cabinet tub open toward +Z (Y = 0.34..2.18)
    pb.add_hollow_box(0.0, 1.26, -0.03, 3.20, 1.84, 0.98, wall_t=0.075, open_face="+Z", outer_tile=T_MAIN, inner_tile=T_PALE, bevel=0.01)

    # Interior vertical cold-LED light strips on mullions & jambs (mat_idx = 2 glow)
    for lx in (-1.50, -0.51, 0.51, 1.50):
        pb.add_box(lx, 1.26, 0.38, 0.028, 1.68, 0.028, T_GLOW, bevel=0.004, mat_idx=2)

    # 4 interior coated wire shelves with front retainer lips & wire ribs
    for sy in (0.56, 0.96, 1.36, 1.76):
        pb.add_box(0.0, sy, -0.04, 3.00, 0.022, 0.74, T_METAL, bevel=0.004)
        pb.add_box(0.0, sy + 0.022, 0.32, 3.00, 0.028, 0.018, T_METAL, bevel=0.003)
        for wx in np.linspace(-1.38, 1.38, 14):
            pb.add_box(float(wx), sy + 0.008, -0.04, 0.012, 0.012, 0.72, T_METAL, bevel=0.002)

    # Top glowing header lightbox (Y = 2.18..2.45) protruding slightly forward (+Z)
    pb.add_box(0.0, 2.315, 0.01, 3.20, 0.27, 1.03, T_MAIN, bevel=0.012)
    pb.add_box(0.0, 2.315, 0.515, 3.04, 0.19, 0.024, T_GRAPHIC1, bevel=0.005, front_tile=T_GRAPHIC1, mat_idx=2)

    # 2 vertical door mullions + 3 framed glass doors on +Z with vertical chrome handles
    for mx in (-0.52, 0.52):
        pb.add_box(mx, 1.26, 0.465, 0.055, 1.82, 0.045, T_MAIN, bevel=0.005)

    door_xs = (-1.04, 0.0, 1.04)
    for di, dx in enumerate(door_xs):
        dw, dh = 0.98, 1.78
        dz = 0.485
        # Aluminum/dark-charcoal perimeter frame + magnetic rubber gasket
        pb.add_box(dx, 1.26 + dh * 0.5 - 0.025, dz, dw, 0.05, 0.036, T_METAL, bevel=0.005)
        pb.add_box(dx, 1.26 - dh * 0.5 + 0.025, dz, dw, 0.05, 0.036, T_METAL, bevel=0.005)
        pb.add_box(dx - dw * 0.5 + 0.025, 1.26, dz, 0.05, dh - 0.10, 0.036, T_METAL, bevel=0.005)
        pb.add_box(dx + dw * 0.5 - 0.025, 1.26, dz, 0.05, dh - 0.10, 0.036, T_METAL, bevel=0.005)
        # Translucent glass pane (mat_idx = 1)
        pb.add_box(dx, 1.26, dz, dw - 0.09, dh - 0.09, 0.014, T_PALE, bevel=0.002, mat_idx=1)
        # Vertical chrome pull handle + standoffs (reaching +Z = +0.525)
        hx = dx + (0.38 if di < 2 else -0.38)
        pb.add_box(hx, 1.24, 0.522, 0.026, 0.48, 0.024, T_METAL, bevel=0.006)
        pb.add_box(hx, 1.44, 0.504, 0.022, 0.024, 0.032, T_METAL, bevel=0.003)
        pb.add_box(hx, 1.04, 0.504, 0.022, 0.024, 0.032, T_METAL, bevel=0.003)

    return pb.finalize_and_normalize("prop_glass_chiller", mats, target_dims=(3.20, 2.45, 1.05))


def build_checkout_counter():
    """
    3. prop_checkout_counter.glb (~4.00m W x 1.02m H x 0.92m D)
    Clerk side at +Z, customer side at -Z.
    Features: recessed dark rubber conveyor belt, stainless bagging well on right,
    hollowed under-counter crouch-hide alcove on +Z (~1.24m wide x 0.82m high!), clerk drawers, trim.
    """
    palette = {
        T_MAIN: {"rgb": (0.20, 0.29, 0.33), "rough": 0.58, "kind": "painted"},
        T_SEC: {"rgb": (0.80, 0.83, 0.81), "rough": 0.42, "kind": "painted"},
        T_DARK: {"rgb": (0.10, 0.12, 0.14), "rough": 0.86, "kind": "rubber"},
        T_METAL: {"rgb": (0.74, 0.78, 0.80), "rough": 0.30, "kind": "brushed"},
        T_ACCENT1: {"rgb": (0.14, 0.62, 0.68), "rough": 0.42, "kind": "painted"},
        T_SPECIAL2: {"rgb": (0.15, 0.17, 0.19), "rough": 0.88, "kind": "rubber"},
    }
    mats = create_prop_materials("prop_checkout_counter", palette, metallic=0.18)
    pb = PropBuilder()

    # Recessed bottom kick-toe plinth (Y = 0..0.08) split around hide alcove so alcove floor sits low!
    pb.add_box(-1.32, 0.04, 0.0, 1.32, 0.08, 0.82, T_DARK, bevel=0.008)
    pb.add_box(1.32, 0.04, 0.0, 1.32, 0.08, 0.82, T_DARK, bevel=0.008)
    # Thin alcove floor sill (Y = 0..0.025) so Y_min=0 while leaving 0.82m crouch headroom!
    pb.add_box(0.0, 0.0125, 0.0, 1.36, 0.025, 0.84, T_DARK, bevel=0.004)

    # Customer-facing front wall (-Z) & decorative horizontal teal/metal trim rails
    pb.add_box(0.0, 0.48, -0.41, 3.94, 0.84, 0.08, T_MAIN, bevel=0.010)
    pb.add_box(0.0, 0.76, -0.455, 3.98, 0.045, 0.022, T_ACCENT1, bevel=0.005)
    pb.add_box(0.0, 0.22, -0.455, 3.98, 0.038, 0.022, T_METAL, bevel=0.005)
    # Customer bag-rest ledge on -Z
    pb.add_box(-0.70, 0.64, -0.455, 2.20, 0.032, 0.06, T_METAL, bevel=0.006)

    # Left bay (-X: -1.97 .. -0.62) solid cabinet + 3 clerk drawers facing +Z
    pb.add_box(-1.295, 0.48, 0.02, 1.35, 0.84, 0.78, T_MAIN, bevel=0.010)
    for dy in (0.24, 0.48, 0.72):
        pb.add_box(-1.295, dy, 0.422, 1.18, 0.19, 0.028, T_SEC, bevel=0.006)
        pb.add_box(-1.295, dy + 0.03, 0.444, 0.22, 0.024, 0.022, T_METAL, bevel=0.004)

    # Center HOLLOW UNDER-COUNTER HIDE ALCOVE opening on +Z (X in [-0.62, +0.62] = 1.24m wide, Y = 0.025..0.855 = 0.83m high!)
    # Alcove inner dark shadow lining on ceiling & side cheeks
    pb.add_box(0.0, 0.865, 0.02, 1.28, 0.04, 0.80, T_DARK, bevel=0.005)
    pb.add_box(-0.61, 0.44, 0.02, 0.03, 0.82, 0.78, T_DARK, bevel=0.004)
    pb.add_box(0.61, 0.44, 0.02, 0.03, 0.82, 0.78, T_DARK, bevel=0.004)
    pb.add_box(0.0, 0.44, -0.36, 1.20, 0.82, 0.025, T_DARK, bevel=0.004)

    # Right bay (+X: +0.62 .. +1.97) under-bagging cabinet + twin clerk doors facing +Z
    pb.add_box(1.295, 0.44, 0.02, 1.35, 0.76, 0.78, T_MAIN, bevel=0.010)
    for dx in (0.98, 1.61):
        pb.add_box(dx, 0.44, 0.422, 0.58, 0.68, 0.026, T_MAIN, bevel=0.006)
        pb.add_box(dx - 0.20, 0.48, 0.444, 0.024, 0.16, 0.022, T_METAL, bevel=0.004)

    # Stainless bumper corner guards on outer ends
    for sx in (-1.985, 1.985):
        pb.add_box(sx, 0.48, -0.43, 0.032, 0.84, 0.06, T_METAL, bevel=0.006)

    # Countertop deck (Y = 0.88..0.96) + raised customer edge lip (up to 1.02)
    pb.add_box(-0.42, 0.93, 0.0, 3.16, 0.075, 0.92, T_SEC, bevel=0.010)
    pb.add_box(0.0, 0.99, -0.43, 4.00, 0.06, 0.06, T_SEC, bevel=0.008)

    # Dark recessed rubber conveyor belt on left/center top (X = -1.86 .. +0.36)
    pb.add_box(-0.75, 0.974, -0.02, 2.26, 0.022, 0.54, T_METAL, bevel=0.004)
    pb.add_box(-0.75, 0.985, -0.02, 2.12, 0.020, 0.46, T_SPECIAL2, bevel=0.004, top_tile=T_SPECIAL2)
    # Stainless belt end-rollers
    for rx in (-1.83, 0.33):
        pb.add_lathe([(0.016, -0.22), (0.016, 0.22)], cx=rx, cy=0.982, cz=-0.02, tile=T_METAL, segs=12, rot_deg=(90.0, 0.0, 0.0))

    # Right-side recessed stainless steel bagging well (X = +1.16 .. +1.96, hollowed open +Y)
    pb.add_hollow_box(1.56, 0.90, 0.02, 0.84, 0.18, 0.84, wall_t=0.04, open_face="+Y", outer_tile=T_SEC, inner_tile=T_METAL, bevel=0.006)
    # Sloped stainless slide ramp from scanner deck into bagging well
    pb.add_box(1.06, 0.92, 0.02, 0.26, 0.024, 0.74, T_METAL, bevel=0.004, rot_deg=(0.0, 0.0, -14.0))

    return pb.finalize_and_normalize("prop_checkout_counter", mats, target_dims=(4.00, 1.02, 0.92), lock_y_scale=True)


def build_pos_register():
    """4. prop_pos_register.glb (~0.52m W x 0.38m H x 0.44m D)"""
    palette = {
        T_MAIN: {"rgb": (0.16, 0.22, 0.26), "rough": 0.48, "kind": "painted"},
        T_SEC: {"rgb": (0.24, 0.31, 0.36), "rough": 0.52, "kind": "painted"},
        T_DARK: {"rgb": (0.08, 0.10, 0.12), "rough": 0.68, "kind": "rubber"},
        T_METAL: {"rgb": (0.74, 0.78, 0.80), "rough": 0.30, "kind": "brushed"},
        T_ACCENT1: {"rgb": (0.16, 0.68, 0.62), "rough": 0.38, "kind": "painted"},
        T_ACCENT2: {"rgb": (0.88, 0.64, 0.18), "rough": 0.40, "kind": "painted"},
        T_WARM: {"rgb": (0.82, 0.24, 0.22), "rough": 0.40, "kind": "painted"},
        T_PALE: {"rgb": (0.90, 0.91, 0.88), "rough": 0.42, "kind": "painted"},
        T_GRAPHIC1: {
            "rgb": (0.07, 0.16, 0.18),
            "rough": 0.20,
            "kind": "label",
            "accent": (0.12, 0.48, 0.52),
            "text": "$00:00",
            "subtext": "POS READY",
            "sub_rgb": (0.55, 0.95, 0.88),
        },
    }
    mats = create_prop_materials(
        "prop_pos_register",
        palette,
        metallic=0.18,
        glow_cfg={"color": (0.36, 0.95, 0.84), "strength": 1.1},
    )
    pb = PropBuilder()

    # Rubber feet + heavy sliding steel cash drawer base (Y = 0..0.105)
    for fx in (-0.21, 0.21):
        for fz in (-0.17, 0.17):
            pb.add_box(fx, 0.008, fz, 0.05, 0.016, 0.05, T_DARK, bevel=0.003)
    pb.add_box(0.0, 0.060, 0.0, 0.52, 0.092, 0.44, T_MAIN, bevel=0.008)
    # Partially stepped-out drawer face (+Z) with media slot, keylock, and inner bill-tray divider rim
    pb.add_box(0.0, 0.060, 0.215, 0.50, 0.078, 0.024, T_SEC, bevel=0.005)
    pb.add_box(-0.11, 0.062, 0.228, 0.15, 0.012, 0.010, T_DARK, bevel=0.002)
    pb.add_lathe([(0.011, 0.0), (0.011, 0.012)], cx=0.19, cy=0.060, cz=0.226, tile=T_METAL, segs=12, rot_deg=(90.0, 0.0, 0.0))

    # Sculpted mid-chassis console & receipt-roll housing on left
    pb.add_box(0.0, 0.155, -0.02, 0.48, 0.105, 0.36, T_MAIN, bevel=0.010)
    pb.add_box(-0.16, 0.215, -0.04, 0.13, 0.065, 0.22, T_SEC, bevel=0.008)
    pb.add_box(-0.16, 0.252, -0.02, 0.085, 0.024, 0.012, T_PALE, bevel=0.002, rot_deg=(-18.0, 0.0, 0.0))

    # Sloped physical color-coded keycap deck on +Z (clerk side)
    pb.add_box(0.05, 0.158, 0.115, 0.34, 0.045, 0.17, T_SEC, bevel=0.006, rot_deg=(22.0, 0.0, 0.0))
    key_tiles = [T_PALE, T_PALE, T_PALE, T_ACCENT2, T_ACCENT1, T_WARM]
    for r in range(4):
        for c in range(6):
            kx = -0.085 + c * 0.052
            kz = 0.062 + r * 0.034
            ky = 0.192 - r * 0.013
            kt = key_tiles[c] if r < 3 else (T_ACCENT1 if c >= 4 else T_PALE)
            pb.add_box(kx, ky, kz, 0.040, 0.018, 0.026, kt, bevel=0.004, rot_deg=(22.0, 0.0, 0.0))

    # Magnetic card-reader track along right side
    pb.add_box(0.238, 0.175, 0.05, 0.028, 0.048, 0.24, T_DARK, bevel=0.005)

    # Swivel neck + angled clerk display hood facing +Z (Y up to 0.38m)
    pb.add_lathe([(0.028, 0.0), (0.024, 0.075)], cx=0.04, cy=0.20, cz=-0.03, tile=T_DARK, segs=12)
    pb.add_box(0.04, 0.312, 0.00, 0.38, 0.135, 0.065, T_MAIN, bevel=0.008, rot_deg=(-16.0, 0.0, 0.0), front_tile=T_GRAPHIC1)
    # Recessed sun-hood visor around clerk screen
    pb.add_box(0.04, 0.372, 0.022, 0.38, 0.016, 0.085, T_DARK, bevel=0.003, rot_deg=(-16.0, 0.0, 0.0))

    # Customer-facing rear pole VFD display facing -Z
    pb.add_lathe([(0.020, 0.0), (0.018, 0.115)], cx=-0.15, cy=0.205, cz=-0.14, tile=T_METAL, segs=10)
    pb.add_box(-0.15, 0.335, -0.14, 0.18, 0.058, 0.042, T_DARK, bevel=0.005, back_tile=T_GRAPHIC1)
    pb.add_box(-0.15, 0.335, -0.162, 0.14, 0.032, 0.006, T_GLOW, bevel=0.002, mat_idx=1)

    return pb.finalize_and_normalize("prop_pos_register", mats, target_dims=(0.52, 0.38, 0.44))


def build_barcode_scanner():
    """5. prop_barcode_scanner.glb (~0.34m W x 0.28m H x 0.30m D)"""
    palette = {
        T_MAIN: {"rgb": (0.13, 0.17, 0.20), "rough": 0.44, "kind": "painted"},
        T_METAL: {"rgb": (0.76, 0.80, 0.82), "rough": 0.28, "kind": "brushed"},
        T_DARK: {"rgb": (0.07, 0.08, 0.10), "rough": 0.76, "kind": "rubber"},
        T_ACCENT1: {"rgb": (0.72, 0.10, 0.12), "rough": 0.18, "kind": "painted"},
    }
    mats = create_prop_materials(
        "prop_barcode_scanner",
        palette,
        metallic=0.22,
        glass_cfg={"color": (0.78, 0.12, 0.15), "alpha": 0.52, "roughness": 0.08, "metallic": 0.16},
        glow_cfg={"color": (1.00, 0.18, 0.18), "strength": 2.0},
    )
    pb = PropBuilder()

    # Countertop bi-optic scanner base + stainless steel platter surround
    pb.add_box(0.0, 0.028, 0.0, 0.34, 0.056, 0.30, T_MAIN, bevel=0.008)
    pb.add_box(0.0, 0.058, 0.015, 0.31, 0.012, 0.25, T_METAL, bevel=0.004)
    # Recessed crimson-glass horizontal scan window + glowing laser crossbars
    pb.add_box(0.0, 0.062, 0.015, 0.20, 0.008, 0.16, T_ACCENT1, bevel=0.002, mat_idx=1)
    pb.add_box(0.0, 0.064, 0.015, 0.17, 0.004, 0.008, T_GLOW, bevel=0.001, mat_idx=2)
    pb.add_box(0.0, 0.064, 0.015, 0.008, 0.004, 0.13, T_GLOW, bevel=0.001, mat_idx=2)

    # Rear vertical bi-optic tower + curved cobra-neck overhead laser head
    pb.add_box(0.0, 0.105, -0.105, 0.18, 0.095, 0.075, T_MAIN, bevel=0.008)
    pb.add_box(0.0, 0.110, -0.066, 0.13, 0.062, 0.008, T_ACCENT1, bevel=0.002, mat_idx=1)

    cobra_pts = [
        (0.0, 0.145, -0.110),
        (0.0, 0.195, -0.115),
        (0.0, 0.242, -0.085),
        (0.0, 0.264, -0.025),
        (0.0, 0.258, 0.042),
    ]
    pb.add_pipe(cobra_pts, radius=0.024, tile=T_MAIN, segs=12, radii=[0.030, 0.026, 0.023, 0.022, 0.026])

    # Sculpted cobra laser head tilted downward toward platter
    pb.add_box(0.0, 0.248, 0.065, 0.115, 0.044, 0.088, T_MAIN, bevel=0.009, rot_deg=(28.0, 0.0, 0.0))
    pb.add_box(0.0, 0.232, 0.076, 0.086, 0.012, 0.052, T_GLOW, bevel=0.003, rot_deg=(28.0, 0.0, 0.0), mat_idx=2)

    return pb.finalize_and_normalize("prop_barcode_scanner", mats, target_dims=(0.34, 0.28, 0.30))


def build_reject_bell():
    """6. prop_reject_bell.glb (~0.22m W x 0.18m H x 0.22m D)"""
    palette = {
        T_ACCENT1: {"rgb": (0.84, 0.10, 0.14), "rough": 0.22, "kind": "painted"},
        T_SPECIAL1: {"rgb": (0.88, 0.72, 0.14), "rough": 0.50, "kind": "hazard"},
        T_DARK: {"rgb": (0.09, 0.10, 0.12), "rough": 0.78, "kind": "rubber"},
        T_METAL: {"rgb": (0.82, 0.84, 0.86), "rough": 0.22, "kind": "brushed"},
    }
    mats = create_prop_materials("prop_reject_bell", palette, metallic=0.28)
    pb = PropBuilder()

    # 4 corner non-slip rubber pads + beveled hazard-striped base platform
    for fx in (-0.082, 0.082):
        for fz in (-0.082, 0.082):
            pb.add_lathe([(0.018, 0.0), (0.018, 0.010)], cx=fx, cy=0.0, cz=fz, tile=T_DARK, segs=10)
    pb.add_box(0.0, 0.026, 0.0, 0.22, 0.036, 0.22, T_DARK, bevel=0.007, top_tile=T_SPECIAL1, front_tile=T_SPECIAL1, back_tile=T_SPECIAL1, side_tile=T_SPECIAL1)

    # Stepped dark steel collar ring
    pb.add_lathe([(0.092, 0.042), (0.088, 0.058), (0.078, 0.062)], tile=T_DARK, segs=24)

    # Iconic bright crimson enameled metal service dome
    dome_prof = [
        (0.086, 0.060),
        (0.087, 0.078),
        (0.082, 0.098),
        (0.071, 0.118),
        (0.054, 0.135),
        (0.032, 0.147),
        (0.010, 0.152),
    ]
    pb.add_lathe(dome_prof, tile=T_ACCENT1, segs=24, cap_bottom=False, cap_top=True)

    # Top chrome plunger shaft + striker button cap up to Y = 0.18m
    pb.add_lathe(
        [(0.008, 0.150), (0.008, 0.168), (0.022, 0.170), (0.022, 0.178), (0.016, 0.180)],
        tile=T_METAL,
        segs=16,
    )

    return pb.finalize_and_normalize("prop_reject_bell", mats, target_dims=(0.22, 0.18, 0.22))


def build_bag_stand():
    """7. prop_bag_stand.glb (~0.36m W x 0.42m H x 0.28m D)"""
    palette = {
        T_METAL: {"rgb": (0.78, 0.82, 0.84), "rough": 0.26, "kind": "brushed"},
        T_DARK: {"rgb": (0.12, 0.15, 0.17), "rough": 0.72, "kind": "rubber"},
        T_PALE: {"rgb": (0.90, 0.94, 0.95), "rough": 0.48, "kind": "crinkle"},
    }
    mats = create_prop_materials("prop_bag_stand", palette, metallic=0.30)
    pb = PropBuilder()

    # Weighted dark/chrome base plate + rubber pads
    for fx in (-0.13, 0.13):
        for fz in (-0.10, 0.10):
            pb.add_box(fx, 0.005, fz, 0.036, 0.010, 0.036, T_DARK, bevel=0.002)
    pb.add_box(0.0, 0.020, 0.0, 0.30, 0.022, 0.28, T_DARK, bevel=0.005, top_tile=T_METAL)

    # Chrome wire arch frame rising to Y = 0.42m
    arch_pts = [
        (-0.12, 0.03, -0.06),
        (-0.12, 0.36, -0.03),
        (-0.08, 0.415, 0.0),
        (0.08, 0.415, 0.0),
        (0.12, 0.36, -0.03),
        (0.12, 0.03, -0.06),
    ]
    pb.add_pipe(arch_pts, radius=0.007, tile=T_METAL, segs=10)

    # Rear stabilizer strut
    pb.add_pipe([(0.0, 0.03, -0.11), (0.0, 0.24, -0.06), (0.0, 0.415, 0.0)], radius=0.006, tile=T_METAL, segs=8)

    # Curved side bag-handle hooks extending out to +/- 0.18m (0.36m W total)
    for side in (-1.0, 1.0):
        hook = [
            (side * 0.12, 0.34, -0.02),
            (side * 0.175, 0.345, 0.03),
            (side * 0.175, 0.365, 0.085),
            (side * 0.155, 0.390, 0.095),
        ]
        pb.add_pipe(hook, radius=0.0055, tile=T_METAL, segs=8)

    # Center bag-tab retention tongue + thin stack of flat spare bags hanging cleanly
    pb.add_box(0.0, 0.385, 0.025, 0.045, 0.045, 0.018, T_METAL, bevel=0.003)
    pb.add_box(0.0, 0.215, 0.025, 0.21, 0.28, 0.014, T_PALE, bevel=0.004)

    return pb.finalize_and_normalize("prop_bag_stand", mats, target_dims=(0.36, 0.42, 0.28))


def build_plastic_bag():
    """8. prop_plastic_bag.glb (~0.28m W x 0.36m H x 0.22m D)"""
    palette = {
        T_PALE: {"rgb": (0.91, 0.95, 0.96), "rough": 0.42, "kind": "crinkle"},
        T_GRAPHIC1: {
            "rgb": (0.92, 0.96, 0.97),
            "rough": 0.40,
            "kind": "label",
            "accent": (0.12, 0.64, 0.72),
            "text": "MART",
            "subtext": "THANK YOU",
            "sub_rgb": (0.10, 0.48, 0.56),
        },
    }
    mats = create_prop_materials("prop_plastic_bag", palette, metallic=0.04)
    pb = PropBuilder()

    # Crinkled puffed T-shirt shopping bag belly (Y = 0.0 .. 0.245)
    slices = [
        (0.004, 0.105, 0.065, 0.62, 0.0, 0.0),
        (0.045, 0.136, 0.102, 0.68, 0.0, 0.0),
        (0.115, 0.140, 0.108, 0.74, 0.003, 0.002),
        (0.185, 0.128, 0.092, 0.72, -0.002, 0.0),
        (0.238, 0.112, 0.064, 0.65, 0.0, 0.0),
    ]
    pb.add_pillow_pouch(slices, tile=T_PALE, front_tile=T_GRAPHIC1, segs=24, axis="Y", crinkle_amp=0.005, seed=21)

    # Twin gusseted convenience-store loop handles rising from shoulders to Y = 0.36m
    for side in (-1.0, 1.0):
        loop_pts = [
            (side * 0.088, 0.228, 0.044),
            (side * 0.098, 0.292, 0.036),
            (side * 0.086, 0.352, 0.008),
            (side * 0.084, 0.352, -0.012),
            (side * 0.096, 0.292, -0.038),
            (side * 0.088, 0.228, -0.044),
        ]
        pb.add_pipe(loop_pts, radius=0.011, tile=T_PALE, segs=8, radii=[0.016, 0.012, 0.010, 0.010, 0.012, 0.016])

    return pb.finalize_and_normalize("prop_plastic_bag", mats, target_dims=(0.28, 0.36, 0.22))


def build_cctv_crt():
    """9. prop_cctv_crt.glb (~0.54m W x 0.46m H x 0.44m D)"""
    palette = {
        T_MAIN: {"rgb": (0.20, 0.25, 0.28), "rough": 0.56, "kind": "painted"},
        T_SEC: {"rgb": (0.28, 0.34, 0.37), "rough": 0.52, "kind": "painted"},
        T_DARK: {"rgb": (0.08, 0.10, 0.12), "rough": 0.72, "kind": "rubber"},
        T_METAL: {"rgb": (0.72, 0.76, 0.78), "rough": 0.30, "kind": "brushed"},
        T_SPECIAL1: {"rgb": (0.18, 0.23, 0.26), "rough": 0.58, "kind": "louvers"},
        T_GRAPHIC1: {"rgb": (0.08, 0.22, 0.21), "rough": 0.16, "kind": "crt_screen"},
        T_ACCENT1: {"rgb": (0.22, 0.90, 0.42), "rough": 0.25, "kind": "painted"},
        T_ACCENT2: {"rgb": (0.92, 0.20, 0.20), "rough": 0.25, "kind": "painted"},
    }
    mats = create_prop_materials(
        "prop_cctv_crt",
        palette,
        metallic=0.18,
        glow_cfg={"color": (0.28, 0.88, 0.76), "strength": 0.85},
    )
    pb = PropBuilder()

    # Swivel pedestal foot (Y = 0..0.055)
    pb.add_box(0.0, 0.018, 0.01, 0.36, 0.036, 0.30, T_DARK, bevel=0.008)
    pb.add_lathe([(0.11, 0.032), (0.095, 0.062)], cx=0.0, cy=0.0, cz=0.01, tile=T_SEC, segs=18)

    # Main chunky CRT front cabinet + tapered rear electron-gun housing (-Z)
    pb.add_box(0.0, 0.255, 0.05, 0.54, 0.39, 0.24, T_MAIN, bevel=0.014, side_tile=T_SPECIAL1)
    pb.add_box(0.0, 0.255, -0.12, 0.40, 0.30, 0.16, T_MAIN, bevel=0.016, top_tile=T_SPECIAL1)
    pb.add_box(0.0, 0.250, -0.205, 0.24, 0.19, 0.06, T_SEC, bevel=0.012)

    # 4 rear BNC coaxial metal connector nubs protruding on -Z
    for bx in (-0.075, -0.025, 0.025, 0.075):
        pb.add_lathe([(0.010, 0.0), (0.010, 0.022), (0.006, 0.026)], cx=bx, cy=0.22, cz=-0.228, tile=T_METAL, segs=10, rot_deg=(-90.0, 0.0, 0.0))

    # Recessed dark screen bezel + protruding anti-glare sun hood on +Z
    pb.add_box(0.0, 0.282, 0.175, 0.48, 0.295, 0.032, T_DARK, bevel=0.006)
    pb.add_box(0.0, 0.438, 0.192, 0.51, 0.020, 0.072, T_DARK, bevel=0.004)
    pb.add_box(-0.248, 0.285, 0.192, 0.018, 0.30, 0.065, T_DARK, bevel=0.004)
    pb.add_box(0.248, 0.285, 0.192, 0.018, 0.30, 0.065, T_DARK, bevel=0.004)

    # Curved CRT phosphor glass screen
    pb.add_box(0.0, 0.282, 0.186, 0.42, 0.255, 0.022, T_GRAPHIC1, bevel=0.010, front_tile=T_GRAPHIC1)

    # Lower control strip: CH 1-4 + NV buttons, rotary knobs, and green/red LEDs
    pb.add_box(0.0, 0.098, 0.176, 0.48, 0.052, 0.028, T_SEC, bevel=0.005)
    for bi in range(5):  # CH1, CH2, CH3, CH4, NV
        bx = -0.17 + bi * 0.052
        bt = T_ACCENT1 if bi == 4 else T_METAL
        pb.add_box(bx, 0.098, 0.194, 0.036, 0.022, 0.016, bt, bevel=0.003)
    # Rotary brightness/contrast knobs
    for kx in (0.11, 0.155):
        pb.add_lathe([(0.013, 0.0), (0.011, 0.018)], cx=kx, cy=0.098, cz=0.188, tile=T_DARK, segs=12, rot_deg=(90.0, 0.0, 0.0))
    # Green power LED & Red REC LED
    pb.add_box(0.198, 0.106, 0.192, 0.012, 0.010, 0.010, T_ACCENT1, bevel=0.002, mat_idx=1)
    pb.add_box(0.218, 0.106, 0.192, 0.012, 0.010, 0.010, T_ACCENT2, bevel=0.002)

    return pb.finalize_and_normalize("prop_cctv_crt", mats, target_dims=(0.54, 0.46, 0.44))


def build_microwave_oven():
    """10. prop_microwave_oven.glb (~0.62m W x 0.38m H x 0.46m D, door facing +Z)"""
    palette = {
        T_MAIN: {"rgb": (0.85, 0.88, 0.89), "rough": 0.38, "kind": "painted"},
        T_SEC: {"rgb": (0.15, 0.19, 0.22), "rough": 0.44, "kind": "painted"},
        T_DARK: {"rgb": (0.07, 0.09, 0.11), "rough": 0.62, "kind": "pegboard"},  # Faraday door mesh!
        T_METAL: {"rgb": (0.78, 0.82, 0.85), "rough": 0.26, "kind": "brushed"},
        T_SPECIAL1: {"rgb": (0.80, 0.83, 0.85), "rough": 0.42, "kind": "louvers"},
        T_GRAPHIC1: {
            "rgb": (0.06, 0.16, 0.12),
            "rough": 0.20,
            "kind": "label",
            "accent": (0.10, 0.32, 0.24),
            "text": "00:00",
            "text_rgb": (0.42, 0.98, 0.62),
            "subtext": "800W",
            "sub_rgb": (0.42, 0.98, 0.62),
        },
    }
    mats = create_prop_materials(
        "prop_microwave_oven",
        palette,
        metallic=0.20,
        glass_cfg={"color": (0.10, 0.14, 0.17), "alpha": 0.56, "roughness": 0.08, "metallic": 0.22},
        glow_cfg={"color": (0.35, 0.96, 0.58), "strength": 1.1},
    )
    pb = PropBuilder()

    # 4 rubber appliance feet
    for fx in (-0.25, 0.25):
        for fz in (-0.16, 0.15):
            pb.add_lathe([(0.020, 0.0), (0.018, 0.022)], cx=fx, cy=0.0, cz=fz, tile=T_SEC, segs=12)

    # Beveled white/silver outer chassis with recessed inner cavity behind door
    pb.add_hollow_box(-0.075, 0.20, -0.02, 0.45, 0.356, 0.40, wall_t=0.036, open_face="+Z", outer_tile=T_MAIN, inner_tile=T_SEC, bevel=0.010)
    pb.add_box(0.225, 0.20, -0.02, 0.15, 0.356, 0.40, T_MAIN, bevel=0.010, side_tile=T_SPECIAL1)
    # Interior glass turntable platter inside cavity
    pb.add_lathe([(0.125, 0.0), (0.125, 0.012)], cx=-0.075, cy=0.062, cz=-0.02, tile=T_MAIN, segs=18)

    # Front hinged door on +Z (-0.295 .. +0.145) with dark perforated mesh + glass window
    pb.add_box(-0.075, 0.20, 0.188, 0.435, 0.338, 0.026, T_SEC, bevel=0.008)
    pb.add_box(-0.090, 0.20, 0.184, 0.31, 0.22, 0.010, T_DARK, bevel=0.003, front_tile=T_DARK)
    pb.add_box(-0.090, 0.20, 0.198, 0.32, 0.23, 0.008, T_SEC, bevel=0.002, mat_idx=1)

    # Vertical silver pull handle on right side of door (+Z = +0.23m)
    pb.add_box(0.112, 0.20, 0.224, 0.022, 0.25, 0.020, T_METAL, bevel=0.005)
    pb.add_box(0.112, 0.295, 0.208, 0.020, 0.022, 0.026, T_METAL, bevel=0.003)
    pb.add_box(0.112, 0.105, 0.208, 0.020, 0.022, 0.026, T_METAL, bevel=0.003)

    # Right-side control panel: LED timer screen, 3x3 tactile keypad, rotary dial & door-open bar
    pb.add_box(0.225, 0.20, 0.186, 0.142, 0.338, 0.022, T_SEC, bevel=0.006)
    pb.add_box(0.225, 0.312, 0.198, 0.108, 0.052, 0.008, T_GRAPHIC1, bevel=0.002, front_tile=T_GRAPHIC1)
    for r in range(3):
        for c in range(3):
            pb.add_box(0.190 + c * 0.035, 0.252 - r * 0.026, 0.199, 0.026, 0.016, 0.008, T_METAL, bevel=0.002)
    # Rotary dial knob + glowing ring
    pb.add_lathe([(0.026, 0.0), (0.024, 0.022)], cx=0.225, cy=0.140, cz=0.196, tile=T_METAL, segs=16, rot_deg=(90.0, 0.0, 0.0))
    # Wide lower push-to-open door button
    pb.add_box(0.225, 0.068, 0.202, 0.112, 0.034, 0.018, T_MAIN, bevel=0.004)

    return pb.finalize_and_normalize("prop_microwave_oven", mats, target_dims=(0.62, 0.38, 0.46))


def build_warehouse_rack():
    """11. prop_warehouse_rack.glb (~1.80m W x 2.20m H x 0.85m D)"""
    palette = {
        T_MAIN: {"rgb": (0.14, 0.29, 0.34), "rough": 0.54, "kind": "painted"},
        T_ACCENT1: {"rgb": (0.88, 0.42, 0.12), "rough": 0.48, "kind": "painted"},  # Industrial safety orange beams
        T_METAL: {"rgb": (0.66, 0.70, 0.72), "rough": 0.38, "kind": "brushed"},
        T_WARM: {"rgb": (0.66, 0.50, 0.31), "rough": 0.80, "kind": "wood"},        # Wooden pallet
        T_DARK: {"rgb": (0.12, 0.14, 0.16), "rough": 0.72, "kind": "rubber"},
    }
    mats = create_prop_materials("prop_warehouse_rack", palette, metallic=0.25)
    pb = PropBuilder()

    # 4 bolted steel upright columns + floor anchor footplates
    col_xs = (-0.86, 0.86)
    col_zs = (-0.39, 0.39)
    for cx in col_xs:
        for cz in col_zs:
            pb.add_box(cx, 0.012, cz, 0.10, 0.024, 0.10, T_DARK, bevel=0.003)
            pb.add_box(cx, 1.11, cz, 0.065, 2.18, 0.065, T_MAIN, bevel=0.006)

        # Horizontal & diagonal Z-bracing struts on left/right end frames
        for hz in (0.28, 1.10, 1.96):
            pb.add_box(cx, hz, 0.0, 0.032, 0.032, 0.72, T_MAIN, bevel=0.003)
        pb.add_pipe([(cx, 0.28, -0.36), (cx, 1.10, 0.36), (cx, 1.96, -0.36)], radius=0.015, tile=T_MAIN, segs=8)

    # 3 pairs of safety-orange crossbeams + wire decking at Y = 0.32, 1.14, 1.96
    for by in (0.32, 1.14, 1.96):
        for bz in (-0.39, 0.39):
            pb.add_box(0.0, by, bz, 1.72, 0.085, 0.045, T_ACCENT1, bevel=0.006)
            # Bolted beam end-plates
            for side in (-1.0, 1.0):
                pb.add_box(side * 0.84, by, bz, 0.04, 0.13, 0.06, T_ACCENT1, bevel=0.004)
        # Wire mesh decking support channels + longitudinal wire grid bars
        for wx in np.linspace(-0.76, 0.76, 12):
            pb.add_box(float(wx), by + 0.046, 0.0, 0.016, 0.014, 0.78, T_METAL, bevel=0.002)
        for wz in (-0.26, 0.0, 0.26):
            pb.add_box(0.0, by + 0.036, wz, 1.68, 0.018, 0.024, T_METAL, bevel=0.002)

    # Wooden pallet resting cleanly on the floor bay (Y = 0..0.135)
    for px in (-0.50, 0.0, 0.50):
        pb.add_box(px, 0.055, 0.0, 0.08, 0.09, 0.76, T_WARM, bevel=0.004)
    for pz in np.linspace(-0.34, 0.34, 6):
        pb.add_box(0.0, 0.112, float(pz), 1.16, 0.024, 0.085, T_WARM, bevel=0.003)
    for pz in (-0.32, 0.0, 0.32):
        pb.add_box(0.0, 0.010, pz, 1.16, 0.020, 0.085, T_WARM, bevel=0.003)

    return pb.finalize_and_normalize("prop_warehouse_rack", mats, target_dims=(1.80, 2.20, 0.85))


def build_utility_sink():
    """12. prop_utility_sink.glb (~0.90m W x 1.15m H x 0.62m D, front +Z)"""
    palette = {
        T_METAL: {"rgb": (0.76, 0.80, 0.83), "rough": 0.28, "kind": "brushed"},
        T_MAIN: {"rgb": (0.66, 0.71, 0.74), "rough": 0.36, "kind": "brushed"},
        T_DARK: {"rgb": (0.12, 0.14, 0.16), "rough": 0.68, "kind": "rubber"},
        T_ACCENT1: {"rgb": (0.16, 0.54, 0.82), "rough": 0.28, "kind": "painted"},  # Blue soap bottle / cold cap
        T_ACCENT2: {"rgb": (0.86, 0.22, 0.20), "rough": 0.32, "kind": "painted"},  # Hot cap
        T_PALE: {"rgb": (0.94, 0.95, 0.96), "rough": 0.36, "kind": "painted"},
    }
    mats = create_prop_materials("prop_utility_sink", palette, metallic=0.30)
    pb = PropBuilder()

    # 4 tubular stainless legs (Y = 0..0.54) + adjustable dark bullet feet + H-crossbars
    leg_xs = (-0.39, 0.39)
    leg_zs = (-0.23, 0.23)
    for lx in leg_xs:
        for lz in leg_zs:
            pb.add_lathe([(0.024, 0.0), (0.022, 0.025)], cx=lx, cy=0.0, cz=lz, tile=T_DARK, segs=10)
            pb.add_lathe([(0.019, 0.025), (0.019, 0.54)], cx=lx, cy=0.0, cz=lz, tile=T_METAL, segs=12)
        pb.add_pipe([(lx, 0.18, -0.23), (lx, 0.18, 0.23)], radius=0.013, tile=T_METAL, segs=8)
    pb.add_pipe([(-0.39, 0.18, -0.10), (0.39, 0.18, -0.10)], radius=0.013, tile=T_METAL, segs=8)

    # Deep hollowed stainless steel basin tub (Y = 0.52..0.86) + rolled rim apron
    pb.add_hollow_box(0.0, 0.69, 0.02, 0.88, 0.34, 0.56, wall_t=0.045, open_face="+Y", outer_tile=T_MAIN, inner_tile=T_METAL, bevel=0.010)
    pb.add_box(0.0, 0.865, 0.02, 0.90, 0.032, 0.58, T_METAL, bevel=0.008)
    # Recessed drain strainer ring inside basin floor
    pb.add_lathe([(0.042, 0.0), (0.038, 0.008)], cx=0.0, cy=0.565, cz=0.01, tile=T_DARK, segs=14)

    # Under-basin P-trap / S-trap drain pipe curving into rear wall (-Z)
    trap_pts = [
        (0.0, 0.52, 0.01),
        (0.0, 0.36, 0.01),
        (0.0, 0.29, 0.05),
        (0.0, 0.28, 0.11),
        (0.0, 0.35, 0.13),
        (0.0, 0.38, 0.04),
        (0.0, 0.38, -0.28),
    ]
    pb.add_pipe(trap_pts, radius=0.022, tile=T_METAL, segs=10)

    # Rear stainless backsplash + faucet deck (-Z)
    pb.add_box(0.0, 0.94, -0.255, 0.90, 0.16, 0.07, T_METAL, bevel=0.008)

    # Tall curved gooseneck faucet arching to Y = 1.15m
    pb.add_box(0.0, 0.895, -0.21, 0.22, 0.032, 0.06, T_METAL, bevel=0.005)
    faucet_pts = [
        (0.0, 0.91, -0.21),
        (0.0, 1.05, -0.21),
        (0.0, 1.135, -0.16),
        (0.0, 1.145, -0.07),
        (0.0, 1.09, -0.01),
        (0.0, 1.04, 0.00),
    ]
    pb.add_pipe(faucet_pts, radius=0.014, tile=T_METAL, segs=12)

    # Hot (left, red cap) & Cold (right, blue cap) 4-arm cross handles
    for hx, cap_t in ((-0.085, T_ACCENT2), (0.085, T_ACCENT1)):
        pb.add_lathe([(0.016, 0.91), (0.012, 0.955)], cx=hx, cy=0.0, cz=-0.21, tile=T_METAL, segs=10)
        pb.add_box(hx, 0.955, -0.21, 0.068, 0.012, 0.014, T_METAL, bevel=0.003)
        pb.add_box(hx, 0.955, -0.21, 0.014, 0.012, 0.068, T_METAL, bevel=0.003)
        pb.add_lathe([(0.009, 0.960), (0.009, 0.968)], cx=hx, cy=0.0, cz=-0.21, tile=cap_t, segs=8)

    # Blue soap pump bottle on right corner of sink rim
    soap_prof = [(0.032, 0.0), (0.035, 0.02), (0.035, 0.11), (0.020, 0.135), (0.013, 0.150)]
    pb.add_lathe(soap_prof, cx=0.34, cy=0.88, cz=-0.18, tile=T_ACCENT1, segs=14)
    pb.add_pipe([(0.34, 1.03, -0.18), (0.34, 1.065, -0.18), (0.31, 1.062, -0.14)], radius=0.006, tile=T_PALE, segs=8)

    return pb.finalize_and_normalize("prop_utility_sink", mats, target_dims=(0.90, 1.15, 0.62))


def build_staff_locker():
    """13. prop_staff_locker.glb (~0.95m W x 2.05m H x 0.54m D, front +Z)"""
    palette = {
        T_MAIN: {"rgb": (0.24, 0.33, 0.36), "rough": 0.54, "kind": "painted"},
        T_SEC: {"rgb": (0.20, 0.28, 0.31), "rough": 0.58, "kind": "painted"},
        T_DARK: {"rgb": (0.09, 0.12, 0.14), "rough": 0.74, "kind": "rubber"},
        T_METAL: {"rgb": (0.76, 0.80, 0.82), "rough": 0.28, "kind": "brushed"},
        T_SPECIAL1: {"rgb": (0.25, 0.35, 0.38), "rough": 0.54, "kind": "louvers"},
        T_PALE: {"rgb": (0.93, 0.93, 0.89), "rough": 0.50, "kind": "painted"},
    }
    mats = create_prop_materials("prop_staff_locker", palette, metallic=0.26)
    pb = PropBuilder()

    # Recessed dark steel plinth base + main twin-locker cabinet + sloped top cap
    pb.add_box(0.0, 0.045, -0.01, 0.91, 0.09, 0.49, T_DARK, bevel=0.006)
    pb.add_box(0.0, 1.035, -0.01, 0.95, 1.90, 0.50, T_SEC, bevel=0.010)
    pb.add_box(0.0, 2.015, -0.01, 0.95, 0.07, 0.51, T_SEC, bevel=0.008)

    # Center vertical mullion divider
    pb.add_box(0.0, 1.035, 0.244, 0.028, 1.86, 0.022, T_SEC, bevel=0.004)

    # Twin industrial steel doors on +Z (left -0.235, right +0.235)
    for side, dx in ((-1.0, -0.235), (1.0, 0.235)):
        pb.add_box(dx, 1.035, 0.246, 0.43, 1.84, 0.024, T_MAIN, bevel=0.006)

        # Upper & lower stamped louver vent banks (with 3D protruding louver fins!)
        for vy_bank in (1.72, 0.34):
            pb.add_box(dx, vy_bank, 0.256, 0.28, 0.22, 0.010, T_SPECIAL1, bevel=0.003, front_tile=T_SPECIAL1)
            for li in range(5):
                ly = vy_bank - 0.08 + li * 0.04
                pb.add_box(dx, ly, 0.262, 0.24, 0.014, 0.012, T_MAIN, bevel=0.002, rot_deg=(24.0, 0.0, 0.0))

        # Metallic name card holder frame + white paper label at eye level
        pb.add_box(dx, 1.44, 0.260, 0.13, 0.058, 0.010, T_METAL, bevel=0.002)
        pb.add_box(dx, 1.44, 0.264, 0.105, 0.036, 0.006, T_PALE, bevel=0.001)

        # Recessed handle pocket + chrome lift latch + padlock hasp
        hx = dx - side * 0.145
        pb.add_box(hx, 1.06, 0.254, 0.058, 0.15, 0.016, T_DARK, bevel=0.003)
        pb.add_box(hx, 1.07, 0.264, 0.022, 0.085, 0.018, T_METAL, bevel=0.003)

        # 3 outer knuckle hinges
        hinge_x = dx + side * 0.212
        for hy in (0.28, 1.04, 1.80):
            pb.add_lathe([(0.009, -0.025), (0.009, 0.025)], cx=hinge_x, cy=hy, cz=0.258, tile=T_DARK, segs=8)

    return pb.finalize_and_normalize("prop_staff_locker", mats, target_dims=(0.95, 2.05, 0.54))


def build_vintage_radio():
    """14. prop_vintage_radio.glb (~0.36m W x 0.24m H x 0.16m D, front +Z)"""
    palette = {
        T_WARM: {"rgb": (0.42, 0.25, 0.14), "rough": 0.52, "kind": "wood"},
        T_MAIN: {"rgb": (0.14, 0.16, 0.18), "rough": 0.48, "kind": "painted"},
        T_DARK: {"rgb": (0.08, 0.09, 0.11), "rough": 0.65, "kind": "louvers"},  # Speaker grille slats
        T_METAL: {"rgb": (0.80, 0.82, 0.84), "rough": 0.24, "kind": "brushed"},
        T_GRAPHIC1: {"rgb": (0.94, 0.68, 0.24), "rough": 0.22, "kind": "radio_dial"},
    }
    mats = create_prop_materials(
        "prop_vintage_radio",
        palette,
        metallic=0.20,
        glow_cfg={"color": (0.98, 0.68, 0.24), "strength": 1.25},
    )
    pb = PropBuilder()

    # 4 rubber feet + walnut wood wrap-around case + dark metal front/back faceplates
    for fx in (-0.13, 0.13):
        for fz in (-0.048, 0.048):
            pb.add_lathe([(0.014, 0.0), (0.014, 0.010)], cx=fx, cy=0.0, cz=fz, tile=T_MAIN, segs=10)
    pb.add_box(0.0, 0.095, 0.0, 0.34, 0.17, 0.135, T_WARM, bevel=0.012)
    pb.add_box(0.0, 0.095, 0.066, 0.315, 0.148, 0.014, T_MAIN, bevel=0.005)
    # Chrome perimeter bezel trim
    pb.add_box(0.0, 0.095, 0.068, 0.324, 0.156, 0.008, T_METAL, bevel=0.004)
    pb.add_box(0.0, 0.095, 0.071, 0.308, 0.140, 0.008, T_MAIN, bevel=0.003)

    # Left: Round slatted speaker grille with chrome ring
    pb.add_lathe([(0.060, 0.0), (0.058, 0.010)], cx=-0.078, cy=0.094, cz=0.072, tile=T_METAL, segs=24, rot_deg=(90.0, 0.0, 0.0))
    pb.add_lathe([(0.052, 0.0), (0.052, 0.013)], cx=-0.078, cy=0.094, cz=0.072, tile=T_DARK, segs=24, rot_deg=(90.0, 0.0, 0.0))
    for si in range(-3, 4):
        w_slat = 0.092 * math.sqrt(max(0.05, 1.0 - (si / 4.0) ** 2))
        pb.add_box(-0.078, 0.094 + si * 0.012, 0.083, w_slat, 0.004, 0.005, T_METAL, bevel=0.001)

    # Right: Glowing amber tuning dial window + twin brushed aluminum rotary knobs
    pb.add_box(0.075, 0.128, 0.078, 0.138, 0.046, 0.010, T_GRAPHIC1, bevel=0.003, front_tile=T_GRAPHIC1)
    pb.add_box(0.075, 0.128, 0.082, 0.128, 0.034, 0.004, T_GRAPHIC1, bevel=0.001, mat_idx=1)
    for kx in (0.042, 0.112):
        pb.add_lathe([(0.020, 0.0), (0.018, 0.020)], cx=kx, cy=0.064, cz=0.075, tile=T_METAL, segs=16, rot_deg=(90.0, 0.0, 0.0))

    # Top push-buttons + folding chrome/black carry handle + angled telescoping whip antenna up to Y=0.24m
    for bx in (-0.09, -0.055, -0.02):
        pb.add_box(bx, 0.184, 0.01, 0.024, 0.012, 0.018, T_METAL, bevel=0.002)
    handle_pts = [(-0.12, 0.18, 0.0), (-0.12, 0.212, 0.0), (0.12, 0.212, 0.0), (0.12, 0.18, 0.0)]
    pb.add_pipe(handle_pts, radius=0.0055, tile=T_METAL, segs=8)

    ant_pts = [(-0.135, 0.178, -0.048), (-0.01, 0.215, -0.052), (0.145, 0.238, -0.055)]
    pb.add_pipe(ant_pts, radius=0.0035, tile=T_METAL, segs=8, radii=[0.0048, 0.0035, 0.0024])
    pb.add_lathe([(0.0055, -0.005), (0.0055, 0.005)], cx=0.147, cy=0.238, cz=-0.055, tile=T_METAL, segs=8)

    return pb.finalize_and_normalize("prop_vintage_radio", mats, target_dims=(0.36, 0.24, 0.16))


def build_store_phone():
    """15. prop_store_phone.glb (~0.24m W x 0.15m H x 0.24m D, front +Z)"""
    palette = {
        T_MAIN: {"rgb": (0.15, 0.19, 0.22), "rough": 0.44, "kind": "painted"},
        T_SEC: {"rgb": (0.22, 0.28, 0.32), "rough": 0.48, "kind": "painted"},
        T_DARK: {"rgb": (0.08, 0.09, 0.11), "rough": 0.68, "kind": "rubber"},
        T_PALE: {"rgb": (0.88, 0.90, 0.88), "rough": 0.42, "kind": "painted"},
        T_ACCENT1: {"rgb": (0.86, 0.20, 0.20), "rough": 0.34, "kind": "painted"},  # Red hold button & message LED
    }
    mats = create_prop_materials("prop_store_phone", palette, metallic=0.10)
    pb = PropBuilder()

    # Wedge-sloped classic desk landline base (low at +Z front, taller at -Z rear)
    pb.add_box(0.015, 0.022, 0.0, 0.195, 0.044, 0.22, T_MAIN, bevel=0.008)
    pb.add_box(0.015, 0.056, -0.01, 0.190, 0.048, 0.205, T_MAIN, bevel=0.010, rot_deg=(16.0, 0.0, 0.0))

    # Paper extension directory strip + red message-waiting light
    pb.add_box(0.052, 0.095, -0.068, 0.098, 0.010, 0.026, T_PALE, bevel=0.002, rot_deg=(16.0, 0.0, 0.0))
    pb.add_box(0.092, 0.103, -0.092, 0.024, 0.012, 0.014, T_ACCENT1, bevel=0.002, rot_deg=(16.0, 0.0, 0.0))

    # 12 raised keycaps (3 cols x 4 rows) + 3 memory/hold buttons on right sloped console
    for r in range(4):
        for c in range(3):
            kx = 0.022 + c * 0.028
            kz = -0.028 + r * 0.028
            ky = 0.088 - r * 0.008
            pb.add_box(kx, ky, kz, 0.021, 0.014, 0.020, T_PALE, bevel=0.003, rot_deg=(16.0, 0.0, 0.0))
    for c in range(3):
        kx = 0.022 + c * 0.028
        kt = T_ACCENT1 if c == 2 else T_SEC
        pb.add_box(kx, 0.053, 0.082, 0.021, 0.013, 0.016, kt, bevel=0.002, rot_deg=(16.0, 0.0, 0.0))

    # Left cradle hook plungers + sculpted handset resting on cradle (up to Y = 0.15m)
    for hz in (-0.072, 0.072):
        pb.add_box(-0.048, 0.075, hz, 0.046, 0.026, 0.048, T_DARK, bevel=0.006)
    # Earpiece (-Z) & Mouthpiece (+Z) cups + arched ergonomic handset grip bar
    pb.add_box(-0.048, 0.104, -0.076, 0.054, 0.036, 0.062, T_SEC, bevel=0.010, rot_deg=(-8.0, 0.0, 0.0))
    pb.add_box(-0.048, 0.092, 0.078, 0.054, 0.036, 0.062, T_SEC, bevel=0.010, rot_deg=(10.0, 0.0, 0.0))
    handset_arch = [
        (-0.048, 0.112, -0.065),
        (-0.048, 0.138, -0.025),
        (-0.048, 0.142, 0.015),
        (-0.048, 0.102, 0.068),
    ]
    pb.add_pipe(handset_arch, radius=0.016, tile=T_MAIN, segs=10)

    # Helical coiled telephone cord along the left (-X) side
    coil_pts = []
    n_pts = 44
    for i in range(n_pts):
        t = i / (n_pts - 1)
        ang = t * math.tau * 7.0
        base_x = -0.096 - 0.010 * math.sin(t * math.pi)
        base_y = 0.026 + 0.055 * math.sin(t * math.pi * 0.85) + (0.048 if t > 0.82 else 0.0) * ((t - 0.82) / 0.18)
        base_z = -0.055 + t * 0.155
        coil_pts.append((base_x + 0.011 * math.cos(ang), max(0.010, base_y + 0.011 * math.sin(ang)), base_z))
    pb.add_pipe(coil_pts, radius=0.0042, tile=T_DARK, segs=6)

    return pb.finalize_and_normalize("prop_store_phone", mats, target_dims=(0.24, 0.15, 0.24))


# ==============================================================================
# PART 3: 13 FOOD, DRINKS, BASKETS, CRATES & CURRENCY BUILDERS + EXPORTER
# ==============================================================================


def build_cup_noodles():
    """16. item_cup_noodles.glb (~0.14m W x 0.16m H x 0.14m D)"""
    palette = {
        T_PALE: {"rgb": (0.95, 0.94, 0.90), "rough": 0.56, "kind": "painted"},
        T_METAL: {"rgb": (0.86, 0.84, 0.78), "rough": 0.28, "kind": "brushed"},
        T_GRAPHIC1: {
            "rgb": (0.95, 0.92, 0.82),
            "rough": 0.44,
            "kind": "label",
            "accent": (0.82, 0.16, 0.14),
            "sub_accent": (0.88, 0.68, 0.18),
            "text": "NOODLE",
            "subtext": "HOT CUP",
            "sub_rgb": (0.75, 0.14, 0.12),
        },
    }
    mats = create_prop_materials("item_cup_noodles", palette, metallic=0.08)
    pb = PropBuilder()

    # Tapered foam/paper noodle cup with stepped base ring, red/gold label wrap & rolled lip rim
    cup_prof = [
        (0.046, 0.000),
        (0.046, 0.010),
        (0.049, 0.014),
        (0.065, 0.144),
        (0.070, 0.148),
        (0.070, 0.153),
        (0.064, 0.154),
        (0.063, 0.149),
    ]
    pb.add_lathe(
        cup_prof,
        tile=T_PALE,
        wrap_tile=T_GRAPHIC1,
        wrap_y_range=(0.022, 0.140),
        segs=24,
        cap_bottom=True,
        cap_top=True,
    )

    # Slightly raised / curled foil pull-tab peeking at +Z front lip (reaching Y = 0.160m)
    pb.add_box(0.0, 0.154, 0.060, 0.028, 0.004, 0.024, T_METAL, bevel=0.001, rot_deg=(-22.0, 0.0, 0.0))

    return pb.finalize_and_normalize("item_cup_noodles", mats, target_dims=(0.14, 0.16, 0.14))


def build_water_bottle():
    """17. item_water_bottle.glb (~0.10m W x 0.26m H x 0.10m D)"""
    palette = {
        T_PALE: {"rgb": (0.76, 0.91, 0.97), "rough": 0.18, "kind": "painted"},
        T_ACCENT1: {"rgb": (0.12, 0.36, 0.78), "rough": 0.32, "kind": "painted"},  # Royal-blue screw cap
        T_GRAPHIC1: {
            "rgb": (0.90, 0.97, 0.99),
            "rough": 0.34,
            "kind": "label",
            "accent": (0.14, 0.56, 0.86),
            "text": "PURE",
            "subtext": "WATER",
            "sub_rgb": (0.12, 0.42, 0.72),
        },
    }
    mats = create_prop_materials("item_water_bottle", palette, metallic=0.10)
    pb = PropBuilder()

    # Contoured clear-blue PET bottle body with ribbed waist rings & tapered shoulder
    bottle_prof = [
        (0.042, 0.000),
        (0.049, 0.012),
        (0.050, 0.036),
        (0.046, 0.048),  # rib 1
        (0.049, 0.060),
        (0.045, 0.072),  # rib 2
        (0.049, 0.084),
        (0.049, 0.154),  # label cylinder
        (0.046, 0.166),  # upper waist groove
        (0.049, 0.178),
        (0.042, 0.204),
        (0.024, 0.226),
        (0.016, 0.234),
        (0.019, 0.236),  # neck tamper ring
        (0.015, 0.239),
    ]
    pb.add_lathe(
        bottle_prof,
        tile=T_PALE,
        wrap_tile=T_GRAPHIC1,
        wrap_y_range=(0.084, 0.154),
        segs=24,
        cap_bottom=True,
        cap_top=False,
    )

    # Royal-blue screw cap (Y = 0.239 .. 0.260)
    cap_prof = [(0.017, 0.238), (0.018, 0.241), (0.018, 0.258), (0.015, 0.260)]
    pb.add_lathe(cap_prof, tile=T_ACCENT1, segs=20, cap_bottom=False, cap_top=True)

    return pb.finalize_and_normalize("item_water_bottle", mats, target_dims=(0.10, 0.26, 0.10))


def build_tea_carton():
    """18. item_tea_carton.glb (~0.11m W x 0.23m H x 0.11m D)"""
    palette = {
        T_MAIN: {"rgb": (0.24, 0.56, 0.34), "rough": 0.48, "kind": "painted"},
        T_PALE: {"rgb": (0.93, 0.95, 0.88), "rough": 0.46, "kind": "painted"},
        T_ACCENT1: {"rgb": (0.16, 0.44, 0.24), "rough": 0.36, "kind": "painted"},
        T_GRAPHIC1: {
            "rgb": (0.92, 0.95, 0.87),
            "rough": 0.44,
            "kind": "label",
            "accent": (0.22, 0.56, 0.32),
            "sub_accent": (0.52, 0.74, 0.38),
            "text": "TEA",
            "subtext": "GREEN",
            "sub_rgb": (0.16, 0.42, 0.24),
        },
        T_GRAPHIC2: {"rgb": (0.94, 0.95, 0.92), "rough": 0.46, "kind": "barcode", "text": "NWM104"},
    }
    mats = create_prop_materials("item_tea_carton", palette, metallic=0.05)
    pb = PropBuilder()

    # Square lower carton body (Y = 0..0.166)
    pb.add_box(0.0, 0.083, 0.0, 0.108, 0.166, 0.108, T_MAIN, bevel=0.006, front_tile=T_GRAPHIC1, back_tile=T_GRAPHIC2, side_tile=T_PALE)

    # Gable-top pitched roof slopes (+Z and -Z) + triangular side gusset folds + vertical top fin!
    pb.add_box(0.0, 0.188, 0.025, 0.106, 0.012, 0.064, T_PALE, bevel=0.003, rot_deg=(40.0, 0.0, 0.0))
    pb.add_box(0.0, 0.188, -0.025, 0.106, 0.012, 0.064, T_PALE, bevel=0.003, rot_deg=(-40.0, 0.0, 0.0))
    pb.add_box(0.0, 0.184, 0.0, 0.098, 0.036, 0.046, T_MAIN, bevel=0.004)
    # Top sealed carton ridge fin (Y = 0.208..0.230)
    pb.add_box(0.0, 0.218, 0.0, 0.108, 0.024, 0.009, T_PALE, bevel=0.002)
    # Small green screw cap on +Z pitched slope
    pb.add_lathe([(0.014, 0.0), (0.014, 0.011)], cx=0.022, cy=0.190, cz=0.028, tile=T_ACCENT1, segs=14, rot_deg=(50.0, 0.0, 0.0))

    return pb.finalize_and_normalize("item_tea_carton", mats, target_dims=(0.11, 0.23, 0.11))


def build_milk_bread():
    """19. item_milk_bread.glb (~0.22m W x 0.15m H x 0.14m D)"""
    palette = {
        T_WARM: {"rgb": (0.78, 0.52, 0.24), "rough": 0.68, "kind": "bread"},
        T_PALE: {"rgb": (0.95, 0.90, 0.78), "rough": 0.72, "kind": "painted"},
        T_ACCENT1: {"rgb": (0.20, 0.62, 0.88), "rough": 0.34, "kind": "painted"},  # Sky-blue bread clip
        T_GRAPHIC1: {
            "rgb": (0.96, 0.94, 0.88),
            "rough": 0.38,
            "kind": "label",
            "accent": (0.86, 0.62, 0.24),
            "text": "MILK",
            "subtext": "LOAF",
            "sub_rgb": (0.58, 0.38, 0.14),
        },
    }
    mats = create_prop_materials("item_milk_bread", palette, metallic=0.03)
    pb = PropBuilder()

    # Soft rounded pullman loaf base + 3 puffed golden brioche crowns along X
    pb.add_box(0.018, 0.056, 0.0, 0.175, 0.112, 0.134, T_WARM, bevel=0.022, front_tile=T_GRAPHIC1)
    for bx in (-0.036, 0.018, 0.072):
        pb.add_box(bx, 0.114, 0.0, 0.058, 0.068, 0.138, T_WARM, bevel=0.024)

    # Cinched pleated plastic bag neck + fanned bag tail on -X end + iconic blue plastic bread clip
    pb.add_lathe(
        [(0.028, 0.0), (0.014, 0.018), (0.034, 0.044)],
        cx=-0.072,
        cy=0.058,
        cz=0.0,
        tile=T_PALE,
        segs=14,
        rot_deg=(0.0, 0.0, 90.0),
    )
    # Notched flat blue plastic bread clip around cinched neck
    pb.add_box(-0.088, 0.062, 0.0, 0.005, 0.032, 0.030, T_ACCENT1, bevel=0.001, rot_deg=(12.0, 0.0, 8.0))

    return pb.finalize_and_normalize("item_milk_bread", mats, target_dims=(0.22, 0.15, 0.14))


def build_snack_chips():
    """20. item_snack_chips.glb (~0.20m W x 0.27m H x 0.09m D)"""
    palette = {
        T_ACCENT2: {"rgb": (0.92, 0.58, 0.16), "rough": 0.32, "kind": "crinkle"},
        T_GRAPHIC1: {
            "rgb": (0.96, 0.72, 0.22),
            "rough": 0.30,
            "kind": "label",
            "accent": (0.86, 0.20, 0.14),
            "sub_accent": (0.90, 0.42, 0.12),
            "text": "CHIPS",
            "subtext": "CRISPY",
            "sub_rgb": (0.72, 0.14, 0.10),
        },
        T_GRAPHIC2: {"rgb": (0.94, 0.92, 0.86), "rough": 0.38, "kind": "barcode", "text": "NWM001"},
    }
    mats = create_prop_materials("item_snack_chips", palette, metallic=0.22)
    pb = PropBuilder()

    # Crimped bottom & top heat-seal foil strips + puffed pillow-pack belly
    pb.add_box(0.0, 0.009, 0.0, 0.198, 0.018, 0.008, T_ACCENT2, bevel=0.002)
    pb.add_box(0.0, 0.261, 0.0, 0.198, 0.018, 0.008, T_ACCENT2, bevel=0.002)

    slices = [
        (0.014, 0.098, 0.008, 0.55, 0.0, 0.0),
        (0.048, 0.099, 0.032, 0.68, 0.0, 0.0),
        (0.105, 0.096, 0.044, 0.78, 0.0, 0.0),
        (0.135, 0.095, 0.045, 0.80, 0.0, 0.0),
        (0.168, 0.096, 0.043, 0.78, 0.0, 0.0),
        (0.222, 0.099, 0.030, 0.68, 0.0, 0.0),
        (0.256, 0.098, 0.008, 0.55, 0.0, 0.0),
    ]
    pb.add_pillow_pouch(slices, tile=T_ACCENT2, front_tile=T_GRAPHIC1, back_tile=T_GRAPHIC2, segs=24, axis="Y", crinkle_amp=0.002, seed=33)

    # Vertical rear center fin seal on -Z
    pb.add_box(0.0, 0.135, -0.041, 0.012, 0.22, 0.008, T_ACCENT2, bevel=0.002)

    return pb.finalize_and_normalize("item_snack_chips", mats, target_dims=(0.20, 0.27, 0.09))


def build_canned_coffee():
    """21. item_canned_coffee.glb (~0.09m W x 0.15m H x 0.09m D)"""
    palette = {
        T_METAL: {"rgb": (0.80, 0.83, 0.85), "rough": 0.24, "kind": "brushed"},
        T_MAIN: {"rgb": (0.26, 0.16, 0.11), "rough": 0.34, "kind": "painted"},
        T_GRAPHIC1: {
            "rgb": (0.92, 0.86, 0.74),
            "rough": 0.32,
            "kind": "label",
            "accent": (0.30, 0.17, 0.11),
            "sub_accent": (0.78, 0.58, 0.22),
            "text": "COFFEE",
            "subtext": "ROAST",
            "sub_rgb": (0.28, 0.16, 0.10),
        },
    }
    mats = create_prop_materials("item_canned_coffee", palette, metallic=0.30)
    pb = PropBuilder()

    # Beveled aluminum beverage can with silver bottom chime, label wrap & tapered top neck rim
    can_prof = [
        (0.035, 0.000),
        (0.041, 0.008),
        (0.045, 0.016),
        (0.045, 0.128),
        (0.041, 0.139),
        (0.038, 0.145),
        (0.040, 0.148),
        (0.037, 0.149),
        (0.035, 0.146),
    ]
    pb.add_lathe(
        can_prof,
        tile=T_METAL,
        wrap_tile=T_GRAPHIC1,
        wrap_y_range=(0.016, 0.128),
        segs=24,
        cap_bottom=True,
        cap_top=True,
    )

    # Sculpted top aluminum pull-tab + center rivet up to Y = 0.150m
    pb.add_box(0.0, 0.1485, 0.008, 0.015, 0.003, 0.026, T_METAL, bevel=0.001)
    pb.add_lathe([(0.0035, 0.146), (0.0035, 0.150)], cx=0.0, cy=0.0, cz=0.0, tile=T_METAL, segs=8)

    return pb.finalize_and_normalize("item_canned_coffee", mats, target_dims=(0.09, 0.15, 0.09))


def build_juice_box():
    """22. item_juice_box.glb (~0.10m W x 0.16m H x 0.07m D)"""
    palette = {
        T_ACCENT2: {"rgb": (0.94, 0.66, 0.16), "rough": 0.42, "kind": "painted"},
        T_ACCENT1: {"rgb": (0.76, 0.20, 0.44), "rough": 0.42, "kind": "painted"},
        T_PALE: {"rgb": (0.95, 0.96, 0.94), "rough": 0.34, "kind": "painted"},
        T_METAL: {"rgb": (0.82, 0.84, 0.85), "rough": 0.26, "kind": "brushed"},
        T_GRAPHIC1: {
            "rgb": (0.97, 0.78, 0.24),
            "rough": 0.40,
            "kind": "label",
            "accent": (0.80, 0.18, 0.42),
            "sub_accent": (0.28, 0.68, 0.34),
            "text": "JUICE",
            "subtext": "MANGO",
            "sub_rgb": (0.64, 0.14, 0.32),
        },
        T_GRAPHIC2: {"rgb": (0.95, 0.95, 0.92), "rough": 0.44, "kind": "barcode", "text": "NWM401"},
    }
    mats = create_prop_materials("item_juice_box", palette, metallic=0.06)
    pb = PropBuilder()

    # Brick juice carton + folded top corner ear flaps + foil straw dimple
    pb.add_box(-0.004, 0.078, 0.0, 0.090, 0.156, 0.068, T_ACCENT2, bevel=0.006, front_tile=T_GRAPHIC1, back_tile=T_GRAPHIC2, side_tile=T_ACCENT1)
    for side in (-1.0, 1.0):
        pb.add_box(-0.004 + side * 0.044, 0.146, 0.0, 0.006, 0.022, 0.042, T_ACCENT1, bevel=0.002, rot_deg=(0.0, 0.0, side * -12.0))
    pb.add_lathe([(0.007, 0.155), (0.007, 0.158)], cx=0.018, cy=0.0, cz=0.010, tile=T_METAL, segs=10)

    # Slim wrapped U-bend drinking straw attached cleanly on the +X side
    straw_pts = [
        (0.044, 0.022, 0.008),
        (0.045, 0.148, 0.004),
        (0.044, 0.158, -0.006),
        (0.044, 0.132, -0.016),
    ]
    pb.add_pipe(straw_pts, radius=0.0036, tile=T_PALE, segs=8)

    return pb.finalize_and_normalize("item_juice_box", mats, target_dims=(0.10, 0.16, 0.07))


def build_rice_sack():
    """23. item_rice_sack.glb (~0.36m W x 0.18m H x 0.26m D)"""
    palette = {
        T_SPECIAL1: {"rgb": (0.90, 0.87, 0.78), "rough": 0.68, "kind": "weave"},
        T_ACCENT1: {"rgb": (0.80, 0.18, 0.16), "rough": 0.56, "kind": "painted"},
        T_GRAPHIC1: {
            "rgb": (0.92, 0.89, 0.80),
            "rough": 0.62,
            "kind": "label",
            "accent": (0.78, 0.18, 0.16),
            "sub_accent": (0.82, 0.64, 0.18),
            "text": "RICE",
            "subtext": "5KG JASMINE",
            "sub_rgb": (0.68, 0.16, 0.14),
        },
    }
    mats = create_prop_materials("item_rice_sack", palette, metallic=0.02)
    pb = PropBuilder()

    # Plump horizontal 5kg woven rice sack along X axis (rad_a = Z, rad_b = Y)
    slices = [
        (-0.168, 0.118, 0.018, 0.58, 0.0, 0.055),
        (-0.135, 0.126, 0.068, 0.68, 0.0, 0.072),
        (-0.065, 0.130, 0.088, 0.76, 0.0, 0.088),
        (0.000, 0.130, 0.090, 0.78, 0.0, 0.090),
        (0.065, 0.130, 0.088, 0.76, 0.0, 0.088),
        (0.135, 0.126, 0.068, 0.68, 0.0, 0.072),
        (0.168, 0.118, 0.018, 0.58, 0.0, 0.055),
    ]
    pb.add_pillow_pouch(slices, tile=T_SPECIAL1, front_tile=T_GRAPHIC1, segs=24, axis="X", crinkle_amp=0.003, seed=41)

    # Stitched red seam strips & 4 protruding corner sack "ears" at +/-X ends
    for sx in (-1.0, 1.0):
        pb.add_box(sx * 0.174, 0.055, 0.0, 0.014, 0.014, 0.245, T_ACCENT1, bevel=0.003)
        for sz in (-1.0, 1.0):
            pb.add_box(sx * 0.172, 0.056, sz * 0.118, 0.028, 0.020, 0.028, T_SPECIAL1, bevel=0.005, rot_deg=(0.0, sx * sz * 22.0, 0.0))

    return pb.finalize_and_normalize("item_rice_sack", mats, target_dims=(0.36, 0.18, 0.26))


def build_shopping_basket():
    """24. prop_shopping_basket.glb (~0.46m W x 0.24m H x 0.34m D)"""
    palette = {
        T_ACCENT1: {"rgb": (0.12, 0.56, 0.62), "rough": 0.38, "kind": "painted"},  # Mart turquoise-teal plastic!
        T_DARK: {"rgb": (0.10, 0.13, 0.15), "rough": 0.46, "kind": "painted"},     # Black folding handles
        T_SPECIAL1: {"rgb": (0.10, 0.44, 0.50), "rough": 0.48, "kind": "pegboard"},
    }
    mats = create_prop_materials("prop_shopping_basket", palette, metallic=0.06)
    pb = PropBuilder()

    # Reinforced perforated basket floor (0.36m W x 0.24m D at Y = 0..0.018)
    pb.add_box(0.0, 0.009, 0.0, 0.36, 0.018, 0.24, T_ACCENT1, bevel=0.004, top_tile=T_SPECIAL1)

    # 4 tapered open-ribbed walls flaring from (0.36 x 0.24) at bottom to (0.45 x 0.33) at Y = 0.21m
    # Front/Back walls (+/-Z tilted outward by ~12 deg)
    for sz in (-1.0, 1.0):
        pb.add_box(0.0, 0.108, sz * 0.142, 0.40, 0.195, 0.012, T_SPECIAL1, bevel=0.003, rot_deg=(sz * 12.5, 0.0, 0.0), front_tile=T_SPECIAL1, back_tile=T_SPECIAL1)
        # Molded vertical plastic reinforcement ribs on +/-Z walls
        for rx in np.linspace(-0.17, 0.17, 6):
            pb.add_box(float(rx), 0.108, sz * 0.145, 0.014, 0.20, 0.018, T_ACCENT1, bevel=0.003, rot_deg=(sz * 12.5, 0.0, 0.0))

    # Left/Right walls (+/-X tilted outward by ~12 deg)
    for sx in (-1.0, 1.0):
        pb.add_box(sx * 0.202, 0.108, 0.0, 0.012, 0.195, 0.28, T_SPECIAL1, bevel=0.003, rot_deg=(0.0, 0.0, sx * -12.5), side_tile=T_SPECIAL1)
        for rz in np.linspace(-0.11, 0.11, 4):
            pb.add_box(sx * 0.205, 0.108, float(rz), 0.018, 0.20, 0.014, T_ACCENT1, bevel=0.003, rot_deg=(0.0, 0.0, sx * -12.5))

    # Rolled open top rim collar (0.46m W x 0.34m D at Y = 0.208)
    pb.add_box(0.0, 0.208, 0.162, 0.46, 0.022, 0.022, T_ACCENT1, bevel=0.006)
    pb.add_box(0.0, 0.208, -0.162, 0.46, 0.022, 0.022, T_ACCENT1, bevel=0.006)
    pb.add_box(-0.222, 0.208, 0.0, 0.022, 0.022, 0.34, T_ACCENT1, bevel=0.006)
    pb.add_box(0.222, 0.208, 0.0, 0.022, 0.022, 0.34, T_ACCENT1, bevel=0.006)

    # Twin folding black carry handles slightly raised above rim up to Y = 0.240m
    for side in (-1.0, 1.0):
        h_pts = [
            (-0.16, 0.214, side * 0.03),
            (-0.13, 0.236, side * 0.095),
            (0.0, 0.240, side * 0.112),
            (0.13, 0.236, side * 0.095),
            (0.16, 0.214, side * 0.03),
        ]
        pb.add_pipe(h_pts, radius=0.0085, tile=T_DARK, segs=8)

    return pb.finalize_and_normalize("prop_shopping_basket", mats, target_dims=(0.46, 0.24, 0.34))


def build_cardboard_crate():
    """25. prop_cardboard_crate.glb (~0.52m W x 0.38m H x 0.42m D)"""
    palette = {
        T_WARM: {"rgb": (0.63, 0.47, 0.30), "rough": 0.80, "kind": "cardboard"},
        T_SPECIAL2: {"rgb": (0.77, 0.63, 0.42), "rough": 0.42, "kind": "painted"},  # Tan packing tape
        T_DARK: {"rgb": (0.20, 0.14, 0.09), "rough": 0.88, "kind": "painted"},      # Hand-hold slot shadow
        T_GRAPHIC2: {"rgb": (0.94, 0.93, 0.90), "rough": 0.48, "kind": "barcode", "text": "STOCK"},
    }
    mats = create_prop_materials("prop_cardboard_crate", palette, metallic=0.02)
    pb = PropBuilder()

    # Main corrugated cardboard carton body
    pb.add_box(0.0, 0.184, 0.0, 0.516, 0.368, 0.416, T_WARM, bevel=0.008)

    # Recessed oval hand-hold cutouts on +/-X ends
    for sx in (-1.0, 1.0):
        pb.add_box(sx * 0.256, 0.275, 0.0, 0.010, 0.036, 0.11, T_DARK, bevel=0.005)

    # 4 distinct folded top flaps with visible center seam
    for sz in (-1.0, 1.0):
        pb.add_box(0.0, 0.371, sz * 0.104, 0.514, 0.009, 0.202, T_WARM, bevel=0.003)

    # Raised tan packing-tape H-seal across top center seam and wrapping down +/-X ends
    pb.add_box(0.0, 0.377, 0.0, 0.520, 0.005, 0.056, T_SPECIAL2, bevel=0.001)
    for sx in (-1.0, 1.0):
        pb.add_box(sx * 0.259, 0.320, 0.0, 0.005, 0.115, 0.056, T_SPECIAL2, bevel=0.001)

    # White shipping barcode sticker on +Z front & top corner
    pb.add_box(0.11, 0.23, 0.209, 0.15, 0.10, 0.004, T_GRAPHIC2, bevel=0.001, front_tile=T_GRAPHIC2)

    return pb.finalize_and_normalize("prop_cardboard_crate", mats, target_dims=(0.52, 0.38, 0.42))


def build_cursed_parcel():
    """26. prop_cursed_parcel.glb (~0.54m W x 0.42m H x 0.44m D)"""
    palette = {
        T_WARM: {"rgb": (0.34, 0.24, 0.18), "rough": 0.78, "kind": "cursed_wrap"},
        T_ACCENT1: {"rgb": (0.68, 0.10, 0.12), "rough": 0.64, "kind": "painted"},   # Crimson twine!
        T_GRAPHIC1: {"rgb": (0.76, 0.18, 0.16), "rough": 0.56, "kind": "cursed_tag"},
    }
    mats = create_prop_materials("prop_cursed_parcel", palette, metallic=0.04)
    pb = PropBuilder()

    # Slightly warped, bulging damp-stained parcel core + overlapping butcher-paper folds
    pb.add_box(0.0, 0.198, 0.0, 0.515, 0.395, 0.415, T_WARM, bevel=0.018)
    pb.add_box(0.0, 0.202, 0.0, 0.485, 0.402, 0.385, T_WARM, bevel=0.026, rot_deg=(1.2, 1.8, -1.0))

    # Tightly bound crossed crimson twine cords wrapping X-loop and Double Z-loops
    loop_x = [
        (-0.264, 0.008, 0.0),
        (-0.266, 0.200, 0.0),
        (-0.262, 0.404, 0.0),
        (0.0, 0.408, 0.0),
        (0.262, 0.404, 0.0),
        (0.266, 0.200, 0.0),
        (0.264, 0.008, 0.0),
        (-0.264, 0.008, 0.0),
    ]
    pb.add_pipe(loop_x, radius=0.0065, tile=T_ACCENT1, segs=8, cap_ends=False)

    for tx in (-0.095, 0.095):
        loop_z = [
            (tx, 0.008, -0.214),
            (tx, 0.200, -0.216),
            (tx, 0.405, -0.212),
            (tx, 0.409, 0.0),
            (tx, 0.405, 0.212),
            (tx, 0.200, 0.216),
            (tx, 0.008, 0.214),
            (tx, 0.008, -0.214),
        ]
        pb.add_pipe(loop_z, radius=0.0065, tile=T_ACCENT1, segs=8, cap_ends=False)

    # Knotted crimson twine bow cluster on top (reaching Y = 0.42m)
    pb.add_pipe([(-0.04, 0.408, 0.0), (-0.01, 0.420, 0.03), (0.03, 0.412, -0.02)], radius=0.008, tile=T_ACCENT1, segs=8)
    pb.add_pipe([(0.04, 0.408, 0.02), (0.01, 0.419, -0.03), (-0.03, 0.412, 0.02)], radius=0.008, tile=T_ACCENT1, segs=8)

    # Crooked stamped red tag ("NEXT MANAGER") pinned on front/top edge
    pb.add_box(0.045, 0.285, 0.218, 0.165, 0.095, 0.006, T_GRAPHIC1, bevel=0.002, rot_deg=(-8.0, 4.0, -14.0), front_tile=T_GRAPHIC1)

    return pb.finalize_and_normalize("prop_cursed_parcel", mats, target_dims=(0.54, 0.42, 0.44))


def build_cash_notes():
    """27a. prop_cash_notes.glb (~0.18m W x 0.03m H x 0.10m D)"""
    palette = {
        T_GRAPHIC1: {"rgb": (0.68, 0.84, 0.72), "rough": 0.56, "kind": "banknote"},
        T_MAIN: {"rgb": (0.62, 0.78, 0.66), "rough": 0.62, "kind": "cardboard"},   # Riffled bill-stack edges
        T_SPECIAL2: {"rgb": (0.95, 0.90, 0.74), "rough": 0.52, "kind": "painted"},  # Cream/gold paper currency band
    }
    mats = create_prop_materials("prop_cash_notes", palette, metallic=0.02)
    pb = PropBuilder()

    # Main stacked bundle of crisp banknotes
    pb.add_box(0.0, 0.0095, 0.0, 0.162, 0.019, 0.078, T_MAIN, bevel=0.002, top_tile=T_GRAPHIC1)

    # 3 slightly fanned individual crisp top bills for unmistakable silhouette
    fan_angles = (-5.5, 2.5, 7.5)
    for idx, yaw in enumerate(fan_angles):
        by = 0.0205 + idx * 0.0026
        pb.add_box(0.003 * idx, by, 0.002 * idx, 0.164, 0.0018, 0.078, T_MAIN, bevel=0.0005, rot_deg=(1.2, yaw, 0.5), top_tile=T_GRAPHIC1)

    # Snug cream/gold currency strap band wrapped around the center
    pb.add_box(-0.005, 0.0145, 0.0, 0.034, 0.029, 0.084, T_SPECIAL2, bevel=0.002)

    return pb.finalize_and_normalize("prop_cash_notes", mats, target_dims=(0.18, 0.03, 0.10))


def build_leaf_money():
    """27b (28). prop_leaf_money.glb (~0.19m W x 0.03m H x 0.12m D)"""
    palette = {
        T_SPECIAL1: {"rgb": (0.09, 0.22, 0.12), "rough": 0.22, "kind": "leaf"},
        T_DARK: {"rgb": (0.06, 0.12, 0.07), "rough": 0.30, "kind": "painted"},  # Wet vine tendril tie
    }
    mats = create_prop_materials("prop_leaf_money", palette, metallic=0.04)
    pb = PropBuilder()

    # 6 overlapping wet dark-green/blackish veined jungle leaves fanned deceptively like bills!
    # Note: leaf length runs along local Z, so yaw ~ 90 deg aligns length along X (~0.19m W)!
    leaf_specs = [
        # (length, width, arch_h, v_crease, pos, yaw, pitch, roll)
        (0.175, 0.076, 0.007, 0.004, (0.000, 0.004, -0.012), 86.0, 1.5, -2.0),
        (0.180, 0.080, 0.008, 0.005, (-0.004, 0.008, 0.010), -94.0, -1.0, 2.5),
        (0.172, 0.074, 0.009, 0.005, (0.005, 0.012, -0.004), 93.0, 2.0, 3.0),
        (0.178, 0.078, 0.009, 0.006, (-0.003, 0.016, 0.006), -84.0, -2.2, -3.5),
        (0.168, 0.070, 0.010, 0.006, (0.004, 0.020, -0.006), 80.0, 3.0, 4.0),
        (0.165, 0.068, 0.010, 0.006, (-0.002, 0.023, 0.008), -100.0, -2.5, -4.0),
    ]
    for l_len, l_w, arch, vc, pos, yaw, pitch, roll in leaf_specs:
        pb.add_leaf_blade(l_len, l_w, arch, vc, pos, yaw, pitch, roll, tile=T_SPECIAL1)

    # Eerie wet dark vine stem wrapped around the middle mimicking a paper bill strap!
    vine_pts = [
        (0.0, 0.002, -0.044),
        (0.004, 0.014, -0.048),
        (0.002, 0.027, -0.036),
        (-0.003, 0.029, 0.000),
        (0.003, 0.027, 0.038),
        (0.005, 0.014, 0.048),
        (0.0, 0.002, 0.044),
        (-0.004, 0.002, 0.000),
        (0.0, 0.002, -0.044),
    ]
    pb.add_pipe(vine_pts, radius=0.0032, tile=T_DARK, segs=7, cap_ends=False)

    return pb.finalize_and_normalize("prop_leaf_money", mats, target_dims=(0.19, 0.03, 0.12))


def build_receipt_printer():
    """29. prop_receipt_printer.glb (~0.18m W x 0.22m H x 0.22m D, front +Z toward cashier)"""
    palette = {
        T_MAIN: {"rgb": (0.17, 0.22, 0.26), "rough": 0.46, "kind": "painted"},      # Dark slate-teal housing
        T_SEC: {"rgb": (0.30, 0.36, 0.40), "rough": 0.44, "kind": "painted"},       # Clamshell upper cover
        T_DARK: {"rgb": (0.07, 0.09, 0.11), "rough": 0.76, "kind": "rubber"},       # Feet & cutter slot recess
        T_METAL: {"rgb": (0.76, 0.80, 0.82), "rough": 0.28, "kind": "brushed"},     # Serrated tear-bar & latch
        T_ACCENT1: {"rgb": (0.16, 0.68, 0.62), "rough": 0.38, "kind": "painted"},   # Penguin teal feed button
        T_ACCENT2: {"rgb": (0.86, 0.64, 0.20), "rough": 0.42, "kind": "painted"},   # Amber cover latch
        T_PALE: {"rgb": (0.94, 0.93, 0.89), "rough": 0.68, "kind": "painted"},      # Paper roll core edge
        T_GRAPHIC1: {
            "rgb": (0.11, 0.18, 0.22),
            "rough": 0.30,
            "kind": "label",
            "accent": (0.16, 0.66, 0.62),
            "text": "TM04",
            "subtext": "READY",
            "sub_rgb": (0.48, 0.96, 0.84),
        },
        T_GRAPHIC2: {"rgb": (0.95, 0.94, 0.90), "rough": 0.72, "kind": "receipt"},  # Printed thermal receipt
    }
    mats = create_prop_materials(
        "prop_receipt_printer",
        palette,
        metallic=0.18,
        glow_cfg={"color": (0.28, 0.96, 0.66), "strength": 1.35},
    )
    pb = PropBuilder()

    # 4 non-slip rubber feet (Y = 0.000 .. 0.008)
    for fx in (-0.068, 0.068):
        for fz in (-0.080, 0.080):
            pb.add_lathe([(0.013, 0.0), (0.012, 0.008)], cx=fx, cy=0.0, cz=fz, tile=T_DARK, segs=10)

    # Lower weighted thermal printer chassis (Y = 0.008 .. 0.095)
    pb.add_box(0.0, 0.052, 0.0, 0.176, 0.088, 0.214, T_MAIN, bevel=0.009)
    # Recessed lower side vent ribs
    for sx in (-1.0, 1.0):
        pb.add_box(sx * 0.087, 0.048, -0.02, 0.006, 0.046, 0.12, T_DARK, bevel=0.002)

    # Rounded rear paper-roll hump + hinged clamshell top cover (Y = 0.095 .. 0.148)
    pb.add_box(0.0, 0.118, -0.026, 0.168, 0.052, 0.148, T_SEC, bevel=0.012)
    # Front sloped control bezel & release cover facing +Z (toward cashier)
    pb.add_box(0.0, 0.106, 0.072, 0.168, 0.046, 0.062, T_SEC, bevel=0.008, rot_deg=(18.0, 0.0, 0.0))

    # Front branded nameplate badge + tactile Feed/Power buttons + glowing ready LED on +Z
    pb.add_box(-0.026, 0.062, 0.108, 0.078, 0.028, 0.006, T_GRAPHIC1, bevel=0.002, front_tile=T_GRAPHIC1)
    pb.add_box(0.046, 0.064, 0.108, 0.024, 0.016, 0.010, T_ACCENT1, bevel=0.003)
    pb.add_box(0.046, 0.040, 0.108, 0.024, 0.014, 0.010, T_DARK, bevel=0.003)
    pb.add_box(0.070, 0.064, 0.109, 0.009, 0.009, 0.008, T_GLOW, bevel=0.002, mat_idx=1)
    # Silver cover-open release lever on right side
    pb.add_box(0.089, 0.108, 0.048, 0.010, 0.022, 0.030, T_METAL, bevel=0.003)

    # Top recessed paper-exit slot + serrated brushed stainless tear-bar
    pb.add_box(0.0, 0.143, 0.026, 0.112, 0.014, 0.022, T_DARK, bevel=0.003)
    pb.add_box(0.0, 0.146, 0.040, 0.114, 0.007, 0.010, T_METAL, bevel=0.002)

    # Internal visible thermal paper roll edge peeking slightly under top slot
    pb.add_lathe(
        [(0.022, -0.042), (0.022, 0.042)],
        cx=0.0,
        cy=0.120,
        cz=-0.015,
        tile=T_PALE,
        segs=14,
        rot_deg=(0.0, 0.0, 90.0),
    )

    # Curved printed thermal receipt ribbon curling organically out of the slot (Y = 0.144 .. 0.220)
    strip_segs = [
        (0.156, 0.024, 0.028, 6.0),
        (0.180, 0.030, 0.028, 16.0),
        (0.201, 0.042, 0.028, 28.0),
        (0.216, 0.058, 0.024, 42.0),
    ]
    for cy_s, cz_s, seg_h, pitch in strip_segs:
        pb.add_box(
            0.0,
            cy_s,
            cz_s,
            0.076,
            seg_h,
            0.0025,
            T_GRAPHIC2,
            bevel=0.0005,
            rot_deg=(pitch, 0.0, 0.0),
            front_tile=T_GRAPHIC2,
            back_tile=T_GRAPHIC2,
        )

    return pb.finalize_and_normalize("prop_receipt_printer", mats, target_dims=(0.18, 0.22, 0.22))


PROP_BUILDERS = [
    ("prop_gondola_shelf.glb", build_gondola_shelf),
    ("prop_glass_chiller.glb", build_glass_chiller),
    ("prop_checkout_counter.glb", build_checkout_counter),
    ("prop_pos_register.glb", build_pos_register),
    ("prop_barcode_scanner.glb", build_barcode_scanner),
    ("prop_reject_bell.glb", build_reject_bell),
    ("prop_bag_stand.glb", build_bag_stand),
    ("prop_plastic_bag.glb", build_plastic_bag),
    ("prop_cctv_crt.glb", build_cctv_crt),
    ("prop_microwave_oven.glb", build_microwave_oven),
    ("prop_warehouse_rack.glb", build_warehouse_rack),
    ("prop_utility_sink.glb", build_utility_sink),
    ("prop_staff_locker.glb", build_staff_locker),
    ("prop_vintage_radio.glb", build_vintage_radio),
    ("prop_store_phone.glb", build_store_phone),
    ("item_cup_noodles.glb", build_cup_noodles),
    ("item_water_bottle.glb", build_water_bottle),
    ("item_tea_carton.glb", build_tea_carton),
    ("item_milk_bread.glb", build_milk_bread),
    ("item_snack_chips.glb", build_snack_chips),
    ("item_canned_coffee.glb", build_canned_coffee),
    ("item_juice_box.glb", build_juice_box),
    ("item_rice_sack.glb", build_rice_sack),
    ("prop_shopping_basket.glb", build_shopping_basket),
    ("prop_cardboard_crate.glb", build_cardboard_crate),
    ("prop_cursed_parcel.glb", build_cursed_parcel),
    ("prop_cash_notes.glb", build_cash_notes),
    ("prop_leaf_money.glb", build_leaf_money),
    ("prop_receipt_printer.glb", build_receipt_printer),
]


def export_all_props(only_name=None):
    os.makedirs(OUT_DIR, exist_ok=True)
    total_bytes = 0
    builders = [
        (fn, b) for (fn, b) in PROP_BUILDERS if (only_name is None or fn == only_name)
    ]
    for idx, (filename, builder_fn) in enumerate(builders, start=1):
        clear_scene()
        obj = builder_fn()
        out_path = os.path.join(OUT_DIR, filename)

        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format="GLB",
            export_yup=True,
            export_texcoords=True,
            export_normals=True,
            export_materials="EXPORT",
            export_image_format="AUTO",
            export_animations=False,
        )

        fsize = os.path.getsize(out_path)
        total_bytes += fsize
        verts = obj.data.vertices
        xs = [v.co.x for v in verts]
        ys_gltf = [v.co.z for v in verts]
        zs_gltf = [-v.co.y for v in verts]
        w = max(xs) - min(xs)
        h = max(ys_gltf) - min(ys_gltf)
        d = max(zs_gltf) - min(zs_gltf)
        ymin = min(ys_gltf)
        print(
            f"[{idx:02d}/{len(builders):02d}] {filename:26s} | verts={len(verts):4d} | "
            f"W={w:.3f} H={h:.3f} D={d:.3f} | Ymin={ymin:+.5f} | {fsize / 1024.0:6.1f} KB"
        )

    total_mb = total_bytes / (1024.0 * 1024.0)
    print(f"\n=== COMPLETED {len(builders)} PROPS | TOTAL SIZE: {total_mb:.2f} MB (Budget <= 5.50 MB) ===")
    if only_name is None and total_mb > 5.50:
        raise RuntimeError(f"Total size {total_mb:.2f} MB exceeds 5.50 MB budget!")


if __name__ == "__main__":
    import sys
    only = None
    if "--" in sys.argv:
        extra = sys.argv[sys.argv.index("--") + 1 :]
        if "--only" in extra:
            oi = extra.index("--only")
            if oi + 1 < len(extra):
                only = extra[oi + 1]
    export_all_props(only)
