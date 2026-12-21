"""The pickup (Vehicle kind 'truck'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-truck --text "<prompt>"`, temperature 0) from this prompt:

    A pickup truck, 4900 mm long, 1900 mm wide and 1750 mm tall, nose towards -Y. Green painted body with a high
    bonnet, a single cab with dark glass windscreen, side windows and rear window, an open cargo bed behind the cab
    with low side walls and a tailgate, a roll bar with lamps, a chrome grille, square headlights, red tail lights,
    steel bumpers, door mirrors, and four road wheels with black tyres and grey rims, their axles across the car,
    standing on the ground in open wheel arches.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its cab and bonnet made flat,
its bed opened, its wheels made bigger and set in arches cut for them, its roll bar stood on the bed.
"""
from parts import *

GREEN, GREEN_LIGHT = '#2f7a4c', '#388a58'
AXLE_F, AXLE_B, R = -1500, 1380, 410
cabin = Cabin(1130, 1740, side=(860, 700), front=(-700, -230), back=(640, 540))
body = profile('body', [(-2280, 460), (2330, 460), (2330, 860), (650, 860), (650, 1140), (-690, 1140), (-2240, 1070), (-2280, 1020)],
               1800, GREEN)
cut_arches(body, (AXLE_F, AXLE_B), R, 560)

s3d.assembly(
    'pickup', body,
    cabin.shell(GREEN), cabin.screen('front'), cabin.screen('back', 160, 90),
    *cabin.window(-520, 500, lean0=370, lean1=-50),
    block('underbody', (1080, 4300, 200), (0, 0, 330), BLACK),
    # The open bed: its floor, wheel boxes, walls and tailgate.
    block('bed_floor', (1640, 1560, 30), (0, 1500, 850), TRIM),
    *both(block('wheel_box', (240, 960, 120), (690, AXLE_B, 870), GREEN)),
    *both(block('bed_side', (80, 1690, 340), (860, 1490, 850), GREEN_LIGHT)),
    *both(block('bed_rail', (110, 1690, 40), (860, 1490, 1180), TRIM)),
    block('tailgate', (1640, 70, 340), (0, 2295, 850), GREEN_LIGHT), block('bed_front', (1640, 60, 340), (0, 690, 850), GREEN),
    # The roll bar and its lamps.
    *both(rod('roll_bar', 80, (740, 860, 1200), (700, 860, 1780), CHROME)),
    *both(rod('roll_brace', 60, (740, 1420, 1200), (705, 890, 1700), CHROME)),
    rod('roll_top', 80, (-735, 860, 1780), (735, 860, 1780), CHROME),
    *[disc('spotlight', 170, 80, (x, 850, 1900), LAMP, 12, rx=90) for x in (-420, -140, 140, 420)],
    *both(block('door_line', (12, 14, 620), (896, 560, 520), BLACK)), *both(block('door_line', (12, 14, 620), (896, -620, 520), BLACK)),
    *pair('handle', (24, 160, 40), (904, 420, 990), CHROME, 'steel'),
    *both(block('step', (140, 1400, 60), (930, -60, 400), STEEL)),
    block('grille', (1060, 40, 330), (0, -2285, 660), CHROME, kind='steel'),
    *bars('grille_bar', 4, 75, (980, 20, 40), (0, -2305, 690), BLACK, across=False),
    *lamps((270, 40, 240), (700, -2285, 720)),
    *pair('indicator', (270, 40, 60), (700, -2285, 655), AMBER),
    *tails((90, 40, 300), (840, 2325, 860)),
    block('bumper', (1900, 200, 210), (0, -2330, 420), CHROME, 40, 'top', 'steel'),
    block('bumper', (1900, 180, 180), (0, 2390, 440), CHROME, 40, 'top', 'steel'),
    *both(block('guard', (90, 90, 330), (430, -2400, 470), CHROME, kind='steel')),
    block('plate', (400, 16, 110), (0, -2440, 480), PLATE), block('plate', (400, 16, 110), (0, 2488, 480), PLATE),
    *arch_trim(895, (AXLE_F, AXLE_B), R + 60, BLACK),
    *mirrors(830, -560, 1170, BLACK, (150, 90, 190)),
    *wheels(800, AXLE_F, AXLE_B, R, 260, lugs=12),
)
