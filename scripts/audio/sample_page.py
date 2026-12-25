"""Makes one page of the voice samples, with the sound inside it, so that it also opens on a phone.

    sample_page.py <samples folder> <page.html>
"""
import base64
import json
import sys
from pathlib import Path

folder, page = Path(sys.argv[1]), Path(sys.argv[2])
samples = json.loads((folder / 'samples.json').read_text(encoding='utf-8'))
sounds = {file: base64.b64encode((folder / file).read_bytes()).decode() for file in sorted({x['file'] for x in samples})}
listed = [{key: x[key] for key in ('language', 'prayer', 'place', 'voice', 'role', 'text', 'file')} for x in samples]
template = (Path(__file__).parent / 'sample_page.html').read_text(encoding='utf-8')
page.write_text(template.replace('/*SAMPLES*/[]', json.dumps(listed, ensure_ascii=False)).replace('/*SOUNDS*/{}', json.dumps(sounds)), encoding='utf-8')
print(f'{page}: {page.stat().st_size / 1e6:.1f} MB')
