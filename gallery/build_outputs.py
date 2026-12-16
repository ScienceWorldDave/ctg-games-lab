"""Run in a Text DAT next to your source TOP named atlas.
Create a disconnected, inactive Syphon Spout Out TOP named spout_template
in the same network if you want the five senders. No template = local TOPs.
"""
import json
from pathlib import Path

layout_path = Path(r'C:\CTG\CTG-Local\dist\layout.json')
layout = json.loads(layout_path.read_text(encoding='utf-8'))
net = me.parent()
source = net.op('webrender1')
template = net.op('spout_template')
if source is None:
    raise ValueError('Name your source TOP atlas')
if (source.width, source.height) != (layout['width'], layout['height']):
    raise ValueError('Set the source to {} x {}. Got {} x {}'.format(
        layout['width'], layout['height'], source.width, source.height))
if template is not None and getattr(template.par, 'active', None) is not None and template.par.active.eval():
    raise ValueError('Turn off Active on spout_template before running')
for surface in layout['surfaces']:
    for prefix in ('crop_', '', 'send_'):
        if net.op(prefix + surface['name']) is not None:
            raise ValueError('Output nodes already exist. Run in a clean network.')

def place(node, col, row):
    node.nodeX = source.nodeX + 220 * col
    node.nodeY = source.nodeY - 150 * row

for row, s in enumerate(layout['surfaces']):
    name = s['name']
    crop = net.create(cropTOP, 'crop_' + name)
    place(crop, 1, row)
    crop.inputConnectors[0].connect(source)
    top = layout['height'] - s['y']
    for edge, value in [('left', s['x']), ('right', s['x'] + s['w']),
                        ('bottom', top - s['h']), ('top', top)]:
        unit = getattr(crop.par, 'crop' + edge + 'unit')
        unit.val = next(k for k, label in zip(unit.menuNames, unit.menuLabels)
                        if label.lower() in ('pixel', 'pixels') or k.lower() in ('pixel','pixels'))
        getattr(crop.par, 'crop' + edge).val = value
    out = net.create(nullTOP, name)
    out.inputConnectors[0].connect(crop)
    place(out, 2, row)
    if template is not None:
        send = net.copy(template)
        send.name = 'send_' + name
        send.inputConnectors[0].connect(out)
        place(send, 3, row)
        send.par.sendername = name
        if getattr(send.par, 'active', None) is not None:
            send.par.active = True
print('Created five surfaces' + (' and five Spout senders' if template is not None else ''))
