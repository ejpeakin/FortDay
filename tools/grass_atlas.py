# Packs the five grass clump pictures from "Grass Medium 01" (Poly Haven, CC0) into one small see-through picture.
# Usage: python3 tools/grass_atlas.py <textures folder of the download> <out.webp>   (needs numpy, Pillow)
# Then base64 the result into src/77k_grass_data.js (GRASS_CLUMPS_B64) and copy the printed clump table into GRASS_UV.
import sys, numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1], sys.argv[2]
a = np.array(Image.open(src + '/grass_medium_01_alpha_2k.png')).astype(np.float32); a = a / a.max()
d = np.array(Image.open(src + '/grass_medium_01_diff_2k.jpg').convert('RGB')).astype(np.float32)
boxes = [(400, 1520, 960, 1776), (1200, 1550, 1662, 1750), (60, 1780, 410, 2000), (510, 1810, 1020, 1978), (1180, 1760, 1620, 2040)]   # the five clumps (x0, y0, x1, y1), cut above the stubs under them
CW, CH = 512, 256; atlas = np.zeros((CH * 3, CW * 2, 4), np.float32); uv = []
for k, (x0, yy0, x1, yy1) in enumerate(boxes[:6]):
    ca = a[yy0:yy1, x0:x1]; rows = np.where(ca.max(1) > 0.5)[0]; cols = np.where(ca.max(0) > 0.5)[0]
    yy1 = yy0 + rows.max() + 1; yy0 = yy0 + rows.min(); x1 = x0 + cols.max() + 1; x0 = x0 + cols.min()
    ca = a[yy0:yy1, x0:x1]; cd = d[yy0:yy1, x0:x1]
    s = min(CW / (x1 - x0), CH / (yy1 - yy0)); w, h = max(1, int((x1 - x0) * s)), max(1, int((yy1 - yy0) * s))
    ia = np.array(Image.fromarray((ca * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
    idd = np.array(Image.fromarray(cd.astype(np.uint8)).resize((w, h), Image.LANCZOS)).astype(np.float32)
    cx, cy = (k % 2) * CW, (k // 2) * CH; ox, oy = cx + (CW - w) // 2, cy + CH - h   # bottom-aligned (the roots on the ground)
    atlas[oy:oy + h, ox:ox + w, :3] = idd; atlas[oy:oy + h, ox:ox + w, 3] = ia
    uv.append([ox / (2 * CW), 1 - (oy + h) / (3 * CH), w / (2 * CW), h / (3 * CH), w / h])
# fill the colour under see-through pixels from nearby grass, so edges don't go dark when mip-mapped
rgb, al = atlas[..., :3], atlas[..., 3]
known = al > 0.3; filled = rgb.copy()
for _ in range(24):
    img = Image.fromarray(np.clip(filled, 0, 255).astype(np.uint8)); bl = np.array(img.filter(ImageFilter.MaxFilter(3))).astype(np.float32)
    filled = np.where(known[..., None], rgb, bl)
atlas[..., :3] = filled
atlas[10:48, 395:505, 3] = 0; atlas[336:368, 510:580, 3] = 0   # two stray scraps of other blades
Image.fromarray(np.clip(atlas, 0, 255).astype(np.uint8) if False else np.dstack([np.clip(atlas[..., :3], 0, 255), np.clip(atlas[..., 3] * 255, 0, 255)]).astype(np.uint8), 'RGBA').resize((768, 576), Image.LANCZOS).save(out, 'WEBP', quality=80, method=6)
import json; print(json.dumps([[round(v, 4) for v in u] for u in uv]))
