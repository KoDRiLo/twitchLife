"""The hot hatch (Vehicle kind 'hatchback-sports'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-hatchback-sports --text "<prompt>"`, temperature 0) from this prompt:

    A 1980s hot hatch, 4000 mm long, 1750 mm wide and 1350 mm tall, nose towards -Y. Green painted two-box hatchback
    body with a short sloping bonnet, a raked dark glass windscreen, side windows, a sloping rear hatch with glass and
    a black roof spoiler, a black grille with a red line, four round headlights, red tail lights, black bumpers, black
    wheel arch trims, door mirrors, and four road wheels with black tyres and grey rims, their axles across the car,
    standing on the ground in open wheel arches.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): a real hatch at its back, its
wheels in arches cut for them, its windows set in its sides, the ground it stood on left out.
"""
from parts import *

GREEN, GREEN_LIGHT, RED = '#1f6b55', '#267a62', '#c42a22'
AXLE_F, AXLE_B, R = -1230, 1220, 325
cabin = Cabin(890, 1370, side=(830, 670), front=(-640, -60), back=(1900, 1330))
body = profile('body', [(-1960, 300), (1950, 300), (1990, 700), (1900, 900), (-620, 900), (-1900, 770), (-1970, 700)], 1700, GREEN)
cut_arches(body, (AXLE_F, AXLE_B), R, 550)

s3d.assembly(
    'hot_hatch', body,
    cabin.shell(GREEN), cabin.screen('front'), cabin.screen('back', 90, 90, 90),
    *cabin.window(-440, 480, lean0=430), *cabin.window(550, 1330, lean1=-250),
    block('spoiler', (1340, 330, 50), (0, 1400, 1350), BLACK, 18, 'top', rx=-6),
    block('underbody', (1080, 3600, 160), (0, 0, 200), BLACK),
    *both(block('sill', (70, 1780, 130), (850, 0, 230), BLACK)), *arch_trim(845, (AXLE_F, AXLE_B), R + 70, BLACK, 60, 55),
    *both(block('stripe', (14, 1700, 40), (852, 0, 420), RED)),
    *both(block('door_line', (12, 14, 500), (850, 515, 380), BLACK)), *both(block('door_line', (12, 14, 500), (850, -560, 380), BLACK)),
    *pair('handle', (24, 150, 35), (856, 370, 770), BLACK, 'plastic'),
    # The black grille, a red line round it, four round lamps.
    block('grille_line', (1560, 30, 220), (0, -1962, 510), RED), block('grille', (1530, 30, 190), (0, -1972, 525), BLACK),
    *round_lamps(170, (650, -1980, 620)), *round_lamps(130, (450, -1980, 620)),
    block('badge', (150, 16, 50), (0, -1992, 595), CHROME, kind='steel'), *bars('grille_bar', 3, 50, (600, 12, 12), (0, -1990, 560), TRIM, across=False),
    *both(block('vent', (300, 160, 16), (330, -1300, 832), BLACK, rx=5.8)),
    *tails((300, 40, 190), (660, 1965, 560)), *pair('indicator', (100, 40, 190), (460, 1968, 560), AMBER),
    block('bumper', (1760, 190, 200), (0, -1990, 300), BLACK, 40, 'top'), block('bumper', (1760, 190, 200), (0, 2010, 300), BLACK, 40, 'top'),
    block('bumper_strip', (1770, 196, 24), (0, -1990, 390), RED), block('bumper_strip', (1770, 196, 24), (0, 2010, 390), RED),
    *both(block('fog_lamp', (170, 30, 80), (560, -2085, 300), LAMP, kind='glossy_plastic')),
    disc('exhaust', 75, 150, (-480, 2130, 270), CHROME, 8, 'steel', rx=90),
    block('plate', (380, 16, 100), (0, -2102, 330), PLATE), block('plate', (420, 16, 120), (0, 1986, 580), PLATE),
    *mirrors(800, -480, 930, GREEN_LIGHT),
    *wheels(775, AXLE_F, AXLE_B, R, 220, rim='#c3c7c6', rim_part=0.7),
)
