"""Capture the user-supplied PEP Grade 9A edition from its own text layer."""

import argparse
from collections import Counter
from hashlib import file_digest
import json
from pathlib import Path
import re
import sys
import unicodedata

import pymupdf

SHA='25538732ec8a26780cfad5984fea5bccd7c755aa3a78686e8b10c1f8e2863de0'
ID='pep-en-grade9a-25538732'
TITLES=('The Changing World','Inspiring People','Smart Learning','Our Memory','Power of Ideas',
        'Beyond Earth','Feel the Rhythm','More than a Game')
STAGES=('今昔变化','人物与影响','学习方法','记忆方法','发明与创造','太空探索','音乐与情感','运动与赛事')
HAN=re.compile(r'[\u3400-\u9fff]')
PAGE=re.compile(r'\bp\.\s*(\d{1,2})$')
UNIT=re.compile(r'Unit\s+([1-8])$')
IPA=re.compile(r'(?<!\S)/([^/]+)/')
POS=re.compile(r'(?<!\S)(adj|adv|prep|pron|num|conj|interj|art|n|v)\.')
SAMPLES=(
 (14,'Our village has just built a new hospital.','我们村刚建好一所新医院。',None),
 (23,'Who is the person you admire the most?','你最敬佩的人是谁？',None),
 (34,'I believe reading is important for learning.','我认为阅读对学习很重要。','I believe (that) reading is important for learning.'),
 (44,'I can’t remember which things you asked me to buy.','我记不起你让我买哪些东西了。',None),
 (54,'A mini-camera is connected to the front of the glasses.','一台微型摄像机连接在眼镜的前面。',None),
 (64,'More astronauts will be sent there.','将有更多航天员被派往那里。',None),
 (74,'I like musicians who are creative.','我喜欢有创造力的音乐家。','I like musicians who / that are creative.'),
 (84,'Either Wang Yaming or Adam is a possible choice.','王亚明和亚当都有可能入选。',None),
)


def compact(value):
    return ' '.join(value.split())


def normalized(value):
    return re.sub(r'\s+','',unicodedata.normalize('NFKC',value).replace('’',"'").casefold())


def row_for(raw,unit,pdf_page,column,printed,source_type):
    han=HAN.search(raw)
    if not han:
        raise ValueError(f'Missing Chinese gloss on PDF page {pdf_page}, column {column}: {raw}')
    prefix,meaning=raw[:han.start()].strip(),raw[han.start():].strip()
    phones=IPA.findall(prefix)
    lead=compact(IPA.sub(' ',prefix))
    pos=POS.search(lead)
    surface=(lead[:pos.start()] if pos else lead).strip()
    alternatives=re.findall(r'\(=\s*([A-Za-z][A-Za-z\- ]*)\)',surface)
    surface=compact(re.sub(r'\(=[^)]*\)','',surface))
    if not re.search('[A-Za-z]',surface) or POS.match(surface) or HAN.search(surface):
        raise ValueError(f'No usable headword on PDF page {pdf_page}, column {column}: {raw}')
    return dict(unit=unit,term=surface,zh=meaning,phonetic=' '.join(compact(x) for x in phones),variants=alternatives,
                pos=pos.group(1) if pos else '',file_page=pdf_page,column=column,reference_page=printed,
                raw=raw,source_type=source_type)


def glossary(doc,start,end,source_type):
    result=[]
    unit=0
    pending=''
    origin=None
    for no in range(start,end+1):
        page=doc[no-1]
        mid=275 if no%2==0 else 246  # Alternating binding margins in this edition.
        top=105 if no in (116,126,135) else 34
        for col,(x1,x2) in enumerate(((35,mid),(mid,489)),1):
            for line in page.get_text('text',clip=pymupdf.Rect(x1,top,x2,690),sort=True).splitlines():
                line=compact(line)
                if not line:
                    continue
                if marker:=UNIT.fullmatch(line):
                    if pending:
                        raise ValueError(f'An incomplete entry precedes Unit {marker[1]} on page {no}: {pending}')
                    unit=int(marker[1]);continue
                if source_type=='alphabetical' and re.fullmatch('[A-Z]',line):
                    continue
                if not pending:
                    origin=(no,col)
                pending=compact(pending+' '+line)
                if printed:=PAGE.search(pending):
                    text=pending[:printed.start()].strip()
                    result.append(row_for(text,unit,*origin,int(printed[1]),source_type))
                    pending=''
    if pending:
        raise ValueError(f'An unfinished glossary entry remained at the end: {pending}')
    return result


def section(no):
    if 10<=no<=89:
        return 'unit'
    for stop,name in ((9,'front_matter'),(102,'reading_plus'),(112,'listening_scripts'),(115,'grammar'),
                      (125,'unit_glossary'),(134,'alphabetical_index'),(135,'primary_glossary'),(139,'irregular_verbs')):
        if no<=stop:
            return name
    return 'back_matter'


def capture(source):
    with source.open('rb') as f:
        checksum=file_digest(f,'sha256').hexdigest()
    if checksum!=SHA:
        raise ValueError('This extractor is pinned to the inspected PEP Grade 9A PDF. Review layout before adding another fingerprint.')
    with pymupdf.open(source) as doc:
        if len(doc)!=142:
            raise ValueError('Unexpected physical page count.')
        entries=glossary(doc,116,125,'unit_glossary')
        index=glossary(doc,126,134,'alphabetical')
        primary=glossary(doc,135,135,'primary_glossary')
        if any(not row['unit'] or (row['reference_page']-1)//10+1!=row['unit'] for row in entries+primary):
            raise ValueError('A word reference fell outside its Unit.')
        u=Counter((normalized(row['term']),row['reference_page']) for row in entries)
        a=Counter((normalized(row['term']),row['reference_page']) for row in index)
        samples=[]
        pages=[]
        for no,page in enumerate(doc,1):
            text=page.get_text('text')
            tag=section(no)
            pages.append(dict(file_page=no,printed_page=str(no-9) if 10<=no<=139 else None,
                              section=tag,unit_no=(no-10)//10+1 if tag=='unit' else None,text=text))
        for unit,(no,en,zh,original) in enumerate(SAMPLES,1):
            expected=original or en
            if normalized(expected) not in normalized(pages[no-1]['text']):
                raise ValueError(f'Selected training sentence cannot be located on PDF page {no}.')
            samples.append(dict(unit=unit,file_page=no,printed_page=no-9,en=en,zh=zh,source_en=expected,adapted=bool(original)))
    return dict(edition=ID,title='英语 九年级 上册',publisher='人民教育出版社',grade=9,stage='初中',volume='上册',isbn=None,
                source_sha256=checksum,source_filename=source.name,units=[dict(no=i,title=title,theme=theme,file_page=10+(i-1)*10)
                    for i,(title,theme) in enumerate(zip(TITLES,STAGES),1)],entries=entries,primary=primary,pages=pages,
                reconciliation=dict(alphabetical_count=len(index),matched=sum((a&u).values()),
                                    only_alphabetical=sorted((a-u).elements()),only_unit=sorted((u-a).elements())),
                samples=samples)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('pdf',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    book=capture(args.pdf)
    if args.output==Path('-'):
        sys.stdout.buffer.write((json.dumps(book,ensure_ascii=False)+'\n').encode('utf-8'))
        raise SystemExit(0)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(book,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(dict(units=len(book['units']),entries=len(book['entries']),primary=len(book['primary']),
                          pages=len(book['pages']),reconciliation=book['reconciliation']),ensure_ascii=False))
