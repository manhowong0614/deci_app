"""A real published unit with only easy R01 forms must remain playable."""
from copy import deepcopy
import os
from pathlib import Path
import subprocess
from threading import Thread

from flask import g
from werkzeug.serving import make_server
from deci import store as s
from deci.challenge_progress import edition
from deci.challenge_release import CATALOG
from ext import db
from game_fixtures import BOOK, UNIT
from test_animal_games import Player, app  # noqa: F401
from test_map_pages import run


def test_easy_only_training_entry(app):
    player = Player(app)
    with app.app_context():
        g.owner = 'learner:1'
        content = deepcopy(edition(BOOK, UNIT))
        for word in content['words']:
            if any(form['game'] == 'R01' for form in word['forms']):
                word['word_tier'] = 'basic'
            for form in word['forms']:
                if form['game'] == 'R01':
                    form['difficulty'] = 'easy'
        s.put('game_edition', [BOOK, UNIT], content, owner=CATALOG)
        db.session.commit()
    server = make_server('127.0.0.1', 0, app, threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        env = dict(os.environ, DECI_TEST_BASE=f'http://127.0.0.1:{server.server_port}/deci/v1',
                   DECI_TEST_TOKEN=player.token, DECI_TEST_BOOK=BOOK, DECI_TEST_UNIT=UNIT)
        subprocess.run(['node', str(Path(__file__).with_name('training-entry-flow.cjs'))],
                       env=env, check=True, timeout=45)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


def test_select_textbook_and_directly_enter_selected_game(app, tmp_path):
    with app.app_context():
        g.owner = 'learner:1'
        p = s.profile()
        p.update(stage='senior', books={}, units={})
        s.save_profile(p)
        content = deepcopy(edition(BOOK, UNIT))
        for word in content['words']:
            if any(f['game'] == 'H04' for f in word['forms']):
                word['word_tier'] = 'basic'
                for form in word['forms']:
                    if form['game'] == 'H04':
                        form['difficulty'] = 'easy'
        s.put('game_edition', [BOOK, UNIT], content, owner=CATALOG)
        db.session.commit()
    run(app, tmp_path, 'material', {}, script='training-material-flow.cjs')
