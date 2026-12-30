# The Web Render TOP queues one atlas per browser update. If TouchDesigner
# misses ticks, consume at most one extra queued image per subsequent frame
# until caught up. Otherwise old shared texture slots can appear again.
_previous_tick = None
_pending_ticks = 0

def onFrameStart(frame):
    global _previous_tick, _pending_ticks
    tick = int(absTime.frame)
    previous, _previous_tick = _previous_tick, tick
    if previous is None or tick <= previous:
        return
    _pending_ticks = min(12, _pending_ticks + tick - previous - 1)
    if not _pending_ticks:
        return
    web = op('/project1/webrender1')
    if web is None or not web.par.active.eval():
        _pending_ticks = 0
        return
    # Normal cook first, since this callback can run before the NDI crops.
    web.cook()
    web.cook(force=True)
    _pending_ticks -= 1
