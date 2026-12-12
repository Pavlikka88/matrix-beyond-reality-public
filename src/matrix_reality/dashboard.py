"""Loopback controls and trace inspection for the MATRIX simulator."""

import os
import re
import uuid
from dataclasses import replace
from pathlib import Path

import numpy as np
import plotly.graph_objects as go
import streamlit as st

from matrix_reality.blinded import public_manifest
from matrix_reality.checkpoint import load_checkpoint
from matrix_reality.demo import simulate
from matrix_reality.detector import violation_curve
from matrix_reality.files import read_json
from matrix_reality.layers import SAMPLE, LayerSession, Scenario, restore
from matrix_reality.model import Law
from matrix_reality.trace import load_trace

MINT = "#39e2b2"
BLUE = "#8ab8fc"
AMBER = "#f6b969"
TRACK = "#23363e"
MUTED = "#a9bfc4"

st.set_page_config(page_title="MATRIX — Beyond Reality", page_icon="◈", layout="wide")
st.markdown(
    """
    <style>
    .block-container { max-width: 1330px; padding-top: 1.65rem; padding-bottom: 4rem; }
    [data-testid="stMetric"] {
      padding: .8rem 1rem; border: 1px solid #253a41; border-radius: .6rem; background: #101a20;
    }
    [data-testid="stMetricLabel"] p { color: #a9bfc4; }
    [data-testid="stSidebar"] { border-right: 1px solid #253a41; }
    [data-testid="stAppDeployButton"] { display: none; }
    h1 { letter-spacing: -.045em; }
    </style>
    """,
    unsafe_allow_html=True,
)


def _layout(figure, height, bottom=35):
    figure.update_layout(
        height=height,
        margin={"l": 8, "r": 8, "t": 8, "b": bottom},
        paper_bgcolor="#101a20",
        plot_bgcolor="#101a20",
        font={"color": MUTED, "size": 12},
        hoverlabel={"bgcolor": "#1a2a32"},
    )
    return figure


def _lattice(grid):
    figure = go.Figure(
        go.Heatmap(
            z=grid,
            colorscale=[[0, "#14262c"], [0.499, "#14262c"], [0.5, MINT], [1, MINT]],
            zmin=0,
            zmax=1,
            showscale=False,
            hovertemplate="row %{y}, column %{x}<br>state %{z}<extra></extra>",
            xgap=0.5 if grid.shape[0] <= 40 else 0,
            ygap=0.5 if grid.shape[0] <= 40 else 0,
        )
    )
    figure.update_xaxes(visible=False, constrain="domain")
    figure.update_yaxes(visible=False, autorange="reversed", scaleanchor="x", constrain="domain")
    return _layout(figure, 408, 9)


def _signals(series, picked, kind):
    figure = go.Figure()
    for label, (trace, occupancy, violations) in series:
        if kind == "occupancy":
            figure.add_scatter(
                x=trace.ticks,
                y=occupancy,
                name=f"{label} occupancy",
                line={"color": MINT if not figure.data else BLUE, "width": 2},
            )
            figure.add_scatter(
                x=trace.ticks,
                y=1 - occupancy,
                name=f"{label} defect",
                line={"color": TRACK if len(figure.data) == 1 else MUTED, "dash": "dot"},
            )
        else:
            figure.add_scatter(
                x=trace.ticks[1:],
                y=violations,
                name=label,
                mode="lines+markers",
                line={"color": AMBER if not figure.data else BLUE, "width": 1},
            )
    figure.add_vline(x=picked, line_color=MUTED, line_dash="dot", line_width=1)
    figure.update_layout(legend={"orientation": "h", "y": 1.02, "yanchor": "bottom"})
    figure.update_xaxes(showgrid=False, title_text="Local tick")
    figure.update_yaxes(gridcolor=TRACK, rangemode="tozero")
    figure = _layout(figure, 211, 38)
    figure.update_layout(margin_t=37 if len(series) == 1 else 55)
    return figure


def _runs(root):
    if not root.is_dir():
        return []
    return sorted(
        (
            path
            for path in root.iterdir()
            if path.is_dir()
            and not path.is_symlink()
            and (path / "public" / "manifest.json").is_file()
        ),
        key=lambda path: path.name,
    )


def _display_id(sample_id):
    return sample_id if len(sample_id) < 14 else f"{sample_id[:8]}…{sample_id[-4:]}"


def _trace_data(public, sample_id, experiment):
    path = public / "samples" / (sample_id + ".npz")
    trace = load_trace(path, full_e01=experiment)
    return trace, trace.grids.mean(axis=(1, 2)), violation_curve(trace.grids, trace.tau)


def _inspector(run, samples, experiment, paired=None, sensor=False):
    if paired is None:
        left_control, right_control = st.columns(2)
        with left_control:
            first = st.selectbox(
                "Recorded trace", samples, format_func=_display_id, key=f"trace:{run}"
            )
        with right_control:
            second = st.selectbox(
                "Compare with",
                [None, *(item for item in samples if item != first)],
                format_func=lambda value: "Single trace" if value is None else _display_id(value),
                key=f"compare:{run}",
            )
    else:
        first, second = paired
    public = run / "public"
    series = [(_display_id(first), _trace_data(public, first, experiment))]
    if second:
        series.append((_display_id(second), _trace_data(public, second, experiment)))
    trace, occupancy, violations = series[0][1]
    tick = st.slider(
        "Local tick",
        int(trace.ticks[0]),
        int(trace.ticks[-1]),
        key=f"tick:{run}:{first}",
    )
    index = tick - int(trace.ticks[0])
    occupancy_col, defect_col, violation_col, score_col = st.columns(4)
    occupancy_col.metric("Occupancy Φ_grid", f"{occupancy[index]:.1%}")
    defect_col.metric("Defect fraction", f"{1 - occupancy[index]:.1%}")
    violation_col.metric(
        "Apparent violations" if sensor else "Violations into frame",
        int(violations[index - 1]) if index else 0,
    )
    score_col.metric("Cumulative S", int(violations[:index].sum()))

    left, right = st.columns([1.13, 1], gap="medium")
    with left:
        st.subheader("Lattice")
        if len(series) == 1:
            st.plotly_chart(
                _lattice(trace.grids[index]), key="single-grid", config={"displayModeBar": False}
            )
        else:
            for position, (column, (name, (data, _, _))) in enumerate(
                zip(st.columns(2), series, strict=True)
            ):
                column.caption(name)
                bounded_index = int(np.clip(tick, data.ticks[0], data.ticks[-1]) - data.ticks[0])
                column.plotly_chart(
                    _lattice(data.grids[bounded_index]),
                    key=f"pair-grid-{position}",
                    config={"displayModeBar": False},
                )
            st.caption(
                "Exact trace equality"
                if (
                    series[0][1][0].tau == series[1][1][0].tau
                    and np.array_equal(series[0][1][0].ticks, series[1][1][0].ticks)
                    and np.array_equal(series[0][1][0].grids, series[1][1][0].grids)
                )
                else "Traces differ"
            )
        st.caption("Mint cells are occupied. The dotted marker follows the selected tick.")
    with right:
        st.subheader("Occupancy and defects")
        st.plotly_chart(
            _signals(series, tick, "occupancy"), key="signal", config={"displayModeBar": False}
        )
        st.subheader("Apparent repair violations" if sensor else "Repair violations")
        st.plotly_chart(
            _signals(series, tick, "violations"), key="violations", config={"displayModeBar": False}
        )


def _layer_controls(root):
    defaults = Scenario()
    with st.expander("Three-layer settings"):
        pulses = st.text_input(
            "R+2 pulse ticks",
            ", ".join(map(str, defaults.pulse_ticks)),
            max_chars=120,
            help="Use ticks 0–23. Leave empty for a quiet run.",
        )
        engine = st.number_input("R+1 steps per host tick", 1, 8, defaults.engine_ratio)
        local = st.number_input("R0 steps per scheduler tick", 1, 8, defaults.root_ratio)
        gain = st.slider("R+1 coupling", 0.0, 0.84, defaults.gain)
        sensor = st.selectbox("Sensor", ("Noisy", "Ideal"))
        st.caption("24 host ticks · Same initial state and random streams across settings.")
    if st.button("Run three layers", width="stretch", type="primary"):
        try:
            ticks = tuple(int(t) for t in pulses.split(",")) if pulses.strip() else ()
            scenario = replace(
                defaults, pulse_ticks=ticks, engine_ratio=engine, root_ratio=local, gain=gain
            )
            if sensor == "Ideal":
                scenario = replace(scenario, false_positive=0.0, false_negative=0.0)
            session = LayerSession(scenario)
            session.advance()
            name = "layers-" + uuid.uuid4().hex[:8]
            session.save(root / name)
            st.session_state["run-name"] = name
        except (ValueError, OSError) as error:
            st.error(f"Cannot record run. {error}")


def _layer_view(run):
    session = restore(run)
    scenario = session.scenario
    records = session.timeline
    truth = session.truth()
    measured = load_trace(run / SAMPLE)
    quiet = LayerSession(replace(scenario, pulse_ticks=()))
    quiet.advance(len(records))
    control = quiet.truth()
    st.caption("R+2 sends pulses. R+1 retains their history and modulates damage in R0.")
    boundary = st.slider(
        "Completed host ticks",
        0,
        len(records),
        min(len(records), next(iter(scenario.pulse_ticks), 0) + 1),
        key=f"host:{run}",
    )
    frame = boundary * scenario.stride
    row = records[boundary - 1] if boundary else None
    mode = row["mode"] if row else 0
    noise = row["noise"] if row else scenario.base_noise
    actual = truth.grids[frame]
    errors = int(np.count_nonzero(actual != measured.grids[frame]))
    changes = int(np.count_nonzero(actual != control.grids[frame]))
    a, b, c = st.columns(3)
    a.metric("R+2 · Host tick", boundary)
    b.metric("R+1 · Scheduler tick", boundary * scenario.engine_ratio)
    c.metric("R0 · Lattice tick", frame)
    a.caption(
        f"Input at tick {boundary - 1} · " + ("pulse" if row["pulse"] else "quiet")
        if row
        else "Initial state"
    )
    b.caption(f"Memory {mode} · Noise parameter {noise:.2%}")
    c.caption(f"{actual.mean():.1%} occupied · {changes} cells differ from quiet")

    left, right = st.columns([1.2, 1], gap="medium")
    with left:
        st.subheader("Pulse response")
        fig = go.Figure()
        times = list(range(len(records) + 1))
        for label, values, color in (
            ("R+2 input", [0] + [e["pulse"] for e in records], AMBER),
            ("R+1 memory / 256", [0] + [e["mode"] / 256 for e in records], BLUE),
            ("R0 occupancy", truth.grids[:: scenario.stride].mean(axis=(1, 2)), MINT),
            ("Quiet occupancy", control.grids[:: scenario.stride].mean(axis=(1, 2)), MUTED),
        ):
            fig.add_scatter(
                x=times,
                y=values,
                name=label,
                mode="lines+markers",
                line={
                    "color": color,
                    "width": 2,
                    "shape": "hv" if label.startswith("R+") else "linear",
                },
                marker={"size": 4},
            )
        fig.add_vline(x=boundary, line_color=MUTED, line_dash="dot")
        fig.update_xaxes(title_text="Completed host ticks", showgrid=False)
        fig.update_yaxes(range=[-0.045, 1.045], gridcolor=TRACK)
        fig.update_layout(
            legend={"orientation": "h", "y": 1.02, "yanchor": "bottom"}, hovermode="x unified"
        )
        st.plotly_chart(
            _layout(fig, 375, 43).update_layout(margin_t=80),
            key="pulse-chart",
            config={"displayModeBar": False},
        )
        st.caption(
            "Each point shows the preceding input and the resulting state. "
            "The quiet control uses the same initial grid and noise draws."
        )
    with right:
        view = st.radio(
            "Lattice view", ("Truth", "Sensor", "Quiet", "Sensor errors"), horizontal=True
        )
        grid = {
            "Truth": actual,
            "Sensor": measured.grids[frame],
            "Quiet": control.grids[frame],
            "Sensor errors": actual ^ measured.grids[frame],
        }[view]
        st.plotly_chart(
            _lattice(grid).update_layout(height=338),
            key="layer-lattice",
            config={"displayModeBar": False},
        )
        st.caption(f"{errors} of {actual.size} sensor cells disagree with truth at tick {frame}.")
    with st.expander("Verified run and interval log"):
        st.caption("Replay matched all saved files. Use layers resume to continue a partial run.")
        st.json(session.summary())
        st.dataframe(records, hide_index=True)


def _demo_tree(tree):
    st.metric("Host tick · R+2", tree["host_tick"])
    rows = []
    for engine in tree["engines"]:
        rows.append(
            {
                "Level": "R+1",
                "ID": engine["id"],
                "Tick": engine["tick"],
                "Ratio": engine["ratio"],
                "State": "Scheduler",
                "Branch of": "",
            }
        )
        for world in engine["worlds"]:
            world_path = f"{engine['id']}/{world['id']}"
            lineage = world["lineage"]
            rows.append(
                {
                    "Level": "R0",
                    "ID": world_path,
                    "Tick": world["tick"],
                    "Ratio": world["ratio"],
                    "State": "Paused" if world["paused"] else "Active",
                    "Branch of": f"{lineage['parent']} at {lineage['tick']} ({lineage['mode']})"
                    if lineage
                    else "",
                }
            )
            if world["child"]:
                rows.append(
                    {
                        "Level": "R−1",
                        "ID": world_path + "/child",
                        "Tick": world["child"]["tick"],
                        "Ratio": world["child"]["ratio"],
                        "State": "Budgeted child",
                        "Branch of": "",
                    }
                )
    st.dataframe(rows, hide_index=True)


def _live_demo(run, metadata):
    state_key = f"live:{run}"
    if state_key not in st.session_state:
        st.session_state[state_key] = load_checkpoint(run / "checkpoint")
    controller = st.session_state[state_key]
    choices = [
        (engine["id"], world["id"])
        for engine in controller.tree()["engines"]
        for world in engine["worlds"]
    ]
    left, right = st.columns(2)
    with left:
        engine, world = st.selectbox("Controlled root", choices, format_func="/".join)
    with right:
        mode = st.selectbox("Branch randomness", ("matched", "independent"))
    selected = controller.world(engine, world)
    branch, pause, advance = st.columns(3)
    try:
        if branch.button("Fork root", width="stretch"):
            controller.fork(engine, world, "branch-" + uuid.uuid4().hex[:8], mode)
        if pause.button("Resume root" if selected.paused else "Pause root", width="stretch"):
            controller.set_paused(engine, world, not selected.paused)
            st.rerun()
        if advance.button("Advance one host tick", width="stretch"):
            controller.advance()
        with st.expander("Change law and clocks"):
            suffix = f"{run}:{engine}:{world}"
            with st.form("policy-" + suffix):
                threshold = st.slider(
                    "Repair threshold τ", 0.0, 1.0, selected.law.threshold, key=f"tau:{suffix}"
                )
                noise = st.slider("Noise p", 0.0, 1.0, selected.law.noise, key=f"noise:{suffix}")
                engine_ratio = st.number_input(
                    "Engine steps per host tick", 1, 8, controller.engine(engine).clock_ratio
                )
                root_ratio = st.number_input(
                    "Root steps per engine tick", 1, 8, selected.clock_ratio
                )
                if st.form_submit_button("Apply at host boundary"):
                    controller.set_law(engine, world, Law(threshold, noise))
                    controller.set_engine_ratio(engine, engine_ratio)
                    controller.set_world_ratio(engine, world, root_ratio)
    except ValueError as error:
        st.error(str(error))

    _demo_tree(controller.tree())
    lattice_col, log_col = st.columns([1, 1.2])
    with lattice_col:
        st.subheader("Current root state")
        st.plotly_chart(
            _lattice(selected.grid()), key="live-root", config={"displayModeBar": False}
        )
    with log_col:
        st.subheader("Controller audit")
        st.caption("The live session starts at the saved checkpoint. Changes stay in this session.")
        st.json(list(reversed(controller.audit()[-25:])), expanded=False)
        with st.expander("Recorded trace hierarchy"):
            st.json(metadata["catalog"])


def _e01_admin(run):
    revealed = run / "revealed" / "report.json"
    if not revealed.is_file():
        st.info("Assignments and event logs are sealed. Run predict and reveal from the CLI.")
        return None
    report = read_json(revealed)
    result = report["normalized"]
    st.subheader(f"E01 evaluation · {result['status']}")
    rates = [
        {
            "Arm": arm,
            "Detected": f"{row['detected']['count']}/{row['detected']['blocks']}",
            "Wilson 95%": "–".join(f"{bound:.1%}" for bound in row["detected"]["wilson_95"]),
            "Overrides": row["overrides"],
            "Missed events": row["missed_events"],
        }
        for arm, row in result["rates"].items()
    ]
    st.dataframe(rates, hide_index=True)
    assignments = report["assignment_reveal"]["mapping"]
    first, second = st.columns(2)
    with first:
        seed = st.selectbox("Paired seed block", sorted({sample["seed"] for sample in assignments}))
    with second:
        arm_pair = st.selectbox(
            "Paired arms", (("B", "C"), ("A", "D"), ("A", "B")), format_func=" / ".join
        )
    st.caption(result["source_attribution"])
    with st.expander("Evaluation receipts and selected block audit"):
        st.json(report["receipts"])
        events = read_json(run / "private" / "events.json")
        st.json(
            {
                sample["arm"]: events[sample["id"]]
                for sample in assignments
                if sample["seed"] == seed
            }
        )
    selected = {sample["arm"]: sample["id"] for sample in assignments if sample["seed"] == seed}
    return selected[arm_pair[0]], selected[arm_pair[1]]


def _manifest(run, experiment):
    public = run / "public"
    if experiment:
        return public_manifest(public)["samples"]
    data = read_json(public / "manifest.json", 32_768)
    samples = data["samples"]
    if not samples or any(re.fullmatch(r"trace-[0-9]{2}", sample) is None for sample in samples):
        raise ValueError("Invalid recorded demo trace")
    return samples


def main():
    root = Path(os.environ.get("MATRIX_RUNS_ROOT", "runs")).resolve()
    st.sidebar.header("Session")
    workspace = st.sidebar.radio("Workspace", ("Universe", "R0 scientist"), horizontal=True)
    role = st.sidebar.radio("View", ("Observer", "Administrator"))
    if workspace == "R0 scientist":
        from matrix_reality.science.panel import laboratory

        laboratory(root, role == "Administrator")
        return
    st.session_state["sci-running"] = False
    with st.sidebar:
        if role == "Administrator" and st.button("Run local demo", width="stretch"):
            with st.spinner("Recording a bounded demo…"):
                name = "demo-" + uuid.uuid4().hex[:8]
                simulate(None, root / name)
                st.session_state["run-name"] = name
        if role == "Administrator":
            _layer_controls(root)
        runs = _runs(root)
        selected = st.selectbox("Saved run", [path.name for path in runs], key="run-name")
        st.caption("Classical lattice simulation · Local workspace")
    st.title("MATRIX — Beyond Reality")
    if selected is None:
        st.info(
            "Choose Administrator → Run three layers to create a universe, or open a saved run."
        )
        return
    run = root / selected
    layers = (run / "layers.json").is_file()
    experiment = not layers and not (run / "demo.json").is_file()
    if experiment:
        revealed = role == "Administrator" and (run / "revealed" / "report.json").is_file()
        st.caption(
            "MATRIX-BR-E01 · Synthetic traces · "
            + ("Revealed evaluation" if revealed else "Blind view")
        )
    elif layers:
        if role == "Observer":
            st.caption("R0 sensor record · Readout errors can cause apparent repair violations.")
    else:
        st.caption("Demo · Synthetic traces · Explicit virtual clocks")
    try:
        samples = _manifest(run, experiment)
        paired = None
        if role == "Administrator":
            if layers:
                section = st.radio(
                    "Inspect", ("Layer dynamics", "Recorded traces"), horizontal=True
                )
                if section == "Layer dynamics":
                    _layer_view(run)
                    return
                _inspector(run, samples, experiment, sensor=True)
                return
            section = st.radio(
                "Inspect",
                ("Recorded traces", "E01 evaluation" if experiment else "Clocks and branches"),
                horizontal=True,
            )
            if section == "Clocks and branches":
                _live_demo(run, read_json(run / "admin.json"))
                return
            if section == "E01 evaluation":
                paired = _e01_admin(run)
                if paired is None:
                    return
        _inspector(run, samples, experiment, paired, sensor=layers)
    except (ValueError, KeyError, TypeError, OSError) as error:
        st.error(f"Cannot open this run. {error}")


if __name__ == "__main__":
    main()
