"""Exercise V2 mini-program page handlers over HTTP against an isolated learner."""
import json
import os
from pathlib import Path
import secrets
import re

from flask import request
from sqlalchemy import text
import subprocess
from threading import Thread

from werkzeug.serving import make_server

from app import create_app
from deci import store
from deci import api as auth
from deci.api import signer, SPEC
from deci.catalog import CHAPTERS
from deci.dictionary import CHILDREN
from deci.qa.module_one import unit_fixture, seed_catalog
from deyan.models import Learner, Operator
from ext import db


def test_training_v2_pages(tmp_path, monkeypatch):
    app = create_app(dict(TESTING=True, DECI_AUDIO_BASE_URL="https://audio.example.test", SECRET_KEY=secrets.token_hex(32),
                          SQLALCHEMY_DATABASE_URI=f"sqlite:///{tmp_path / 'test.db'}"))
    clock = [1780000000]
    monkeypatch.setattr(store, "now", lambda: clock[0])
    # Only the external WeChat exchange is replaced in this isolated test.
    monkeypatch.setattr(auth, "exchange", lambda code: store.digest(code))
    observed = set()

    @app.after_request
    def record_operation(response):
        if response.status_code // 100 == 2 and request.path.startswith("/deci/v1/"):
            route = re.sub(r"<([^>]+)>", r"{\1}", request.url_rule.rule).removeprefix("/deci/v1")
            observed.add((request.method.lower(), route))
        return response

    with app.app_context():
        db.create_all()
        learner = Learner(nickname="V2 页面联调")
        db.session.add(learner)
        db.session.commit()
        operator = Operator(email="content@example.invalid", password_hash="unused")
        db.session.add(operator)
        db.session.flush()
        editor = signer().dumps(dict(id=operator.id, role="editor"))
        publisher = signer().dumps(dict(id=operator.id, role="publisher"))
        db.session.execute(text("CREATE TABLE deci_vocab_book (book_id INTEGER PRIMARY KEY, book_slug TEXT, title_zh TEXT, cover_url TEXT)"))
        db.session.execute(text("CREATE TABLE deci_vocab_word (word_id INTEGER PRIMARY KEY, book_slug TEXT, word_slug TEXT, headword TEXT, phonetic_us TEXT, phonetic_uk TEXT, memory_hint TEXT)"))
        db.session.execute(text("INSERT INTO deci_vocab_book VALUES (1,'geo','地理词书','')"))
        db.session.execute(text("INSERT INTO deci_vocab_word VALUES (1,'geo','geo-lagoon','lagoon','','','')"))
        for table, fields in CHILDREN.items():
            columns = ", ".join(f"{name.strip()} TEXT" for name in fields.split(","))
            db.session.execute(text(f"CREATE TABLE deci_vocab_{table} ({table}_id INTEGER PRIMARY KEY, word_slug TEXT, {columns})"))
        db.session.execute(text("INSERT INTO deci_vocab_translation VALUES (1,'geo-lagoon','n.','潟湖','')"))
        db.session.execute(text("INSERT INTO deci_vocab_book VALUES (2,'CET4_1','四级必备词','')"))
        db.session.execute(text("INSERT INTO deci_vocab_word VALUES (2,'CET4_1','cet4-dialogue','dialogue','','','')"))
        db.session.execute(text("INSERT INTO deci_vocab_translation VALUES (2,'cet4-dialogue','n.','对话','')"))
        db.session.execute(text("""INSERT INTO deci_vocab_book VALUES
            (3,'PEPChuZhong8_1','人教版初中英语-八年级上册',''),
            (4,'PEPChuZhong8_2','人教版初中英语-八年级下册',''),
            (5,'PEPChuZhong9_1','人教版初中英语-九年级全册','')"""))
        db.session.execute(text("""INSERT INTO deci_vocab_word VALUES
            (3,'PEPChuZhong8_1','pep-eight','river','','',''),
            (4,'PEPChuZhong9_1','pep-nine','lake','','','')"""))
        for table in ("deci_vocab_word", "deci_vocab_sentence"):
            for column in ("audio_oss_key", "audio_format", "audio_locale"):
                db.session.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} TEXT"))
        db.session.execute(text("UPDATE deci_vocab_word SET audio_oss_key='words/dialogue.mp3' WHERE word_id=2"))
        db.session.execute(text("INSERT INTO deci_vocab_sentence (sentence_id,word_slug,sentence_en,gloss_zh,audio_oss_key) VALUES (1,'geo-lagoon','A lagoon.','一个潟湖。','sentences/lagoon.mp3')"))
        sample = unit_fixture("module-1")["words"][0]
        db.session.execute(text("INSERT INTO deci_vocab_book VALUES (6,'unit-audio','单元练习录音','')"))
        db.session.execute(text("INSERT INTO deci_vocab_word (word_id,book_slug,word_slug,headword,audio_oss_key) VALUES (:id,'unit-audio','qa-word',:word,'words/unit.mp3')"),
                           {"id": sample["source_word_id"], "word": sample["headword"]})
        seed_catalog()
        db.session.commit()
        token = signer().dumps(dict(id=learner.id, role="learner"))
    client = app.test_client()
    headers = {"Authorization": "Bearer " + token}
    cursor, counts = "0", {}
    while cursor is not None:
        page = client.get("/deci/v1/dictionary/books", query_string={"limit": 2, "cursor": cursor}, headers=headers)
        assert page.status_code == 200
        counts.update({b["book_slug"]: b["word_count"] for b in page.json["items"]})
        cursor = page.json["next_cursor"]
    assert counts == {"unit-audio": 1, "geo": 1, "CET4_1": 1, "PEPChuZhong8_1": 1, "PEPChuZhong8_2": 0, "PEPChuZhong9_1": 1}
    empty = client.put("/deci/v1/me/book", json={"book_id": None, "dictionary_slug": "PEPChuZhong8_2"},
                       headers={**headers, "Idempotency-Key": secrets.token_hex(16)})
    assert (empty.status_code, empty.json["code"]) == (409, "EMPTY_BOOK")
    # Answers from the approved QA bank exist only in the test driver.
    forms = {f["id"]: f for word in unit_fixture("module-1")["words"] for f in word["forms"]}
    bank = tmp_path / "forms.json"
    bank.write_text(json.dumps(forms))
    server = make_server("127.0.0.1", 0, app, threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        env = dict(os.environ, DECI_TEST_TOKEN=token, DECI_TEST_BASE=f"http://127.0.0.1:{server.server_port}/deci/v1",
                   DECI_TEST_FORMS=str(bank), DECI_TEST_EDITOR=editor, DECI_TEST_PUBLISHER=publisher,
                   DECI_TEST_MYSTERY=json.dumps(CHAPTERS["primary-1"]["mystery"]))
        for phase in ("play", "review"):
            subprocess.run(["node", str(Path(__file__).with_name("training-v2.cjs")), phase],
                           check=True, env=env, timeout=120)
            subprocess.run(["node", str(Path(__file__).with_name("contract-scenes.cjs")),
                            "core" if phase == "play" else "next"], check=True, env=env, timeout=120)
            clock[0] += 86400
        required = {(method, path) for path, methods in SPEC["paths"].items() for method in methods}
        assert required <= observed, f"Missing successful page requests: {required - observed}"
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
