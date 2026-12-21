"""The luxury SUV (Vehicle kind 'suv-luxury'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-suv-luxury --text "<prompt>"`, temperature 0) from this prompt:

    A large luxury SUV, 4700 mm long, 1950 mm wide and 1800 mm tall, nose towards -Y. Golden yellow painted tall two-
    box body with a high bonnet, a big upright chrome grille, dark glass windscreen, long side windows and rear
    window, black window pillars, silver roof rails, a sunroof, slim headlights, red tail lights, black lower
    cladding, side steps, door mirrors, and four road wheels with black tyres and grey rims, their axles across the
    car, standing on the ground in open wheel arches.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its grille and lamps set into
its nose, its rear window into its tailgate, its body made flat and as tall as asked, the ground it stood on left out.
"""
from parts import *

GOLD, GOLD_LIGHT = '#c98f24', '#d79c2e'
AXLE_F, AXLE_B, R = -1440, 1400, 400
cabin = Cabin(1130, 1720, side=(915, 750), front=(-880, -280), back=(2130, 1830))
body = profile('body', [(-2250, 420), (2230, 420), (2250, 1080), (2130, 1140), (-870, 1140), (-2180, 1050), (-2270, 960)], 1900, GOLD)
cut_arches(body, (AXLE_F, AXLE_B), R, 590)

s3d.assembly(
    'luxury_suv', body,
    cabin.shell(BLACK), cabin.screen('front'), cabin.screen('back', 90, 60, 60),
    *cabin.window(-640, 240, lean0=460), *cabin.window(310, 1120), *cabin.window(1190, 1900, lean1=-200),
    *both(cabin.panel('pillar', 'side', [(-860, 1130), (-760, 1130), (-190, 1720), (-290, 1720)], GOLD, 16)),
    *both(cabin.panel('pillar', 'front', [(850, 1130), (915, 1130), (750, 1720), (690, 1720)], GOLD, 16)),
    *both(cabin.panel('pillar', 'side', [(1960, 1130), (2120, 1130), (1820, 1720), (1700, 1720)], GOLD, 16)),
    block('roof', (1520, 2180, 70), (0, 780, 1700), GOLD, 40, 'top'), block('sunroof', (900, 760, 16), (0, 330, 1764), GLASS, kind='glossy_plastic'),
    *both(rod('roof_rail', 45, (690, -150, 1830), (690, 1700, 1830), CHROME, 6)),
    *[p for y in (-150, 780, 1700) for p in both(block('rail_foot', (45, 100, 80), (690, y, 1755), CHROME, kind='steel'))],
    paint(s3d.hull('bonnet_dome', [(m * x, y, z) for m in (1, -1) for x, y, z in ((560, -2150, 1040), (640, -900, 1130), (500, -2100, 1085), (580, -940, 1185))]), GOLD_LIGHT),
    block('underbody', (1140, 4100, 200), (0, 0, 300), BLACK),
    *both(block('cladding', (50, 1980, 150), (945, -20, 420), TRIM)), *arch_trim(945, (AXLE_F, AXLE_B), R + 70, TRIM),
    *both(block('step', (150, 1850, 50), (985, -20, 340), CHROME, kind='steel')),
    *both(block('belt_line', (20, 2900, 30), (948, 620, 1085), CHROME, kind='steel')),
    *both(block('door_line', (12, 14, 540), (946, 275, 560), BLACK)), *both(block('door_line', (12, 14, 540), (946, -690, 560), BLACK)), *both(block('door_line', (12, 14, 300), (946, 1155, 790), BLACK)),
    *pair('handle', (24, 170, 35), (956, 110, 960), CHROME, 'steel'), *pair('handle', (24, 170, 35), (956, 1010, 960), CHROME, 'steel'),
    # The nose: the big upright grille in its chrome frame, slim lamps beside it.
    block('grille_frame', (980, 50, 420), (0, -2270, 610), CHROME, kind='steel'), block('grille', (880, 30, 330), (0, -2290, 655), BLACK),
    *bars('grille_bar', 9, 95, (28, 20, 330), (0, -2306, 655), CHROME),
    *lamps((380, 50, 100), (720, -2255, 850)), *pair('fog_lamp', (220, 40, 70), (760, -2262, 640), LAMP),
    *tails((330, 50, 130), (750, 2230, 860)), block('tail_bar', (1160, 40, 40), (0, 2240, 920), CHROME, kind='steel'),
    block('bumper', (1960, 190, 230), (0, -2280, 400), TRIM, 40, 'top'), block('bumper', (1960, 190, 230), (0, 2290, 400), TRIM, 40, 'top'),
    block('skid_plate', (900, 40, 100), (0, -2370, 400), CHROME, kind='steel'), block('plate', (420, 16, 110), (0, 2250, 720), PLATE), block('plate', (420, 16, 100), (0, -2378, 520), PLATE),
    *mirrors(890, -700, 1150, GOLD, (170, 100, 160)),
    *wheels(840, AXLE_F, AXLE_B, R, 260, rim='#c3c7c6', rim_part=0.7),
)
