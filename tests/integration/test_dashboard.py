from pathlib import Path

import pytest

pytestmark = pytest.mark.dashboard


def test_interactive_demo_end_to_end(monkeypatch, tmp_path):
    pytest.importorskip("streamlit")
    from streamlit.testing.v1 import AppTest

    monkeypatch.setenv("MATRIX_RUNS_ROOT", str(tmp_path))
    script = Path(__file__).parents[2] / "src" / "matrix_reality" / "dashboard.py"
    app = AppTest.from_file(str(script), default_timeout=45).run()
    assert not app.exception
    assert not app.button
    next(radio for radio in app.radio if radio.label == "View").set_value("Administrator").run()
    app.button[0].click().run()
    assert not app.exception
    assert [chart.type for chart in app.get("plotly_chart")] == ["plotly_chart"] * 3
    next(slider for slider in app.slider if slider.label == "Local tick").set_value(4).run()
    assert app.metric[3].label == "Cumulative S"
    assert app.metric[3].value == "0"
    next(radio for radio in app.radio if radio.label == "Inspect").set_value(
        "Clocks and branches"
    ).run()
    assert not app.exception
    next(button for button in app.button if button.label == "Fork root").click().run()
    next(button for button in app.button if button.label == "Advance one host tick").click().run()
    table = app.dataframe[0].value
    assert any("branch-" in name for name in table["ID"])
    assert app.metric[0].value == "25"
    next(button for button in app.button if button.label == "Pause root").click().run()
    app.run()
    next(button for button in app.button if button.label == "Resume root").click().run()
    assert not app.exception
    next(radio for radio in app.radio if radio.label == "View").set_value("Observer").run()
    assert not app.exception and not app.button


def test_three_layers_and_sensor_views(monkeypatch, tmp_path):
    pytest.importorskip("streamlit")
    from streamlit.testing.v1 import AppTest

    monkeypatch.setenv("MATRIX_RUNS_ROOT", str(tmp_path))
    script = Path(__file__).parents[2] / "src" / "matrix_reality" / "dashboard.py"
    app = AppTest.from_file(str(script), default_timeout=45).run()

    def select(items, label):
        return next(item for item in items if item.label == label)

    select(app.radio, "View").set_value("Administrator").run()
    select(app.text_input, "R+2 pulse ticks").set_value("1,1").run()
    select(app.button, "Run three layers").click().run()
    assert app.error and not list(tmp_path.iterdir())
    select(app.text_input, "R+2 pulse ticks").set_value("2,7,8").run()
    select(app.selectbox, "Sensor").select("Ideal").run()
    select(app.button, "Run three layers").click().run()
    assert not app.exception and not app.error
    assert [metric.value for metric in app.metric] == ["3", "6", "12"]
    select(app.slider, "Completed host ticks").set_value(24).run()
    assert [metric.value for metric in app.metric] == ["24", "48", "96"]
    select(app.radio, "Lattice view").set_value("Sensor errors").run()
    assert any("0 of 1024 sensor cells" in text.value for text in app.caption)
    select(app.radio, "View").set_value("Observer").run()
    assert not app.button and not app.exception and not app.error
    assert [s.label for s in app.slider] == ["Local tick"]
    assert not app.dataframe and not app.json
    assert len(app.get("plotly_chart")) == 3


def test_science_dashboard_checkpoint_and_privileged_view(monkeypatch, tmp_path):
    pytest.importorskip("streamlit")
    from streamlit.testing.v1 import AppTest

    monkeypatch.setenv("MATRIX_RUNS_ROOT", str(tmp_path))
    script = Path(__file__).parents[2] / "src" / "matrix_reality" / "dashboard.py"
    app = AppTest.from_file(str(script), default_timeout=45).run()

    def item(widgets, label):
        assert not app.error and not app.exception
        return next(w for w in widgets if w.label == label)

    item(app.radio, "Workspace").set_value("R0 scientist").run()
    assert not app.button
    item(app.radio, "View").set_value("Administrator").run()
    item(app.selectbox, "Research mode").select("GUIDED").run()
    item(app.selectbox, "Question").select("pulse").run()
    item(app.number_input, "Batches per instrument").set_value(3).run()
    item(app.button, "New scientist").click().run()
    assert [m.value for m in app.metric] == ["0", "0 / 3", "3"]
    item(app.button, "One experiment").click().run()
    item(app.button, "Save and pause").click().run()
    path = next(tmp_path.iterdir())
    app.run()
    item(app.selectbox, "Notebook").select(path.name).run()
    item(app.button, "Resume checkpoint").click().run()
    assert [m.value for m in app.metric] == ["3", "1 / 3", "2"]
    item(app.button, "Run automatically").click().run()
    app.run()
    assert [m.value for m in app.metric] == ["9", "3 / 3", "0"]
    item(app.button, "Reveal operator evaluation").click().run()
    assert any("ground truth" in e.label for e in app.expander)
    item(app.radio, "View").set_value("Observer").run()
    assert not app.button and not app.error and not app.exception
    assert all("ground truth" not in e.label for e in app.expander)
    assert all('"seed"' not in str(blob.value) for blob in app.json)
    assert len(app.get("plotly_chart")) == 1
