"""Exercise the gallery Frame Start callback without TouchDesigner."""

from pathlib import Path
from runpy import run_path
from types import SimpleNamespace
from unittest.mock import Mock, call


source = Path(__file__).resolve().parents[1] / 'touchdesigner' / 'atlas_catchup.py'
clock = SimpleNamespace(frame=0)
web = Mock()
web.par.active.eval.return_value = True
lookup = Mock(return_value=web)
start = run_path(str(source), init_globals={'absTime': clock, 'op': lookup})['onFrameStart']


def tick(number, recovering=False):
    clock.frame = number
    web.cook.reset_mock()
    start(number)
    expected = [call(), call(force=True)] if recovering else []
    assert web.cook.call_args_list == expected, (number, web.cook.call_args_list)


tick(1)
tick(2)
lookup.assert_not_called()
tick(5, True)  # Two missed ticks, one extra image per recovery frame.
lookup.assert_called_once_with('/project1/webrender1')
tick(6, True)
tick(7)
tick(10, True)
tick(12, True)  # Another missed tick while recovering.
tick(13, True)
tick(14)
for frame in range(100, 112):
    tick(frame, True)
tick(112)
web.par.active.eval.return_value = False
tick(120)
web.par.active.eval.return_value = True
tick(121)
print('Atlas recovery cadence, overlapping gaps, 12-frame limit and disabled TOP passed')
