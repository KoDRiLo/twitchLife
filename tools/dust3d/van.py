"""The panel van (Vehicle kind 'van'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-van --text "<prompt>"`, temperature 0) from this prompt:

    A panel van, 4600 mm long, 1900 mm wide and 2050 mm tall, nose towards -Y. Blue painted tall box body with a short
    sloping bonnet, a big raked dark glass windscreen, front door windows, windowless cargo sides with a sliding door
    rail, two rear doors with windows, a black grille, rectangular headlights, tall red tail lights, black bumpers, a
    roof rack, door mirrors, and four road wheels with black tyres and grey rims, their axles across the car, standing
    on the ground in open wheel arches.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its doors shut, its windows
set in its sides, a short bonnet before its windscreen, its wheels given rims, the ground it stood on left out.
"""
from parts import *

BLUE, BLUE_LIGHT = '#2a5f96', '#3470ac'
AXLE_F, AXLE_B, R = -1480, 1330, 350
cabin = Cabin(1130, 1990, side=(925, 810), front=(-1850, -1010), back=(2180, 2090))
body = profile('body', [(-2250, 330), (2200, 330), (2200, 1140), (-1840, 1140), (-2200, 930), (-2270, 800)], 1880, BLUE)
cut_arches(body, (AXLE_F, AXLE_B), R, 590)

s3d.assembly(
    'van', body,
    cabin.shell(BLUE), cabin.screen('front', 80, 40, 90), *cabin.window(-1640, -560, 40, 130, lean0=640),
    *both(cabin.glass('back', [(60, 1300), (740, 1300), (690, 1800), (60, 1800)])),
    # Its cargo sides: a pressed panel, the sliding door's rail and edges.
    *both(cabin.panel('side_panel', 'side', [(640, 1240), (2020, 1240), (1990, 1800), (640, 1800)], BLUE_LIGHT)),
    *both(cabin.panel('door_edge', 'side', [(470, 1140), (486, 1140), (486, 1900), (470, 1900)], BLACK, 8)),
    *both(cabin.panel('door_edge', 'side', [(-470, 1140), (-454, 1140), (-454, 1900), (-470, 1900)], BLACK, 8)),
    *both(block('door_line', (12, 14, 700), (936, 478, 400), BLACK)), *both(block('door_line', (12, 14, 700), (936, -462, 400), BLACK)),
    *both(block('slide_rail', (24, 1500, 40), (938, 1330, 1070), TRIM)), *both(block('rub_strip', (30, 1640, 90), (938, -70, 620), TRIM)),
    *pair('handle', (24, 170, 40), (946, -630, 1010), BLACK, 'plastic'), *pair('handle', (24, 170, 40), (946, -300, 1010), BLACK, 'plastic'),
    block('underbody', (1140, 4100, 180), (0, 0, 220), BLACK), *both(block('sill', (60, 1950, 100), (925, -70, 290), TRIM)),
    cabin.panel('door_gap', 'back', [(-8, 1130), (8, 1130), (8, 1900), (-8, 1900)], BLACK, 8), block('door_gap', (16, 12, 760), (0, 2202, 380), BLACK),
    block('handle', (170, 24, 40), (150, 2210, 1060), BLACK),
    # The roof rack.
    *both(rod('rack_rail', 45, (680, -700, 2090), (680, 1950, 2090), STEEL, 6)), *[rod('rack_bar', 45, (-700, y, 2090), (700, y, 2090), STEEL, 6) for y in (-600, 0, 600, 1200, 1850)],
    *[p for y in (-600, 600, 1850) for p in both(block('rack_foot', (40, 60, 110), (680, y, 1975), STEEL))],
    block('grille', (900, 40, 200), (0, -2255, 610), BLACK), *bars('grille_bar', 6, 130, (22, 16, 180), (0, -2280, 620), RIM),
    *lamps((330, 40, 200), (640, -2255, 610)), *pair('indicator', (100, 50, 200), (860, -2245, 610), AMBER),
    *tails((110, 40, 420), (850, 2200, 660)),
    block('bumper', (1940, 200, 230), (0, -2260, 340), TRIM, 40, 'top'), block('bumper', (1920, 160, 200), (0, 2240, 330), TRIM, 40, 'top'),
    block('plate', (400, 16, 110), (0, -2366, 390), PLATE), block('plate', (400, 16, 110), (0, 2326, 370), PLATE),
    *mirrors(900, -1520, 1190, BLACK, (150, 90, 230)),
    *wheels(810, AXLE_F, AXLE_B, R, 240),
)
