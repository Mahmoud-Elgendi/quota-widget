"""Generate reproducible PNG/ICO/ICNS app icons with Python's standard library."""
from pathlib import Path
import struct
import zlib

root = Path(__file__).resolve().parents[1] / 'src-tauri' / 'icons'
root.mkdir(parents=True, exist_ok=True)

def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)

def png(size):
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            nx, ny = (x + .5) / size, (y + .5) / size
            corner = max(abs(nx - .5) - .3, 0) ** 2 + max(abs(ny - .5) - .3, 0) ** 2 < .19 ** 2
            ring = .1 < ((nx - .46) ** 2 + (ny - .46) ** 2) ** .5 < .165
            stem = .54 < nx < .60 and .48 < ny < .75
            dot = (nx - .72) ** 2 + (ny - .70) ** 2 < .025 ** 2
            row.extend((217, 232, 201, 255) if ring or stem or dot else (30, 30, 34, 255 if corner else 0))
        rows.append(bytes(row))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(b''.join(rows), 9)) + chunk(b'IEND', b'')

image = png(256)
(root / 'icon.png').write_bytes(image)
(root / 'icon.ico').write_bytes(struct.pack('<HHH', 0, 1, 1) + struct.pack('<BBBBHHII', 0, 0, 0, 0, 1, 32, len(image), 22) + image)
parts = []
for kind, size in [(b'ic07', 128), (b'ic08', 256), (b'ic09', 512), (b'ic10', 1024)]:
    data = png(size)
    parts.append(kind + struct.pack('>I', len(data) + 8) + data)
body = b''.join(parts)
(root / 'icon.icns').write_bytes(b'icns' + struct.pack('>I', len(body) + 8) + body)
print('Generated PNG, ICO, and ICNS app icons.')
