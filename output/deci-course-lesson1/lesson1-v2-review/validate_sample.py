"""Check the lesson against Deci 1.0 rules without creating an app or using a database."""

import argparse
from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
from random import Random
import re
import sys


ROOT = Path(__file__).resolve().parent
SAMPLE = ROOT / "lesson1-authoring-sample.json"
PREVIEW = ROOT / "lesson1-learner-preview.json"
EXPECTED_WORDS = ["hello/hi", "what", "your", "name", "nice", "meet"]


def opaque(*parts):
    return sha256("/".join(map(str, parts)).encode()).hexdigest()[:20]


def index(rows):
    by_key = {row["key"]: row for row in rows}
    assert len(rows) == len(by_key)
    return by_key


def check_schema():
    sql = (ROOT / "course-schema-review.sql").read_text(encoding="utf-8")
    lines = [line for line in sql.splitlines() if not line.lstrip().startswith("--")]
    statements = re.sub(r"'(?:''|[^'])*'", "''", "\n".join(lines))
    operations = [stmt.strip() for stmt in statements.split(";") if stmt.strip()]
    names = set()
    for stmt in operations:
        found = re.match(r"CREATE TABLE (deci_[a-z0-9_]+)\s*\(", stmt)
        assert found, stmt
        name = found.group(1)
        assert "pdf" not in name and name not in names, name
        names.add(name)
    for stmt in operations:
        assert set(re.findall(r"\bREFERENCES\s+(\w+)", stmt)) <= names
    return len(names)


def check_content(sample):
    assert sample["state"] == "draft_no_import" and sample["public_release"] is False
    edition_sources = index(sample["sources"])
    locators = index(sample["evidence"])
    lesson_targets = index(sample["lesson_targets"])
    targets = index(sample["targets"])
    blocks = index(sample["lesson_blocks"])
    lesson = sample["lesson"]
    assert len({row["id"] for row in sample["items"]}) == len(sample["items"])
    assert sample["unit"]["unit_no"] == lesson["lesson_no"] == 1
    assert sample["unit"]["key"] == lesson["unit_key"]
    assert all(row["binary_saved_in_database"] is False for row in edition_sources.values())
    for row in locators.values():
        assert row["source_key"] in edition_sources
    for row in blocks.values():
        assert row["lesson_key"] == lesson["key"] and row["evidence_key"] in locators

    words = []
    previous_top = 0
    for row in sorted(lesson_targets.values(), key=lambda val: val["lesson_order"]):
        assert row["lesson_key"] == lesson["key"]
        target = targets[row["target_key"]]
        assert row["sense_key"] in index(target["senses"])
        assert target["evidence_key"] in locators
        if target["target_kind"] != "vocabulary":
            assert target["target_kind"] == "pattern"
            continue
        assert row["teaching_role"] == "core"
        words.append(target)
        evidence = locators[target["evidence_key"]]
        assert (evidence["file_page"], evidence["printed_label"]) == (85, "78")
        left, top, right, bottom = evidence["locator"]["bbox"]
        assert 0 < left < right and 0 <= previous_top < top < bottom
        previous_top = top
        assert target["display_text"] in evidence["extracted_text"]
    assert [row["display_text"] for row in words] == EXPECTED_WORDS
    assert [(form["form_kind"], form["surface"]) for form in words[0]["forms"]] == [
        ("head", "hello"), ("equivalent", "hi")
    ]
    assert len(targets) - len(words) == 3

    covered = {}
    for item in sample["items"]:
        game = item["game"]
        ref = lesson_targets[item["lesson_target_key"]]
        target = targets[ref["target_key"]]
        assert item["review_state"] == "draft" and item["lesson_key"] == lesson["key"]
        assert item["evidence_keys"] and set(item["evidence_keys"]) <= locators.keys()
        assert target["evidence_key"] in item["evidence_keys"]
        assert target["target_kind"] == ("pattern" if game == "W04" else "vocabulary")
        if "block_key" in item:
            assert item["block_key"] in blocks
        seen = covered.setdefault(game, set())
        assert target["key"] not in seen
        seen.add(target["key"])
    assert Counter(row["game"] for row in sample["items"]) == {"R01": 6, "W01": 6, "W04": 3}
    return words


def engine_form(item):
    return {
        **{name: deepcopy(item[name]) for name in ("id", "game", "difficulty", "variant_key", "face")},
        **{name: deepcopy(item["solution"][name]) for name in ("answer", "feedback")},
    }


def as_public(form):
    item_id = opaque("lesson1-preview", form["id"])
    face = deepcopy(form["face"])
    for index, scene in enumerate(face.get("scenes", [])):
        for option in scene["choices"]:
            option["id"] = opaque(item_id, index, option["id"])
        Random(item_id + str(index)).shuffle(scene["choices"])
    return {"id": item_id, "face": face}


def check_rules(sample, backend):
    sys.path.insert(0, str(backend))
    from deci.challenge import board_for, handle_board
    from deci.challenge_bank import GAMES, grade, validate_form
    from deci.challenge_progress import board_pool

    board_forms = {}
    spelling_count = spelling_reject = slots_count = 0
    deck = {"W01": [], "W04": []}
    wrong_spellings = {
        "greeting": "hey", "what": "where", "your": "my", "name": "number", "nice": "new", "meet": "miss"
    }
    for item in sample["items"]:
        form = engine_form(item)
        validate_form(form)
        game = form["game"]
        assert GAMES[game].ability == item["ability_code"]
        if game == "R01":
            board_forms[item["lesson_target_key"]] = form
        elif game == "W01":
            accepted = form["answer"]["accepted"]
            if item["lesson_target_key"] == "lt-greeting":
                assert accepted == ["hello", "hi"]
                assert grade(form, {"text": "HI"}) == "correct"
            for value in accepted:
                assert grade(form, {"text": value}) == "correct"
                spelling_count += 1
            wrong = wrong_spellings[item["lesson_target_key"].removeprefix("lt-")]
            assert grade(form, {"text": wrong}) == "incorrect"
            spelling_reject += 1
            deck[game].append(as_public(form))
        elif game == "W04":
            key = form["answer"]["scenes"][0][0]
            assert grade(form, {"scenes": [key]}) == "correct"
            left, right = list(key)[:2]
            assert grade(form, {"scenes": [dict(key, **{left: key[right], right: key[left]})]}) == "incorrect"
            slots_count += 1
            deck[game].append(as_public(form))

    assert (spelling_count, spelling_reject, slots_count) == (7, 6, 3)
    unique = board_pool(board_forms)
    assert len(unique) == len(board_forms) == 6
    items = [{"form": form, "status": "open"} for form in unique.values()]
    cards = board_for(items, "deci-lesson1-review", whole_unit=True)
    assert len({card["id"] for card in cards}) == len(cards) == 12
    assert Counter(card["side"] for card in cards) == {"en": 6, "zh": 6}
    assert Counter(card["label"] for card in cards if card["side"] == "en") == {
        "hello": 1, "what": 1, "your": 1, "name": 1, "nice": 1, "meet": 1
    }
    # 1.0 skips writing training evidence for source=mastery. Use that no-write branch
    # to exercise actual board adjudication without a Flask app or a database.
    round_ = {"game": "R01", "source": "mastery", "items": items, "cards": cards}
    wrong = [items[0]["pair"][0], items[1]["pair"][1]]
    assert handle_board(round_, {"ids": wrong})[1] == "incorrect"
    assert items[0]["status"] == "open"
    for item in items:
        assert handle_board(round_, {"ids": item["pair"]})[1] == "correct"
        assert item["status"] == "done"
    assert items[0]["first"] == "incorrect"
    print("R01: 6 targets / 12 cards; wrong pair rejected, all 6 matches completed")
    print("W01: 7 accepted spellings across 6 targets; 6 wrong spellings rejected")
    print("W04: 3 patterns; 3 correct orders accepted and 3 wrong orders rejected")
    return {"R01": {"prompt": "选英文和中文，找出一对。", "cards": cards}, **deck}


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--backend", type=Path, default=ROOT.parents[2] / "deci_manage")
    cli.add_argument("--source", type=Path, help="Optionally verify the original book file hash and length")
    cli.add_argument("--write-preview", action="store_true", help="Regenerate the local learner preview JSON")
    args = cli.parse_args()
    assert (args.backend / "deci" / "challenge_bank.py").is_file(), args.backend
    sample = json.loads(SAMPLE.read_text(encoding="utf-8"))
    n_tables = check_schema()
    words = check_content(sample)
    if args.source:
        source = sample["sources"][0]
        assert args.source.stat().st_size == source["file_size_bytes"]
        digest = sha256()
        with args.source.open("rb") as handle:
            for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(chunk)
        assert digest.hexdigest() == source["file_sha256"]
        print("Original book: byte length and SHA-256 match")
    deck = check_rules(sample, args.backend.resolve())
    preview = {
        "state": "offline_preview_only",
        "title": f"Unit {sample['unit']['unit_no']} · 第 {sample['lesson']['lesson_no']} 课",
        "lesson": sample["lesson"]["title"],
        "study_words": [{"text": row["display_text"], "meaning_zh": row["senses"][0]["meaning_zh"]} for row in words],
        "separate_practice_faces": deck,
    }
    data = json.dumps(preview, ensure_ascii=False, indent=2) + "\n"
    for key in ("pair", "answer", "solution", "feedback", "accepted", "lesson_target_key"):
        assert f'"{key}":' not in data
    if args.write_preview:
        PREVIEW.write_text(data, encoding="utf-8")
    assert PREVIEW.read_text(encoding="utf-8") == data, "Learner preview is stale; run with --write-preview"
    print(f"DDL: {n_tables} new table declarations; all foreign-key targets are in the draft")
    print("PASS: source links, game rules and answer-free learner preview; no database writes")


if __name__ == "__main__":
    main()
