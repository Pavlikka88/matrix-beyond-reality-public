"""CLI surface. All agent output is local and declarative."""

from pathlib import Path

from .lab import INSTRUMENTS, POLICIES, Case, Plan


def register(commands):
    root = commands.add_parser("scientist", help="Operate and verify the internal R0 laboratory")
    stages = root.add_subparsers(dest="stage", required=True)
    for name in (
        "run",
        "resume",
        "verify",
        "reveal",
        "pair",
        "collaborate",
        "challenge",
        "compare",
        "benchmark",
        "replay",
    ):
        cmd = stages.add_parser(name)
        if name not in ("run", "pair", "benchmark"):
            cmd.add_argument("--run", type=Path, required=True)
        if name not in ("verify", "replay"):
            cmd.add_argument("--out", type=Path, required=True)
        if name in ("run", "pair", "collaborate"):
            cmd.add_argument("--seed", type=int, required=True)
            cmd.add_argument("--rounds", type=int, default=6)
        if name in ("run", "resume", "collaborate"):
            cmd.add_argument("--steps", type=int)
            cmd.add_argument("--stop-file", type=Path)
        if name == "run":
            cmd.add_argument(
                "--mode",
                choices=("AUTONOMOUS", "GUIDED", "BLIND_PARALLEL"),
                type=str.upper,
                default="AUTONOMOUS",
            )
            cmd.add_argument("--policy", choices=POLICIES, default="hybrid")
            cmd.add_argument("--focus", choices=INSTRUMENTS)
        elif name == "pair":
            cmd.add_argument("--branch", choices=("matched", "independent"), required=True)
        elif name == "collaborate":
            cmd.add_argument("--disclosure", type=Path, required=True)
        elif name == "challenge":
            cmd.add_argument("--commitment", required=True)
        elif name == "compare":
            cmd.add_argument("--packet", type=Path, required=True)
            cmd.add_argument("--submission", type=Path, required=True)
        elif name == "benchmark":
            cmd.add_argument("--revision", required=True)
            cmd.add_argument("--development", action="store_true")


def execute(args):
    from . import benchmark, exchange
    from .evaluate import reveal
    from .study import Study, restore, summary

    if args.stage == "benchmark":
        return benchmark.run(args.out, args.revision, args.development)
    if args.stage == "replay":
        return benchmark.verify(args.run)
    if args.stage == "pair":
        return exchange.save_pair(Case.draw(args.seed), args.branch, args.rounds, args.out)
    if args.stage == "collaborate":
        study = exchange.collaborate(args.seed, args.run, args.disclosure, args.rounds)
    elif args.stage == "run":
        study = Study(Case.draw(args.seed), Plan(args.mode, args.policy, args.rounds, args.focus))
    else:
        study = restore(args.run)
        if args.stage == "verify":
            return {"verified": True, **summary(study.notebook())}
        if args.stage == "reveal":
            return reveal(study, args.out)
        if args.stage == "challenge":
            return exchange.challenge(study, args.commitment, args.out)
        if args.stage == "compare":
            return exchange.compare(study, args.packet, args.submission, args.out)
    study.advance(args.steps, stop_file=args.stop_file)
    return study.save(args.out)
