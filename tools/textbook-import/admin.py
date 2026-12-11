"""得词本地教材编辑器。python3 admin.py --project <小程序目录>"""
import argparse
import csv
import html
import io
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

def escape(v):
    return html.escape(str(v), quote=True)

def parse_rows(text):
    reader = csv.DictReader(io.StringIO(text.lstrip('\ufeff')))
    required = ['unit_id','unit_name','en','zh']
    if reader.fieldnames != required:
        raise ValueError('CSV 表头应为 unit_id,unit_name,en,zh')
    units, seen = {}, set()
    for row in reader:
        if None in row or any(not (row[k] or '').strip() for k in required):
            raise ValueError(f'第 {reader.line_num} 行有空值或多余列')
        key, name, en, zh = [row[k].strip() for k in required]
        if not re.fullmatch(r'[a-zA-Z0-9_-]{1,64}',key):
            raise ValueError(f'第 {reader.line_num} 行单元标识无效')
        ident = (key, en.casefold(), zh)
        if ident in seen:
            raise ValueError(f'第 {reader.line_num} 行词义项重复')
        seen.add(ident)
        u = units.setdefault(key, dict(id=key,name=name,words=[]))
        if u['name'] != name: raise ValueError('同一单元标识出现了不同名称')
        u['words'].append(dict(en=en,zh=zh))
    if not units: raise ValueError('至少录入一个单元和一个词义项')
    return list(units.values())

def csv_text(book):
    out=io.StringIO();writer=csv.writer(out)
    writer.writerow(['unit_id','unit_name','en','zh'])
    for u in book.get('units',[]):
        for w in u['words']: writer.writerow([u['id'],u['name'],w['en'],w['zh']])
    return out.getvalue()

def boot(db, project):
    file=project/'textbooks/catalog.js'
    source=file.read_text(encoding='utf8')
    prefix='module.exports = '
    if not source.startswith(prefix): raise ValueError('找不到本项目的教材目录')
    db.executescript("""
    CREATE TABLE IF NOT EXISTS editions(id TEXT PRIMARY KEY, draft TEXT NOT NULL, rev INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS releases(id TEXT NOT NULL, version INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(id,version));
    """)
    if not db.execute('SELECT COUNT(*) FROM editions').fetchone()[0]:
        with db:
            for b in json.loads(source[len(prefix):]):
                raw=json.dumps(b,ensure_ascii=False)
                db.execute('INSERT INTO editions VALUES(?,?,1)',(b['id'],raw))
                db.execute('INSERT INTO releases VALUES(?,?,?)',(b['id'],b['version'],raw))
    export(db,project)

def export(db,project):
    books=[json.loads(r[0]) for r in db.execute('SELECT body FROM releases r WHERE version=(SELECT MAX(version) FROM releases WHERE id=r.id) ORDER BY id')]
    root=project/'textbooks'
    tmp=root/'catalog.js.tmp'
    tmp.write_text('module.exports = '+json.dumps(books,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    os.replace(tmp,root/'catalog.js')

def save(db,form,publish):
    bookid=form['id'].strip()
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,64}',bookid): raise ValueError('教材标识限字母、数字、下划线和短横线')
    if form['stage'] not in ('0','1','2'):raise ValueError('学段无效')
    b={k:form[k].strip() for k in ('edition','grade','volume')}
    if not all(b.values()):raise ValueError('请填写版本、年级和册次')
    b.update(id=bookid,stage=int(form['stage']),units=parse_rows(form['rows']))
    with db:
        row=db.execute('SELECT rev FROM editions WHERE id=?',(bookid,)).fetchone()
        rev=row[0] if row else 0
        if rev!=int(form['rev']): raise ValueError('草稿已更新或标识已存在，请刷新后重试')
        version=db.execute('SELECT COALESCE(MAX(version),0) FROM releases WHERE id=?',(bookid,)).fetchone()[0]
        b['version']=version+int(publish)
        raw=json.dumps(b,ensure_ascii=False)
        db.execute('INSERT OR REPLACE INTO editions VALUES(?,?,?)',(bookid,raw,rev+1))
        if publish: db.execute('INSERT INTO releases VALUES(?,?,?)',(bookid,b['version'],raw))
    return bookid

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--project',type=Path,required=True)
    parser.add_argument('--db',type=Path,default=Path(__file__).with_name('textbooks.sqlite'))
    parser.add_argument('--port',type=int,default=8765)
    import rule_editor
    args=parser.parse_args();db=sqlite3.connect(args.db);boot(db,args.project);rule_editor.boot(db,args.project)
    token=secrets.token_urlsafe(32)
    class Admin(BaseHTTPRequestHandler):
        def render(self,status=200,notice=''):
            key=parse_qs(urlparse(self.path).query).get('id',[''])[0]
            row=db.execute('SELECT draft,rev FROM editions WHERE id=?',(key,)).fetchone()
            b,rev=(json.loads(row[0]),row[1]) if row else ({},0)
            links=''.join(f'<li><a href="/?id={escape(i)}">{escape(json.loads(raw)["edition"])} · {escape(json.loads(raw)["grade"])} · {escape(json.loads(raw)["volume"])}</a></li>' for i,raw in db.execute('SELECT id,draft FROM editions ORDER BY id'))
            fields=''.join(f'<label>{label}<input required name="{k}" value="{escape(b.get(k,""))}" {"readonly" if rev and k=="id" else ""}></label>' for k,label in [('id','教材标识'),('edition','教材版本（例如人教版、外教版）'),('grade','年级'),('volume','册次')])
            stages=''.join(f'<option value="{i}" {"selected" if b.get("stage")==i else ""}>{v}</option>' for i,v in enumerate(['小学','初中','高中']))
            doc=f"""<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width"><title>得词 · 教材录入</title><style>*{{box-sizing:border-box}}body{{margin:auto;max-width:1050px;padding:32px;background:#f1f8ed;color:#1d3c2f;font:16px/1.6 system-ui}}main{{display:grid;grid-template-columns:1fr 2fr;gap:20px}}section,aside{{background:white;padding:22px;border-radius:18px}}label,input,textarea,select{{display:block;width:100%}}label{{margin:10px 0}}input,textarea,select,button{{padding:9px;border:1px solid #afc7b3;border-radius:8px;font:inherit}}button{{background:#176548;color:white;cursor:pointer}}a{{color:#17583e}}@media(max-width:700px){{main{{display:block}}}}body{{min-height:100vh;display:flex;flex-direction:column}}body{{padding-bottom:2px}}footer{{margin-top:auto;text-align:center;padding:2px 0 0;font-size:8px;font-weight:400;color:#868b88}}</style>
            <h1>得词 · 教材录入</h1><p>{escape(notice)}</p><main><aside><a href="/rules">管理闯关规则</a><hr><a href="/">＋ 新建教材</a><ul>{links}</ul></aside><section><form method="post"><input type="hidden" name="token" value="{token}"><input type="hidden" name="rev" value="{rev}">
            {fields}<label>学段<select name="stage">{stages}</select></label><label>导入 UTF-8 CSV 文件<input type="file" accept=".csv,text/csv" onchange="if(this.files[0])this.files[0].text().then(s=>document.getElementById('rows').value=s)"></label>
            <label>单元与词条（可直接编辑 CSV）<textarea rows="12" name="rows" id="rows">{escape(csv_text(b))}</textarea></label><button name="action" value="draft">保存草稿</button> <button name="action" value="publish">校验并发布到本地词库</button></form></section></main><footer>—— 深圳市泽帆宸科技提供技术支持 ——</footer></html>""".encode()
            self.send_response(status);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Content-Length',str(len(doc)));self.end_headers();self.wfile.write(doc)
        def do_GET(self):
            if self.headers.get('Host')!=f'127.0.0.1:{args.port}':self.send_error(403);return
            path=urlparse(self.path)
            if path.path in ('/rules','/api/challenge-rules'):
                is_api=path.path.startswith('/api/')
                raw=(json.dumps(rule_editor.latest(db),ensure_ascii=False) if is_api else rule_editor.form_html(db,parse_qs(path.query).get('id',[''])[0],token)).encode()
                self.send_response(200);self.send_header('Content-Type',('application/json' if is_api else 'text/html')+'; charset=utf-8');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(raw);return
            if path.path!='/':self.send_error(404);return
            msg='已保存。发布后的内容可在小程序重新编译后选择。' if 'ok=' in self.path else ''
            self.render(notice=msg)
        def do_POST(self):
            if self.headers.get('Host')!=f'127.0.0.1:{args.port}':self.send_error(403);return
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=2_000_000:self.send_error(413);return
            f={k:v[0] for k,v in parse_qs(self.rfile.read(n).decode(),keep_blank_values=True).items()}
            if not secrets.compare_digest(f.get('token',''),token):self.send_error(403);return
            try:
                if urlparse(self.path).path=='/rules':
                    rule_editor.publish(db,args.project,f)
                    self.send_response(303);self.send_header('Location','/rules?id='+f['chapter']);self.end_headers();return
                published=f.get('action')=='publish';key=save(db,f,published)
                if published:export(db,args.project)
            except (ValueError,KeyError,csv.Error) as e:self.render(422,str(e));return
            self.send_response(303);self.send_header('Location','/?id='+key+'&ok=1');self.end_headers()
    print(f'教材后台 http://127.0.0.1:{args.port}/',flush=True)
    HTTPServer(('127.0.0.1',args.port),Admin).serve_forever()
if __name__=='__main__':main()
