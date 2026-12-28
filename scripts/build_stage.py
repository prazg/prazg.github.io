#!/usr/bin/env python3
"""
Builds the two generated data files used by the page:

  assets/stage.bin     25,180 points, each with a place on the MNI-152 brain and a place on the relief of Nepal
  data/skyline.json    the Himalayan skyline of Nepal in four bands

You only need this to change the model itself. The page never runs it.

  pip install numpy scipy scikit-image nibabel pillow
  python scripts/build_stage.py --mni DIR --border FILE.geojson

--mni      folder with the ICBM 152 grey matter, white matter and T1 templates as shipped with nilearn
           (nilearn/datasets/data/mni_icbm152_{gm,wm,t1}_tal_nlin_sym_09a_converted.nii.gz)
--border   province or country outline of Nepal, such as docs/data/provinces.geojson in
           prazg/Nepal_Cryosphere_Inventory (OpenStreetMap, ODbL)

Elevation comes from Terrain Tiles on AWS (terrarium PNG, zoom 8), downloaded on first run to --cache.
"""

import argparse
import gzip
import json
import math
import struct
import urllib.request
from pathlib import Path

import nibabel as nib
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ni
from scipy.spatial import cKDTree
from skimage import measure

ROOT = Path(__file__).resolve().parent.parent
ZOOM, X0, X1, Y0, Y1 = 8, 184, 190, 105, 108
TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
MNI_OFFSET = np.array([-98, -134, -72.0])


def sample(volume, points):
    return ni.map_coordinates(volume, points.T, order=1, mode="nearest")


def build_brain(folder: Path):
    """Axial contours of the brain surface, folded inwards where there is little tissue just beneath."""

    def load(name):
        return np.asarray(nib.load(folder / f"mni_icbm152_{name}_tal_nlin_sym_09a_converted.nii.gz").dataobj, float)

    grey, white, t1 = load("gm"), load("wm"), load("t1")
    tissue = np.clip(grey / grey.max() + white / white.max(), 0, 1)
    t1 /= np.percentile(t1[t1 > 0], 99)

    solid = np.pad(ni.gaussian_filter(tissue, 0.8) > 0.45, 24)
    hull = ni.binary_closing(solid, iterations=5)[24:-24, 24:-24, 24:-24]
    labels, count = ni.label(hull)
    hull = labels == 1 + np.argmax(ni.sum(hull, labels, range(1, count + 1)))
    hull = ni.binary_fill_holes(hull).astype(float)
    surface = ni.gaussian_filter(hull, 1.6)
    inward = np.stack(np.gradient(ni.gaussian_filter(hull, 2.6)), -1)
    inward /= np.linalg.norm(inward, axis=-1, keepdims=True) + 1e-9

    rows = []
    for level in np.arange(3, tissue.shape[2] - 3, 2.3):
        k = int(level)
        part = surface[:, :, k] * (1 - level + k) + surface[:, :, k + 1] * (level - k)
        for contour in measure.find_contours(part, 0.5):
            along = np.r_[0, np.cumsum(np.hypot(*np.diff(contour, axis=0).T))]
            if along[-1] < 20:
                continue
            n = int(along[-1] / 1.15)
            t = np.linspace(0, along[-1], n, endpoint=False)
            rows.append(np.c_[np.interp(t, along, contour[:, 0]), np.interp(t, along, contour[:, 1]), np.full(n, level)])
    points = np.vstack(rows)
    into = np.stack([sample(inward[..., a], points) for a in range(3)], -1)
    into /= np.linalg.norm(into, axis=1, keepdims=True) + 1e-9

    depth = 0
    for mm, weight in ((1.5, 0.5), (3, 1), (4.5, 1.2), (6, 1.2), (7.5, 1), (9, 0.7)):
        depth = depth + weight * (0.45 * sample(tissue, points + into * mm) + 0.55 * sample(t1, points + into * mm))
    depth /= 5.6
    tree = cKDTree(points)
    near = tree.query_ball_point(points, 16)
    mean = np.array([depth[i].mean() for i in near])
    spread = np.array([depth[i].std() for i in near]) + 0.012
    fold = np.clip((depth - mean) / spread, -2.2, 1.6)
    fold = np.array([fold[i].mean() for i in tree.query_ball_point(points, 2.2)])
    low, high = np.percentile(fold, 3), np.percentile(fold, 97)
    fold = np.clip((fold - low) / (high - low), 0, 1)

    folded = points + into * ((1 - fold)[:, None] * 4.6)
    folded[:, 2] = points[:, 2] * 0.75 + folded[:, 2] * 0.25
    ring = folded[tree.query(points, 14)[1]]
    normal = np.linalg.svd(ring - ring.mean(1, keepdims=True), full_matrices=False)[2][:, 2]
    normal *= np.sign((normal * -into).sum(1, keepdims=True))
    normal = 0.55 * normal - 0.45 * into
    normal /= np.linalg.norm(normal, axis=1, keepdims=True)
    return folded + MNI_OFFSET, normal, fold


def pixel(lon, lat):
    n = 2**ZOOM * 256
    return (lon + 180) / 360 * n - X0 * 256, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n - Y0 * 256


def load_nepal(border: Path, cache: Path):
    cache.mkdir(parents=True, exist_ok=True)
    ground = np.zeros(((Y1 - Y0 + 1) * 256, (X1 - X0 + 1) * 256))
    for x in range(X0, X1 + 1):
        for y in range(Y0, Y1 + 1):
            tile = cache / f"{ZOOM}_{x}_{y}.png"
            if not tile.exists():
                urllib.request.urlretrieve(TILES.format(z=ZOOM, x=x, y=y), tile)
            a = np.asarray(Image.open(tile).convert("RGB")).astype(float)
            ground[(y - Y0) * 256 : (y - Y0 + 1) * 256, (x - X0) * 256 : (x - X0 + 1) * 256] = (
                a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
            )
    outline = Image.new("L", ground.shape[::-1])
    pen = ImageDraw.Draw(outline)
    for feature in json.loads(border.read_text(encoding="utf-8"))["features"]:
        shape = feature["geometry"]
        for polygon in shape["coordinates"] if shape["type"] == "MultiPolygon" else [shape["coordinates"]]:
            pen.polygon([pixel(p[0], p[1]) for p in polygon[0]], fill=1)
    return ground, ni.binary_closing(np.asarray(outline) > 0, iterations=2)


def build_relief(ground, inside, total):
    """West to east profiles across Nepal, spaced so that there is one relief point per brain point."""
    ys, xs = np.where(inside)

    def rows(step):
        out = []
        for y in np.arange(ys.min(), ys.max(), 7.4):
            x = np.arange(xs.min(), xs.max(), step)
            keep = inside[int(y), x.astype(int)]
            out.append(np.c_[x[keep], np.full(keep.sum(), y)])
        return np.vstack(out)

    low, high = 0.5, 6.0
    for _ in range(40):
        middle = (low + high) / 2
        low, high = (middle, high) if len(rows(middle)) > total else (low, middle)
    points = rows(high)
    if len(points) != total:
        raise SystemExit(f"relief has {len(points)} points and the brain has {total}; adjust the row spacing")
    at = [points[:, 1], points[:, 0]]
    peaks = ni.maximum_filter(ni.gaussian_filter(ground, 0.8), size=(5, 3))
    height = ni.map_coordinates(0.6 * peaks + 0.4 * ground, at, order=1)
    metres = 156543.03 * math.cos(math.radians(28.3)) / 2**ZOOM
    south, east = np.gradient(ni.gaussian_filter(ground, 1.2))
    slope = [ni.map_coordinates(g, at, order=1) / metres for g in (east, south)]
    centre = np.array([(xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2])
    return (points - centre) / 741.0 * 1.62, np.clip(height, 0, 8900) / 8848.86, slope


def build_skyline(ground, inside):
    ys, xs = np.where(inside)
    first, last = xs.min(), xs.max()
    km = 156543.03 * math.cos(math.radians(28.3)) / 2**ZOOM / 1000
    smooth = ni.gaussian_filter(ground, 0.7)
    north = np.array([np.where(inside[:, x])[0].min() if inside[:, x].any() else -1 for x in range(ground.shape[1])])
    north = ni.gaussian_filter1d(north[first : last + 1].astype(float), 30)
    n = 360
    edges = np.linspace(0, last - first, n + 1)
    bands = []
    for near, far in ((0, 45), (45, 80), (80, 115), (115, 150)):
        band = []
        for i in range(n):
            top = 0
            for c in range(int(edges[i]), max(int(edges[i + 1]), int(edges[i]) + 1)):
                span = slice(max(0, int(north[c] + near / km)), int(north[c] + far / km))
                column = smooth[span, c + first][inside[span, c + first]]
                if len(column):
                    top = max(top, column.max())
            band.append(int(round(top)))
        bands.append(band)
    peaks = {"Dhaulagiri": 83.4875, "Manaslu": 84.5597, "Everest": 86.925}
    where = {name: round(float((pixel(lon, 28)[0] - first) / (last - first)), 4) for name, lon in peaks.items()}
    return {"bands": bands, "peaks": where}


def pack(brain, normal, fold, relief, height, slope, scale=16000):
    """Little-endian header, then one plane per value. Positions are 16-bit deltas, which compress well."""
    centred = (brain - np.array([0, -18, 4.0])) / 92.0

    def wide(values):
        whole = np.round(values * scale).astype(np.int16)
        delta = np.r_[whole[0], np.diff(whole.astype(np.int32))].astype(np.int16)
        return (delta & 0xFF).astype(np.uint8).tobytes() + ((delta >> 8) & 0xFF).astype(np.uint8).tobytes()

    def narrow(values):
        return np.clip(np.round(values * 127), -127, 127).astype(np.int8).tobytes()

    planes = [wide(centred[:, a]) for a in range(3)] + [wide(relief[:, 0]), wide(relief[:, 1]), wide(height)]
    planes += [narrow(normal[:, a]) for a in range(3)] + [np.round(fold * 255).astype(np.uint8).tobytes()]
    planes += [narrow(np.arctan(g * 2.2) / 1.5708) for g in slope]
    return gzip.compress(struct.pack("<4sII", b"PZG1", len(brain), scale) + b"".join(planes), 9, mtime=0)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--mni", type=Path, required=True)
    parser.add_argument("--border", type=Path, required=True)
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache" / "terrain")
    args = parser.parse_args()

    brain, normal, fold = build_brain(args.mni)
    ground, inside = load_nepal(args.border, args.cache)
    relief, height, slope = build_relief(ground, inside, len(brain))
    data = pack(brain, normal, fold, relief, height, slope)
    (ROOT / "assets" / "stage.bin").write_bytes(data)
    (ROOT / "data" / "skyline.json").write_text(json.dumps(build_skyline(ground, inside)), encoding="utf-8")
    print(f"assets/stage.bin: {len(brain):,} points, {len(data) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
