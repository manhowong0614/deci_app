"""Versioned chapter settings. One release contains an atomic snapshot of all chapters."""
import csv
import html
import json
import os

def read_module(path):
    return json.loads(path.read_text(encoding='utf-8').split('module.exports = ',1)[1].strip().rstrip(';'))

def latest(db):
    return json.loads(db.execute('SELECT body FROM challenge_versions ORDER BY version DESC LIMIT 1').fetchone()[0])

def export(db,project):
    dest=project/'lib/published-rules.js'
    tmp=dest.with_suffix('.tmp')
    tmp.write_text('module.exports = '+json.dumps(latest(db),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    os.replace(tmp,dest)

def boot(db,project):
    db.execute('CREATE TABLE IF NOT EXISTS challenge_versions(version INTEGER PRIMARY KEY,body TEXT NOT NULL)')
    if not db.execute('SELECT 1 FROM challenge_versions LIMIT 1').fetchone():
        data=read_module(project/'lib/published-rules.js')
        with db: db.execute('INSERT INTO challenge_versions VALUES(?,?)',(data['version'],json.dumps(data,ensure_ascii=False)))
    export(db,project)

def publish(db,project,form):
    with db:
        db.execute('BEGIN IMMEDIATE')
        release=latest(db)
        if int(form['revision'])!=release['version']:raise ValueError('规则已由其他窗口更新，请刷新后再发布')
        key=form['chapter'];old=release['chapters'][key]
        stage,level=map(int,key.split('-'))
        levels=read_module(project/'vocabulary.js')[stage]['levels']
        pool=sorted({int(n)-1 for n in form['pool'].split(',')})
        if not pool or (level<len(levels) and level not in pool) or not all(0<=i<len(levels) for i in pool):raise ValueError('选词范围必须含本关且仅限同学段有效关号')
        capacity=len({en for i in pool for en,zh in levels[i]['pairs']})
        count,gate=int(form['count']),int(form['passStars'])
        if not (4 if old.get('boss',level==len(levels)-1) else 1)<=count<=capacity:raise ValueError(f'题量超过词池容量 {capacity} 或不足最低题量（首领关至少 4 题）')
        if gate not in (1,2,3):raise ValueError('通关星数须为 1 至 3')
        tiers=[]
        for line in csv.reader(form['tiers'].strip().splitlines()):
            if len(line)!=4:raise ValueError('奖励表每行需要四列')
            n,s,x,c=map(int,line)
            if not (0<=n<=count and 0<=s<=3 and 0<=x<=100000 and 0<=c<=100000):raise ValueError('档位数值不在有效范围')
            if tiers and (n<=tiers[-1]['min'] or any(a<tiers[-1][f] for a,f in [(s,'stars'),(x,'xp'),(c,'coins')])):raise ValueError('答对门槛须递增，奖励与星数须单调不减')
            tiers.append(dict(min=n,stars=s,xp=x,coins=c))
        if not tiers or tiers[0]['min']!=0 or tiers[0]['coins'] or tiers[0]['xp'] or tiers[-1]['stars']<gate:raise ValueError('首档须从 0 开始且不发经验和金币，最高档须足以通关')
        release['chapters'][key]=dict(old,count=count,pool=pool,passStars=gate,tiers=tiers)
        release['version']+=1
        db.execute('INSERT INTO challenge_versions VALUES(?,?)',(release['version'],json.dumps(release,ensure_ascii=False)))
    export(db,project)

def form_html(db,key,token):
    data=latest(db)
    key=key if key in data['chapters'] else '0-0';r=data['chapters'][key]
    links=' · '.join(f'<a href="/rules?id={k}">{html.escape(x["name"])}</a>' for k,x in data['chapters'].items())
    rows='\n'.join(','.join(str(t[f]) for f in ['min','stars','xp','coins']) for t in r['tiers'])
    return f'''<!doctype html><meta charset="utf-8"><title>得词 · 闯关规则</title><style>body{{max-width:820px;margin:32px auto;font:16px/1.7 system-ui;background:#f2f9ed;color:#233e32;padding:20px}}form{{background:#fff;border-radius:12px;padding:24px}}label,textarea{{display:block;margin:12px 0}}textarea,input,button{{padding:9px;font:inherit}}a{{color:#176b4d}}button{{background:#176b4d;color:white;border:0;border-radius:8px}}</style><a href="/">返回教材后台</a><h1>闯关规则</h1><nav>{links}</nav><h2>{html.escape(r['name'])} · 当前版本 {data['version']}</h2><form method="post" action="/rules"><input type="hidden" name="token" value="{token}"><input type="hidden" name="chapter" value="{key}"><input type="hidden" name="revision" value="{data['version']}">
    <label>选词范围（同学段关号，用英文逗号分隔） <input name="pool" required value="{','.join(str(i+1) for i in r['pool'])}"></label><label>每局题量 <input type="number" min="1" name="count" value="{r['count']}" required></label><label>解锁下一关需要的星数 <input type="number" min="1" max="3" name="passStars" value="{r['passStars']}" required></label><label>奖励表（答对至少几题，星数，经验值，金币）<textarea name="tiers" cols="42" rows="10" required>{rows}</textarea></label><p>取满足条件的最高档；重玩只发超出已领最高额度的差额。每日首次奖励另计。</p><button>校验并发布规则</button></form>'''
