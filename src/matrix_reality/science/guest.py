"""Run one fixed decision program with no native callbacks or shared state."""

import json
from pathlib import Path

import quickjs

from ..files import canonical
from ..model import fields

PROGRAM = Path(__file__).with_name("scientist.js")
MAX_MESSAGE = 64 * 1024
MEMORY = 12 * 1024**2
CPU_SECONDS = 1.0

# No Python bridge, standard modules, timers or network bindings are registered.
# Remove built-in wall clocks, nondeterminism and dynamic source constructors too.
PRELUDE = """
'use strict';
for (const name of ['Date','performance','eval','SharedArrayBuffer','Atomics',
                    'queueMicrotask','WeakRef','FinalizationRegistry']) {
    delete globalThis[name];
}
delete Math.random;
for (const fn of [function(){}, async function(){}, function*(){}, async function*(){}]) {
    Object.defineProperty(Object.getPrototypeOf(fn), 'constructor', {value:undefined});
}
delete globalThis.Function;
"""
CAPABILITIES = """JSON.stringify(
    ['Date','performance','Function','eval','fetch','WebSocket','XMLHttpRequest','console',
     'require','process','Deno','std','os','open','read','load','Python','SharedArrayBuffer',
     'Atomics','setTimeout','queueMicrotask'].filter(name => typeof globalThis[name] !== 'undefined')
)"""


def isolate():
    ctx = quickjs.Context()
    ctx.set_memory_limit(MEMORY)
    ctx.set_max_stack_size(384 * 1024)
    ctx.set_time_limit(CPU_SECONDS)
    ctx.eval(PRELUDE)
    if ctx.eval(CAPABILITIES) != "[]" or ctx.eval("typeof Math.random") != "undefined":
        raise RuntimeError("Unexpected guest capability")
    return ctx


class Scientist:
    """Fresh realm per decision. Only the bounded record survives a turn."""

    def __init__(self):
        self._program = PROGRAM.read_text(encoding="utf-8")

    def decide(self, view, policy, history, peer=None):
        data = canonical({"view": view, "policy": policy, "history": history, "peer": peer})
        if len(data) > MAX_MESSAGE:
            raise ValueError("Guest input exceeds budget")
        ctx = isolate()
        ctx.eval(self._program)
        reply = ctx.get("think")(data.decode("ascii"))
        if type(reply) is not str or len(reply) > MAX_MESSAGE:
            raise ValueError("Guest output exceeds budget")
        result = fields(json.loads(reply), "findings", "proposal")
        if result["proposal"] is not None:
            fields(result["proposal"], "request", "protocol")
        if len(canonical(result)) > MAX_MESSAGE:
            raise ValueError("Invalid response size")
        return result
