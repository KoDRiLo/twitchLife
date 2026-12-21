"""The Le Mans prototype (Vehicle kind 'race-future'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-race-future --text "<prompt>"`, temperature 0) from this prompt:

    A futuristic Le Mans prototype racing car, 4500 mm long, 1850 mm wide and 1050 mm tall, nose towards -Y. Blue
    painted low wide body with rounded fenders over the wheels, a teardrop canopy of dark glass in the middle, a shark
    fin behind it, a wide rear wing on two posts, a black front splitter, black side intakes, glowing white light
    strip headlights, a red tail light strip, a rear diffuser, and four road wheels with black tyres and orange rims,
    their axles across the car, standing on the ground.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its body made of flat panels,
fenders over the wheels with wells for them to steer in, the ground it stood on left out, its lamps set in the body.
"""
from parts import *

BLUE, BLUE_LIGHT, NAVY, ORANGE = '#2560a0', '#3178bc', '#1a3350', '#e8862a'
AXLE_F, AXLE_B, R = -1240, 1200, 350
canopy = Cabin(690, 1040, side=(470, 270), front=(-820, -60), back=(1150, 560))

shell = paint(s3d.hull('blue_shell', [(m * x, y, z) for m in (1, -1) for x, y, z in (
    (560, -2120, 240), (560, -2120, 330), (860, -1650, 200), (840, -1500, 470), (900, 1900, 220), (820, 1950, 600),
    (640, -700, 700), (700, 1000, 720))]), BLUE)
cut_arches(shell, (AXLE_F, AXLE_B), R, 540, 60)


def fender(axle, r, tail):
    """A hump over a wheel, falling away behind it."""
    hump = profile('fender', [(axle - 560, 330), (axle - 430, 620), (axle - 190, 810), (axle + 170, 820), (axle + 430, 690),
                              (axle + tail, 470), (axle + tail, 330)], 400, BLUE_LIGHT, x=740)
    return both(cut_arches(hump, (axle,), r, 0, 60))


s3d.assembly(
    'le_mans_prototype', shell,
    *fender(AXLE_F, R, 760), *fender(AXLE_B, R, 730),
    canopy.shell(GLASS, 'canopy_glass'), canopy.panel('canopy_spine', 'back', [(-150, 700), (150, 700), (90, 1030), (-90, 1030)], BLUE_LIGHT),
    block('roof', (520, 640, 30), (0, 250, 1030), BLUE_LIGHT, 14, 'top'),
    profile('shark_fin', [(520, 1030), (1250, 1180), (1780, 1180), (1780, 600), (900, 640)], 40, BLUE_LIGHT),
    block('airbox', (260, 200, 110), (0, 420, 1050), NAVY, 25, 'top'),
    *both(block('wing_post', (50, 260, 520), (430, 1880, 600), NAVY)),
    block('wing', (1840, 380, 45), (0, 1990, 1110), BLUE, rx=6), *both(block('wing_end', (30, 460, 220), (920, 1990, 1000), ORANGE)),
    block('splitter', (1860, 560, 50), (0, -2020, 170), BLACK), *both(block('dive_plane', (30, 330, 140), (905, -2040, 200), ORANGE)),
    block('sill', (1840, 1500, 120), (0, 0, 170), BLACK),
    *both(block('side_intake', (60, 560, 270), (880, -40, 330), BLACK)), *both(block('intake_lip', (70, 40, 290), (885, -330, 320), ORANGE)),
    *lamps((330, 50, 60), (740, -1755, 500)), *both(block('lamp_well', (370, 60, 130), (740, -1745, 460), NAVY)),
    block('tail_light', (1500, 40, 60), (0, 1950, 520), TAIL),
    block('diffuser', (1500, 420, 70), (0, 1900, 200), BLACK), *bars('diffuser_fin', 5, 280, (30, 420, 170), (0, 1940, 210), STEEL),
    *mirrors(560, -560, 800, BLUE_LIGHT, (130, 70, 80)),
    *wheels(770, AXLE_F, AXLE_B, R, 290, rim=ORANGE, rim_part=0.7),
)
