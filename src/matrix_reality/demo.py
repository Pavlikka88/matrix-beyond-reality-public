"""Declarative, small hierarchical demo and its recorded public traces."""

from dataclasses import asdict

from .checkpoint import child_rule, resident_rule, save_checkpoint
from .engine import MetaController
from .files import new_directory, read_json, write_json
from .model import Law, Limits, fields, integer
from .trace import from_observations, write_trace


def default_demo_config():
    events = [{"tick": tick, "count": 4, "sham": False} for tick in (2, 5, 8, 11)]
    worlds = [
        {
            "id": f"world-0{index}",
            "size": 28,
            "seed": 7,
            "density": 0.55,
            "ratio": 1,
            "law": {"threshold": 0.8, "noise": 0.08},
            "match_group": "demo-paired",
            "child_rule": None,
            "resident_rule": None,
            "events": [],
        }
        for index in range(1, 5)
    ]
    worlds[0]["child_rule"] = {
        "spawn_tick": 3,
        "size": 12,
        "ratio": 2,
        "density": 0.55,
        "law": {"threshold": 0.7, "noise": 0.08},
    }
    worlds[1]["events"] = events
    worlds[2]["resident_rule"] = {"ticks": [event["tick"] for event in events], "count": 4}
    worlds[3]["events"] = [{**event, "sham": True} for event in events]
    return {
        "schema_version": 1,
        "host_ticks": 24,
        "limits": asdict(Limits()),
        "engines": [{"id": "engine-01", "ratio": 1, "worlds": worlds}],
    }


def _build(config):
    fields(config, "schema_version", "host_ticks", "limits", "engines")
    integer(config["schema_version"], "demo schema", 1, 1)
    limits = Limits(**fields(config["limits"], *Limits.__dataclass_fields__))
    integer(config["host_ticks"], "host ticks", 1, limits.max_ticks)
    if type(config["engines"]) is not list:
        raise ValueError("Engines must be an array")
    integer(len(config["engines"]), "engine count", 1, limits.max_live_root_worlds)
    controller = MetaController(limits)
    for engine in config["engines"]:
        fields(engine, "id", "ratio", "worlds")
        name = engine["id"]
        controller.create_engine(name, engine["ratio"])
        if type(engine["worlds"]) is not list:
            raise ValueError("Worlds must be an array")
        integer(len(engine["worlds"]), "world count", 1, limits.max_live_root_worlds)
        for world in engine["worlds"]:
            fields(
                world,
                "id",
                "size",
                "seed",
                "density",
                "ratio",
                "law",
                "match_group",
                "child_rule",
                "resident_rule",
                "events",
            )
            world_name = world["id"]
            controller.add_world(
                name,
                world_name,
                size=world["size"],
                seed=world["seed"],
                density=world["density"],
                law=Law(**fields(world["law"], "threshold", "noise")),
                clock_ratio=world["ratio"],
                match_group=world["match_group"],
                child_rule=child_rule(world["child_rule"]),
                resident_rule=resident_rule(world["resident_rule"]),
            )
            if type(world["events"]) is not list:
                raise ValueError("Scheduled events must be an array")
            for event in world["events"]:
                controller.schedule(name, world_name, **fields(event, "tick", "count", "sham"))
    return controller


def simulate(config_path, out):
    config = default_demo_config() if config_path is None else read_json(config_path, 512 * 1024)
    controller = _build(config)
    with new_directory(out) as directory:
        capture = controller.advance(config["host_ticks"], capture=True)
        samples = directory / "public" / "samples"
        samples.mkdir(parents=True)
        catalog = {}
        while capture:
            path = min(capture)
            trace = from_observations(capture.pop(path))
            label = f"trace-{len(catalog) + 1:02d}"
            catalog[label] = path
            write_trace(samples / (label + ".npz"), trace)
        write_json(
            directory / "public" / "manifest.json",
            {
                "schema_version": 1,
                "samples": list(catalog),
            },
        )
        write_json(directory / "demo.json", {"schema_version": 1})
        write_json(
            directory / "admin.json",
            {
                "tree": controller.tree(),
                "audit": controller.audit(),
                "catalog": catalog,
            },
            pretty=True,
        )
        save_checkpoint(controller, directory / "checkpoint")
    return controller.tree()
