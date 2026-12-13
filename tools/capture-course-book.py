"""Capture either verified Beijing Grade 3 volume and reconcile its glossary with the index."""

import argparse
from collections import Counter
from hashlib import file_digest
import json
from pathlib import Path
import re
import sys
import unicodedata

import pdfplumber

BOOK_SHA = "42c0354e71ec561051e78ea41ddd081af6d13ef67316a60182c683e6bea46d76"
EDITION = "bjpress-en-grade3a-2024-ed1"
LOWER_SHA = "129026f92912b738d68154a9eac9c3e2161999732c29779f1973a6eb0d209de7"
LOWER_EDITION = "bjpress-en-grade3b-9787200191783"
GROUPS = (((1, 2, 3, 4), (5, 6, 7, 8)), ((9, 10, 11, 12), (15, 16, 17, 18)),
          ((19, 20, 21, 22), (23, 24, 25, 26)))
NUMBERS = "One Two Three Four Five Six Seven Eight".split()
NEW_FORMS = {
    "hello/hi": ("hello", "hi"), "a/an": ("a", "an"), "mr": ("Mr", "Mr."),
    "child": ("child", "children"), "mum": ("mum", "mother", "mom"),
    "dad": ("dad", "father"), "photo": ("photo", "photograph"), "man": ("man", "men"),
}
LOWER_FORMS = {"be": ("be", "am", "is", "are"), "leaf": ("leaf", "leaves")}


def index_key(value):
    value = unicodedata.normalize("NFKC", value)
    return re.sub(r"\s+", "", value.split("(", 1)[0].lower()).rstrip(".")


def page_text(page, clean_layers):
    if clean_layers:
        page = page.dedupe_chars(tolerance=1, extra_attrs=())
    return page.extract_text(x_tolerance=2.5) or ""


def glossaries(pdf, lower=False):
    words = []
    for pdf_no, groups in enumerate(GROUPS, 85):
        page = pdf.pages[pdf_no - 1]
        for col, candidates in enumerate(groups):
            x0, x1 = (0, 253) if col == 0 else (254, page.width)
            active, pending, grouped = None, None, []
            for line in page_text(page.crop((x0, 0, x1, page.height)), lower).splitlines():
                line = line.strip()
                if line.isascii() and line.isdigit() and int(line) in candidates:
                    active = int(line)
                    grouped.append(active)
                    pending = None
                    continue
                if not active or not line:
                    continue
                first_zh = re.search(r"[\u3400-\u9fff]", line)
                if first_zh and re.match(r"[A-Za-z]", line):
                    label, gloss = line[:first_zh.start()].strip(), line[first_zh.start():]
                    if lower and label.endswith('…'):
                        bare = label.rstrip('…')
                        label, gloss = bare.strip(), label[len(bare):] + gloss
                    pending = None
                elif first_zh and pending:
                    label, gloss = pending, line
                    pending = None
                elif first_zh:
                    last = words[-1]
                    assert last["lesson_no"] == active
                    last["zh"] += line
                    continue
                elif re.fullmatch(r"[A-Za-z][a-z -]+", line) and not line.startswith("Unit "):
                    pending = line
                    continue
                else:
                    continue
                match = index_key(label)
                forms = (LOWER_FORMS if lower else NEW_FORMS).get(match) or (re.split(r"[（(]", label)[0].strip(),)
                words.append(dict(lesson_no=active, glossary_page=pdf_no, column=col+1,
                                  term=label, forms=forms, zh=gloss, index_key=match))
            assert tuple(grouped) == candidates, (pdf_no, col, grouped)
    return words


def check_index(pdf, words, lower=False):
    references = {}
    for pdf_no in (88, 89):
        page = pdf.pages[pdf_no-1]
        lines = (page_text(page, True) if lower else page.extract_text() or "").splitlines()
        if lower and pdf_no == 88:
            lines = lines[next(i for i, line in enumerate(lines) if line.startswith('A ')):]
        for line in lines:
            initial = r"^[A-Z] (?=[A-Za-z])" if lower else r"^[A-Z] (?=[a-z]|I\s*\()"
            line = re.sub(initial, "", line.strip())
            if line.startswith("Word List"):
                continue
            for match in re.finditer(r"([^\d]+?)\(\s*(\d{1,2})\s*\)", line):
                key, lesson = index_key(match[1]), int(match[2])
                assert key and key not in references, key
                references[key] = (lesson,pdf_no)
    from_glossary = {row["index_key"]:row["lesson_no"] for row in words}
    from_index = {key:value[0] for key,value in references.items()}
    assert from_glossary == from_index, (sorted(from_glossary.items()-from_index.items()),sorted(from_index.items()-from_glossary.items()))
    assert len(words) == len(references) == (141 if lower else 160)
    for row in words:
        row["index_page"] = references[row["index_key"]][1]


def capture(source):
    with source.open('rb') as handle:
        checksum = file_digest(handle,'sha256').hexdigest()
    if checksum not in (BOOK_SHA, LOWER_SHA):
        raise ValueError('The source PDF does not match a verified Beijing Grade 3 edition.')
    lower = checksum == LOWER_SHA
    with pdfplumber.open(source) as pdf:
        assert len(pdf.pages) == 90
        units, lessons = [], []
        for toc in (5,6):
            page = pdf.pages[toc-1]
            lines = (page_text(page, True) if lower else page.extract_text() or "").splitlines()
            for line in lines:
                unit = re.match(r"Unit (\w+) (.+?) (\d+)$", line)
                if unit:
                    units.append(dict(no=NUMBERS.index(unit[1])+1,title=unit[2],printed_page=int(unit[3]),toc_file_page=toc))
                    continue
                lesson = re.match(r"(\d{1,2}) (.+?) (\d+)$", line)
                if lesson:
                    lessons.append(dict(no=int(lesson[1]),unit_no=units[-1]['no'],title=lesson[2],printed_page=int(lesson[3]),toc_file_page=toc))
        assert [r['no'] for r in units] == list(range(1,9))
        assert [r['no'] for r in lessons] == list(range(1,29))
        words = glossaries(pdf, lower)
        check_index(pdf, words, lower)
        pages, lesson_pages = [], {r['printed_page']+shift:r['no'] for r in lessons for shift in (0,1)}
        for printed in range(1,78):
            file_page = printed + 7
            page = pdf.pages[file_page-1]
            text = (page_text(page, True) if lower else page.extract_text() or "").strip()
            lesson = lesson_pages.get(printed)
            unit = max((u for u in units if u['printed_page']<=printed),key=lambda u:u['no'])['no']
            pages.append(dict(file_page=file_page,printed_page=printed,unit_no=unit,lesson_no=lesson,
                              kind='lesson_text_capture' if lesson else 'supplementary_text_capture',
                              review_state='layout_review_pending' if text else 'image_only',text=text))
        assert len({r['lesson_no'] for r in pages if r['lesson_no']})==28
    counts = Counter(row['lesson_no'] for row in words)
    return dict(edition_key=LOWER_EDITION if lower else EDITION,source_sha256=checksum,units=units,lessons=lessons,words=words,pages=pages,
                coverage=dict(words_per_lesson=counts,original_audio='not_supplied',speaking_review='not_reviewed'))


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--pdf',type=Path,required=True)
    cli.add_argument('--output',type=Path,required=True,help='Use - to stream JSON to stdout.')
    args=cli.parse_args()
    data=capture(args.pdf)
    payload=(json.dumps(data,ensure_ascii=False,indent=2)+'\n').encode('utf-8')
    if args.output==Path('-'):
        sys.stdout.buffer.write(payload)
    else:
        args.output.parent.mkdir(parents=True,exist_ok=True)
        args.output.write_bytes(payload)
        print('units:',len(data['units']),'lessons:',len(data['lessons']),'word rows:',len(data['words']),'page captures:',len(data['pages']))


if __name__=='__main__':
    main()
