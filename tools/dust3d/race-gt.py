"""The Speedway's GT racing car (Vehicle kind 'race-gt'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-race-gt --text "<prompt>"`, temperature 0) from this prompt:

    A modern GT endurance racing car, a closed coupe, 4600 mm long, 2000 mm wide and 1200 mm tall, nose towards -Y. Low
    wide body in white with a broad teal stripe down the middle and coral side skirts, flared wheel arches, a long
    bonnet with two vents, a low front splitter, round headlights, a raked windscreen, side windows, a big black rear
    wing on two uprights over the tail, a rear diffuser, two exhausts, a red tail light bar, wing mirrors, a black
    number plate roundel on each door, and four wide black tyres with dark five-spoke rims, their axles across the car,
    standing on the ground.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its flanks, its fenders and its
cabin each their own part, its wheels in arches cut for them, the splitter, the stripe and the wing's uprights joined to it.
Its three colours, BASE, STRIPE and TRIM_COLOUR, are what the game changes for the other liveries (src/browser/livery.ts).
"""
from parts import *

BASE, STRIPE, TRIM_COLOUR = '#f0efe9', '#1f9c9a', '#ff6b7b'
AXLE_F, AXLE_B, R, W = -1370, 1290, 340, 300
cabin = Cabin(850, 1190, side=(760, 560), front=(-560, 80), back=(1560, 780))
SIDE = [(-2230, 230), (2130, 230), (2200, 420), (2180, 830), (1950, 880), (900, 870), (-560, 860), (-1500, 740), (-2120, 590), (-2250, 450)]
flanks = profile('body', SIDE, 1720, BASE)
cut_arches(flanks, (AXLE_F, AXLE_B), R, 600, 55)


def fender(name, y0, y1, low, top, x0=660, x1=985):
    """A fender's haunch over a wheel: it swells out of the flank and up out of the body."""
    middle = (y0 + y1) / 2
    ob = s3d.hull(name, [(x, y, z) for x, y, z in (
        (x0, y0, low), (x0, y1, low), (x1, y0 + 130, low), (x1, y1 - 130, low), (x1, middle - 330, top - 130), (x1, middle + 330, top - 130),
        (x1 - 110, middle - 260, top), (x1 - 110, middle + 260, top), (x0, y0 + 60, top - 60), (x0, y1 - 60, top - 60))])
    return paint(ob, BASE)


front, back = fender('front_fender', AXLE_F - 620, AXLE_F + 640, 300, 800), fender('back_fender', AXLE_B - 680, AXLE_B + 660, 300, 920)
with s3d.facets(16):
    for ob, y in ((front, AXLE_F), (back, AXLE_B)):
        s3d.cut(ob, s3d.at(s3d.cylinder('arch', 2 * (R + 55), 900), x=600, y=y, z=R, ry=90))


def stripe(name, points, width=560, out=8):
    """The stripe down the car's middle: over the side view's `points` (y, z), `out` proud of them."""
    return profile(name, points + [(y, z - 40) for y, z in reversed(points)], width, STRIPE)


s3d.assembly(
    'gt_racer', flanks, *both(front), *both(back),
    cabin.shell(BASE), cabin.screen('front', 60, 40, 40), cabin.screen('back', 90, 60, 60),
    *cabin.window(-430, 420, lean0=430, lean1=-20), *cabin.window(490, 1290, lean0=-10, lean1=-480),
    # The stripe: over the bonnet, the roof and the tail; either side of it a vent in the bonnet.
    stripe('stripe', [(-2115, 602), (-1500, 750), (-590, 868)]), stripe('stripe', [(90, 1199), (770, 1199)]), stripe('stripe', [(1580, 884), (1950, 889), (2170, 839)]),
    *both(block('vent', (230, 480, 14), (450, -1010, 802), BLACK, rx=7.3)),
    # The nose: a wide dark mouth, the splitter under it, a round lamp each side.
    block('mouth', (1080, 60, 200), (0, -2235, 270), BLACK), *bars('mouth_bar', 3, 60, (1040, 14, 14), (0, -2268, 300), TRIM, across=False),
    block('splitter', (1900, 420, 45), (0, -2170, 150), BLACK), *both(block('splitter_end', (30, 420, 130), (935, -2170, 150), TRIM_COLOUR)),
    block('floor', (1560, 3700, 90), (0, 0, 165), BLACK),
    *round_lamps(190, (700, -2020, 590), rim=BLACK), *round_lamps(130, (520, -2080, 575), rim=BLACK),
    # The skirts between the wheels, a round plate with the number on each door.
    *both(block('skirt', (130, 1560, 150), (880, -40, 170), TRIM_COLOUR, 30, 'top')), *both(block('skirt_lip', (170, 1500, 30), (900, -40, 150), BLACK)),
    *both(disc('roundel', 400, 16, (858, -40, 610), BLACK, 18, ry=90)), *both(disc('roundel_face', 340, 10, (874, -40, 610), BASE, 18, ry=90)),
    *both(block('one', (8, 46, 200), (884, -40, 510), BLACK)),
    *both(block('door_line', (10, 14, 470), (860, -470, 340), BLACK)), *both(block('door_line', (10, 14, 470), (860, 480, 340), BLACK)),
    # The tail: a bar of light across it, the diffuser and its fins, two exhausts, the wing on its uprights.
    block('tail_panel', (1560, 30, 250), (0, 2195, 560), BLACK), block('tail_light', (1440, 30, 60), (0, 2212, 720), TAIL),
    block('diffuser', (1500, 340, 40), (0, 2150, 180), BLACK), *bars('fin', 5, 300, (24, 330, 170), (0, 2160, 180), TRIM),
    *both(disc('exhaust', 110, 160, (260, 2320, 480), CHROME, 10, 'steel', rx=90)),
    *both(block('upright', (40, 260, 460), (560, 1960, 840), BLACK)), block('wing', (1860, 400, 40), (0, 2030, 1290), BLACK, rx=-5),
    block('wing_edge', (1860, 60, 30), (0, 2235, 1330), TRIM_COLOUR), *both(block('wing_end', (30, 480, 230), (930, 2030, 1180), TRIM_COLOUR)),
    *mirrors(700, -330, 930, STRIPE, (150, 90, 110)),
    *wheels(820, AXLE_F, AXLE_B, R, W, rim='#3a4044', hub='#c9cccd', rim_part=0.72),
)
