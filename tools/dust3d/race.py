"""The Formula 1 car (Vehicle kind 'race'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-race --text "<prompt>"`, temperature 0) from this prompt:

    A 1990s Formula 1 racing car, 4300 mm long, 1800 mm wide and 1000 mm tall, nose towards -Y. Red slim monocoque
    with a pointed nose, a low front wing with end plates, an open cockpit with a black seat, steering wheel and small
    windscreen, an engine airbox behind the driver, side pods with black intakes, a tall rear wing with end plates,
    suspension arms, and four big exposed slick black tyres with yellow rims, their axles across the car, standing on
    the ground.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its rear wing lowered, its
airbox opened, the wire hoop over the cockpit taken off, a driver, mirrors and a tail light added, its wheels the
shared ones, fewer triangles.
"""
from parts import *

RED, WHITE = '#c2201c', '#e4e1d6'


def formula_car():
    s3d.facets(10, smooth=True)
    pod = s3d.at(sidepod(), x=610, y=170, z=200)
    fs = s3d.at(front_suspension(), x=520, y=-1220, z=270)
    rs = s3d.at(rear_suspension(), x=520, y=1320, z=270)
    man = driver((60, 420), (240, 740), (110, -230, 690), (90, -640, 500), '#e8c52e')
    return s3d.assembly('formula_car', s3d.at(chassis(), y=-100, z=170), s3d.at(nose(), y=-1430, z=220),
                        s3d.at(front_wing(), y=-2060, z=160), s3d.at(engine_cover(), y=1000, z=440), s3d.at(cockpit(), y=-180, z=510),
                        s3d.at(seat(), y=220, z=340), s3d.at(windscreen(), y=-560, z=690), s3d.at(rear_wing(), y=1900, z=280),
                        *both(pod), *both(fs), *both(rs), man,
                        block('tail_light', (120, 30, 70), (0, 1945, 420), TAIL),
                        *both(block('wing_mirror', (110, 50, 70), (400, -480, 790), RED)), *both(rod('mirror_stalk', 25, (290, -470, 740), (390, -470, 810), BLACK)),
                        *wheels(760, -1220, 1320, 340, 290, back_x=750, back_r=360, back_w=360, rim='#e6c61e'))


def chassis(w=1260, d=4100, h=640):
    body = s3d.body(
        "monocoque",
        plan=[(-d / 2, 250), (-1200, 420), (-500, 600), (200, 740), (1100, 900), (d / 2, 420)],
        top=[(-d / 2, 330), (-1200, 520), (-500, 590), (200, h), (1100, 740), (d / 2, 520)],
        bottom=[(-d / 2, 180), (-1200, 100), (-500, 60), (200, 30), (1100, 0), (d / 2, 120)],
        n=4,
    )
    tool = s3d.at(s3d.extrude("cockpit_void", s3d.rect(w=490, d=1000, r=150), h=h), y=100, z=330)
    body = s3d.cut(body, tool)
    s3d.material(body, "painted_metal", color=RED)
    floor = s3d.body(
        "floor",
        plan=[(-d / 2, 430), (-1100, 900), (-400, w), (950, w), (d / 2, 500)],
        top=35,
        bottom=0,
        n=4,
    )
    s3d.material(floor, "painted_metal", color=RED)
    return s3d.group("chassis", body, floor)


def nose(w=430, d=1740, h=590):
    solid = s3d.body(
        "nose",
        plan=[(-d / 2, 90), (-600, 220), (-150, 330), (d / 2, w)],
        top=[(-d / 2, 120), (-600, 290), (-150, 440), (d / 2, h)],
        bottom=[(-d / 2, 30), (-600, 50), (-150, 130), (d / 2, 150)],
        n=3,
    )
    s3d.material(solid, "painted_metal", color=RED)
    return s3d.group("nose", solid)


def front_wing(w=1720, d=560, h=300):
    blade = s3d.body(
        "blade",
        plan=[(-d / 2, w - 120), (-d / 3, w), (d / 2, w - 100)],
        top=[(-d / 2, 65), (-d / 3, 110), (d / 2, 120)],
        bottom=30,
        n=4,
    )
    s3d.material(blade, "painted_metal", color=RED)
    flap = s3d.at(s3d.box("flap", w=w - 100, d=220, h=22), y=160, z=190, rx=12)
    s3d.material(flap, "painted_metal", color=WHITE)
    end = s3d.at(s3d.box("endplate", w=35, d=d, h=h), x=(w - 35) / 2)
    s3d.material(end, "painted_metal", color=RED)
    twin = s3d.transform(s3d.copy(end), mirror="x")
    return s3d.group("front_wing", blade, flap, end, twin)


def engine_cover(w=720, d=1500, h=800):
    cover = s3d.body(
        "cover",
        plan=[(-d / 2, 500), (-450, w), (200, 650), (d / 2, 300)],
        top=[(-d / 2, 420), (-450, 600), (200, 690), (d / 2, 420)],
        bottom=80,
        n=3,
    )
    s3d.material(cover, "painted_metal", color=RED)
    intake = s3d.at(s3d.box("intake", w=170, d=60, h=130), y=-600, z=600)
    s3d.material(intake, "plastic", color=BLACK)
    ridge = s3d.body(
        "ridge",
        plan=[(-600, 180), (-300, 260), (300, 220), (600, 80)],
        top=[(-600, 620), (-300, h), (300, 760), (600, 430)],
        bottom=350,
        n=3,
    )
    s3d.material(ridge, "painted_metal", color=RED)
    return s3d.group("engine_cover", cover, intake, ridge)


def cockpit(w=510, d=1030, h=440):
    rim = s3d.at(s3d.extrude("cockpit_rim", s3d.rect(w=w, d=d, r=170), h=65), z=180)
    rim = s3d.pocket(rim, s3d.rect(w=w - 90, d=d - 90, r=130), depth=65)
    s3d.material(rim, "painted_metal", color=RED)
    seat = s3d.at(s3d.box("seat_insert", w=w - 100, d=d - 100, h=35), z=175)
    s3d.material(seat, "leather", color=BLACK)
    return s3d.group("cockpit", rim, seat)


def seat(w=470, d=850, h=560):
    cushion = s3d.at(s3d.extrude("cushion", s3d.rect(w=w, d=d * 0.65, r=100), h=120), y=-160, z=50)
    s3d.material(cushion, "leather", color=BLACK)
    back = s3d.at(s3d.box("backrest", w=w, d=130, h=430), y=160, z=120, rx=-12)
    s3d.material(back, "leather", color=BLACK)
    return s3d.group("seat", cushion, back)


def windscreen(w=490, d=330, h=300):
    screen = s3d.loft(
        "screen",
        s3d.station(z=100, w=w, d=22, y=-d / 2, n=4),
        s3d.station(z=h, w=w * 0.8, d=22, y=d / 3, n=4),
    )
    s3d.material(screen, "glossy_plastic", color=GLASS)
    return s3d.group("windscreen", screen)


def sidepod(w=480, d=1900, h=510):
    pod = s3d.loft(
        "pod",
        s3d.station(z=-d / 2, w=180, d=260, x=-100, y=190, n=3),
        s3d.station(z=-450, w=w, d=420, x=20, y=240, n=3),
        s3d.station(z=300, w=420, d=390, x=20, y=230, n=3),
        s3d.station(z=d / 2, w=180, d=230, x=-80, y=180, n=3),
    )
    pod = s3d.at(pod, rx=90)
    s3d.material(pod, "painted_metal", color=RED)
    inlet = s3d.at(s3d.box("inlet", w=330, d=35, h=220), x=20, y=-d / 2 - 8, z=120)
    s3d.material(inlet, "plastic", color=BLACK)
    return s3d.group("sidepod", pod, inlet)


def front_suspension(w=650, d=650, h=300):
    arm = s3d.wire(
        "wishbone", path=[(-w / 2, -d / 3, 60), (w / 2, 0, 100), (-w / 2, d / 3, 60)], d=42
    )
    s3d.material(arm, "steel", color=STEEL)
    rod = s3d.wire("pushrod", path=[(-w / 2, 100, 260), (w / 2, 0, 100)], d=32)
    s3d.material(rod, "steel", color=STEEL)
    return s3d.group("front_suspension", arm, rod)


def rear_suspension(w=650, d=650, h=300):
    arm = s3d.wire(
        "wishbone", path=[(-w / 2, -d / 3, 60), (w / 2, 0, 100), (-w / 2, d / 3, 60)], d=42
    )
    s3d.material(arm, "steel", color=STEEL)
    rod = s3d.wire("pushrod", path=[(-w / 2, -100, 260), (w / 2, 0, 100)], d=32)
    s3d.material(rod, "steel", color=STEEL)
    return s3d.group("rear_suspension", arm, rod)


def rear_wing(w=1420, d=520, h=900):
    blade = s3d.at(s3d.box("mainplane", w=w, d=360, h=45), y=-30, z=690)
    s3d.material(blade, "painted_metal", color=RED)
    flap = s3d.at(s3d.box("flap", w=w, d=220, h=22), y=130, z=750, rx=25)
    s3d.material(flap, "painted_metal", color=WHITE)
    plate = s3d.at(s3d.box("endplate", w=35, d=d, h=420), x=(w - 35) / 2, z=480)
    s3d.material(plate, "painted_metal", color=RED)
    twin = s3d.transform(s3d.copy(plate), mirror="x")
    post = s3d.at(s3d.box("pylon", w=45, d=220, h=720), x=190, y=-120)
    s3d.material(post, "painted_metal", color=RED)
    post2 = s3d.transform(s3d.copy(post), mirror="x")
    return s3d.group("rear_wing", blade, flap, plate, twin, post, post2)


formula_car()
