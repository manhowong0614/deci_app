"""Cross-process test: real mini-program page handlers -> HTTP -> Flask -> SQLite."""
import json
import os
from pathlib import Path
import secrets
import subprocess
from threading import Thread
from uuid import uuid4

from werkzeug.serving import make_server
from sqlalchemy import text

from app import create_app
from deci import store
from deci.api import signer
from deci.identity import Learner, Operator
from ext import db


def test_published_textbook_learning_loop(tmp_path, monkeypatch):
    app = create_app(dict(
        TESTING=True, SECRET_KEY=secrets.token_hex(32),
        SQLALCHEMY_DATABASE_URI=f"sqlite:///{tmp_path / 'learner.db'}",
        DECI_WECHAT_APP_ID="", DECI_WECHAT_APP_SECRET="",
    ))
    clock = [1780000000]
    monkeypatch.setattr(store, "now", lambda: clock[0])
    with app.app_context():
        db.create_all()
        db.session.execute(text("CREATE TABLE deci_vocab_book (book_id INTEGER PRIMARY KEY, book_slug TEXT, title_zh TEXT, cover_url TEXT)"))
        learner = Learner(nickname="教材闭环测试")
        operator = Operator(email="publisher@example.invalid", password_hash="unused")
        db.session.add_all([learner, operator])
        db.session.commit()
        student_token = signer().dumps(dict(id=learner.id, role="learner"))
        publisher_token = signer().dumps(dict(id=operator.id, role="publisher"))

    words = dict(archipelago="群岛", isthmus="地峡", plateau="高原", estuary="河口",
                 tributary="支流", watershed="分水岭", lagoon="潟湖", glacier="冰川",
                 peninsula="半岛", delta="三角洲")
    book_id = "geography-" + uuid4().hex
    draft = dict(expected_revision=0, stage="senior", volume="测试册", edition="地理词汇",
                 grade="高中", units=[dict(id="basics", name="基础", words=[dict(en="land", zh="陆地")]), dict(id="terrain", name="地貌",
                 words=[dict(en=en, zh=zh) for en, zh in words.items()])])
    client = app.test_client()

    def publish(action, method, body):
        response = client.open(f"/deci/v1/admin/books/{book_id}/{action}", method=method,
                               json=body, headers={"Authorization": "Bearer " + publisher_token,
                                                   "Idempotency-Key": uuid4().hex})
        assert response.status_code == 200, response.json
        return response.json

    revision = publish("draft", "PUT", draft)["revision"]
    student_headers = {"Authorization": "Bearer " + student_token}
    assert book_id not in [b["id"] for b in client.get("/deci/v1/books", headers=student_headers).json["items"]]
    published = publish("publish", "POST", {"expected_revision": revision})
    assert published["units"][1]["groups"] == 2

    server = make_server("127.0.0.1", 0, app, threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        env = dict(os.environ, DECI_TEST_BASE=f"http://127.0.0.1:{server.server_port}/deci/v1",
                   DECI_TEST_TOKEN=student_token, DECI_TEST_BOOK=book_id,
                   DECI_TEST_WORDS=json.dumps(words))
        for phase in ("learn", "review"):
            subprocess.run(["node", str(Path(__file__).with_name("textbook-flow.cjs")), phase],
                           env=env, check=True, timeout=90)
            clock[0] += 86400
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
