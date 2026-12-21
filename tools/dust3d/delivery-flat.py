"""The flatbed tow truck (Vehicle kind 'delivery-flat'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-delivery-flat --text "<prompt>"`, temperature 0) from this prompt:

    A flatbed tow truck, 5400 mm long, 2050 mm wide and 2200 mm tall, nose towards -Y. Red cab with a short bonnet, a
    dark glass windscreen, side windows and rear window, an amber light bar on the roof, a long flat black steel deck
    behind the cab with side rails, a winch behind the cab, a black grille, rectangular headlights, red tail lights,
    black bumpers, door mirrors, and four road wheels with black tyres and grey rims, their axles across the car,
    standing on the ground in open wheel arches.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its bed a flat open deck as
asked, its winch behind the cab, its nose and lamps drawn in full.
"""
from parts import *

RED, RED_LIGHT = '#a82a22', '#b8362c'
AXLE_F, AXLE_B, R = -1640, 1560, 430
cabin = Cabin(1300, 2000, side=(930, 790), front=(-1330, -900), back=(-20, -80))
body = profile('cab', [(-2560, 520), (0, 520), (0, 1310), (-1320, 1310), (-2480, 1190), (-2580, 1080)], 1920, RED)
cut_arches(body, (AXLE_F,), R, 600)

s3d.assembly(
    'tow_truck', body,
    cabin.shell(RED), cabin.screen('front'), cabin.screen('back', 160, 90, 90), *cabin.window(-1150, -170, lean0=330),
    block('light_bar', (1240, 200, 40), (0, -480, 1995), BLACK), *both(block('light_lamp', (520, 180, 110), (330, -480, 2030), AMBER, 25, 'top', 'glossy_plastic')),
    block('frame', (900, 4900, 240), (0, 100, 500), BLACK),
    # The deck: a steel plate with a rail down each side, ramps folded at its end, the winch at its head.
    block('deck', (2060, 2640, 110), (0, 1390, 900), TRIM), *both(block('deck_rail', (80, 2640, 150), (990, 1390, 960), RED_LIGHT)),
    *[block('tread_plate', (1700, 50, 14), (0, y, 1008), STEEL) for y in range(500, 2650, 260)],
    block('headboard', (1900, 80, 620), (0, 130, 900), RED_LIGHT), *[block('board_slot', (1500, 20, 60), (0, 176, z), BLACK) for z in (1180, 1320)],
    *both(block('winch_cheek', (50, 280, 330), (330, 350, 1000), STEEL)), disc('winch', 240, 620, (-310, 350, 1180), '#8a8d89', 12, 'steel', ry=90),
    rod('cable', 26, (0, 460, 1100), (0, 2200, 1040), CHROME, 5), block('hook', (110, 140, 60), (0, 2230, 1010), AMBER),
    *both(block('ramp', (420, 60, 420), (600, 2740, 620), STEEL, kind='steel')),
    *both(block('tool_box', (260, 800, 330), (840, 640, 540), RED)), *both(block('box_handle', (16, 140, 40), (976, 640, 760), CHROME)),
    *both(block('mud_guard', (420, 50, 420), (790, 2110, 440), BLACK)),
    *arch_trim(955, (AXLE_F,), R + 70, BLACK),
    *both(block('door_line', (12, 14, 700), (960, -110, 580), BLACK)), *both(block('door_line', (12, 14, 700), (960, -1130, 580), BLACK)), *pair('handle', (24, 170, 40), (968, -270, 1150), CHROME, 'steel'),
    *both(block('step', (140, 760, 50), (990, -620, 460), STEEL)),
    block('grille', (1000, 40, 330), (0, -2580, 730), BLACK), *bars('grille_bar', 4, 75, (940, 20, 25), (0, -2602, 770), CHROME, across=False),
    *lamps((300, 40, 220), (730, -2575, 790)), *pair('indicator', (300, 40, 60), (730, -2575, 710), AMBER),
    *tails((240, 40, 120), (850, 2730, 740)),
    block('bumper', (2040, 200, 250), (0, -2600, 440), TRIM, 40, 'top'), *both(block('guard', (90, 90, 420), (420, -2690, 460), BLACK)),
    block('plate', (420, 16, 110), (0, -2706, 510), PLATE), block('plate', (420, 16, 110), (0, 2716, 780), PLATE),
    *mirrors(900, -1180, 1390, BLACK, (150, 90, 300)),
    *wheels(830, AXLE_F, AXLE_B, R, 270, lugs=10),
)
