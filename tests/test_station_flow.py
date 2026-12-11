"""Station UI handlers, a real signed learner and isolated Flask transactions."""
import json
import os
from pathlib import Path
import subprocess
from threading import Thread

from flask import jsonify
from werkzeug.serving import make_server
from test_station import app, at, setup_learned, answer_for, snapshot  # isolated backend fixture
from test_animal_games import Player
from deci import station
from deci.station_catalog import solutions
from game_fixtures import BOOK, UNIT


def test_free_training_alone_grants_adoption_and_practice_story(app, monkeypatch):
    player = Player(app)
    at(monkeypatch, "2026-12-08T10:00:00")
    server = make_server("127.0.0.1", 0, app, threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        subprocess.run(["node", str(Path(__file__).with_name("station-flow.cjs")), "free-eligibility"],
                       env=dict(os.environ, DECI_TEST_BASE=f"http://127.0.0.1:{server.server_port}/deci/v1",
                                DECI_TEST_TOKEN=player.token, DECI_TEST_BOOK=BOOK, DECI_TEST_UNIT=UNIT),
                       check=True, timeout=40)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


def test_station_learning_growth_project_loop(app, tmp_path, monkeypatch):
    player = Player(app)
    at(monkeypatch, "2026-12-01T10:00:00")

    # Test-only answer channel on this ephemeral app, never installed in the product.
    @app.get("/_qa/station-answer/<sid>")
    def answer(sid):
        s = station.session_view(snapshot(app, station.SESSION, sid), snapshot(app, station.STATION, "lili"))
        if s["kind"] == "task":
            return jsonify(solutions(station.CATALOG[s["task_id"]])[0])
        return jsonify(answer_for(app, s))

    server = make_server("127.0.0.1", 0, app, threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    env = dict(os.environ, DECI_TEST_BASE=f"http://127.0.0.1:{server.server_port}/deci/v1",
               DECI_TEST_TOKEN=player.token, DECI_TEST_BOOK=BOOK, DECI_TEST_UNIT=UNIT)

    def run(phase):
        subprocess.run(["node", str(Path(__file__).with_name("station-flow.cjs")), phase], env=env, check=True, timeout=40)

    try:
        run("eligibility")  # Real R01 settlement, not the setup fixture, grants adoption.
        setup_learned(app, tasks=True, formal=True)
        for day in range(1, 10):
            at(monkeypatch, f"2026-12-{day:02d}T10:00:00")
            run("story")
        run("task1")
        at(monkeypatch, "2026-12-10T10:00:00")
        run("task2")
        at(monkeypatch, "2026-12-11T10:00:00")
        run("task3")
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
