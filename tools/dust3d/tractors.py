"""The tractors' common body: engine bonnet, cab, fenders, wheels (see parts.py)."""
from parts import *

AXLE_F, AXLE_B = -1080, 820
FRONT_R, BACK_R = 440, 820


def tractor(bonnet, top, cab, roof, fender, rim=RIM, inset=None):
    """`bonnet` its sides, `top` its lid, `cab` its pillars, `roof`, `fender` and `rim`: their colours."""
    cabin = Cabin(1330, 2400, side=(600, 560), front=(-130, 20), back=(1130, 1010))
    parts = [
        block('chassis', (520, 2700, 340), (0, -150, 560), TRIM),
        block('front_axle', (1100, 160, 160), (0, AXLE_F, 360), STEEL, kind='steel'),
        block('rear_axle', (1000, 260, 260), (0, AXLE_B, 690), STEEL, kind='steel'),
        block('bonnet', (700, 1460, 560), (0, -860, 830), bonnet),
        block('bonnet_lid', (720, 1500, 130), (0, -850, 1380), top, 50, 'top'),
        block('grille', (620, 40, 560), (0, -1600, 800), BLACK),
        *bars('grille_bar', 7, 78, (30, 20, 440), (0, -1625, 830), RIM),
        *round_lamps(190, (240, -1610, 1420)),
        *[p for z in (980, 1080, 1180) for p in pair('vent', (20, 620, 45), (352, -900, z), BLACK)],
        disc('exhaust', 110, 760, (-210, -620, 1490), TRIM, 10),
        disc('exhaust_cap', 150, 60, (-210, -620, 2200), STEEL, 10),
        # The cab: a tub under its belt, glass all round between its pillars, a roof that overhangs.
        profile('tub', [(-130, 860), (1130, 860), (1130, 1330), (-130, 1330)], 1200, bonnet),
        cabin.shell(cab),
        cabin.screen('front', 70, 60, 60), cabin.screen('back', 70, 160, 60),
        *cabin.window(-20, 1020, 60, 60, 120, -80),
        block('roof', (1300, 1240, 130), (0, 510, 2390), roof, 50, 'top'),
        block('hitch', (180, 360, 120), (0, 1260, 560), STEEL),
        *both(block('step', (260, 380, 50), (650, -20, 520), STEEL)),
        *both(block('step', (200, 380, 50), (620, -20, 800), STEEL)),
        *tails((110, 40, 130), (520, 1140, 1130)),
        *mirrors(560, -120, 1720, BLACK, (120, 60, 220)),
        *wheels(690, AXLE_F, AXLE_B, FRONT_R, 270, back_x=730, back_r=BACK_R, back_w=420, rim=rim, lugs=12),
    ]
    outer = [(-60, 1180), (120, 1560), (520, 1760), (1100, 1760), (1480, 1580), (1680, 1250)]
    inner = [(1610, 1220), (1420, 1520), (1080, 1690), (540, 1690), (180, 1500), (10, 1150)]
    parts += both(profile('fender', outer + inner, 480, fender, x=740))
    outer = [(AXLE_F - 420, 800), (AXLE_F - 250, 960), (AXLE_F + 250, 960), (AXLE_F + 500, 780)]
    inner = [(AXLE_F + 460, 740), (AXLE_F + 230, 910), (AXLE_F - 230, 910), (AXLE_F - 380, 770)]
    parts += both(profile('front_fender', outer + inner, 290, fender, x=690))
    return parts
