"""Local trusted dashboard. Public rendering takes a detached notebook alone."""

import uuid

import plotly.graph_objects as go
import streamlit as st

from ..files import digest_json, read_json
from .evaluate import evaluate, reveal
from .exchange import collaborate
from .lab import INSTRUMENTS, MODES, POLICIES, Case, Plan
from .study import NOTE, Study, public_note, restore

LIVE = "Live notebook"


def _saved(root):
    if not root.is_dir():
        return []
    return sorted(
        p.name for p in root.iterdir() if p.is_dir() and not p.is_symlink() and (p / NOTE).is_file()
    )


def _new(root, saved):
    with st.sidebar.expander("Experiment settings"):
        mode = st.selectbox("Research mode", MODES)
        topic = st.selectbox("Question", INSTRUMENTS) if mode == "GUIDED" else None
        peer = None
        if mode == "COLLABORATIVE":
            peer = st.selectbox(
                "Disclosed notebook",
                [
                    n
                    for n in saved
                    if (root / n / "disclosure" / "evaluation.json").is_file()
                    and set(public_note(root / n)["record"]["findings"]) == set(INSTRUMENTS)
                ],
            )
        policy = st.selectbox("Strategy", POLICIES, index=3, disabled=mode == "COLLABORATIVE")
        seed = st.number_input("Specimen seed", 0, 2147483647, 811)
        rounds = st.number_input("Batches per instrument", 3, 12, 6)
    if st.sidebar.button(
        "New scientist", width="stretch", disabled=st.session_state["sci-running"]
    ):
        if mode == "COLLABORATIVE":
            if not peer:
                raise ValueError("Disclose a sealed four-topic notebook before collaboration.")
            study = collaborate(seed, root / peer, root / peer / "disclosure", rounds)
        else:
            study = Study(Case.draw(seed), Plan(mode, policy, rounds, topic))
        _install(root, study)


def _install(root, study):
    prior = st.session_state.get("sci-live")
    if prior and not prior.complete and prior.broker.tick:
        _save(root, prior)
    st.session_state["sci-live"] = study
    st.session_state["sci-running"] = False
    st.session_state["sci-select"] = LIVE
    st.session_state.pop("sci-path", None)
    st.session_state.pop("sci-final", None)


def _save(root, study):
    name = "science-" + uuid.uuid4().hex[:12]
    study.save(root / name)
    st.session_state["sci-path"] = name


def _render(note):
    rec = note["record"]
    events = rec["events"]
    header = rec["inbox"]
    tag = (
        "Sealed" if rec["complete"] else "Running" if st.session_state["sci-running"] else "Paused"
    )
    st.caption(f"{header['mode']} · {header['policy']} · {tag} · Local synthetic measurements")
    if header["imported"]:
        st.warning("Contains disclosed peer forecasts. Ineligible for blind analysis.")
    a, b, c = st.columns(3)
    a.metric("Local tick", rec["tick"])
    b.metric("Experiments", f"{len(events)} / {header['budget']}")
    c.metric("Batches remaining", rec["remaining"])
    intent = rec["next"]
    if intent:
        plan = intent["protocol"]
        st.subheader(plan["contrast"]["question"])
        st.caption(
            f"Next {plan['purpose']} · Setting {intent['request']['setting']} · "
            f"Forecast {plan['expected']:.1%} · Model SD {plan['sd']:.1%}"
        )
        with st.expander("Preregistered experiment"):
            st.json(intent)
    else:
        st.subheader("Sealed results")
        st.caption(f"Notebook SHA-256 · {note['sha256']}")
    rows = []
    for topic, f in rec["findings"].items():
        rows.append(
            {
                "Instrument": topic,
                "Batches": f["experiments"],
                "Leading model": f["leading"],
                "Model weight": f"{f['symbolic_confidence']:.1%}",
                "Decision": f["decision"],
                "Signature": f["attribution"],
            }
        )
    st.dataframe(rows, hide_index=True)
    st.caption(
        "Model weight is conditional on the symbolic library. A signature identifies a response pattern."
    )
    chosen = st.radio("Inspect hypothesis", list(rec["findings"]), horizontal=True)
    finding = rec["findings"][chosen]
    left, right = st.columns([1.3, 1])
    with left:
        fig = go.Figure()
        fig.add_scatter(
            x=list(range(8)),
            y=finding["predictions"],
            name="Forecast",
            line={"color": "#39e2b2"},
            error_y={"type": "data", "array": finding["sd"]},
        )
        points = [e for e in events if e["request"]["instrument"] == chosen]
        if points:
            fig.add_scatter(
                x=[e["request"]["setting"] for e in points],
                y=[e["response"]["count"] / e["response"]["trials"] for e in points],
                mode="markers",
                marker={"color": "#f6b969", "size": 10},
                name="Observed",
            )
        if header["imported"]:
            fig.add_scatter(
                x=list(range(8)),
                y=header["peer_forecasts"][chosen],
                name="Peer",
                line={"dash": "dot"},
            )
        fig.update_layout(
            height=280,
            margin={"l": 5, "t": 15, "b": 5, "r": 5},
            legend={"orientation": "h"},
            xaxis_title="Local setting",
            yaxis_range=[-0.1, 1.1],
        )
        st.plotly_chart(fig, key="sci-curve", config={"displayModeBar": False})
    with right:
        st.write(finding["question"])
        st.caption(
            f"Null model · {finding['null']}  |  Log Bayes factor · {finding['symbolic_log_bf']:.3f}"
        )
        st.caption(f"Empirical model weight · {finding['empirical_weight']:.1%}")
        st.write(finding["limitation"])
        st.caption(finding["next"])
        if header["imported"]:
            st.write(finding["peer_check"]["criticism"])
    if events:
        with st.expander("Measurement history"):
            st.dataframe(
                [
                    {
                        "Tick": e["response"]["tick"],
                        "Topic": e["request"]["instrument"],
                        "Purpose": e["protocol"]["purpose"],
                        "Setting": e["request"]["setting"],
                        "Expected": round(e["protocol"]["expected"], 4),
                        "Count": e["response"]["count"],
                        "Trials": e["response"]["trials"],
                    }
                    for e in events
                ],
                hide_index=True,
            )
    with st.expander("Research notebook"):
        st.json(note, expanded=False)


def _disclosure(path, study):
    dest = path / "disclosure"
    if not dest.exists() and st.button("Reveal operator evaluation"):
        reveal(study, dest)
    if dest.exists():
        report = read_json(dest / "evaluation.json")
        if digest_json(evaluate(study)) != digest_json(report):
            raise ValueError("Evaluation mismatch")
        with st.expander("Operator only · ground truth and test scores"):
            st.json(study.state()["case"])
            st.json(report, expanded=False)


def laboratory(root, admin):
    st.title("R0 scientist")
    state = st.session_state
    state.setdefault("sci-running", False)
    try:
        saved = _saved(root)
        if "sci-pending" in state:
            _install(root, state.pop("sci-pending"))
        if admin:
            _new(root, saved)
        active = state.get("sci-live")
        options = ([LIVE] if active else []) + saved
        if not options:
            st.info("Choose Administrator and New scientist to start a local notebook.")
            return
        selected = st.sidebar.selectbox(
            "Notebook", options, key="sci-select", disabled=state["sci-running"]
        )
        if selected != LIVE:
            if admin:
                loaded = restore(root / selected)
                if loaded.complete:
                    _disclosure(root / selected, loaded)
                elif st.button("Resume checkpoint"):
                    state["sci-pending"] = loaded
                    st.rerun()
            _render(public_note(root / selected))
            return
        if admin and not active.complete:
            run, one, save = st.columns(3)
            if run.button(
                "Pause" if state["sci-running"] else "Run automatically",
                width="stretch",
                type="primary",
            ):
                state["sci-running"] = not state["sci-running"]
                st.rerun()
            if one.button("One experiment", disabled=state["sci-running"], width="stretch"):
                active.advance(1)
            if save.button("Save and pause", width="stretch"):
                state["sci-running"] = False
                _save(root, active)
                st.success("Checkpoint saved · " + state["sci-path"])

        @st.fragment(run_every=1.0 if state["sci-running"] else None)
        def live():
            if state["sci-running"] and not active.complete:
                active.advance(1)
            if active.complete and state["sci-running"]:
                state["sci-running"] = False
                st.rerun()
            _render(active.notebook())

        live()
        if active.complete:
            if state.get("sci-final") != active.notebook()["sha256"]:
                _save(root, active)
                state["sci-final"] = active.notebook()["sha256"]
            st.caption("Saved · " + state["sci-path"])
            if admin:
                _disclosure(root / state["sci-path"], active)
    except (ValueError, TypeError, KeyError, OSError) as exc:
        state["sci-running"] = False
        st.error(f"Cannot operate this notebook. {exc}")
