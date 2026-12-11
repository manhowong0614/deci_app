"""Repair the country name in the imported FLTRP Grade 7 volume 2.

Run from the Deci backend virtualenv with its local configuration. Without
--apply this only checks the expected row. Keep its source slug and numeric
ID because translations and learner records refer to them.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--apply', action='store_true')
args = parser.parse_args()
local = Path(__file__).resolve().parents[1] / '.tmp'
config = (local / 'start-deci-9004.py').read_text(encoding='utf-8')
exec(config.split('sys.argv =')[0])
os.environ.setdefault('DECI_REDIS_URL', 'redis://127.0.0.1:6379/0')

from app import create_app
from deci.dictionary import source_detail
from ext import db
from sqlalchemy import text

word_id = 47718
slug = 'WaiYanSheChuZhong_2-2ussian'
book = 'WaiYanSheChuZhong_2'
ipa = 'ˈrʌʃə'

with create_app().app_context():
    engine = db.session.get_bind()
    with engine.begin() as conn:
        lock = ' FOR UPDATE' if args.apply else ''
        rows = conn.execute(text('''SELECT word_id,word_slug,book_slug,headword,phonetic_uk,phonetic_us,
                  audio_oss_key,audio_locale,audio_format,updated_at
                  FROM deci_vocab_word WHERE word_id=:id''' + lock), {'id': word_id}).mappings()
        row = dict(rows.one())
        if (row['word_slug'], row['book_slug']) != (slug, book):
            raise RuntimeError('Word identity differs from the audited import; no update.')
        glosses = conn.execute(text('SELECT gloss_zh FROM deci_vocab_translation WHERE word_slug=:slug'),
                               {'slug': slug}).scalars().all()
        if glosses != ['俄罗斯']:
            raise RuntimeError('Gloss differs from the audited source; no update.')
        same_name = conn.execute(text('''SELECT word_id FROM deci_vocab_word
                           WHERE book_slug=:book AND LOWER(headword)='russia' AND word_id<>:id'''),
                           {'book': book, 'id': word_id}).first()
        if same_name or row['headword'] not in ('2ussian', 'Russia'):
            raise RuntimeError('Unexpected spelling or duplicate corrected word; no update.')
        changed = row['headword'] == '2ussian' and args.apply
        if changed:
            backup = local / 'curriculum-word-47718-before.json'
            if not backup.exists():
                backup.write_text(json.dumps(row, ensure_ascii=False, default=str), encoding='utf-8')
            result = conn.execute(text('''UPDATE deci_vocab_word SET headword='Russia',phonetic_uk=:ipa,
                      phonetic_us=:ipa,audio_oss_key=NULL,audio_locale=NULL,audio_format=NULL,updated_at=NOW(3)
                      WHERE word_id=:id AND word_slug=:slug AND headword='2ussian' '''),
                      {'ipa': ipa, 'id': word_id, 'slug': slug})
            if result.rowcount != 1:
                raise RuntimeError('Guarded single-word update did not match.')

    if args.apply:
        from flask import current_app
        read_cache = current_app.extensions.get('deci_read_cache')
        if read_cache:
            keys = []
            for with_audio in (False, True):
                token = hashlib.sha256(json.dumps([word_id, with_audio], ensure_ascii=False).encode()).hexdigest()
                keys.append(f'{read_cache.prefix}:dictionary-word:{token}')
            read_cache.client.delete(*keys)
        detail = source_detail(str(word_id))
        if (detail['headword'], detail['word_id'], detail['phonetic_uk']) != ('Russia', word_id, ipa):
            raise RuntimeError('Updated spelling failed readback.')
    print('Updated Russia and verified cache readback.' if changed else 'Matched expected curriculum word.')
