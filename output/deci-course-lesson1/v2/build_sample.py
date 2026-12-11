"""Build and check the six-mode lesson sample. No app, network or DB is used."""

import argparse
from array import array
from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from io import BytesIO
from pathlib import Path
import sys
from unittest.mock import patch
from urllib.request import urlopen
import wave

ROOT = Path(__file__).resolve().parent
V1 = ROOT.parent
sys.path.insert(0, str(V1))
import validate_sample as first


MODES = {
    "recognize": ("认词", "R01"), "listen": ("听力", "H01"), "spell": ("拼写", "W01"),
    "speak": ("口语", "S01"), "phrase": ("词组", "W03"), "sentence": ("句子", "W04"),
}
COUNTS = dict(zip(MODES, (6, 2, 6, 2, 1, 3)))
MEDIA_ROOT = "http://127.0.0.1:9004/deci/v1/course-preview/media/"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, data, verify_only):
    payload = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    if verify_only:
        assert path.read_text(encoding="utf-8") == payload, f"Regenerate stale output: {path}"
    else:
        path.write_text(payload, encoding="utf-8")


def media_bytes(path):
    if path.is_file():
        return path.read_bytes()
    row = read(ROOT / "oss-manifest.json")["objects"][path.stem]
    with urlopen(MEDIA_ROOT + path.stem, timeout=10) as handle:
        data = handle.read(row["byte_length"] + 1)
    assert len(data) == row["byte_length"] and sha256(data).hexdigest() == row["sha256"]
    return data


def build_assets(sample, spec):
    form_index = {
        f"{t['key']}:{f['surface']}": f for t in sample["targets"] for f in t["forms"]
    }
    expressions = first.index(sample["expressions"])
    for row in spec["recordings"]:
        assert ("form_key" in row) != ("expression_key" in row)
        if "form_key" in row:
            reference = form_index[row["form_key"]]["surface"]
        else:
            reference = expressions[row["expression_key"]]["text_en"]
        assert reference.replace("’", "'") == row["text"]
        path = ROOT / "assets" / (row["key"] + ".wav")
        content = media_bytes(path)
        with wave.open(BytesIO(content)) as wav:
            assert (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) == (1, 2, 16000)
            length = round(1000 * wav.getnframes() / wav.getframerate())
            assert 150 < length < 10000
            samples = array("h", wav.readframes(wav.getnframes()))
            if sys.byteorder != "little":
                samples.byteswap()
            assert max(map(abs, samples)) > 1000, f"Silent audio {path}"
        sample["assets"].append(asset(path, content, "audio", "synthetic", duration_ms=length))
        sample["recordings"].append({
            **row, "asset_key": path.stem, "accent": spec["accent"], "voice": spec["voice"],
            "take_no": 1, "token_timing": None,
        })
    raw = first.index(sample["assets"])
    assert raw["rec-13"]["duration_ms"] > raw["rec-04"]["duration_ms"]
    assert raw["rec-14"]["duration_ms"] > raw["rec-05"]["duration_ms"]
    assert raw["rec-15"]["duration_ms"] > raw["rec-10"]["duration_ms"]
    assert len({row["sha256"] for row in raw.values()}) == 15

    for cover in spec["covers"]:
        key = cover["key"]
        path = ROOT / "assets" / (key + ".jpg")
        content = media_bytes(path)
        assert content.startswith(b"\xff\xd8\xff")
        evidence = sample["unit"]["cover_evidence_key"] if cover["scope_kind"] == "unit" else "lesson-dialogue"
        sample["assets"].append(asset(path, content, "image", "book_extract", evidence_key=evidence))
        sample["covers"].append({
            **cover, "asset_key": key, "state": "development_only",
            "alt_text": "Unit 1 教材单元彩图" if cover["scope_kind"] == "unit" else "第 1 课教材课文彩图",
        })
        assert first.index(sample["evidence"])[evidence]["file_page"] == cover["page"]


def asset(path, content, kind, origin, **fields):
    return {
        "key": path.stem, "kind": kind, "origin_kind": origin,
        "storage_ref": f"assets/{path.name}", "sha256": sha256(content).hexdigest(),
        "rights_status": "unverified", "review_state": "test_only", **fields,
    }


def cover_for(sample, scopes):
    covers = {(row["scope_kind"], row["scope_key"]): row for row in sample["covers"]}
    return next((covers[(kind, key)] for kind, key in scopes if (kind, key) in covers), None)


def build_content(base, spec):
    sample = deepcopy(base)
    sample["format"] = "deci.course.lesson1-sample.v2"
    sample["unavailable"] = [
        {"scope": "production_audio", "reason": "合成样音只用于本地开发，不当作教材原声"},
        {"scope": "automatic_pronunciation_scoring", "reason": "先听范读、录音对照，本样不做自动发音评分"},
        {"scope": "mini_program_release", "reason": "未入库或接入小程序，发布数量为零"},
    ]
    sample.update(assets=[], recordings=[], covers=[], sections=[], expressions=[])
    lesson_key = sample["lesson"]["key"]
    key = "unit-opening"
    sample["unit"]["cover_evidence_key"] = key
    sample["evidence"].append({
        "key": key, "source_key": sample["sources"][0]["key"], "file_page": 8,
        "printed_label": None, "locator": {"selector": "Unit One opening artwork"},
        "capture_method": "layout", "review_state": "sample_cross_checked",
    })
    for i, (key, text, zh, kind, role) in enumerate([
        ("v-my", "my", "我的", "vocabulary", "example"),
        ("ph-my-name", "my name", "我的名字", "phrase", "core"),
    ], start=10):
        sense_key = "s-" + key
        sample["targets"].append({
            "key": key, "target_kind": kind, "display_text": text, "primary_form": text,
            "source_kind": "teaching_example" if role == "example" else "teaching_phrase",
            "evidence_key": "lesson-dialogue", "forms": [{"surface": text, "form_kind": "head"}],
            "senses": [{"key": sense_key, "sense_order": 1, "meaning_zh": zh, "evidence_key": "lesson-dialogue"}],
        })
        sample["lesson_targets"].append({
            "key": "lt-" + key, "lesson_key": lesson_key, "target_key": key,
            "sense_key": sense_key, "lesson_order": i, "teaching_role": role,
        })
    for i, (key, en, zh, origin) in enumerate([
        ("ask-name", "What’s your name?", "你叫什么名字？", "textbook_excerpt"),
        ("say-name", "My name is Mia.", "我的名字是米娅。", "editorial_adaptation"),
        ("meet-greeting", "Nice to meet you.", "很高兴见到你。", "textbook_excerpt"),
    ], start=10):
        sample["expressions"].append({
            "key": "ex-" + key, "kind": "sentence", "lesson_key": lesson_key,
            "lesson_target_key": "lt-" + key, "evidence_key": "lesson-dialogue",
            "text_en": en, "text_zh": zh, "origin_kind": origin, "reference_recording_key": f"rec-{i}",
        })
    for item in sample["items"]:
        item["training_category"] = {"R01": "recognize", "W01": "spell", "W04": "sentence"}[item["game"]]
        if item["game"] == "W04":
            expression = first.index(sample["expressions"])["ex-" + item["lesson_target_key"].removeprefix("lt-")]
            item["expression_key"] = expression["key"]
            expression_hint = expression["reference_recording_key"]
            item["asset_roles"] = {"after_submit_audio": expression_hint}
            if expression["key"] == "ex-ask-name":
                item["asset_roles"]["optional_audio_hint"] = expression_hint
                item["assistance_policy"] = "full_sentence_hint_marks_assisted"

    def add(key, game, category, ability, target, face, answer, feedback, **rest):
        sample["items"].append({
            "id": f"l01-{game.lower()}-{key}", "variant_key": "l01-v2-test", "game": game,
            "difficulty": "normal", "item_revision": 1, "training_category": category, "ability_code": ability,
            "review_state": "draft", "source_kind": "editorial_adaptation", "evidence_keys": rest.pop("evidence_keys", ["lesson-dialogue"]),
            "lesson_key": lesson_key, "lesson_target_key": target, "face": face,
            "solution": {"scoring_version": "deci-1-rules", "answer": answer, "feedback": feedback}, **rest,
        })

    def media_url(key):
        return f"/deci/static/assets/{key}.wav"

    for key, other_words, takes in [("your", ["my", "what"], ("rec-04", "rec-13")), ("name", ["meet", "nice"], ("rec-05", "rec-14"))]:
        correct = "a"
        linked = dict(zip(("first", "second"), takes))
        choices = [{"id": cid, "label": text} for cid, text in zip(("a", "b", "c"), [key, *other_words])]
        add(key, "H01", "listen", "F", "lt-" + key, {
            "prompt": "听两段录音，每次选出你听到的词。",
            "media": {slot: media_url(rec) for slot, rec in linked.items()},
            "stations": [[choices[1], choices[0], choices[2]], [choices[2], choices[1], choices[0]]],
        }, {"stations": [correct, correct]}, f"听到的是 {key}。", asset_roles=linked, evidence_keys=["glossary-" + key])

    for key, rec, target, text in [("your", "rec-04", "lt-your", "your"), ("ask-name", "rec-10", "lt-ask-name", "What’s your name?")]:
        add(key, "S01", "speak", None, target, {
            "prompt": f"听范读，再跟读两次并回听对比。{text}", "media": {"sample": media_url(rec)},
        }, {}, "保留你更满意的一次。这里不做自动发音评分。", asset_roles={"sample": rec},
            **({"expression_key": "ex-ask-name"} if key == "ask-name" else {"evidence_keys": ["glossary-your"]}))

    add("my-name", "W03", "phrase", "U", "lt-ph-my-name", {"prompt": "用两个英文词写出‘我的名字’。", "cold": True},
        {"accepted": ["my name"]}, "my name 表示‘我的名字’。", asset_roles={"after_submit_audio": "rec-09"})
    build_assets(sample, spec)
    return sample


def make_learner_preview(sample, v1_deck):
    assets = first.index(sample["assets"])
    def url(key):
        return MEDIA_ROOT + key if (ROOT / "oss-manifest.json").is_file() else assets[key]["storage_ref"]
    extra = {k: [] for k in ("listen", "speak", "phrase")}
    for item in sample["items"]:
        mode = item["training_category"]
        if mode not in extra:
            continue
        face = deepcopy(item["face"])
        if "media" in face:
            # All runtime media refs map to files in this sample. Never send the authoring transcript.
            face["media"] = {role: url(item["asset_roles"][role]) for role in face["media"]}
        if "stations" in face:
            for i, options in enumerate(face["stations"]):
                for option in options:
                    option["id"] = first.opaque("station", item["id"], i, option["id"])
        extra[mode].append({"id": first.opaque("lesson1-v2", item["id"]), "face": face})

    counts = Counter()
    for category in MODES:
        counts[category] = len({item["lesson_target_key"] for item in sample["items"] if item["training_category"] == category})
    assert counts == COUNTS
    natural = {row["form_key"]: row["asset_key"] for row in sample["recordings"] if row["pace"] == "natural" and "form_key" in row}
    vocab = []
    for row in sample["targets"]:
        if row["target_kind"] != "vocabulary" or row.get("source_kind") == "teaching_example":
            continue
        vocab.append({"text": row["display_text"], "meaning_zh": row["senses"][0]["meaning_zh"], "readings": [
            {"text": form["surface"], "audio": url(natural[f"{row['key']}:{form['surface']}"])}
            for form in row["forms"]
        ]})
    cover_list = []
    for scope, key in [("unit", "u01"), ("lesson", "u01-l01")]:
        cover = cover_for(sample, [(scope, key)])
        cover_list.append({"scope": scope, "path": url(cover["asset_key"]), "alt": cover["alt_text"]})
    faces = {"recognize": v1_deck["R01"], "spell": v1_deck["W01"], "sentence": v1_deck["W04"], **extra}
    return {
        "state": "offline_development_preview", "published": False,
        "unit_title": sample["unit"]["title"], "lesson_title": sample["lesson"]["title"],
        "cover_media": cover_list, "study_words": vocab,
        "audio_examples": [{"label": label, "path": url(key)} for key, label in [
            ("rec-08", "单词 · my"), ("rec-09", "词组 · my name"),
            ("rec-10", "整句自然版 · What’s your name?"), ("rec-15", "整句慢速版 · What’s your name?"),
        ]],
        "entries": [{"category": key, "label": label, "demo_target_count": counts[key],
                     "published_target_count": 0, "practice_faces": faces[key]} for key, (label, _) in MODES.items()],
    }


def validate(sample, base, backend):
    first.check_content(base)
    prior = first.check_rules(base, backend)
    from deci import challenge, challenge_bank as bank, store as s

    assert sample["public_release"] is False and all(row["review_state"] == "draft" for row in sample["items"])
    assert all(row["review_state"] == "test_only" for row in sample["assets"])
    assert Counter(item["game"] for item in sample["items"]) == {game: COUNTS[name] for name, (_, game) in MODES.items()}
    assert first.index(sample["lesson_targets"])["lt-v-my"]["teaching_role"] == "example"
    assert len(sample["lesson_targets"]) == len(base["lesson_targets"]) + 2
    assert len(sample["covers"]) == 2 and sample["sections"] == []
    lesson_scope = ("lesson", "u01-l01")
    unit_scope = ("unit", "u01")
    edition_scope = ("edition", sample["edition"]["key"])
    assert cover_for(sample, [lesson_scope, unit_scope, edition_scope])["scope_kind"] == "lesson"
    assert cover_for(sample, [("lesson", "no-cover"), ("section", "no-cover"), unit_scope, edition_scope])["scope_kind"] == "unit"
    assert cover_for({"covers": [{"scope_kind": edition_scope[0], "scope_key": edition_scope[1]}]}, [lesson_scope, unit_scope, edition_scope])["scope_kind"] == "edition"
    assert cover_for({"covers": [*sample["covers"], {"scope_kind": "section", "scope_key": "fixture-section"}]},
                     [("lesson", "no-cover"), ("section", "fixture-section"), unit_scope, edition_scope])["scope_kind"] == "section"
    assert cover_for({"covers": []}, [lesson_scope, unit_scope, edition_scope]) is None

    assets = first.index(sample["assets"])
    lesson_targets = first.index(sample["lesson_targets"])
    expressions = first.index(sample["expressions"])
    with patch.object(first, "ROOT", ROOT):
        table_count = first.check_schema()
    # Shape checks use verified asset paths without recreating a local media cache.
    def known_media(path):
        start = "/deci/static/assets/"
        return isinstance(path,str) and path.startswith(start) and Path(path.removeprefix(start)).stem in assets

    with patch.object(bank, "media_url", side_effect=known_media), patch.object(s, "now", return_value=1786550400):
        for item in sample["items"]:
            form = first.engine_form(item)
            game = item["game"]
            assert game == MODES[item["training_category"]][1]
            assert lesson_targets[item["lesson_target_key"]]["lesson_key"] == item["lesson_key"]
            if item.get("expression_key"):
                assert expressions[item["expression_key"]]["lesson_key"] == item["lesson_key"]
            for role, key in item.get("asset_roles", {}).items():
                assert assets[key]["kind"] == "audio"
                if role in form["face"].get("media", {}):
                    assert form["face"]["media"][role] == "/deci/static/" + assets[key]["storage_ref"]
            bank.validate_form(form)
            assert bank.GAMES[game].ability == item["ability_code"]
            status = {"form": form, "status": "open", "played": []}
            round_ = {"game": game, "source": "mastery"}  # Pure 1.0 grading path without DB writes.
            if game == "H01":
                try:
                    challenge.answer_item(round_, status, {"choice_id": "a"})
                except s.Failure as error:
                    assert error.args == ("AUDIO_NOT_PLAYED", 409)
                else:
                    raise AssertionError("Listening was scored without playing audio")
                for role, verdict in [("first", "stage_completed"), ("second", "correct")]:
                    assert challenge.handle_action(round_, status, "play", {"media_id": role}) == "played"
                    assert challenge.answer_item(round_, status, {"choice_id": "a"}) == verdict
                retry = {"form": form, "status": "open", "played": ["first", "second"]}
                assert challenge.answer_item(round_, retry, {"choice_id": "b"}) == "incorrect"
                assert challenge.answer_item(round_, retry, {"choice_id": "a"}) == "stage_completed"
                assert challenge.answer_item(round_, retry, {"choice_id": "a"}) == "correct"
                assert retry["completed"] and retry["first"] == "incorrect"
            elif game == "S01":
                assert challenge.handle_action(round_, status, "play", {"media_id": "sample"}) == "played"
                for clip in ("fixture-clip1", "fixture-clip2"):
                    assert challenge.handle_action(round_, status, "record", {"clip_id": clip, "duration_ms": 1300, "audible": True}) == "recorded"
                assert challenge.handle_action(round_, status, "compare", {}) == "compared"
                assert challenge.handle_action(round_, status, "complete", {"clip_id": "fixture-clip2"}) == "completed"
                assert status["completed"] and "first" not in status and "evidence" not in status
            elif game == "W03":
                assert bank.grade(form, {"text": "my name"}) == "correct"
                assert bank.grade(form, {"text": "your name"}) == "incorrect"

    shared = [row for row in sample["items"] if row.get("expression_key") == "ex-ask-name"]
    assert {row["game"] for row in shared} == {"S01", "W04"}
    assert len({v for row in shared for v in row["asset_roles"].values()}) == 1
    assert next(row for row in shared if row["game"] == "W04")["assistance_policy"] == "full_sentence_hint_marks_assisted"
    preview = make_learner_preview(sample, prior)
    assert len(preview["study_words"]) == 6
    packed = json.dumps(preview, ensure_ascii=False)
    assert not any(f'"{key}":' in packed for key in ("answer", "pair", "accepted", "feedback", "solution", "spoken_text"))
    print("Draft only: recognize=6 listen=2 spell=6 speak=2 phrase=1 sentence=3; published=0")
    print(f"15 verified WAV fixtures, 2 textbook cover placements, 1 shared whole-sentence recording, {table_count} draft tables")
    print("H01 play gate and two-stage grading; S01 play/record/compare/save (test clips, no scoring); W03 positive and negative grading")
    print("Lesson/section to unit/edition cover fallback verified; no DB access or writes")
    return preview


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--backend", type=Path, default=ROOT.parents[3] / "deci_manage")
    cli.add_argument("--verify-only", action="store_true")
    args = cli.parse_args()
    assert (args.backend / "deci" / "challenge_bank.py").is_file(), args.backend
    base = read(V1 / "lesson1-authoring-sample.json")
    spec = read(ROOT / "media-fixture.json")
    sample = build_content(base, spec)
    preview = validate(sample, base, args.backend.resolve())
    write(ROOT / "lesson1-authoring-sample.json", sample, args.verify_only)
    write(ROOT / "lesson1-learner-preview.json", preview, args.verify_only)
    template = (ROOT / "preview.template.html").read_text(encoding="utf-8")
    marker = "__DECI_LESSON_PREVIEW__"
    assert template.count(marker) == 1
    html = template.replace(marker, json.dumps(preview, ensure_ascii=False).replace("<", "\\u003c"))
    rendered = ROOT / "lesson1-preview.html"
    if args.verify_only:
        assert rendered.read_text(encoding="utf-8") == html, "Regenerate stale HTML preview"
    else:
        rendered.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    main()
