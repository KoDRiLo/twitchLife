"""The family sedan (Vehicle kind 'sedan'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-sedan --text "<prompt>"`, temperature 0) from this prompt:

    A 1990s four-door family sedan, 4200 mm long, 1800 mm wide and 1400 mm tall, nose towards -Y. Red painted three-
    box body with a flat bonnet, a passenger cabin with sloping windscreen, side windows and rear window in dark
    glass, a boot, a black grille, two rectangular headlights, red tail lights, black bumpers front and rear, number
    plates, door handles, door mirrors, and four road wheels with black tyres and grey rims, their axles across the
    car, standing on the ground in open wheel arches.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its panels made flat, its
windows set in the cabin's sides, its wheels in arches cut for them, the slab of road it stood on left out.
"""
from parts import *

RED, RED_LIGHT = '#b8322a', '#c63c32'
AXLE_F, AXLE_B, R = -1290, 1250, 320
cabin = Cabin(930, 1400, side=(840, 670), front=(-640, -80), back=(1260, 830))
body = profile('body', [(-2030, 300), (2030, 300), (2050, 860), (1960, 920), (1200, 940), (-620, 940), (-1960, 800), (-2030, 740)],
               1720, RED)
cut_arches(body, (AXLE_F, AXLE_B), R, 560)

s3d.assembly(
    'sedan', body,
    cabin.shell(RED), cabin.screen('front'), cabin.screen('back'),
    *cabin.window(-460, 270, lean0=430), *cabin.window(340, 1060, lean1=-330),
    block('underbody', (1100, 3700, 160), (0, 0, 200), BLACK),
    *both(block('sill', (60, 1800, 110), (850, -20, 240), TRIM)),
    *both(block('door_line', (12, 14, 560), (858, 305, 360), BLACK)),
    *both(block('rub_strip', (24, 1760, 50), (862, -20, 600), TRIM)),
    *pair('handle', (24, 150, 35), (866, 170, 800), CHROME, 'steel'),
    *pair('handle', (24, 150, 35), (866, 900, 800), CHROME, 'steel'),
    block('grille', (640, 40, 170), (0, -2035, 560), BLACK),
    *bars('grille_bar', 7, 85, (16, 16, 150), (0, -2060, 570), CHROME),
    *lamps((330, 40, 170), (530, -2035, 560)),
    *pair('indicator', (120, 60, 170), (765, -2015, 560), AMBER),
    *tails((380, 40, 190), (610, 2040, 620)),
    block('bumper', (1800, 200, 200), (0, -2060, 310), TRIM, 40, 'top'),
    block('bumper', (1800, 200, 200), (0, 2070, 310), TRIM, 40, 'top'),
    block('plate', (380, 16, 110), (0, -2166, 350), PLATE), block('plate', (420, 16, 120), (0, 2056, 660), PLATE),
    *mirrors(800, -500, 960, RED),
    *wheels(770, AXLE_F, AXLE_B, R, 210),
)
