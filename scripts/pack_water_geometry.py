"""Create lossless, smaller web transfers from the original water and wall meshes."""
import argparse
from array import array
import base64
import gzip
import json
from pathlib import Path
import struct
import sys

WATER = Path(__file__).resolve().parents[1] / 'web' / 'waterheritage'


def delta_planes(data, offset, count, components, typecode):
    """Group each component's differences by byte significance before compression."""
    values = array(typecode)
    width = values.itemsize
    values.frombytes(data[offset:offset + count * components * width])
    if sys.byteorder != 'little':
        values.byteswap()
    mask = (1 << (8 * width)) - 1
    planes = bytearray()
    for component in range(components):
        lane = values[component::components]
        for i in range(count - 1, 0, -1):
            lane[i] = (lane[i] - lane[i - 1]) & mask
        if sys.byteorder != 'little':
            lane.byteswap()
        byte_view = lane.tobytes()
        for byte in range(width):
            planes.extend(byte_view[byte::width])
    return planes


def pack(key, source):
    prefix = 'window.NJWaterHeritage.accept(' + json.dumps(key) + ','
    packet = json.loads(source.strip().removeprefix(prefix).removesuffix(');'))
    data = gzip.decompress(base64.b64decode(packet['mesh']))
    vertices, faces, width = struct.unpack_from('<IIB', data)
    indices_at = 36 + 9 * vertices
    if width not in (2, 4) or len(data) != indices_at + 3 * faces * width:
        raise ValueError(f'Invalid geometry for {key}')
    filtered = bytearray(data[:36])
    filtered.extend(delta_planes(data, 36, vertices, 3, 'H'))
    filtered.extend(delta_planes(data, 36 + 6 * vertices, vertices, 3, 'B'))
    filtered.extend(delta_planes(data, indices_at, 3 * faces, 1, 'H' if width == 2 else 'I'))
    encoded = bytearray(gzip.compress(filtered, compresslevel=6, mtime=0))
    encoded[9] = 255  # Fixed gzip OS byte for reproducible Windows and POSIX builds.
    packet['mesh'] = base64.b64encode(encoded).decode('ascii')
    packet['encoding'] = 'delta-planes-v1'
    return (prefix + json.dumps(packet, ensure_ascii=False, separators=(',', ':')) + ');\n').encode()


def build(check):
    for source in sorted(WATER.glob('*.js')):
        target = WATER / 'packed' / source.name
        content = pack(source.stem, source.read_text(encoding='utf-8'))
        if target.exists() and target.read_bytes().replace(b'\r\n', b'\n') == content:
            continue
        if check:
            raise SystemExit(f'{target} needs rebuilding')
        target.parent.mkdir(exist_ok=True)
        target.write_bytes(content)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    build(parser.parse_args().check)
