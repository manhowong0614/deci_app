"""Library -> reveal -> resume -> schedule through the native mini-program handlers."""

from flask import g

from deci import spaced_cards, store as s
from ext import db
from test_animal_games import app  # noqa: F401
from test_lottery import time_at
from test_map_pages import run


def test_spaced_review_page_round_trip(app, tmp_path, monkeypatch):
    monkeypatch.setattr(s, "now", lambda: time_at("2026-12-08T14:00:00"))
    with app.app_context():
        g.owner = "learner:1"
        spaced_cards.note_practice(dict(sense_id="scene:quiet", en="quiet", zh="安静"), False, s.now())
        db.session.commit()
    run(app, tmp_path, "spaced", {}, script="spaced-review-flow.cjs")
