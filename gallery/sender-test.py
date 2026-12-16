"""Run standalone with Python 3, no TouchDesigner dependency."""
import json
import runpy
from pathlib import Path
from types import SimpleNamespace

class Table:
    def __init__(self, *rows):
        self.rows = rows
        self.numRows = len(rows)
        self.numCols = len(rows[0])

    def __getitem__(self, cell):
        row, col = cell
        return SimpleNamespace(val=str(self.rows[row][col]))

def par(value):
    return SimpleNamespace(eval=lambda: value)

def axis(hi):
    return SimpleNamespace(par=SimpleNamespace(torange1=par(0), torange2=par(hi)))

messages = []
ops = dict(math_x=axis(10.1), math_y=axis(7.79),
           ctg_server=SimpleNamespace(webSocketConnections=['web', 'top'],
                                      webSocketSendText=lambda client, data: messages.append(json.loads(data))),
           game_controls=SimpleNamespace(par=SimpleNamespace(Smooth=par(350), Aimmincm=par(6),
                                      Entrywaves=par(True), Forestjumps=par(False), Jumpspeed=par(.65), Wscale=par(4))),
           ctg_people=Table(['id','x','z','jump','fire'], ['90',4,3,1,0]),
           tuioin1=Table(['id','v','u','w'], ['9999999933333',.5,.2,.22], ['bad',.5,.2,'nan']))
net = SimpleNamespace(op=ops.get)
sender = runpy.run_path(str(Path(__file__).resolve().parents[1]/'touchdesigner/send_tracking.py'),
                        init_globals={'me':SimpleNamespace(parent=lambda:net)})
sender['onFrameStart'](0)
assert len(messages)==2 and messages[0]==messages[1]
rows = messages[0]['players']
assert len(rows)==1 and rows[0]['id']=='9999999933333' and rows[0]['w']==.22 and 'jump' not in rows[0]
assert abs(rows[0]['x']-2.02)<1e-6 and rows[0]['z']==3.895
assert messages[0]['controls']['wScale']==4 and messages[0]['timeMs']>0
ops['tuioin1'] = Table(['id','u','v','w'])
assert sender['people'](net)==[]
del ops['tuioin1']
assert sender['people'](net)[0]['jump']
ops['ctg_people']=Table(['id','u','v','w'], ['11',.5,.2,.21])
assert sender['people'](net)[0]['id']=='11'
ops['tuioin1']=Table(['id','u','v','w'], ['999',.5,.4,.18])
ops['ctg_people']=Table(['id','u','v','w'],
                       ['1',.25,.25,.1], ['2',.4,.5,.2], ['3',.7,.3,.3])
sender['onFrameStart'](1)
assert [p['id'] for p in messages[-1]['players']]==['1','2','3']
assert [round(8*p['w'],2) for p in messages[-1]['players']]==[.8,1.6,2.4]
assert messages[-1]['players'][0]['x']==2.525
ops['ctg_people']=Table(['id','u','v','w'])
assert sender['people'](net)==[]
print('Sender raw ID, UVW, calibration, empty room, dual clients and legacy input passed.')
