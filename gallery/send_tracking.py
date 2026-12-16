"""Execute DAT with Frame Start enabled, next to a Web Server DAT named
ctg_server and tuioin1 or ctg_people. Use a dedicated local server.
The table has a header row, then one row per person. See README.md.
"""
import json
import math
import time

def add_game_controls(net):
    controls = net.create(baseCOMP, 'game_controls')
    server = net.op('ctg_server')
    controls.nodeX = server.nodeX - 250
    controls.nodeY = server.nodeY
    page = controls.appendCustomPage('Games')
    for name, label, maximum, default in [
        ('Smooth', 'Bugs aim smoothing (ms)', 1500, 350),
        ('Aimmincm', 'Bugs aim movement (cm)', 50, 6),
    ]:
        p = page.appendFloat(name, label=label)[0]
        p.min = p.normMin = 0
        p.max = p.normMax = maximum
        p.clampMin = p.clampMax = True
        p.default = p.val = default
    for name, label, default in [
        ('Entrywaves', 'Forest entry waves', True),
        ('Forestjumps', 'Forest jump waves', False),
    ]:
        p = page.appendToggle(name, label=label)[0]
        p.default = p.val = default
    controls.par.pageindex = 0
    return controls


checked_controls = False


def columns(table):
    if table is None or table.numRows == 0:
        return {}
    return {table[0, i].val.strip().lower(): i for i in range(table.numCols)}


def people(net):
    table = net.op('ctg_people')
    cols = columns(table)
    uv_columns = {'id', 'u', 'v', 'w'}
    # A raw UVW table wired to ctg_people is an explicit source override.
    # Otherwise use the original TUIO DAT ahead of the legacy x/z/jump chain,
    # whose CHOP conversion rounds IDs and replaces w with a binary jump.
    tuio = net.op('tuioin1')
    if not uv_columns.issubset(cols) and tuio is not None:
        table = tuio
        cols = columns(table)
    raw = table is tuio and tuio is not None
    if table is None or table.numRows < 2:
        return []
    uv = uv_columns.issubset(cols)
    if raw and not uv:
        return []
    ranges = []
    if uv:
        for name in ('math_x', 'math_y'):
            node = net.op(name)
            if node is not None:
                ranges.append((node.par.torange1.eval(), node.par.torange2.eval()))
    rows = []
    for i in range(1, table.numRows):
        try:
            ident = table[i, cols.get('id', 0)].val.strip()
            if not ident:
                continue
            if uv:
                u, v, w = (float(table[i, cols[k]].val) for k in ('u', 'v', 'w'))
                if not (0 <= u <= 1 and 0 <= v <= 1 and math.isfinite(w)):
                    continue
                row = dict(id=ident, u=u, v=v, w=w)
                if len(ranges) == 2:
                    row['x'], row['z'] = (lo + t * (hi-lo) for (lo, hi), t in zip(ranges, (u, v)))
                if 'fire' in cols:
                    row['fire'] = float(table[i, cols['fire']].val or 0) > .5
            else:
                x, z = float(table[i, 1].val), float(table[i, 2].val)
                if not math.isfinite(x) or not math.isfinite(z):
                    continue
                row = dict(id=ident, x=x, z=z,
                           jump=table.numCols>3 and float(table[i,3].val or 0)>.5,
                           fire=table.numCols>4 and float(table[i,4].val or 0)>.5)
            rows.append(row)
            if len(rows) == 20:
                break
        except (ValueError, AttributeError, IndexError):
            continue
    return rows


def onFrameStart(frame):
    global checked_controls
    server = me.parent().op('ctg_server')
    if not server or not server.webSocketConnections:
        return
    frame_data = {'players': people(me.parent()), 'timeMs': time.monotonic()*1000}
    controls = me.parent().op('game_controls')
    # Recreate the four knobs once when opening the pre-controls gallery.
    # Leave other senders and existing settings alone.
    if not checked_controls:
        checked_controls = True
        if (controls is None and project.name.startswith('WebGL Games')
                and me.parent().op('webrender1') is not None):
            controls = add_game_controls(me.parent())
    if controls is not None and all(hasattr(controls.par, key) for key in
                                    ('Smooth', 'Aimmincm', 'Entrywaves', 'Forestjumps')):
        pars = controls.par
        if not hasattr(pars, 'Jumpspeed') or not hasattr(pars, 'Wscale'):
            page = next((p for p in controls.customPages if p.name == 'Games'), None)
            if page is not None:
                for key, label, low, high, default in [
                    ('Jumpspeed', 'Jump threshold (centroid m/s)', .1, 3, .65),
                    ('Wscale', 'Centroid metres per unit w', 1, 6, 4),
                ]:
                    if not hasattr(pars, key):
                        p = page.appendFloat(key, label=label)[0]
                        p.min = p.normMin = low
                        p.max = p.normMax = high
                        p.clampMin = p.clampMax = True
                        p.default = p.val = default
        frame_data['controls'] = {
            'smooth': pars.Smooth.eval(),
            'aimMinCm': pars.Aimmincm.eval(),
            'forestJumps': bool(pars.Forestjumps.eval()),
            'entryWaves': bool(pars.Entrywaves.eval()),
            'jumpSpeed': pars.Jumpspeed.eval() if hasattr(pars, 'Jumpspeed') else .65,
            'wScale': pars.Wscale.eval() if hasattr(pars, 'Wscale') else 4,
        }
    data = json.dumps(frame_data, separators=(',',':'))
    for client in list(server.webSocketConnections):
        server.webSocketSendText(client, data)
    return
