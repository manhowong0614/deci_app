"""Map gap -> recommended game -> unlock -> next unit through native page handlers."""
import json
import os
from pathlib import Path
import subprocess
from threading import Thread

from werkzeug.serving import make_server
from test_textbook_map import app, configure
from test_animal_games import Player, ORDINARY
from game_fixtures import BOOK, UNIT


def run(app, tmp_path, phase, answers, script="map-pages.cjs"):
    player = Player(app)
    bank = tmp_path / "answers.json"
    bank.write_text(json.dumps(answers), encoding="utf-8")
    server = make_server("127.0.0.1", 0, app, threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        env = dict(os.environ, DECI_TEST_BASE=f"http://127.0.0.1:{server.server_port}/deci/v1",
                   DECI_TEST_TOKEN=player.token, DECI_TEST_BOOK=BOOK, DECI_TEST_UNIT=UNIT,
                   DECI_TEST_ANSWERS=str(bank))
        subprocess.run(["node", str(Path(__file__).with_name(script)), phase], env=env, check=True, timeout=40)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


def test_gap_recommended_practice_unlock_and_reward_replay(app, tmp_path):
    configure(app, extras=True)
    run(app, tmp_path, "unlock", ORDINARY["R06"])


def test_mastery_no_hints_no_reward_and_three_stars(app, tmp_path):
    answers = configure(app, reserve=True)
    run(app, tmp_path, "mastery", answers)
