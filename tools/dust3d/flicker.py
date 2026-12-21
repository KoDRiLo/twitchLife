"""Faces that would flicker (z-fighting): two of different colours, facing the same way, level and overlapping, where
they can be seen. build.py parts them; check_flicker.py looks for them in a finished GLB."""
from collections import defaultdict

from mathutils.bvhtree import BVHTree

LEVEL, LEAST = 0.004, 2e-4  # m; m² of overlap worth telling


def clip(poly, tri):
    """The part of a convex polygon inside a triangle (both 2D, anticlockwise)."""
    for i in range(3):
        a, b = tri[i], tri[(i + 1) % 3]
        inside = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
        out = []
        for j, p in enumerate(poly):
            q = poly[(j + 1) % len(poly)]
            dp, dq = inside(p), inside(q)
            if dp >= 0:
                out.append(p)
            if (dp > 0 > dq) or (dp < 0 < dq):
                t = dp / (dp - dq)
                out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
        poly = out
        if len(poly) < 3:
            return []
    return poly


def area(poly):
    return sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(poly, poly[1:] + poly[:1])) / 2


def overlaps(faces):
    """The pairs that would flicker among `faces`, (points in metres, normal, colour) of triangles: (one's index, the
    other's, the overlap's area, its middle)."""
    tree = BVHTree.FromPolygons([p for f in faces for p in f[0]], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(faces))])
    planes = defaultdict(list)
    for i, (points, normal, _) in enumerate(faces):
        planes[tuple(round(v, 1) + 0.0 for v in normal)].append(i)
    for same in planes.values():
        for n, i in enumerate(same):
            points, normal, colour = faces[i]
            u = (points[1] - points[0]).normalized()
            v = normal.cross(u)
            flat = lambda p: ((p - points[0]).dot(u), (p - points[0]).dot(v))
            for j in same[n + 1:]:
                others, facing, other = faces[j]
                if other == colour or facing.dot(normal) < 0.9999 or any(abs((p - points[0]).dot(normal)) > LEVEL for p in others):
                    continue
                shared = clip([flat(p) for p in others], [flat(p) for p in points])
                if len(shared) < 3 or area(shared) < LEAST:
                    continue
                middle = [sum(p[k] for p in shared) / len(shared) for k in (0, 1)]
                at = points[0] + u * middle[0] + v * middle[1]
                _, hit, _, _ = tree.ray_cast(at + normal * (2 * LEVEL), normal)
                if hit is None or hit.dot(normal) < 0:  # open air before it, not the inside of another part
                    yield i, j, area(shared), at
