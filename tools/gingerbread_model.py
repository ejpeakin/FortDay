#!/usr/bin/env python3
"""Turn the uploaded gingerbread man (a GLB) into the Gingerbread Man back bling (src/34h_gingerpack.js).

The model: "Gingerbread Man" by minervinoart, https://sketchfab.com/3d-models/gingerbread-man-ed99ac48fbb5465bb78e18a9a7b15e0e
licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: stood upright, resized, its shading baked
into a smaller colour picture. The credit is shown at the bottom of Settings.

It keeps the mesh as it is (positions, normals, texture coordinates, triangles). The file lays the cookie flat on its
back with the head toward -x; it is stood up (head up, iced face toward -z, which is outward on a wearer's back),
scaled to 1 metre tall and centred. Its colour picture is multiplied by the model's own shadowing (ambient occlusion)
and by the light its bumpy surface (normal map) catches from above and in front, so the icing and the crumbs keep their
relief with a plain material, then made 512 pixels. Packed as base64: int16 positions, int8 normals, uint16 texture
coordinates, uint16 corners, plus the picture as a JPEG.

usage: python3 tools/gingerbread_model.py <gingerbread_man.glb> <out.js>
"""
import base64, io, json, struct, sys
import numpy as np
from PIL import Image

src, out = sys.argv[1:3]
b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); BIN = 20 + n + 8
CT = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; o = BIN + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    k = NC[a['type']]; dt = np.dtype(CT[a['componentType']]); stride = bv.get('byteStride', k * dt.itemsize)
    if stride == k * dt.itemsize: return np.frombuffer(b, dt, count=a['count'] * k, offset=o).reshape(-1, k).astype(float)
    return np.stack([np.frombuffer(b[o + r * stride: o + r * stride + k * dt.itemsize], dt) for r in range(a['count'])]).astype(float)
def picture(tex):
    img = j['images'][j['textures'][tex]['source']]; bv = j['bufferViews'][img['bufferView']]; o = BIN + bv.get('byteOffset', 0)
    return Image.open(io.BytesIO(b[o: o + bv['byteLength']]))

p = j['meshes'][0]['primitives'][0]; mt = j['materials'][p.get('material', 0)]
P, N, U, F = acc(p['attributes']['POSITION']), acc(p['attributes']['NORMAL']), acc(p['attributes']['TEXCOORD_0']), acc(p['indices']).astype(np.int64).reshape(-1, 3)
# stand it up: head (-x) up, iced face (+y) toward -z, across (z) stays across
rot = lambda v: np.stack([v[:, 2], -v[:, 0], -v[:, 1]], 1)
P, N = rot(P), rot(N)
P -= (P.min(0) + P.max(0)) / 2; P /= np.ptp(P[:, 1])
U = np.mod(U, 1.0)   # (a coordinate of exactly 1 wraps to 0 on the same edge texel)

S = 512
col = np.asarray(picture(mt['pbrMetallicRoughness']['baseColorTexture']['index']).convert('RGB').resize((S, S), Image.LANCZOS), float) / 255
shade = np.ones((S, S))
if 'occlusionTexture' in mt:   # (stored in the red channel)
    ao = np.asarray(picture(mt['occlusionTexture']['index']).convert('RGB').resize((S, S), Image.LANCZOS), float)[:, :, 0] / 255
    shade *= 0.35 + 0.65 * ao
if 'normalTexture' in mt:      # tangent-space bumps lit from up-front: flat surfaces stay as they are, slopes darken or brighten
    nm = np.asarray(picture(mt['normalTexture']['index']).convert('RGB').resize((S, S), Image.LANCZOS), float) / 255 * 2 - 1
    L = np.array([0.0, 0.45, 0.89]); L /= np.linalg.norm(L)
    d = (nm @ L) / L[2]
    shade *= np.clip(0.55 + 0.45 * d, 0.55, 1.2)
col = np.clip(col * shade[:, :, None], 0, 1)
buf = io.BytesIO(); Image.fromarray((col * 255).round().astype(np.uint8)).save(buf, 'JPEG', quality=84, optimize=True)

s = float(np.abs(P).max()) / 32000; assert len(P) < 65536
blob = np.round(P / s).astype(np.int16).tobytes() + np.clip(np.round(N * 127), -127, 127).astype(np.int8).tobytes()
if len(blob) % 2: blob += b'\0'
blob += np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16).tobytes() + F.astype(np.uint16).tobytes()
js = ('// The Gingerbread Man back bling: "Gingerbread Man" by minervinoart (sketchfab.com), CC BY 4.0, credited in Settings.\n'
      '// Made by tools/gingerbread_model.py. Don\'t edit by hand. GINGER_MODEL: vertex and triangle counts, position scale;\n'
      '// GINGER_B64: int16 positions, int8 normals, uint16 texture coordinates, uint16 corners; GINGER_TEX: its colours (JPEG).\n'
      f'const GINGER_MODEL = {json.dumps(dict(nv=len(P), nf=len(F), s=s))};\n'
      f"const GINGER_B64 = '{base64.b64encode(blob).decode()}';\n"
      f"const GINGER_TEX = '{base64.b64encode(buf.getvalue()).decode()}';\n")
open(out, 'w').write(js); print('verts', len(P), 'tris', len(F), 'bytes', len(js), 'tex', len(buf.getvalue()), 'size', np.ptp(P, 0).round(3))
