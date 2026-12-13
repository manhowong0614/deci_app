"""Capture the supplied PEP Senior High compulsory volume 1 (physical coordinates)."""
import argparse
from collections import Counter
from hashlib import file_digest
import json
from pathlib import Path
import re
import sys
import unicodedata

import pymupdf


SHA='cd1b44e52f16fdcab17481b012ef5d343b2c1a2009b7f46d2884915d665063da'
EDITION='pep-en-senior-compulsory1-cd1b44e5'
UNITS=(('Welcome Unit','Welcome Unit',8),('Unit 1','Teenage Life',18),('Unit 2','Travelling Around',30),
       ('Unit 3','Sports and Fitness',42),('Unit 4','Natural Disasters',54),('Unit 5','Languages Around the World',66))
MARKERS={label.lower():i for i,(label,_,_) in enumerate(UNITS,1)}
HAN=re.compile(r'[\u3400-\u9fff]')
POS=re.compile(r'(?:^|\s)((?:adj|adv|prep|pron|num|conj|interj|abbr|aux|art|det|vt|vi|n|v)\.(?:\s*&\s*v[ti]\.)?)$')
IPA=re.compile(r'/([^/]+)/')
IPA_GLYPHS=str.maketrans({**dict(zip('\uf022\uf025\uf033\uf040\uf041\uf044\uf051\uf053\uf054\uf055\uf056\uf05a\uf07b',
                                    'ˈˌɜəɑðɒʃθʊʌʒæ')),**dict(zip('INOS:', 'ɪŋɔʃː'))})
INDEX_UNIT=re.compile(r'\(([w1-5])\)\s*$')
SAMPLES=(
    (11,'I think that tomorrow will be a great day!','我觉得明天会是很棒的一天！'),
    (108,'Going from junior high school to senior high school is a really big challenge.','从初中过渡到高中真是一项巨大的挑战。'),
    (34,'Stay in a local hotel, visit the museums, admire the architecture, enjoy the excellent local food, and go shopping at the local markets.','住在当地旅馆，参观博物馆，欣赏建筑，品尝当地美食，并去当地市场购物。'),
    (111,'One of the best players had been injured, and the team captain had to leave because of heart problems.','最优秀的队员之一受伤了，队长也因为心脏问题不得不离队。'),
    (112,'It seemed as if the world were coming to an end!','仿佛世界末日即将来临！'),
    (69,'At the beginning, written Chinese was a picture-based language.','起初，书面汉语是一种以图画为基础的语言。'),
)


def clean(s):
    return ' '.join(s.split())


def key(s):
    return clean(unicodedata.normalize('NFKC',s).replace('’',"'")).casefold()


def text_rows(page,pdf_page):
    top=216 if pdf_page in (119,125) else 51
    for col,(left,right) in enumerate(((40,296),(296,561)),1):
        rows=[]
        for block in page.get_text('dict',clip=pymupdf.Rect(left,top,right,800))['blocks']:
            for line in block.get('lines',[]):
                spans=[s for s in line['spans'] if s['text'].strip()]
                if spans:
                    rows.append((spans[0]['origin'],spans))
        # Index markers sit slightly above the baseline of the word beside them.
        for (x,y),spans in sorted(rows,key=lambda row:(row[0][1]+(1.5 if INDEX_UNIT.fullmatch(clean(''.join(s['text'] for s in row[1]))) else 0),row[0][0])):
            yield col,round(y,1),clean(''.join(s['text'] for s in spans)),spans


def extract(doc,start,end,index=False):
    records=[]
    unit=None
    for no in range(start,end+1):
        for col,y,line,spans in text_rows(doc[no-1],no):
            if not index and key(line) in MARKERS:
                unit=MARKERS[key(line)]
                continue
            if index and (re.fullmatch('[A-Z]',line) or line in ('Vocabulary','Appendices')):
                continue
            if not index and line=='NAmE':
                continue
            lead=next((i for i,s in enumerate(spans) if s['text'].strip() not in ('△','▵','∆')),0)
            head=spans[lead]['font'] in ('DIN-Medium','DIN-Regular') and re.search('[A-Za-z]',spans[lead]['text'])
            if head:
                term=clean(spans[lead]['text'])
                if HAN.search(term):
                    raise ValueError(f'Unexpected Han characters inside headword at {no}/{col}/{y}: {term}')
                tail=clean(''.join(s['text'] for s in spans[lead+1:]))
                records.append(dict(unit=unit,term=term,file_page=no,column=col,y=y,
                    curriculum=spans[lead]['font']=='DIN-Medium',raw=[term+(f' {tail}' if tail else '')],
                    proper=bool(lead)))
            elif records:
                records[-1]['raw'].append(line)
            else:
                raise ValueError(f'Unexpected opening text at {no}/{col}/{y}: {line}')
    return records


def finish(record,index=False):
    term=record['term']
    lines=record['raw'][:]
    lines[0]=lines[0][len(term):].strip()
    raw=' '.join(lines)
    variants=[]
    suffix=re.search(r'\s*\(NAmE\s+(-[a-z]+)\)\s*',raw)
    if suffix:
        for old,new in (('ise','-ize'),('isation','-ization'),('our','-or'),('re','-er')):
            if suffix[1]==new and term.endswith(old):
                variants.append(term[:-len(old)]+new[1:])
    senses=[]
    prefix=[]
    for line in lines:
        line=clean(IPA.sub(' ',line))
        line=re.sub(r'^\(NAmE\s*-[a-z]+\)\s*','',line)
        if index:
            line=INDEX_UNIT.sub('',line).strip()
        han=HAN.search(line)
        if not han:
            if line:
                prefix.append(line)
            continue
        grammar=clean(' '.join(prefix+[line[:han.start()]]))
        grammar=re.sub(r'\s*[（(\[].*$','',grammar).strip()
        pos=POS.search(grammar)
        first=next((i for i,ch in enumerate(line) if HAN.fullmatch(ch) or ch in '（('),han.start())
        paren=re.match(r'\([^)]+\)\s*',line[first:])
        if paren and not HAN.search(paren[0]) and first+paren.end()<=han.start():
            first+=paren.end()
        gloss=clean(line[first:])
        if not senses or pos:
            senses.append(dict(pos=pos[1] if pos else '',zh=gloss))
        else:
            separator='' if senses[-1]['zh'].endswith(('；','，','、')) or not line.startswith(('（','(')) else '；'
            senses[-1]['zh']+=separator+gloss
        prefix=[]
    if not senses:
        raise ValueError(f'Missing Chinese gloss: {record}')
    if index:
        marker=INDEX_UNIT.search(raw)
        if not marker:
            raise ValueError(f'Missing index Unit marker: {record}')
        record['unit']=1 if marker[1]=='w' else int(marker[1])+1
    phone=' / '.join(clean(''.join(part if part in ('NAmE','BrE') else part.translate(IPA_GLYPHS)
                                for part in re.split(r'(NAmE|BrE)',p))) for p in IPA.findall(raw))
    if re.search(r'[\ue000-\uf8ff]',phone):
        raise ValueError(f'Unmapped IPA characters: {term} {phone}')
    return {**record,'raw':'\n'.join(record['raw']),'printed_page':record['file_page']-7,'senses':senses,
            'zh':'；'.join(v['zh'] for v in senses),'phonetic':phone,'variants':variants,'source_type':'unit_glossary'}


def classify(no):
    if 8<=no<=77:
        return 'unit',max(i for i,(_,_,start) in enumerate(UNITS,1) if start<=no)
    if 78<=no<=107:
        return 'workbook',(no-78)//6+2
    for end,section in ((7,'front_matter'),(114,'notes'),(118,'grammar'),(124,'unit_glossary'),
                        (131,'alphabetical_index'),(133,'irregular_verbs'),(138,'back_matter')):
        if no<=end:
            return section,None
    raise ValueError(f'Unknown physical page {no}')


def capture(source):
    with source.open('rb') as f:
        digest=file_digest(f,'sha256').hexdigest()
    if digest!=SHA:
        raise ValueError('The source is not the verified edition. Recheck page layout before importing.')
    with pymupdf.open(source) as doc:
        if len(doc)!=138:
            raise ValueError('Unexpected page count.')
        entries=[finish(row) for row in extract(doc,119,124)]
        index=[finish(row,True) for row in extract(doc,125,131,True)]
        unit_keys=Counter((r['unit'],key(r['term'])) for r in entries)
        index_keys=Counter((r['unit'],key(r['term'])) for r in index)
        pages=[]
        for no,p in enumerate(doc,1):
            section,unit=classify(no)
            pages.append(dict(file_page=no,printed_page=no-7 if 8<=no<=133 else None,section=section,
                              unit_no=unit,text=p.get_text()))
        samples=[]
        for i,(no,en,zh) in enumerate(SAMPLES,1):
            text=key(pages[no-1]['text'])
            if key(en) not in text:
                raise ValueError(f'Sentence is not present on physical page {no}: {en}')
            samples.append(dict(unit=i,file_page=no,printed_page=no-7,en=en,zh=zh,source_en=en,adapted=False))
    return dict(edition=EDITION,title='英语 必修第一册',publisher='人民教育出版社',grade=10,stage='高中',volume='必修第一册',isbn=None,
                source_sha256=SHA,source_filename=source.name,
                units=[dict(no=i,label=label,title=title,file_page=start,printed_page=start-7)
                       for i,(label,title,start) in enumerate(UNITS,1)],entries=entries,primary=[],pages=pages,samples=samples,
                reconciliation=dict(alphabetical_count=len(index),matched=sum((unit_keys&index_keys).values()),
                                    only_alphabetical=sorted((index_keys-unit_keys).elements()),only_unit=sorted((unit_keys-index_keys).elements())))


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('pdf',type=Path)
    cli.add_argument('output',type=Path)
    args=cli.parse_args()
    course=capture(args.pdf)
    if args.output==Path('-'):
        sys.stdout.buffer.write((json.dumps(course,ensure_ascii=False)+'\n').encode('utf-8'))
        raise SystemExit(0)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(course,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    print(json.dumps(dict(pages=len(course['pages']),entries=len(course['entries']),units=Counter(e['unit'] for e in course['entries']),
                          reconciliation=course['reconciliation']),ensure_ascii=False))
