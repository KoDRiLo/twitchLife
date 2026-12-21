"""The sports sedan (Vehicle kind 'sedan-sports'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-sedan-sports --text "<prompt>"`, temperature 0) from this prompt:

    A Japanese sports sedan, 4400 mm long, 1800 mm wide and 1350 mm tall, nose towards -Y. Orange-red painted low body
    with a bonnet scoop, a raked dark glass windscreen, side windows and rear window, a tall rear wing on two posts
    over the boot, side skirts, a deep front bumper with a wide black intake, slim headlights, red tail lights, twin
    exhausts, door mirrors, and four road wheels with black tyres and grey rims, their axles across the car, standing
    on the ground in open wheel arches.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its pillars and windows set
in one cabin, its tail lights and a deep black intake added, its wheels in arches cut for them.
"""
from parts import *

ORANGE, ORANGE_LIGHT = '#c4452a', '#d15235'
AXLE_F, AXLE_B, R = -1330, 1270, 330
cabin = Cabin(880, 1320, side=(840, 650), front=(-700, -40), back=(1420, 800))
body = profile('body', [(-2050, 260), (2080, 260), (2120, 780), (2030, 890), (1400, 895), (-690, 890), (-1980, 700), (-2100, 600)], 1740, ORANGE)
cut_arches(body, (AXLE_F, AXLE_B), R, 555)

s3d.assembly(
    'sports_sedan', body,
    cabin.shell(ORANGE), cabin.screen('front'), cabin.screen('back'),
    *cabin.window(-460, 330, lean0=480), *cabin.window(400, 1170, lean1=-450),
    paint(s3d.hull('bonnet_scoop', [(m * x, y, z) for m in (1, -1) for x, y, z in ((270, -1450, 760), (290, -880, 850), (250, -1430, 870), (270, -880, 890))]), ORANGE_LIGHT),
    block('scoop_mouth', (430, 14, 55), (0, -1446, 800), BLACK),
    # The wing: two posts, a blade, its ends.
    *both(block('wing_post', (50, 200, 330), (620, 1870, 880), ORANGE)), block('wing', (1660, 330, 50), (0, 1900, 1190), ORANGE_LIGHT, rx=-5),
    *both(block('wing_end', (30, 380, 150), (835, 1900, 1140), BLACK)),
    block('underbody', (1090, 3800, 140), (0, 0, 170), BLACK),
    *both(block('skirt', (110, 1850, 150), (860, -30, 180), ORANGE_LIGHT, 30, 'top')), *both(block('skirt_line', (16, 1850, 30), (914, -30, 200), BLACK)),
    *arch_trim(872, (AXLE_F, AXLE_B), R + 70, ORANGE_LIGHT, 70, 60),
    *both(block('door_line', (12, 14, 500), (870, 365, 350), BLACK)), *both(block('door_line', (12, 14, 500), (870, -610, 350), BLACK)),
    *pair('handle', (24, 150, 35), (876, 220, 770), BLACK, 'plastic'), *pair('handle', (24, 150, 35), (876, 1010, 770), BLACK, 'plastic'),
    # The deep front bumper and its intakes.
    block('bumper', (1820, 260, 330), (0, -2060, 200), ORANGE_LIGHT, 60, 'top'), block('intake', (900, 24, 170), (0, -2184, 250), BLACK),
    *bars('intake_slat', 2, 60, (880, 20, 14), (0, -2198, 295), STEEL, across=False), *both(block('side_intake', (260, 24, 140), (690, -2184, 260), BLACK)),
    *pair('fog_lamp', (130, 30, 60), (690, -2192, 300), LAMP), block('lip', (1840, 300, 40), (0, -2090, 170), BLACK),
    *both(block('headlight', (430, 50, 80), (610, -2080, 555), LAMP, kind='glossy_plastic', rx=-12)), block('grille', (640, 40, 70), (0, -2085, 560), BLACK),
    *tails((420, 40, 130), (620, 2095, 640)), block('tail_panel', (760, 24, 130), (0, 2100, 640), BLACK),
    block('bumper', (1820, 240, 300), (0, 2070, 220), ORANGE_LIGHT, 50, 'top'), block('diffuser', (1100, 40, 110), (0, 2185, 190), BLACK),
    *both(disc('exhaust', 100, 120, (560, 2270, 250), CHROME, 8, 'steel', rx=90)),
    block('plate', (400, 16, 110), (0, -2204, 440), PLATE), block('plate', (400, 16, 110), (0, 2116, 650), PLATE),
    *mirrors(800, -500, 910, ORANGE_LIGHT),
    *wheels(785, AXLE_F, AXLE_B, R, 240, rim='#c3c7c6', rim_part=0.74),
)
