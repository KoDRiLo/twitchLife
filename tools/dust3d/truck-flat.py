"""The little flatbed pickup (Vehicle kind 'truck-flat'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-truck-flat --text "<prompt>"`, temperature 0) from this prompt:

    A small Japanese cab-over kei pickup truck, 4400 mm long, 1800 mm wide and 1800 mm tall, nose towards -Y. White
    painted short cab at the very front with a flat face and a big dark glass windscreen, side windows and rear
    window, a long open flat cargo bed with low drop sides behind the cab, a headache rack, round headlights, red tail
    lights, a black bumper, door mirrors, and four road wheels with black tyres and grey rims, their axles across the
    car, standing on the ground in open wheel arches.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its cab brought up to its
bed, its bumper to its cab, the lamps that hung over the tailgate stood on a rack behind the cab.
"""
from parts import *

WHITE, WHITE_LIGHT = '#cfcdc4', '#dad8cf'
AXLE_F, AXLE_B, R = -1380, 1300, 340
cabin = Cabin(1130, 1790, side=(860, 760), front=(-2060, -1700), back=(-640, -660))
body = profile('cab', [(-2090, 420), (-620, 420), (-620, 1140), (-2060, 1140), (-2130, 920)], 1760, WHITE)
cut_arches(body, (AXLE_F,), R, 540)

s3d.assembly(
    'flatbed_pickup', body,
    cabin.shell(WHITE), cabin.screen('front', 70, 40, 80), cabin.screen('back', 160, 120, 90), *cabin.window(-1870, -780, 40, 90, lean0=230),
    block('frame', (860, 4000, 180), (0, 60, 420), BLACK), block('cross', (1500, 120, 100), (0, 620, 540), BLACK), block('cross', (1500, 120, 100), (0, 1950, 540), BLACK),
    # The bed: a flat floor over the wheels, low sides that drop.
    block('bed_floor', (1840, 2700, 100), (0, 800, 730), TRIM), block('bed_boards', (1720, 2580, 20), (0, 800, 825), '#8a7658', kind='plastic'),
    *both(block('drop_side', (50, 2700, 290), (895, 800, 820), WHITE_LIGHT)), block('tailgate', (1740, 50, 290), (0, 2125, 820), WHITE_LIGHT), block('bed_front', (1740, 50, 290), (0, -525, 820), WHITE_LIGHT),
    *[p for y in (-300, 440, 1180, 1920) for p in both(block('stake', (24, 60, 300), (928, y, 800), STEEL))], *[block('stake', (60, 24, 300), (x, 2158, 800), STEEL) for x in (-560, 0, 560)],
    *both(rod('rack_post', 55, (780, -500, 1080), (780, -500, 1900), BLACK, 6)), rod('rack_top', 55, (-780, -500, 1900), (780, -500, 1900), BLACK, 6), rod('rack_middle', 45, (-780, -500, 1500), (780, -500, 1500), BLACK, 6),
    *both(disc('spotlight', 170, 80, (420, -490, 1990), LAMP, 12, rx=90)),
    *both(block('mud_guard', (300, 40, 320), (720, 1760, 420), BLACK)), *arch_trim(870, (AXLE_F,), R + 70, BLACK),
    *both(block('door_line', (12, 14, 400), (880, -790, 720), BLACK)), *pair('handle', (24, 150, 35), (886, -930, 1010), BLACK, 'plastic'),
    block('nose_panel', (1250, 30, 190), (0, -2105, 750), BLACK, rx=8), *round_lamps(210, (720, -2095, 830)), *pair('indicator', (180, 30, 60), (740, -2115, 640), AMBER),
    block('badge', (260, 16, 50), (0, -2135, 830), CHROME, kind='steel'),
    *tails((240, 40, 110), (740, 2150, 650)),
    block('bumper', (1840, 180, 210), (0, -2110, 400), BLACK, 40, 'top'), block('bumper', (1700, 90, 130), (0, 2130, 460), BLACK),
    block('plate', (400, 16, 110), (0, -2206, 450), PLATE), block('plate', (400, 16, 110), (0, 2180, 470), PLATE),
    *mirrors(840, -1960, 1230, BLACK, (120, 90, 240)),
    *wheels(770, AXLE_F, AXLE_B, R, 220),
)
