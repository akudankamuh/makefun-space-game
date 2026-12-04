import sys
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
img = Image.open(src).convert("RGB")
assert img.size == (1280, 480), f"unexpected size {img.size}"
img.save(dst, optimize=True)
import os
if os.path.getsize(dst) > 250 * 1024:
    q = img.quantize(colors=256, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG)
    q.save(dst, optimize=True)
print(dst, img.size, os.path.getsize(dst))
