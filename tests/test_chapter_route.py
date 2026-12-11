"""Exercise ordered map checkpoints using the real Flask routes and an isolated DB."""

from flask import g

from deci import chapter_route as route, store as s
from deci.catalog import GLOBAL, published_word
from deci.challenge_progress import progress
from deci.challenge_release import install_unit, verify
from ext import db
from test_animal_games import Player, app  # noqa: F401

BOOK = 'test-ordered-book'
UNIT = 'opening'
WORDS = 'apple ballet campus debate editor fluent graduate hobby invite jacket keep lesson'.split()


def setup(app, monkeypatch):
    monkeypatch.setattr(route, 'BOOK', BOOK)
    monkeypatch.setattr(route, 'PILOT', {UNIT: (12, (('First', 6), ('Second', 12)))})
    with app.app_context():
        units = [{'id': name, 'name': name, 'words': [dict(en=w, zh=f'词义{j}') for j, w in enumerate(WORDS)]}
                 for name in (UNIT, 'next')]
        s.put('book', BOOK, dict(id=BOOK, edition='QA', grade='高中', volume='QA', stage='senior', version=1,
                                  units=units), owner=GLOBAL)
        for unit in units:
            entries = []
            for word in unit['words']:
                wid = published_word(BOOK, unit['id'], word)['entry_id']
                label, meaning = word['en'], word['zh']
                effective = [
                    dict(id=f'{wid}-pair', game='R01', difficulty='normal', variant_key='pair',
                         face=dict(prompt='匹配词义', cards=[dict(id='en',label=label),dict(id='zh',label=meaning)]),
                         answer=dict(pair=['en','zh']), feedback=meaning),
                    dict(id=f'{wid}-spell', game='W01', difficulty='hard', variant_key='spell',
                         face=dict(prompt=meaning), answer=dict(accepted=[label]), feedback=label),
                    dict(id=f'{wid}-slots', game='W04', difficulty='normal', variant_key='slots',
                         face=dict(prompt=meaning,scenes=[dict(prompt=meaning,slots=['target'],choices=[dict(id='right',label=label),dict(id='foil',label='other')])]),
                         answer=dict(scenes=[[dict(target='right')]]), feedback=label),
                ]
                entries.append(dict(id=wid, headword=label, gloss_zh=meaning, forms=effective))
            content = dict(book_id=BOOK, unit_id=unit['id'], version='route-fixture', reviewed=True, words=entries)
            verify(content)
            install_unit(content, 'senior', [(w['id'], w['headword'], w['gloss_zh']) for w in entries])
        db.session.commit()


def next_round(player, **extra):
    return player.call('rounds', dict(source='map',book_id=BOOK,unit_id=UNIT,**extra))


def play(player, app, round_, wrong=False):
    with app.app_context():
        raw = s.get('animal_round', round_['id'],owner='learner:1')
    for item in raw['items']:
        answer = item['form']['answer']
        if round_['game'] == 'R01':
            body = dict(ids=item['pair'])
        elif round_['game']=='W04':
            body = dict(scenes=[dict(target='foil')] if wrong else answer['scenes'][0])
        else:
            body = dict(text='incorrect' if wrong else answer['accepted'][0])
        round_ = player.action(round_, answer=body)['round']
    assert round_['state']=='pending'
    return player.settle(round_)


def test_route_checkpoints_retry_reward_and_free_isolation(app, monkeypatch):
    setup(app, monkeypatch)
    player = Player(app)
    fresh = player.call(f'books/{BOOK}/units/{UNIT}')['chapter_route']
    assert [r['status'] for r in fresh['stages']]==['current','locked']
    raw = player.call('rounds',dict(source='free',book_id=BOOK,unit_id=UNIT,game='R01'))
    assert 'route_step' not in raw
    result = play(player,app,raw)
    assert result['free_practice'] and not result.get('stars') and result['coins']>0
    assert player.call(f'books/{BOOK}/units/{UNIT}')['chapter_route']==fresh

    learn=next_round(player)
    assert learn['route_step']['phase']=='practice'
    pending=play(player,app,learn)
    assert pending['route_result']['route']['next']['phase']=='challenge'
    assert pending['stars']['stars']==0
    challenge=next_round(player)
    assert challenge['route_step']['correct_required']==4
    assert player.action(challenge, action='reveal', status=422)['code']=='INVALID_ACTION'
    result=play(player,app,challenge,wrong=True)
    assert result['route_result']['pass_step'] is False
    assert result['route_result']['route']['next']['phase']=='review'
    assert not result['first_coins'] and not result['newly_unlocked']
    review=play(player,app,next_round(player))
    assert review['route_result']['route']['next']['phase']=='challenge'
    retry=next_round(player)
    assert retry['game']!=challenge['game']
    result=play(player,app,retry)
    assert result['stars']['stars']==1
    assert result['route_result']['route']['next']['index']==2
    assert player.call(f'books/{BOOK}/map')['units'][1]['unlocked'] is False
    play(player,app,next_round(player))
    final = next_round(player)
    result=play(player,app,final)
    assert result['stars']['stars']==2 and result['next_unit']=='next'
    assert result['route_result']['route']['passed']==2 and result['first_coins']==20 and result['first_xp']==30
    assert player.settle(final)==result
    assert player.call(f'books/{BOOK}/map')['units'][1]['unlocked']
    assert Player(app,2).call(f'books/{BOOK}/map')['units'][1]['unlocked'] is False


def test_legacy_clear_is_kept(app, monkeypatch):
    setup(app, monkeypatch)
    with app.app_context():
        g.owner='learner:1'
        p=progress(BOOK,UNIT)
        s.put('unit_progress',[BOOK,UNIT],dict(p,clear='paid'))
        s.put('map_milestone',[BOOK,UNIT],dict(stars=3,earned={}))
        db.session.commit()
    player=Player(app)
    info=player.call(f'books/{BOOK}/units/{UNIT}')
    assert info['stars']['stars']==3
    assert info['chapter_route']['passed']==2 and info['chapter_route']['next'] is None
    assert player.call(f'books/{BOOK}/map')['units'][1]['unlocked']
