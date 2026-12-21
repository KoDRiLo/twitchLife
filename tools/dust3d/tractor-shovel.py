"""The front loader (Vehicle kind 'tractor-shovel'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-tractor-shovel --text "<prompt>"`, temperature 0) from this prompt:

    A front loader tractor, 4000 mm long, 2000 mm wide and 2500 mm tall, nose towards -Y. Green narrow engine bonnet
    with a black grille and headlights, a tall exhaust pipe, a wide steel bucket with teeth at the front carried on
    two loader arms with hydraulic rams, a square glazed cab at the back with dark glass windows, black pillars and a
    green roof, fenders over the rear wheels, two small front wheels and two very large rear wheels with chunky
    treaded black tyres and orange rims, their axles across the tractor, standing on the ground.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its bucket hung out in front
on two arms, its rear wheels on the ground with the rest, its cab glazed all round, the patch of ground it stood on
left out.
"""
from tractors import *

GREEN, GREEN_LIGHT, ORANGE = '#2c7a48', '#358c54', '#d87a28'
parts = tractor(GREEN, GREEN_LIGHT, '#293132', GREEN_LIGHT, GREEN, rim=ORANGE)

# The bucket, seen from the side: a curved back, a floor running out to its teeth; a cheek closes each end.
back = [(-1880, 230), (-2420, 150), (-2430, 190), (-1960, 290), (-1860, 480), (-1900, 830), (-1850, 850), (-1790, 480)]
parts += [profile('bucket', back, 1960, '#7d8380', kind='steel'),
          *both(profile('bucket_cheek', [(-1880, 230), (-2380, 160), (-2060, 800), (-1860, 845), (-1795, 480)], 40, '#7d8380', x=980, kind='steel')),
          *[block('tooth', (110, 170, 40), (x, -2470, 145), STEEL) for x in (-880, -528, -176, 176, 528, 880)]]
for m in (1, -1):
    parts += [
        # An arm: up from the bucket, over the front wheel, back to its post by the cab.
        profile('loader_arm', [(-1830, 420), (-1500, 1120), (-420, 1420), (-330, 1420), (-330, 1290), (-1420, 990), (-1740, 380)], 80, ORANGE, x=m * 450),
        block('arm_post', (110, 170, 800), (m * 450, -370, 680), TRIM),
        rod('ram', 90, (m * 450, -420, 860), (m * 450, -900, 1050), TRIM), rod('ram_rod', 50, (m * 450, -900, 1050), (m * 450, -1230, 1130), CHROME),
        rod('tilt_ram', 60, (m * 450, -1430, 1110), (m * 450, -1850, 740), CHROME),
    ]
s3d.assembly('front_loader', *parts)
