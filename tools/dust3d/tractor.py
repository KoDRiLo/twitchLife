"""The farm tractor (Vehicle kind 'tractor'), in millimetres, nose towards -Y, standing on z = 0.

Drafted by dust-research-v1-9b (../dust3D, `generate.py car-tractor --text "<prompt>"`, temperature 0) from this prompt:

    A farm tractor, 3300 mm long, 1850 mm wide and 2600 mm tall, nose towards -Y. Yellow narrow engine bonnet with a
    black grille, round headlights and side vents, a tall black exhaust pipe on the bonnet, a square glazed cab at the
    back with dark glass windows, black pillars and a yellow roof, fenders over the rear wheels, steps, a tow hitch,
    two small front wheels and two very large rear wheels with chunky treaded black tyres and grey rims, their axles
    across the tractor, standing on the ground.

Then drawn again by hand after that draft, with the parts the Vehicles share (parts.py): its bonnet lowered to a real
tractor's, its cab glazed all round, its fenders set clear of the tyres, the patch of ground it stood on left out.
"""
from tractors import *

YELLOW, YELLOW_LIGHT = '#d9a82c', '#e6b93c'
s3d.assembly('tractor', *tractor(YELLOW, YELLOW_LIGHT, '#293132', YELLOW_LIGHT, YELLOW))
