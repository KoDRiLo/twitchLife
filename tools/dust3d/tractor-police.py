"""The police tractor (Vehicle kind 'tractor-police'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-tractor-police --text "<prompt>"`, temperature 0) from this prompt:

    A police farm tractor, 3400 mm long, 1850 mm wide and 2750 mm tall, nose towards -Y. Black narrow engine bonnet
    with a white top, a grille and round headlights, a tall exhaust pipe, a steel push bar on the nose, a square
    glazed cab at the back with dark glass windows, white pillars and a white roof with a red and blue beacon light
    bar, fenders over the rear wheels, steps, two small front wheels and two very large rear wheels with chunky
    treaded black tyres and grey rims, their axles across the tractor, standing on the ground.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its wheels brought under it,
its cab glazed all round, a light bar on its roof, fenders over its wheels, the patch of ground it stood on left out.
"""
from tractors import *

DARK, WHITE = '#262b2f', '#dcdad0'
parts = tractor(DARK, WHITE, WHITE, WHITE, DARK, rim='#b4b8b6')
parts += [
    block('beacon_bar', (1000, 200, 40), (0, 360, 2515), BLACK),
    block('beacon_lamp', (360, 180, 120), (300, 360, 2550), '#c81e1e', 25, 'top', 'glossy_plastic'), block('beacon_lamp', (360, 180, 120), (-300, 360, 2550), '#2347c8', 25, 'top', 'glossy_plastic'),
    block('beacon_middle', (240, 170, 80), (0, 360, 2550), BLACK),
    # The push bar on its nose.
    block('push_bar', (1000, 70, 110), (0, -1800, 640), STEEL), *both(block('push_post', (70, 70, 620), (300, -1780, 640), STEEL)), block('push_top', (670, 60, 60), (0, -1780, 1220), STEEL),
    *both(block('push_arm', (70, 260, 90), (240, -1660, 660), STEEL)),
    *both(block('white_band', (14, 1440, 150), (353, -860, 1210), WHITE)),
]
s3d.assembly('police_tractor', *parts)
