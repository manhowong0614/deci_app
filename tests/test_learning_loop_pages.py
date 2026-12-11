"""Native learning, wallet, equipment and report controls against isolated storage."""
from datetime import datetime
import os
from pathlib import Path
import subprocess
from threading import Thread

from flask import g
from werkzeug.serving import make_server

from deci import store as s
from deci.learning_activity import ZONE
from deci.challenge_release import CATALOG
from ext import db
from game_fixtures import BOOK, UNIT
from test_animal_games import Player, app  # noqa: F401


def test_learning_loop_pages(app, monkeypatch):
    clock = [int(datetime(2026, 12, 3, 12, tzinfo=ZONE).timestamp())]
    monkeypatch.setattr(s, 'now', lambda: clock[0])
    with app.app_context():
        g.owner = 'learner:1'
        profile = s.profile()
        profile.update(balance=200, stage='senior', books={'senior': BOOK})
        s.save_profile(profile)
        edition = s.get("game_edition", [BOOK, UNIT], owner=CATALOG)
        for word in edition["words"]:
            if word["headword"] in {"book", "map", "receive"}:
                word["word_tier"] = "core"
        s.put("game_edition", [BOOK, UNIT], edition, owner=CATALOG)
        db.session.commit()
    player, other = Player(app), Player(app, 2)
    server = make_server('127.0.0.1', 0, app, threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        env = dict(os.environ, DECI_TEST_BASE=f'http://127.0.0.1:{server.server_port}/deci/v1',
                   DECI_TEST_TOKEN=player.token, DECI_TEST_TOKEN_TWO=other.token,
                   DECI_TEST_BOOK=BOOK, DECI_TEST_UNIT=UNIT)
        script = str(Path(__file__).with_name('learning-loop-flow.cjs'))
        subprocess.run(['node', script], env=env, check=True, timeout=60)
        clock[0] += 8 * 86400
        subprocess.run(['node', script], env=dict(env, DECI_LOOP_PHASE='expired'), check=True, timeout=30)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
