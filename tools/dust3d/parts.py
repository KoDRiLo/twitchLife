"""What the Vehicles' programs share (sand3d, millimetres, nose towards -Y, left at +X, standing on z = 0)."""
import sand3d as s3d

TYRE, TREAD, RIM, HUB = '#252927', '#2b302d', '#9c9e91', '#6c7168'
BLACK, TRIM, STEEL, CHROME, GLASS = '#23282a', '#343a3d', '#6c7168', '#b4b8b6', '#2f4a52'
LAMP, TAIL, AMBER, PLATE = '#f2edcf', '#a5281f', '#e08a1e', '#e6e4d6'


def paint(ob, color, kind='painted_metal', **look):
    s3d.material(ob, kind, color=color, **look)
    return ob


def both(ob):
    """It, and its mirror image on the other side."""
    return [ob, s3d.transform(s3d.copy(ob), mirror='x')]


def block(name, size, at, color, chamfer=0, edges='all', kind='painted_metal', **turn):
    """A box `size` (x, y, z) with the middle of its underside at `at`."""
    ob = s3d.box(name, *size)
    if chamfer:
        s3d.chamfer(ob, chamfer, edges=edges)
    return paint(s3d.at(ob, *at, **turn), color, kind)


def rod(name, d, a, b, color, segments=8, kind='steel'):
    """A round bar `d` thick from `a` to `b`."""
    with s3d.facets(segments):
        return paint(s3d.wire(name, [a, b], d=d), color, kind)


def disc(name, d, h, at, color, segments=14, kind='glossy_plastic', **turn):
    """A cylinder; rx=90 faces it forward (-Y), growing that way from `at`."""
    with s3d.facets(segments):
        return paint(s3d.at(s3d.cylinder(name, d, h), *at, **turn), color, kind)


def profile(name, outline, width, color, x=0, kind='painted_metal'):
    """The side view `outline`, (y, z) points in order, as wide as `width`, its middle at `x`."""
    ob = s3d.extrude(name, s3d.poly(outline), width)
    # Drawn in XY and pushed up Z: turned so that its X is Y, its Y is Z, and its height runs along X.
    return paint(s3d.at(s3d.group(name + '_side', s3d.at(ob, x=-width / 2, rx=90, rz=90)), x=x), color, kind)


def cut_arches(ob, axles, r, inner, clear=70):
    """Wells for wheels of radius `r` to turn (and steer) in, from `inner` outwards on both sides."""
    solid = ob if ob.type == 'MESH' else ob.children[0]
    with s3d.facets(16):
        s3d.cut(solid, *[s3d.at(s3d.cylinder('arch', 2 * (r + clear), 900), x=x, y=y, z=r, ry=90)
                      for y in axles for x in (inner, -inner - 900)])
    return ob


def wheel(name, r, w, rim=RIM, hub=HUB, lugs=0, rim_part=0.62, segments=16):
    """A wheel round its own centre, its outer face towards +X."""
    d = 2 * r
    q = 0.5 if not lugs else 0.475
    with s3d.facets(segments):
        tyre = paint(s3d.revolve('tyre', s3d.poly([
            (d * rim_part / 2, 0), (d * q * 0.93, 0), (d * q, w * 0.15), (d * q, w * 0.85), (d * q * 0.93, w),
            (d * rim_part / 2, w)])), TYRE, 'rubber')
        disk = paint(s3d.at(s3d.cylinder('wheel_rim', d * rim_part, w * 0.84), z=w * 0.08), rim, 'steel')
    with s3d.facets(8):
        cap = paint(s3d.at(s3d.cylinder('hub', d * rim_part * 0.38, w * 0.96), z=w * 0.02), hub, 'steel')
    parts = [tyre, disk, cap]
    if lugs:
        lug = paint(s3d.box('tread', r * 0.18, r * 1.6 / lugs * 2, w * 0.94), TREAD, 'rubber')
        parts.append(s3d.at(lug, on=s3d.ring(lugs, d * 0.45), z=w * 0.03))
    return s3d.group(name, s3d.at(s3d.group('wheel', *parts), x=-w / 2, ry=90))


def wheels(x, front, back, r, w, back_x=None, back_r=None, back_w=None, **look):
    """The four road wheels: centres `x` out, axles at y = `front` and `back`."""
    fr = s3d.at(wheel('wheel_front', r, w, **look), x=x, y=front, z=r)
    br = back_r or r
    bk = s3d.at(wheel('wheel_back', br, back_w or w, **look), x=back_x or x, y=back, z=br)
    return both(fr) + both(bk)


class Cabin:
    """A cabin that leans in from its belt to its roof: `side`, `front` and `back` are each (at the belt, at the top)."""

    def __init__(self, belt, top, side, front, back):
        self.belt, self.top = belt, top
        self.faces = {'side': (side, 1), 'front': (front, -1), 'back': (back, 1)}

    def face(self, name, z):
        (low, high), _ = self.faces[name]
        return low + (high - low) * (z - self.belt) / (self.top - self.belt)

    def shell(self, color, name='cabin'):
        return paint(s3d.hull(name, [(m * self.face('side', z), self.face(f, z), z) for m in (1, -1)
                                     for f in ('front', 'back') for z in (self.belt, self.top)]), color)

    def panel(self, name, face, corners, color, out=12, kind='painted_metal'):
        """A thin plate standing `out` proud of a face, its `corners` (along the face, z), convex."""
        way = self.faces[face][1]
        points = []
        for a, z in corners:
            for depth in (out, -30):
                f = self.face(face, z) + way * depth
                points.append((f, a, z) if face == 'side' else (a, f, z))
        return paint(s3d.hull(name, points), color, kind)

    def glass(self, face, corners, out=12):
        return self.panel(f'{face}_glass', face, corners, GLASS, out, 'glossy_plastic')

    def screen(self, face, inset=70, low=50, high=50, out=12):
        """A window filling the front or the back but for its frame."""
        z0, z1 = self.belt + low, self.top - high
        a, b = self.face('side', z0) - inset, self.face('side', z1) - inset
        return self.glass(face, [(-a, z0), (a, z0), (b, z1), (-b, z1)], out)

    def window(self, y0, y1, low=50, high=50, lean0=0, lean1=0, out=12):
        """Side windows, on both sides, from y0 to y1 at the belt; their ends lean by lean0 and lean1 to the top."""
        z0, z1 = self.belt + low, self.top - high
        return both(self.glass('side', [(y0, z0), (y1, z0), (y1 + lean1, z1), (y0 + lean0, z1)], out))


def mirrors(x, y, z, color, size=(150, 90, 130)):
    """Door mirrors: a stalk from the body's side at `x`, and the mirror's shell out on it."""
    stalk = block('mirror_stalk', (120, 30, 30), (x + 30, y, z + 30), BLACK, kind='plastic')
    return both(stalk) + both(block('mirror', size, (x + 60 + size[0] / 2, y, z), color, 25))


def pair(name, size, at, color, kind='glossy_plastic', **turn):
    return both(block(name, size, at, color, kind=kind, **turn))


def lamps(size, at):
    """Headlights, one each side; `at` is the left one's."""
    return pair('headlight', size, at, LAMP)


def tails(size, at):
    return pair('tail_light', size, at, TAIL)


def round_lamps(d, at, rim=CHROME):
    x, y, z = at
    return (both(disc('lamp_rim', d * 1.25, 40, (x, y, z), rim, rx=90)) +
            both(disc('headlight', d, 30, (x, y - 30, z), LAMP, rx=90)))


def bars(name, count, step, size, at, color, across=True):
    """A row of like bars: side by side across the car, or one above another."""
    x, y, z = at
    return [block(name, size, (x + (i - (count - 1) / 2) * step, y, z) if across else (x, y, z + i * step), color)
            for i in range(count)]


def arch_trim(x, axles, r, color, width=60, thick=70):
    """A lip round each wheel arch, its middle `x` out."""
    import math
    trims = []
    turns = [math.radians(a) for a in range(0, 181, 30)]
    for y in axles:
        ring = [(y + (r + thick) * math.cos(a), r + (r + thick) * math.sin(a)) for a in turns]
        ring += [(y + (r - 10) * math.cos(a), r + (r - 10) * math.sin(a)) for a in reversed(turns)]
        trims += both(profile('arch_trim', ring, width, color, x=x))
    return trims


def driver(hip, shoulder, hands, feet, helmet):
    """Whoever drives an open car: a red shirt, blue jeans, a helmet; `hip` and `shoulder` (y, z) their middle."""
    (hy, hz), (sy, sz) = hip, shoulder
    parts = [paint(s3d.hull('torso', [(m * w, y + d, z) for m in (1, -1) for w, y, z in ((150, hy, hz), (205, sy, sz))
                                      for d in (-105, 95)]), '#c4483c', 'fabric')]
    with s3d.facets(10):
        head = paint(s3d.at(s3d.sphere('helmet', 290), y=sy - 30, z=sz + 5), helmet, 'glossy_plastic')
    parts += [head, block('visor', (210, 60, 80), (0, sy - 145, sz + 110), BLACK, 15, kind='glossy_plastic')]
    (ax, ay, az), (fx, fy, fz) = hands, feet
    elbow = (270, (sy + ay) / 2 + 20, (sz + az) / 2 - 90)
    knee = (150, (hy + fy) / 2, max(hz, fz) + 190)
    for m in (1, -1):
        side = lambda p: (m * p[0], p[1], p[2])
        parts += [rod('sleeve', 105, side((190, sy, sz - 50)), side(elbow), '#c4483c', 6, 'fabric'),
                  rod('forearm', 75, side(elbow), side(hands), '#8a5a3c', 6, 'fabric'),
                  rod('thigh', 135, side((95, hy, hz + 70)), side(knee), '#3f6a94', 6, 'fabric'),
                  rod('shin', 105, side(knee), side(feet), '#3f6a94', 6, 'fabric')]
    return s3d.group('driver', *parts)
