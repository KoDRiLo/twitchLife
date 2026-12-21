"""The taxi (Vehicle kind 'taxi'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-taxi --text "<prompt>"`, temperature 0) from this prompt:

    A classic New York yellow taxi cab, 4500 mm long, 1850 mm wide and 1500 mm tall, nose towards -Y. Yellow painted
    three-box sedan body with a flat bonnet and a boot, a cabin with dark glass windscreen, side windows and rear
    window, a white lit taxi sign on the roof, a black and white checker stripe along the doors, a chrome grille,
    round headlights, red tail lights, chrome bumpers, door mirrors, and four road wheels with black tyres and grey
    rims, their axles across the car, standing on the ground in open wheel arches.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its tyres black again, its
sign stood up on the roof, a checker band along its doors, all four side windows, the road it stood on left out.
"""
from parts import *

YELLOW, YELLOW_LIGHT, WHITE = '#d9a31c', '#e3b02a', '#ece8da'
AXLE_F, AXLE_B, R = -1420, 1330, 345
cabin = Cabin(960, 1470, side=(860, 710), front=(-700, -200), back=(1280, 900))
body = profile('body', [(-2180, 330), (2200, 330), (2230, 880), (2130, 960), (1230, 975), (-690, 975), (-2110, 900), (-2190, 830)], 1780, YELLOW)
cut_arches(body, (AXLE_F, AXLE_B), R, 570)


def word(turn, y):
    with s3d.facets(6):
        ob = s3d.extrude('taxi_word', s3d.text('TAXI', 150), 8)
    return paint(s3d.at(ob, y=y, z=1600, rx=90, rz=turn, anchor=None), '#1b1d1e', 'plastic')


# The checker band: two rows of squares, black ones on a white strip.
checks = [p for row in (0, 1) for i in range(12) for p in both(block('check', (12, 75, 60), (902, -760 + 150 * i + 75 * row, 640 + 60 * row), '#1b1d1e'))]

s3d.assembly(
    'taxi', body,
    cabin.shell(YELLOW), cabin.screen('front'), cabin.screen('back'),
    *cabin.window(-520, 270, lean0=390), *cabin.window(340, 1100, lean1=-260),
    # The sign on its roof, lit white.
    block('sign_foot', (620, 170, 40), (0, 330, 1465), BLACK), block('taxi_sign', (600, 150, 210), (0, 330, 1500), WHITE, 20, 'top', 'glossy_plastic'),
    word(0, 253), word(180, 407),
    *both(block('check_band', (14, 1810, 130), (896, 105, 635), WHITE)), *checks,
    block('underbody', (1140, 4000, 170), (0, 0, 230), BLACK), *both(block('sill', (40, 1950, 60), (890, -40, 320), CHROME, kind='steel')),
    *both(block('door_line', (12, 14, 560), (888, 305, 380), BLACK)), *both(block('door_line', (12, 14, 560), (888, -640, 380), BLACK)),
    *pair('handle', (24, 160, 35), (896, 160, 850), CHROME, 'steel'), *pair('handle', (24, 160, 35), (896, 940, 850), CHROME, 'steel'),
    block('grille_frame', (900, 40, 270), (0, -2195, 540), CHROME, kind='steel'), block('grille', (820, 30, 200), (0, -2208, 575), BLACK),
    *bars('grille_bar', 9, 88, (18, 16, 200), (0, -2222, 575), CHROME),
    *round_lamps(210, (660, -2170, 690)), *pair('indicator', (230, 30, 50), (660, -2195, 490), AMBER),
    *tails((330, 40, 180), (690, 2210, 660)), block('boot_trim', (1000, 24, 40), (0, 2222, 800), CHROME, kind='steel'),
    block('bumper', (1900, 180, 170), (0, -2230, 330), CHROME, 40, 'top', 'steel'), block('bumper', (1900, 180, 170), (0, 2250, 330), CHROME, 40, 'top', 'steel'),
    *both(block('over_rider', (70, 90, 200), (420, -2320, 330), BLACK)), *both(block('over_rider', (70, 90, 200), (420, 2345, 330), BLACK)),
    block('plate', (400, 16, 110), (0, -2328, 360), PLATE), block('plate', (420, 16, 120), (0, 2218, 610), PLATE),
    *mirrors(820, -560, 990, CHROME),
    *wheels(800, AXLE_F, AXLE_B, R, 220),
)
