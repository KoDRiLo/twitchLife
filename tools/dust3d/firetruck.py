"""The fire engine (Vehicle kind 'firetruck'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-firetruck --text "<prompt>"`, temperature 0) from this prompt:

    A fire engine, 5600 mm long, 2100 mm wide and 2750 mm tall, nose towards -Y. Red cab-over body with a flat face, a
    big dark glass windscreen and side windows, a white stripe along the sides, three silver roll-up equipment
    shutters per side, a ladder on the roof, a red and blue beacon light bar on the cab, a pump panel at the back, a
    chrome front bumper, square headlights, red tail lights, door mirrors, and four road wheels with black tyres and
    grey rims, their axles across the car, standing on the ground in open wheel arches.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its cab moved right to the
front and given real windows, its body closed to the back, three shutters on each side, the ground it stood on left
out.
"""
from parts import *

RED, RED_DARK, WHITE = '#b92c24', '#96231d', '#dedbd0'
AXLE_F, AXLE_B, R = -1820, 1500, 460
cabin = Cabin(1480, 2380, side=(1010, 930), front=(-2740, -2560), back=(-1050, -1050))
body = profile('body', [(-2740, 560), (2700, 560), (2700, 1500), (-2740, 1500), (-2780, 1300)], 2040, RED)
cut_arches(body, (AXLE_F, AXLE_B), R, 620)


def ladder(x, y0, y1, z):
    return [rod('ladder_rail', 55, (x + dx, y0, z), (x + dx, y1, z), CHROME, 6) for dx in (-210, 210)] + \
           [rod('ladder_rung', 35, (x - 210, y0 + (y1 - y0) * (i + 0.5) / 9, z), (x + 210, y0 + (y1 - y0) * (i + 0.5) / 9, z), CHROME, 6)
            for i in range(9)]


s3d.assembly(
    'fire_engine', body,
    cabin.shell(RED), cabin.screen('front', 90, 30, 110),
    *cabin.window(-2540, -1880, 50, 130, lean0=100), *cabin.window(-1780, -1180, 50, 130),
    block('frame', (1100, 5000, 200), (0, 0, 420), BLACK),
    block('equipment', (2040, 3740, 1080), (0, 830, 1480), RED), block('roof_rail', (2060, 3760, 60), (0, 830, 2540), WHITE),
    # Three roll-up shutters a side, a white stripe under them.
    *[p for y in (-420, 660, 1980) for p in both(block('shutter', (20, 940, 800), (1022, y, 1610), '#a7aaa6', kind='steel'))],
    *[p for y in (-420, 660, 1980) for z in range(1710, 2400, 130) for p in both(block('slat', (14, 940, 18), (1032, y, z), TRIM))],
    *both(block('stripe', (16, 5440, 170), (1022, -20, 1180), WHITE)),
    *both(block('pump_panel', (24, 700, 360), (1020, 0, 760), STEEL, kind='steel')),
    *[p for y in (-180, 60, 250) for p in both(disc('valve', 130, 60, (1020, y, 960), CHROME, 8, 'steel', ry=90))],
    *ladder(-520, -700, 2600, 2680), *ladder(520, -700, 2600, 2680),
    *[block('ladder_rest', (1700, 60, 80), (0, y, 2590), STEEL) for y in (-400, 2300)],
    block('monitor_base', (260, 260, 120), (0, 900, 2590), STEEL), rod('monitor', 110, (0, 1000, 2740), (0, 400, 2860), CHROME),
    # The beacons on the cab.
    block('beacon_bar', (1500, 260, 40), (0, -2250, 2375), BLACK),
    block('beacon_lamp', (540, 230, 120), (440, -2250, 2410), '#c81e1e', 25, 'top', 'glossy_plastic'),
    block('beacon_lamp', (540, 230, 120), (-440, -2250, 2410), '#2347c8', 25, 'top', 'glossy_plastic'),
    block('beacon_middle', (300, 220, 90), (0, -2250, 2410), WHITE, kind='glossy_plastic'),
    *[p for y in (-1130, -1830) for p in both(block('door_line', (12, 14, 760), (1022, y, 680), BLACK))],
    *pair('handle', (24, 170, 40), (1030, -1960, 1390), CHROME, 'steel'),
    # Its face and its back.
    block('grille', (1100, 40, 330), (0, -2760, 800), BLACK), *bars('grille_bar', 4, 75, (1040, 20, 30), (0, -2782, 840), CHROME, across=False),
    *lamps((300, 40, 200), (800, -2762, 860)), *pair('indicator', (300, 40, 60), (800, -2762, 780), AMBER),
    block('bumper', (2100, 240, 270), (0, -2820, 440), CHROME, 45, 'top', 'steel'),
    block('back_shutter', (1300, 24, 1300), (0, 2706, 1000), '#a7aaa6', kind='steel'), *[block('slat', (1300, 14, 18), (0, 2720, z), TRIM) for z in range(1130, 2280, 150)],
    *both(block('chevron', (260, 20, 1300), (850, 2704, 1000), '#d9b02c')),
    *tails((180, 40, 300), (860, 2712, 640)), block('step', (2000, 260, 90), (0, 2800, 470), STEEL),
    block('plate', (420, 16, 110), (0, -2946, 520), PLATE), block('plate', (420, 16, 110), (0, 2712, 680), PLATE),
    *arch_trim(1010, (AXLE_F, AXLE_B), R + 70, BLACK),
    *mirrors(1000, -2600, 1650, BLACK, (120, 90, 380)),
    *wheels(880, AXLE_F, AXLE_B, R, 290),
)
