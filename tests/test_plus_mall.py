import os
from pathlib import Path
import subprocess
from threading import Thread
from uuid import uuid4

import pytest
from flask import g
from werkzeug.serving import make_server

from app import create_app
from deci import store as s
from deci.identity import Learner
from ext import db
from deci.challenge_progress import today
from test_animal_games import Player, app  # noqa: F401


@pytest.fixture
def plus_app(tmp_path):
    app = create_app({"TESTING": True, "SECRET_KEY": "isolated-mall-test" * 4,
                      "SQLALCHEMY_DATABASE_URI": "sqlite:///" + str(tmp_path / "mall.db")})
    assert app.test_cli_runner().invoke(args=["init-deci"]).exit_code == 0
    with app.app_context():
        db.session.add_all([Learner(nickname="one"), Learner(nickname="two")])
        db.session.commit()
        g.owner = "learner:1"
        profile = s.profile()
        profile["balance"] = 23
        s.save_profile(profile)
        s.put("word", "book", dict(sense_id="book", seen=1, misses=2, en="book", zh="书"))
        g.owner = "learner:2"
        profile = s.profile()
        profile["balance"] = 7
        s.save_profile(profile)
        db.session.commit()
    return app


def request(player, path, method="GET", status=200, key=None):
    response = player.client.open("/deci/v1" + path, method=method,
                                  json={} if method == "POST" else None,
                                  headers={"Authorization": "Bearer " + player.token,
                                           "Idempotency-Key": key or uuid4().hex})
    assert response.status_code == status, response.get_json()
    return response.get_json()


def test_pages(plus_app):
    player = Player(plus_app)
    funded = Player(plus_app, 2)
    with plus_app.app_context():
        g.owner = "learner:2"
        profile = s.profile()
        profile["balance"] = 500
        s.save_profile(profile)
        db.session.commit()
    server = make_server("127.0.0.1", 0, plus_app, threaded=True)
    runner = Thread(target=server.serve_forever, daemon=True)
    runner.start()
    try:
        subprocess.run(["node", str(Path(__file__).with_name("mall-contract.cjs"))],
                       env=dict(os.environ, DECI_TEST_BASE=f"http://127.0.0.1:{server.server_port}/deci/v1",
                                DECI_TEST_TOKEN=player.token, DECI_TEST_FUNDED_TOKEN=funded.token), check=True, timeout=35)
    finally:
        server.shutdown()
        server.server_close()
        runner.join()


def test_mall_insufficient_no_words_permanent_and_expired(plus_app, monkeypatch):
    clock = [s.now()]
    monkeypatch.setattr(s, "now", lambda: clock[0])
    p = Player(plus_app, 2)
    request(p, "/shop/goods/ball/buy", "POST", 409)
    assert request(p, "/wallet")["balance"] == 7
    with plus_app.app_context():
        g.owner = "learner:2"
        profile = s.profile()
        profile["balance"] = 78
        s.save_profile(profile)
        db.session.commit()
    assert request(p, "/shop/goods/mint/buy", "POST")["debit"] == 60
    assert request(p, "/shop/goods/mint/buy", "POST")["debit"] == 0
    assert request(p, "/shop/goods/recall/buy", "POST", 409)["code"] == "NO_PRACTICE_WORDS"
    request(p, "/shop/goods/recall/use", "POST", 409)
    assert request(p, "/wallet")["balance"] == 18
    request(p, "/me/trial", "POST")
    request(p, "/shop/goods/aurora/use", "POST")
    assert request(p, "/shop/plus/toy", "POST")["count"] == 1
    assert request(p, "/shop/plus/toy", "POST")["count"] == 1
    clock[0] += 8 * 86400
    view = request(p, "/shop/goods")
    assert view["trial_used"] and not view["plus"] and view["looks"] == {}
    assert {x["id"]: x["count"] for x in view["items"]}["recall"] == 0
    request(p, "/shop/plus/toy", "POST", 403)
    assert request(p, "/shop/goods/ball/use", "POST")["item"]["count"] == 0


def test_plus_training_cap_and_attendance_replay(app):
    p = Player(app)
    request(p, "/me/trial", "POST")
    with app.app_context():
        g.owner = "learner:1"
        s.put("training_daily", today(), dict(coins=98, xp=0))
        db.session.commit()
    round_ = p.start("R01")
    for word, gloss in (("book", "书"), ("map", "地图")):
        ids = {card["label"]: card["id"] for card in round_["board"]["cards"]}
        round_ = p.action(round_, answer={"ids": [ids[word], ids[gloss]]})["round"]
    receipt = p.settle(round_)
    assert (receipt["coins"], receipt["base_coins"], receipt["plus_bonus"]) == (4, 2, 2)
    assert receipt["check_in"]["coins_awarded"] == 6
    assert p.settle(round_) == receipt
    wallet = request(p, "/wallet")
    assert wallet["balance"] == 10 + receipt["first_coins"]
    assert len([item for item in wallet["entries"] if item["reason"].startswith("checkin/")]) == 1


def test_spelling_cards_only_spend_on_eligible_free_round_and_only_once(app):
    p = Player(app)
    other = Player(app, 2)
    with app.app_context():
        g.owner = "learner:1"
        profile = s.profile()
        profile["balance"] = 12
        s.save_profile(profile)
        db.session.commit()

    def stock(player=p):
        return next(row["count"] for row in request(player, "/shop/goods")["items"] if row["id"] == "spell_lens")

    paid = request(p, "/shop/goods/spell_lens/buy", "POST")
    assert paid["item"]["in_game"] and paid["debit"] == 12
    assert stock() == 3 and stock(other) == 0
    assert request(p, "/shop/goods/spell_lens/use", "POST", 409)["code"] == "USE_IN_GAME"
    r = p.start("W01")
    assert "spelling_card_count" not in r
    assert p.action(r, "tool_hint", status=409)["code"] == "TOOL_UNAVAILABLE"
    assert stock() == 3
    p.call(f"rounds/{r['id']}/abandon", {})
    r = p.start("W01", source="free")
    assert r["spelling_card_count"] == 3
    used = p.action(r, "tool_hint", sid="one-spelling-card")
    assert used["feedback"]["hint_letter"] == {"index": 1, "letter": "e"}
    assert used["feedback"]["tool_hint_letter"] == {"index": 2, "letter": "c"}
    assert p.action(r, "tool_hint", sid="one-spelling-card") == used
    assert p.action(r, "tool_hint", status=409)["code"] == "TOOL_UNAVAILABLE"
    assert stock() == 2
    restored = p.call(f"rounds/{r['id']}")
    assert restored["items"][0]["assisted"] and restored["items"][0]["tool_hint_letter"]["letter"] == "c"
    assert "spelling_card_count" not in restored
    r = p.action(r, answer={"text": "receive"})["round"]
    result = p.settle(r)
    assert result["free_practice"] and result["assisted"] == 1 and result["coins"] == 0
    assert not result.get("stars") and not result.get("newly_unlocked")

    listening = p.start("W02", source="free")
    assert "spelling_card_count" not in listening
    assert p.action(listening, "tool_hint", status=409)["code"] == "AUDIO_NOT_PLAYED"
    assert stock() == 2
    current = next(item for item in listening["items"] if item["form_id"] == listening["current_form_id"])
    for medium in current["face"]["media"]:
        listening = p.action(listening, "play", media_id=medium)["round"]
    assert listening["spelling_card_count"] == 2
    assert p.action(listening, "tool_hint")["feedback"]["verdict"] == "tool_hint"
    assert stock() == 1
