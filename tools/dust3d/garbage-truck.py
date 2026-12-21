"""The garbage truck (Vehicle kind 'garbage-truck'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-garbage-truck --text "<prompt>"`, temperature 0) from this prompt:

    A rear-loading garbage truck, 5700 mm long, 2150 mm wide and 2650 mm tall, nose towards -Y. White cab-over cab
    with a big dark glass windscreen and side windows, a large green compactor body with vertical ribs behind the cab,
    a sloping green rear hopper with a dark opening, two hydraulic rams, a rear step, an orange beacon on the cab, a
    black grille, square headlights, red tail lights, a black bumper, door mirrors, and four road wheels with black
    tyres and grey rims, their axles across the car, standing on the ground in open wheel arches.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its windscreen put in its
cab, all its wheels on one level, its round ribbed body kept but filled out to the truck's width, a real hopper with
rams and a step at the back.
"""
from parts import *

WHITE, GREEN, GREEN_DARK = '#d5d3ca', '#2f7d5a', '#256348'
AXLE_F, AXLE_B, R = -1850, 1330, 460
cabin = Cabin(1400, 2180, side=(980, 880), front=(-2700, -2450), back=(-1240, -1240))
body = profile('cab', [(-2720, 560), (-1220, 560), (-1220, 1410), (-2700, 1410), (-2760, 1200)], 1980, WHITE)
cut_arches(body, (AXLE_F,), R, 610)

# Across, the compactor's eight-sided round: half its width at each height.
ROUND = [(780, 760), (1010, 1000), (1010, 2150), (720, 2520)]


def barrel(name, y0, y1, grow, color):
    return paint(s3d.hull(name, [(m * (x + grow), y, z + (grow if z > 2000 else 0)) for m in (1, -1) for y in (y0, y1) for x, z in ROUND]), color)


compactor = barrel('compactor', -1080, 1950, 0, GREEN)
cut_arches(compactor, (AXLE_B,), R, 600)
hopper = profile('hopper', [(1950, 700), (2640, 700), (2820, 900), (2820, 1250), (2420, 2560), (1950, 2560)], 1900, GREEN_DARK)

s3d.assembly(
    'garbage_truck', body,
    cabin.shell(WHITE), cabin.screen('front', 80, 40, 90), *cabin.window(-2520, -1450, 40, 90, lean0=180),
    disc('beacon', 170, 110, (420, -1800, 2170), AMBER, 10), disc('beacon', 170, 110, (-420, -1800, 2170), AMBER, 10),
    block('frame', (1000, 4900, 260), (0, 100, 460), BLACK),
    compactor, *[barrel('rib', y, y + 70, 30, GREEN_DARK) for y in (-1080, -480, 120, 720, 1320, 1880)],
    # The hopper: its dark mouth in the sloping back, a ram each side, a lip and a step to stand on.
    hopper, paint(s3d.hull('hopper_mouth', [(m * 760, y, z) for m in (1, -1) for y, z in ((2795, 1380), (2560, 2150), (2700, 1350), (2460, 2120))]), '#15191a'),
    block('hopper_lip', (1700, 160, 80), (0, 2850, 1200), STEEL),
    *both(rod('ram', 120, (985, 2100, 2380), (985, 2430, 1700), TRIM)), *both(rod('ram_rod', 70, (985, 2430, 1700), (985, 2640, 1260), CHROME)),
    block('step', (1700, 320, 60), (0, 2830, 480), STEEL), *both(block('step_post', (60, 60, 260), (780, 2760, 500), STEEL)),
    *both(rod('hand_rail', 45, (900, 2850, 950), (900, 2560, 1900), '#d9b02c', 6)),
    *both(block('door_line', (12, 14, 700), (986, -1420, 680), BLACK)), *pair('handle', (24, 170, 40), (995, -1560, 1220), BLACK, 'plastic'),
    *both(block('side_guard', (40, 1750, 60), (930, -330, 560), STEEL)), *both(block('tank', (260, 620, 330), (760, -850, 480), STEEL, 40, kind='steel')),
    block('grille', (1100, 40, 330), (0, -2745, 830), BLACK), *bars('grille_bar', 8, 125, (30, 20, 290), (0, -2768, 850), RIM),
    *lamps((290, 40, 210), (780, -2745, 870)), *pair('indicator', (290, 40, 60), (780, -2745, 790), AMBER),
    *tails((200, 40, 120), (800, 2690, 730)),
    block('bumper', (2060, 200, 260), (0, -2770, 450), TRIM, 40, 'top'), block('plate', (420, 16, 110), (0, -2876, 520), PLATE),
    *mirrors(960, -2560, 1540, BLACK, (120, 90, 360)),
    *wheels(860, AXLE_F, AXLE_B, R, 290, lugs=10),
)
