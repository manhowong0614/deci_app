"""Native lottery controls against the real backend with isolated accounts."""
import os
from pathlib import Path
import subprocess
from threading import Thread

from werkzeug.serving import make_server
from deci import lottery
from test_animal_games import Player, app  # noqa: F401


def test_lottery_wallet_and_replay(app, monkeypatch):
    monkeypatch.setattr(lottery, 'randbelow', lambda scale: 9200)
    player, other = Player(app), Player(app, 2)
    server = make_server('127.0.0.1', 0, app, threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        env = dict(os.environ, DECI_TEST_BASE=f'http://127.0.0.1:{server.server_port}/deci/v1',
                   DECI_TEST_TOKEN=player.token, DECI_TEST_TOKEN_TWO=other.token)
        subprocess.run(['node', str(Path(__file__).with_name('lottery-flow.cjs'))],
                       env=env, check=True, timeout=60)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
