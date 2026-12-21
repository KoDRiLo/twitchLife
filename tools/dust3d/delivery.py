"""The box delivery truck (Vehicle kind 'delivery'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-delivery --text "<prompt>"`, temperature 0) from this prompt:

    A box delivery truck, 5400 mm long, 2050 mm wide and 2700 mm tall, nose towards -Y. White cab with a short bonnet,
    a dark glass windscreen and side windows, a tall green cargo box behind the cab with a roll-up shutter door at the
    back, a black chassis, a black grille, rectangular headlights, red tail lights, black bumpers, big door mirrors,
    side guards, and four road wheels with black tyres and grey rims, their axles across the car, standing on the
    ground in open wheel arches.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its cab given real windows,
its box ribs, a roll-up shutter and marker lamps, its wheels bigger.
"""
from parts import *

WHITE, GREEN, GREEN_DARK = '#d5d3ca', '#2f7d55', '#27694a'
AXLE_F, AXLE_B, R = -1780, 1560, 440
cabin = Cabin(1420, 2200, side=(980, 860), front=(-2560, -2230), back=(-1120, -1120))
body = profile('cab', [(-2600, 560), (-1100, 560), (-1100, 1430), (-2560, 1430), (-2620, 1240)], 1980, WHITE)
cut_arches(body, (AXLE_F,), R, 600)

s3d.assembly(
    'delivery', body,
    cabin.shell(WHITE), cabin.screen('front', 80, 40, 90), *cabin.window(-2400, -1300, 40, 110, lean0=230),
    block('visor', (1560, 160, 50), (0, -2270, 2150), GREEN),
    block('deflector', (1500, 700, 200), (0, -1500, 2190), WHITE, 90, 'top'),
    block('frame', (900, 4900, 220), (0, 100, 480), BLACK),
    # The box: ribs along its sides, a shutter of slats at its back, lamps along its top.
    block('box', (2060, 3650, 1900), (0, 790, 800), GREEN),
    block('box_rail', (2090, 3680, 70), (0, 790, 780), TRIM), block('box_rail', (2090, 3680, 60), (0, 790, 2670), WHITE),
    *[p for y in (-600, 95, 790, 1485, 2180) for p in both(block('rib', (20, 60, 1800), (1035, y, 860), GREEN_DARK))],
    *both(block('stripe', (14, 3640, 190), (1035, 790, 1500), WHITE)),
    block('shutter', (1760, 20, 1650), (0, 2620, 900), '#9a9d98'),
    *[block('slat', (1760, 16, 24), (0, 2634, z), TRIM) for z in range(1050, 2500, 180)],
    block('shutter_handle', (300, 40, 50), (0, 2645, 950), CHROME),
    *[block('marker', (90, 24, 40), (x, -1045, 2610), AMBER, kind='plastic') for x in (-850, 850)],
    *both(block('side_guard', (40, 1700, 60), (960, 0, 560), STEEL)), *both(block('side_guard', (40, 1700, 60), (960, 0, 700), STEEL)),
    *both(block('mud_guard', (420, 60, 420), (790, 2130, 380), BLACK)),
    *both(block('door_line', (12, 14, 700), (985, -1290, 700), BLACK)), *pair('handle', (24, 170, 40), (995, -1430, 1240), BLACK, 'plastic'),
    block('grille', (1100, 40, 330), (0, -2625, 860), BLACK), *bars('grille_bar', 4, 75, (1040, 20, 25), (0, -2645, 900), STEEL, across=False),
    *lamps((300, 40, 190), (770, -2620, 900)), *pair('indicator', (300, 40, 60), (770, -2620, 820), AMBER),
    *tails((240, 40, 120), (830, 2630, 640)),
    block('bumper', (2060, 180, 260), (0, -2640, 460), TRIM, 40, 'top'), block('bumper', (2000, 120, 160), (0, 2620, 440), TRIM),
    block('plate', (420, 16, 110), (0, -2736, 530), PLATE), block('plate', (420, 16, 110), (0, 2686, 465), PLATE),
    *mirrors(950, -2420, 1560, BLACK, (120, 90, 360)),
    *wheels(850, AXLE_F, AXLE_B, R, 270),
)
