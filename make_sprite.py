import numpy as np
from PIL import Image, ImageFilter
from collections import deque

SRC = 'assets/hamdori_ref.png'
OUT = 'renderer/hamster.png'

im = Image.open(SRC).convert('RGB')
a = np.asarray(im).astype(np.int32)
h, w, _ = a.shape
bg = np.array([243, 218, 195])
dist = np.abs(a - bg).sum(axis=2)

# Flood fill from the border: background = connected pixels close to bg colour
TH = 38
mask_bg = np.zeros((h, w), bool)
q = deque()
for x in range(w):
    for y in (0, h - 1):
        q.append((x, y))
for y in range(h):
    for x in (0, w - 1):
        q.append((x, y))
while q:
    x, y = q.popleft()
    if x < 0 or y < 0 or x >= w or y >= h or mask_bg[y, x]:
        continue
    if dist[y, x] > TH:
        continue
    mask_bg[y, x] = True
    q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))

alpha = np.where(mask_bg, 0, 255).astype(np.uint8)
rgba = np.dstack([a.astype(np.uint8), alpha])
img = Image.fromarray(rgba, 'RGBA')

# upscale 3x, then smooth + slightly erode alpha for a clean edge
S = 3
img = img.resize((w * S, h * S), Image.LANCZOS)
r, g, b, al = img.split()
al = al.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(2.2))
# remove bg-tinted fringe: pull edge colours toward fur colour
img = Image.merge('RGBA', (r, g, b, al))
bbox = img.getbbox()
img = img.crop(bbox)
img.save(OUT)
print('saved', OUT, img.size)

# print eye positions (dark blobs) in the cropped/upscaled coords for overlay placement
arr = np.asarray(img.convert('RGB')).astype(int)
dark = (arr.sum(axis=2) < 90)
ys, xs = np.nonzero(dark[: int(img.size[1] * 0.4)])
print('dark upper px', len(xs))
if len(xs):
    mid = img.size[0] / 2
    for name, sel in (('left', xs < mid), ('right', xs >= mid)):
        if sel.any():
            print(name, 'eye center', xs[sel].mean() / img.size[0], ys[sel].mean() / img.size[1], 'r', (xs[sel].max() - xs[sel].min()) / img.size[0] / 2)
