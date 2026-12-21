"""The go-kart (Vehicle kind 'kart'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-kart --text "<prompt>"`, temperature 0) from this prompt:

    A racing go-kart, 2000 mm long, 1300 mm wide and 750 mm tall, nose towards -Y. A low black tubular steel frame
    with a flat floor, a red plastic front bumper fairing and nose panel with a white number plate, red side pods, a
    black bucket seat, a steering wheel on a sloping column, a small engine with a chrome exhaust beside the seat, a
    rear bumper bar, a rear axle, and four small wide slick black tyres with yellow rims, their axles across the kart,
    standing on the ground.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): the patch of ground it stood
on left out, side pods and a driver added, its wheels the shared ones, fewer triangles.
"""
from parts import *

RED = '#d52c32'


def racing_kart():
    s3d.facets(8, smooth=True)
    frame = s3d.at(tubular_chassis(), y=100, z=130)
    nose = s3d.at(front_red_nose(), y=-650, z=170)
    plate = s3d.at(white_number_plate(), y=-790, z=370)
    seat = s3d.at(black_bucket_seat(), y=220, z=200)
    wheel_ = s3d.at(steering_wheel(), y=-230, z=560)
    motor = s3d.at(engine(), x=390, y=560, z=200)
    bumper = s3d.at(rear_bumper(), y=1000, z=170)
    pods = both(s3d.at(side_pod(), x=500, y=80, z=130))
    axles = [rod('front_axle', 50, (-500, -570, 170), (500, -570, 170), STEEL), rod('rear_axle', 55, (-500, 800, 210), (500, 800, 210), STEEL)]
    man = driver((130, 320), (240, 710), (130, -120, 700), (190, -600, 330), '#e8e4d8')
    kart = s3d.assembly('racing_kart', frame, nose, plate, seat, wheel_, motor, bumper, *pods, *axles, man,
                        *wheels(520, -570, 800, 175, 135, back_x=560, back_r=210, back_w=180, rim='#e5c93d', rim_part=0.6, segments=14))
    return s3d.at(kart, scale=1.15)


def side_pod():
    pod = s3d.hull('side_pod', [(x, y, z) for x in (-85, 85) for y, z in ((-430, 0), (-430, 90), (-250, 210), (330, 210), (420, 90), (420, 0))])
    return paint(pod, RED, 'glossy_plastic')


def tubular_chassis(w=760, d=1660, h=390, tube=62):
    with s3d.facets(8, smooth=True):
        rail = s3d.wire('side_rail', [(w / 2, -d / 2, 100), (w / 2, -520, 260), (w / 2, 420, 290), (w / 2, d / 2, 110)], tube)
        s3d.material(rail, 'painted_metal', color='#252c30')
        twin = s3d.transform(s3d.copy(rail), mirror='x')
        cross = s3d.wire('crossmember', [(-w / 2, 0, 260), (w / 2, 0, 260)], tube)
        s3d.material(cross, 'steel', color='#343b3e')
        crosses = s3d.at(cross, on=s3d.grid(1, 3, py=430))
        floor = s3d.at(s3d.box('floor_pan', w, 1100, 45), y=100, z=20)
        s3d.material(floor, 'painted_metal', color='#292e30')
    return s3d.group('tubular_chassis', rail, twin, crosses, floor)


def front_red_nose(w=820, d=600, h=420):
    with s3d.facets(8, smooth=True):
        fairing = s3d.body('red_nose', plan=[(-d / 2, 220), (-190, 550), (-60, w), (d / 2, 650)], top=[(-d / 2, 120), (-190, 260), (-60, 350), (d / 2, h)], bottom=[(-d / 2, 30), (-190, 20), (-60, 30), (d / 2, 100)], n=3)
        s3d.material(fairing, 'glossy_plastic', color='#d52c32', roughness=0.3)
        bumper = s3d.wire('nose_bumper', [(-390, 190, 210), (-310, -220, 150), (0, -290, 150), (310, -220, 150), (390, 190, 210)], 55, fillet=65)
        s3d.material(bumper, 'painted_metal', color='#252c30')
    return s3d.group('front_red_nose', fairing, bumper)


def white_number_plate(w=390, h=190, t=22):
    plate = s3d.at(s3d.extrude('number_plate', s3d.rect(w, h, r=25), t), rx=72, z=110)
    s3d.material(plate, 'plastic', color='#f1e9c9')
    s3d.material(letters := s3d.at(s3d.extrude('number_one', s3d.poly([(-20, -70), (20, -70), (20, 70), (-10, 70), (-45, 40), (-20, 40)]), 5), rx=72, y=-24, z=120), 'plastic', color='#172c35')
    return s3d.group('white_number_plate', plate, letters)


def black_bucket_seat(w=490, d=510, h=440):
    with s3d.facets(8, smooth=True):
        cushion = s3d.at(s3d.extrude('seat_cushion', s3d.rect(w, 390, r=65), 110), y=-110)
        s3d.material(cushion, 'rubber', color='#171e22')
        back = s3d.loft('bucket_back', s3d.station(70, w, 150, y=110, n=4), s3d.station(h, w * 0.85, 120, y=190, n=4))
        s3d.material(back, 'rubber', color='#171e22')
        bolster = s3d.wire('seat_bolster', [(w / 2 - 35, -230, 110), (w / 2 - 20, -80, 190), (w / 2 - 20, 130, h - 30)], 55, fillet=60)
        s3d.material(bolster, 'rubber', color='#171e22')
        twin = s3d.transform(s3d.copy(bolster), mirror='x')
    return s3d.group('black_bucket_seat', cushion, back, bolster, twin)


def steering_wheel(d=350, wire=32):
    with s3d.facets(8, smooth=True):
        rim = s3d.torus('steering_rim', d, wire)
        s3d.material(rim, 'rubber', color='#151c20')
        hub = s3d.cylinder('steering_hub', 85, 55)
        s3d.material(hub, 'steel', color='#6c7272')
        spoke = s3d.wire('spoke', [(25, 0, 20), (d / 2 - 15, 0, 20)], 22)
        s3d.material(spoke, 'steel', color='#6c7272')
        spokes = s3d.at(spoke, on=s3d.ring(3, 0))
        wheel = s3d.group('wheel', rim, hub, spokes)
        wheel = s3d.at(wheel, rx=65, z=130)
        column = s3d.wire('column', [(0, -130, -130), (0, 0, 130)], 42)
        s3d.material(column, 'steel', color='#6c7272')
    return s3d.group('steering_wheel', wheel, column)


def engine(w=290, d=420, h=350):
    with s3d.facets(8, smooth=True):
        block = s3d.loft('engine_block', s3d.station(0, w, d, n=4), s3d.station(h * 0.7, w * 0.8, d * 0.8, n=4))
        s3d.material(block, 'steel', color='#4c5354')
        head = s3d.at(s3d.box('cylinder_head', w * 0.8, d * 0.55, h * 0.3), z=h * 0.7)
        s3d.material(head, 'steel', color='#8c918c')
        cover = s3d.at(s3d.cylinder('air_cleaner', 190, 65), x=80, y=30, z=h)
        s3d.material(cover, 'rubber', color='#1c2428')
        exhaust = s3d.wire('exhaust', [(110, 100, 220), (220, 160, 260), (290, 220, 300)], 70, fillet=80)
        s3d.material(exhaust, 'chrome', color='#c1c9c5')
    return s3d.group('engine', block, head, cover, exhaust)


def rear_bumper(w=820, d=180, h=300):
    with s3d.facets(8, smooth=True):
        bar = s3d.wire('rear_bar', [(-w / 2, -60, 180), (-w / 2, 50, h), (w / 2, 50, h), (w / 2, -60, 180)], 60, fillet=70)
        s3d.material(bar, 'painted_metal', color='#252c30')
        post = s3d.wire('bumper_support', [(330, -120, 0), (330, 30, h - 30)], 55)
        s3d.material(post, 'steel', color='#6c7272')
        twin = s3d.transform(s3d.copy(post), mirror='x')
    return s3d.group('rear_bumper', bar, post, twin)


racing_kart()
