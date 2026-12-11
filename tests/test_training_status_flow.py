"""Student-facing wait, coverage, correction and retained unlock states over real APIs."""
from datetime import date, timedelta
import pytest
from flask import g
from test_textbook_map import app, configure
from test_animal_games import Player, ORDINARY
from game_fixtures import BOOK, UNIT
from deci import store
from deci.challenge_release import CATALOG
from deci.challenge_progress import today
from ext import db
from test_map_pages import run


@pytest.mark.parametrize("phase", ["wait", "coverage", "correction", "retained"])
def test_student_next_step_and_coverage(app, tmp_path, phase):
    configure(app, extras=True)
    with app.app_context():
        g.owner = "learner:1"
        content = store.get("game_edition", [BOOK, UNIT], owner=CATALOG)
        target = next(w["id"] for w in content["words"] if w["headword"] == "borrow")
        p = store.get("unit_progress", [BOOK, UNIT])
        if phase == "wait":
            p["history"][target]["contrast"]["due"] = (date.fromisoformat(today()) + timedelta(days=1)).isoformat()
        elif phase == "correction":
            p["history"][target]["contrast"] = dict(level="R0", due=today())
        elif phase == "coverage":
            for word in content["words"]:
                for form in word["forms"]:
                    if form["game"] == "R06":
                        form["available"] = False
            store.put("game_edition", [BOOK, UNIT], content, owner=CATALOG)
        store.put("unit_progress", [BOOK, UNIT], p)
        db.session.commit()
    if phase == "retained":
        player = Player(app)
        round_ = player.call("rounds", dict(source="map", book_id=BOOK, unit_id=UNIT))
        player.settle(player.action(round_, answer=ORDINARY["R06"])["round"])
        round_ = player.start("R06")
        player.action(round_, answer={"fields": {"first": "lend", "second": "lend"}})
        player.settle(player.action(round_, "reveal")["round"])
    run(app, tmp_path, phase, ORDINARY["R06"], script="training-status-flow.cjs")
