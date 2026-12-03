"""Run current mini-program handlers against an isolated sibling Flask backend."""
import json
import os
from pathlib import Path
import subprocess
import sys
from threading import Thread

BACKEND = Path(os.environ.get("DECI_BACKEND", Path(__file__).resolve().parents[2] / "deci_manage"))
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(BACKEND / "tests"))
from test_animal_games import app  # shared isolated DB and reviewed 24-game fixtures
from deci.api import signer
from deci import store as s
from deci.challenge_release import CATALOG
from ext import db
from game_fixtures import forms, BOOK, UNIT
from werkzeug.serving import make_server


def test_all_24_game_pages(app, tmp_path):
    with app.app_context():
        token = signer().dumps(dict(role="learner", id=1))
        edition = s.get("game_edition", [BOOK, UNIT], owner=CATALOG)
        # This scenario covers all game rules on their existing normal fixtures.
        for word in edition["words"]:
            word["word_tier"] = "core"
        s.put("game_edition", [BOOK, UNIT], edition, owner=CATALOG)
        db.session.commit()
    bank = tmp_path / "forms.json"
    bank.write_text(json.dumps(forms()), encoding="utf-8")
    server = make_server("127.0.0.1", 0, app, threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        env = dict(os.environ, DECI_TEST_BASE=f"http://127.0.0.1:{server.server_port}/deci/v1",
                   DECI_TEST_TOKEN=token, DECI_TEST_BOOK=BOOK, DECI_TEST_UNIT=UNIT,
                   DECI_TEST_FORMS=str(bank))
        subprocess.run(["node", str(Path(__file__).with_name("training-24.cjs"))], env=env, check=True, timeout=90)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
