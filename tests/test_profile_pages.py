"""Account pages against isolated storage and mocked WeChat identity exchange."""
import os
from pathlib import Path
import subprocess
from threading import Thread

from cryptography.fernet import Fernet
from flask import g
from werkzeug.serving import make_server

from deci import api as auth, store as s, learning_reminders
from deci.accounts import day
from ext import db
from test_animal_games import app  # noqa: F401
from test_station import setup_learned


def test_profile_account_pages(app, monkeypatch):
    setup_learned(app, tasks=True)
    app.config.update(DECI_REMINDER_TEMPLATE='fixture-template',
                      DECI_REMINDER_DATA='{"thing1":"继续学习"}',
                      DECI_CONFIG_KEY=Fernet.generate_key())
    monkeypatch.setattr(auth, 'exchange', lambda code: s.digest(['profile', code]))
    monkeypatch.setattr(learning_reminders, 'wechat_openid', lambda code: ('profile', code))
    with app.app_context():
        for uid, code in ((1, 'first'), (2, 'second')):
            db.session.add(s.DeciIdentity(subject=s.digest(['profile', code]), learner_id=uid))
        g.owner = 'learner:1'
        s.put('attendance', day(), dict(day=day()))
        db.session.commit()
    server = make_server('127.0.0.1', 0, app, threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        env = dict(os.environ, DECI_TEST_BASE=f'http://127.0.0.1:{server.server_port}/deci/v1')
        subprocess.run(['node', str(Path(__file__).with_name('profile-flow.cjs'))],
                       env=env, check=True, timeout=60)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
