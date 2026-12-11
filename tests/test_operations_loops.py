"""Real isolated API and admin coverage for the shop, daily feed, inbox and word garden."""
from datetime import timedelta
import os
from pathlib import Path
import subprocess
from threading import Thread
from uuid import uuid4

from flask import g
from werkzeug.serving import make_server

from deci import daily_content, daily_rules, daily_settlement, store as s
from deci.accounts import record_word
from deci.catalog import GLOBAL, WORDS
from ext import db
from game_fixtures import BOOK, UNIT
from test_admin import browser, login, post  # noqa: F401
from test_animal_games import Player, app  # noqa: F401


def call(player, path, body=None, status=200, *, method=None, key=None):
    result = player.client.open('/deci/v1' + path, method=method or ('GET' if body is None else 'POST'), json=body,
                                headers={'Authorization': 'Bearer ' + player.token, 'Idempotency-Key': key or uuid4().hex})
    assert result.status_code == status, result.get_json()
    return result.get_json()


def test_student_pages_connect_practice_shop_inbox_library_and_garden(app):
    player = Player(app)
    with app.app_context():
        g.owner = 'learner:1'
        material = s.get('book', BOOK, owner=GLOBAL)
        starter = material['units'][0]['words'][0]
        material['units'].append(dict(id='empty-preview', name='Awaiting content', words=[]))
        s.put('book', BOOK, material, owner=GLOBAL)
        profile = s.profile()
        profile.update(stage=material['stage'], books={material['stage']: BOOK}, units={BOOK: UNIT}, balance=50)
        s.save_profile(profile)
        db.session.commit()
    assert call(player, '/me/book', dict(book_id=BOOK, unit_id='empty-preview'), 409, method='PUT')['code'] == 'EMPTY_UNIT'
    server = make_server('127.0.0.1', 0, app, threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        subprocess.run(['node', str(Path(__file__).with_name('connected-student-flow.cjs'))],
                       env=dict(os.environ, DECI_TEST_BASE=f'http://127.0.0.1:{server.server_port}/deci/v1',
                                DECI_TEST_TOKEN=player.token, DECI_TEST_BOOK=BOOK, DECI_TEST_UNIT=UNIT,
                                DECI_TEST_WORD=next(iter(WORDS)), DECI_TEST_SEED_EN=starter['en'],
                                DECI_TEST_SEED_ZH=starter['zh']), check=True, timeout=30)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


def test_operator_goods_safe_quotes_and_account_purchase_receipts(app, browser):
    player, other = Player(app), Player(app, 2)
    assert browser.get('/deci/admin/shop').status_code == 302
    assert login(browser).status_code == 303
    assert browser.get('/deci/admin/shop').status_code == 200
    assert browser.post('/deci/admin/shop/offer', data={}).status_code == 403
    with app.app_context():
        g.owner = 'learner:1'
        profile = s.profile()
        profile['balance'] = 200
        s.save_profile(profile)
        db.session.commit()
    assert post(browser, '/shop/offer', id='sun_cap', title='阳光帽', price='50', quantity='1', enabled='yes').status_code == 303
    updated = next(row for row in call(player, '/shop/goods')['items'] if row['id'] == 'sun_cap')
    assert updated['title'] == '阳光帽' and updated['price'] == 50
    assert call(player, '/shop/goods/sun_cap/buy', {'price': 80, 'quantity': 1}, 409)['code'] == 'OFFER_CHANGED'
    quote = {'price': 50, 'quantity': 1}
    receipt = call(player, '/shop/goods/sun_cap/buy', quote, key='shop-test-receipt')
    assert receipt == call(player, '/shop/goods/sun_cap/buy', quote, key='shop-test-receipt')
    assert call(player, '/shop/goods/sun_cap/buy', quote)['debit'] == 0
    purchase, = call(player, '/shop/purchases')['items']
    assert (purchase['title'], purchase['debit'], purchase['quantity']) == ('阳光帽', 50, 1)
    assert not call(other, '/shop/purchases')['items']
    assert post(browser, '/shop/offer', id='sun_cap', title='换季帽', price='55', quantity='1').status_code == 303
    assert not any(row['id'] == 'sun_cap' for row in call(other, '/shop/goods')['items'])
    assert call(player, '/shop/goods/sun_cap/use', {})['item']['equipped']
    assert call(player, '/shop/goods/sun_cap/buy', {}, 409)['code'] == 'OFFER_UNAVAILABLE'
    assert call(player, '/shop/purchases')['items'][0]['title'] == '阳光帽'


def test_daily_editor_and_private_rank_reminder_and_announcement(app, browser):
    assert login(browser).status_code == 303
    player, other = Player(app), Player(app, 2)
    today = daily_rules.day_at(daily_rules.now_ms())
    choices = daily_content.bundled_vocab()[0]['1'].split()[:10]
    fields = dict(day=today.isoformat(), grade='1', confirmed='yes', **{f'word{i}': w for i, w in enumerate(choices)})
    assert post(browser, '/daily/editor', **(fields | {'word9': choices[0]})).status_code == 422
    assert post(browser, '/daily/editor', **fields).status_code == 303
    with app.app_context():
        g.owner = 'learner:1'
        profile = s.profile()
        profile['balance'] = 500
        s.save_profile(profile)
        db.session.commit()
        pack = daily_rules.pack_record(today, 1)
        words = daily_content.bundled_vocab()[2]
        assert [q['word_id'] for q in pack['questions']] == [words[w]['sense_id'] for w in choices]
        assert len({q['kind'] for q in pack['questions']}) == 3
    call(player, '/daily/enroll', dict(month=today.strftime('%Y-%m'), grade=1, confirm=True))
    home = call(player, '/daily')
    assert len(home['recent']) == 14 and home['recent'][-1]['day'] == today.isoformat()
    reminder = next(item for item in call(player, '/inbox')['items'] if item['kind'] == 'reminder')
    assert reminder['unread']
    assert call(player, '/inbox/read', {'id': reminder['id']})['unread'] == 0
    assert post(browser, '/inbox/publish', title='公开公告', detail='本周新增练习。', confirmed='yes').status_code == 303
    assert any(item['title'] == '公开公告' for item in call(other, '/inbox')['items'])
    assert call(player, '/inbox/reminder', {'enabled': False}) == {'daily_reminder': False}
    with app.app_context():
        yesterday = today - timedelta(days=1)
        # Populate one settled board and one current score, then close through the worker's own path.
        s.put('dc_day_board', 'closed', dict(normal=[dict(owner='learner:1', rank=5)], final=[], cancelled=False),
              owner=daily_rules.board_owner(yesterday, 1))
        s.put('dc_score', 'learner:1', dict(owner='learner:1', correct=10, alias='QA', elapsed_ms=30000,
              submitted_ms=daily_rules.now_ms(), fast_correct=0, round_id='qa-ranked-round'), owner=daily_rules.board_owner(today, 1))
        db.session.commit()
        daily_settlement.close_day(today, 1)
        daily_settlement.close_day(today, 1)
    ranks = [item for item in call(player, '/inbox')['items'] if item['kind'] == 'rank']
    assert len(ranks) == 1 and '上升 4 位' in ranks[0]['detail']
    assert not any(item['kind'] == 'rank' for item in call(other, '/inbox')['items'])


def test_inbox_words_group_and_refresh_read_revision(app):
    player, other = Player(app), Player(app, 2)
    sample = list(WORDS.values())[:2]
    one, two = (word['sense_id'] for word in sample)
    for ident in (one, one, two):
        call(player, f'/words/{ident}/bookmark', {'saved': True}, method='PUT')
    message, = [row for row in call(player, '/inbox')['items'] if row['kind'] == 'saved']
    assert message['kind'] == 'saved' and message['revision'] == 2
    assert not any(row['kind'] == 'saved' for row in call(other, '/inbox')['items'])
    call(player, '/inbox/read', {'all': True})
    with app.app_context():
        g.owner = 'learner:1'
        record_word(sample[0], False)
        record_word(sample[0], False)
        db.session.commit()
    messages = {row['kind']: row for row in call(player, '/inbox')['items']}
    assert not messages['saved']['unread'] and messages['wrong']['revision'] == 1


def test_garden_growth_retries_account_bound_and_preserved_across_days(app, monkeypatch):
    player, other = Player(app), Player(app, 2)
    clock = [s.now()]
    monkeypatch.setattr(s, 'now', lambda: clock[0])
    with app.app_context():
        g.owner = 'learner:1'
        profile = s.profile()
        profile.update(stage='primary', books={'primary': BOOK}, units={BOOK: UNIT})
        s.save_profile(profile)
        sample = list(WORDS.values())[:15]
        for word in sample:
            record_word(word, True)
        db.session.commit()
    assert call(player, '/garden')['seeds'] == 4
    for i in range(3):
        spawned = call(player, '/garden/plant', {'plot': 1})
        plant = spawned['plots'][0]
        assert plant['status'] == 'growing' and 'zh' not in plant
        with app.app_context():
            g.owner = 'learner:1'
            answer = s.get('word_garden', 'me')['plots']['1']['zh']
        right = next(c['id'] for c in plant['choices'] if c['label'] == answer)
        wrong = next(c['id'] for c in plant['choices'] if c['label'] != answer)
        payload = dict(plot=1, plant_id=plant['id'], choice=right)
        call(other, '/garden/care', payload | {'action':'water'}, 409)
        assert not call(player, '/garden/care', payload | {'action':'water', 'choice': wrong})['correct']
        assert call(player, '/garden')['water_left'] == 3
        watered = call(player, '/garden/care', payload | {'action':'water'})
        assert watered['garden']['water_left'] == 2
        assert call(player, '/garden/care', payload | {'action':'harvest'}, 409)['code'] == 'GARDEN_NOT_READY'
        clock[0] += 45
        harvest = call(player, '/garden/care', payload | {'action':'harvest'}, key=f'harvest-{i}')
        assert call(player, '/garden/care', payload | {'action':'harvest'}, key=f'harvest-{i}') == harvest
        assert harvest['garden']['fruit'] == i + 1
        clock[0] += 2 * 86400  # No consecutive-day requirement.
    garden = call(player, '/garden')
    assert garden['days'] == 3 and garden['milestones'][0]['unlocked']
    assert garden['plots'][2]['status'] == 'empty'
    assert call(other, '/garden')['fruit'] == 0


def test_structured_partner_and_private_feedback_images_and_reply(app, browser, monkeypatch):
    player, other = Player(app), Player(app, 2)
    timestamp = [s.now()]
    monkeypatch.setattr(s, 'now', lambda: timestamp[0])
    png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+W1ioAAAAASUVORK5CYII='
    assert call(player, '/me/support', {'kind':'feedback','message':'复习按钮没有响应','images':['aW52YWxpZA==']}, 422)['code'] == 'SUPPORT_IMAGE_INVALID'
    result = call(player, '/me/support', {'kind':'feedback','message':'复习按钮没有响应','images':[png]}, key='feedback-image-test')
    assert call(player, '/me/support', {'kind':'feedback','message':'复习按钮没有响应','images':[png]}, key='feedback-image-test') == result
    feedback, = call(player, '/me/support/history')['items']
    assert feedback['message'] == '复习按钮没有响应' and feedback['attachment_count'] == 1 and 'images' not in feedback
    assert not call(other, '/me/support/history')['items']
    image_url = '/deci/admin/support/' + result['id'] + '/attachment/0'
    assert browser.get(image_url).status_code == 302
    assert login(browser).status_code == 303
    attached = browser.get(image_url)
    assert attached.status_code == 200 and attached.mimetype == 'image/png'
    assert attached.headers['Content-Disposition'].startswith('attachment')
    assert attached.headers['Cache-Control'] == 'no-store'
    assert post(browser, '/support/' + result['id'], state='resolved', expected='received', reply='问题已修复').status_code == 303
    assert call(player, '/me/support/history')['items'][0]['reply'] == '问题已修复'
    assert any(n['target'] == 'support:feedback' for n in call(player, '/inbox')['items'])
    assert not any(n['kind'] == 'support' for n in call(other, '/inbox')['items'])
    timestamp[0] += 20
    plan = dict(name='申请人', wechat='demo_contact', channels=['school'], adult=False, terms='deci-partner-1')
    assert call(player, '/me/support', {'kind':'partner','plan':plan}, 422)['code'] == 'SUPPORT_TERMS_REQUIRED'
    plan['adult'] = True
    started = call(player, '/me/support', {'kind':'partner','plan':plan})
    assert started == call(player, '/me/support', {'kind':'partner','plan':plan})
    assert 'demo_contact' in browser.get('/deci/admin/support/' + started['id']).get_data(as_text=True)
    assert call(other, '/me/support?kind=partner')['receipt'] is None
