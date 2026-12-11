"""Create the small, offline Chinese display subset used by non-game pages.

Inputs: .tmp/rounded-characters.json and .tmp/rounded-chunks/*.woff2.
Original font: Resource Han Rounded SC, Cyano Hao, SIL OFL 1.1.
The input chunks are distributed by https://fontsapi.zeoseven.com/989/main/.
"""
import base64
import json
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

chars = json.loads(Path('.tmp/rounded-characters.json').read_text('utf-8'))
sources = [TTFont(p) for p in Path('.tmp/rounded-chunks').glob('*.woff2')]
units = sources[0]['head'].unitsPerEm
glyphs, metrics, cmap = {}, {}, {}
empty_pen = TTGlyphPen(None)
glyphs['.notdef'], metrics['.notdef'] = empty_pen.glyph(), (units, 0)
for char in chars:
    cp = ord(char)
    font = next((f for f in sources if cp in f.getBestCmap()), None)
    if font is None:
        raise ValueError(f'Missing title character: {char}')
    original = font.getBestCmap()[cp]
    glyph_set = font.getGlyphSet()
    recording = DecomposingRecordingPen(glyph_set)
    glyph_set[original].draw(recording)
    pen = TTGlyphPen(None)
    recording.replay(Cu2QuPen(pen, max_err=1.0, reverse_direction='CFF ' in font))
    name = f'uni{cp:04X}'
    glyphs[name], metrics[name], cmap[cp] = pen.glyph(), font['hmtx'][original], name

builder = FontBuilder(units, isTTF=True)
builder.setupGlyphOrder(list(glyphs))
builder.setupCharacterMap(cmap)
builder.setupGlyf(glyphs)
builder.setupHorizontalMetrics(metrics)
builder.setupHorizontalHeader(ascent=880, descent=-120, lineGap=0)
builder.setupOS2(sTypoAscender=880, sTypoDescender=-120, sTypoLineGap=0,
                usWinAscent=1000, usWinDescent=200, usWeightClass=600)
builder.setupNameTable({
    'familyName': 'Deci Rounded UI', 'styleName': 'Semibold',
    'uniqueFontIdentifier': 'DeciRounded-ResourceHanSubset-20261209',
    'fullName': 'Deci Rounded UI Semibold', 'psName': 'DeciRoundedUI-Semibold',
    'version': 'Version 1.0',
    'copyright': sources[0]['name'].getDebugName(0),
    'licenseDescription': 'Derived from Resource Han Rounded SC, licensed under SIL OFL 1.1. Chinese UI title subset; outlines retained with quadratic conversion. This derivative remains under SIL OFL 1.1.',
    'licenseInfoURL': 'https://openfontlicense.org/open-font-license-official-text/',
})
builder.setupPost()
builder.setupMaxp()
builder.font.flavor = 'woff'
out = Path('.tmp/deci-rounded-title.woff')
builder.font.save(out)
encoded = base64.b64encode(out.read_bytes()).decode('ascii')
Path('app/templates/student-title-font.wxss').write_text(
    '/* Resource Han Rounded SC UI subset; SIL OFL 1.1; see licenses/resource-han-rounded-OFL.txt. */\n'
    '@font-face{font-family:"DeciRounded";font-style:normal;font-weight:600;font-display:swap;'
    f'src:url("data:font/woff;base64,{encoded}") format("woff");}}\n', 'utf-8')
licenses = Path('app/licenses')
licenses.mkdir(exist_ok=True)
(licenses / 'resource-han-rounded-OFL.txt').write_bytes(Path('.tmp/RHR-OFL.txt').read_bytes())
report = {
    'family': 'DeciRounded', 'original': 'Resource Han Rounded SC Regular 0.990',
    'original_source': 'https://github.com/CyanoHao/Resource-Han-Rounded',
    'distribution_source': 'https://fonts.zeoseven.com/items/989/',
    'license': 'SIL OFL 1.1', 'glyphs': len(chars), 'woff_bytes': out.stat().st_size,
    'css_bytes': Path('app/templates/student-title-font.wxss').stat().st_size,
    'scope': 'Static Chinese titles on .student-ui only; body, English, IPA and games retain system fonts.',
    'characters': ''.join(chars),
}
Path('docs/design/student-title-font.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), 'utf-8')
print(json.dumps({k: report[k] for k in ['glyphs', 'woff_bytes', 'css_bytes']}))
