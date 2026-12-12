"""Headless command line and a localhost dashboard launcher."""

import argparse
import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path


def parser():
    from .science.commands import register

    root = argparse.ArgumentParser(prog="matrix-reality")
    commands = root.add_subparsers(dest="command", required=True)
    register(commands)
    simulate = commands.add_parser("simulate", help="Run a bounded demo and record traces")
    simulate.add_argument("--config", type=Path)
    simulate.add_argument("--out", type=Path, required=True)
    layers = commands.add_parser("layers", help="Operate a coupled R+2 / R+1 / R0 universe")
    layer_stages = layers.add_subparsers(dest="stage", required=True)
    for stage in ("run", "resume", "verify"):
        command = layer_stages.add_parser(stage)
        command.add_argument("--config" if stage == "run" else "--run", type=Path, required=True)
        if stage != "verify":
            command.add_argument("--out", type=Path, required=True)
            command.add_argument("--host-steps", type=int, help="Default: finish the scenario")
    diagnostics = commands.add_parser("g1", help="Three-layer comparison and replay")
    checks = diagnostics.add_subparsers(dest="stage", required=True)
    batch = checks.add_parser("run")
    batch.add_argument("--config", type=Path, required=True)
    batch.add_argument("--out", type=Path, required=True)
    batch.add_argument("--development", action="store_true")
    batch.add_argument("--revision", required=True)
    checks.add_parser("verify").add_argument("--run", type=Path, required=True)
    experiment = commands.add_parser("experiment", help="Run the E01 blind procedure")
    stages = experiment.add_subparsers(dest="stage", required=True)
    prepare = stages.add_parser("prepare")
    prepare.add_argument("--config", type=Path, required=True)
    prepare.add_argument("--out", type=Path, required=True)
    prepare.add_argument("--development", action="store_true")
    prepare.add_argument("--revision", help="Full Git commit for experimental provenance")
    predict = stages.add_parser("predict")
    predict.add_argument("--public", type=Path, required=True)
    predict.add_argument("--out", type=Path, required=True)
    for stage in ("reveal", "verify"):
        command = stages.add_parser(stage)
        command.add_argument("--run", type=Path, required=True)
    resume = commands.add_parser("resume", help="Advance a saved checkpoint")
    fork = commands.add_parser("fork", help="Add a branch to a saved hierarchy")
    for command in (resume, fork):
        command.add_argument("--checkpoint", type=Path, required=True)
        command.add_argument("--out", type=Path, required=True)
    resume.add_argument("--host-steps", type=int, default=1)
    fork.add_argument("--engine", required=True)
    fork.add_argument("--world", required=True)
    fork.add_argument("--name", default="branch")
    fork.add_argument("--mode", choices=("matched", "independent"), required=True)
    dashboard = commands.add_parser("dashboard", help="Launch the loopback dashboard")
    dashboard.add_argument("--runs", type=Path, default=Path("runs"))
    dashboard.add_argument("--port", type=int, default=8501)
    return root


def _experiment(args):
    if args.stage == "predict":
        from .blinded import predict

        return {"predictions_sha256": predict(args.public, args.out)}
    from . import experiment

    if args.stage == "prepare":
        return experiment.prepare(
            args.config,
            args.out,
            development=args.development,
            revision=args.revision,
        )
    report = experiment.reveal(args.run) if args.stage == "reveal" else experiment.verify(args.run)
    result = report["normalized"]
    return {
        "status": result["status"],
        "blocks": result["blocks"],
        "rates": result["rates"],
        "checks": result["checks"],
    }


def _checkpoint(args):
    from .checkpoint import load_checkpoint, save_checkpoint

    if (args.checkpoint.resolve().parent / "layers.json").is_file():
        raise ValueError("Use layers resume --run on the entire three-layer directory")
    controller = load_checkpoint(args.checkpoint)
    if args.command == "resume":
        controller.advance(args.host_steps)
    else:
        controller.fork(args.engine, args.world, args.name, args.mode)
    save_checkpoint(controller, args.out)
    return controller.tree()


def _dashboard(args):
    from .model import integer

    integer(args.port, "port", 1024, 65535)
    if importlib.util.find_spec("streamlit") is None:
        raise ValueError("Dashboard extra is required. Run uv sync --locked --extra dashboard.")
    app = Path(__file__).with_name("dashboard.py")
    return subprocess.call(
        [
            sys.executable,
            "-m",
            "streamlit",
            "run",
            str(app),
            "--server.address",
            "127.0.0.1",
            "--server.port",
            str(args.port),
            "--server.headless",
            "true",
            "--browser.gatherUsageStats",
            "false",
            "--client.toolbarMode",
            "minimal",
            "--theme.base",
            "dark",
            "--theme.primaryColor",
            "#39e2b2",
            "--theme.backgroundColor",
            "#0a1014",
            "--theme.secondaryBackgroundColor",
            "#111d24",
            "--theme.textColor",
            "#e0f0ef",
        ],
        env={**os.environ, "MATRIX_RUNS_ROOT": str(args.runs.absolute())},
    )


def main(argv=None):
    args = parser().parse_args(argv)
    try:
        if args.command == "dashboard":
            return _dashboard(args)
        if args.command == "simulate":
            from .demo import simulate

            result = simulate(args.config, args.out)
        elif args.command == "layers":
            from .layers import execute

            result = execute(args)
        elif args.command == "g1":
            from . import g1
            from .files import read_json
            from .layers import Scenario

            if args.stage == "verify":
                result = g1.verify(args.run)
            else:
                result = g1.run(
                    Scenario.parse(read_json(args.config, 65536)),
                    args.out,
                    development=args.development,
                    revision=args.revision,
                )
        elif args.command == "scientist":
            from .science.commands import execute

            result = execute(args)
        elif args.command == "experiment":
            result = _experiment(args)
        else:
            result = _checkpoint(args)
    except (ValueError, OSError, TypeError, KeyError, OverflowError, RecursionError) as error:
        print(f"matrix-reality: {error}", file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2, sort_keys=True))
    return 1 if result.get("status") == "FAIL" else 0


if __name__ == "__main__":
    raise SystemExit(main())
