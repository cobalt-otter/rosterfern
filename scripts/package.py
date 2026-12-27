"""Build reviewed local download candidates from a fixed list of public files."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo
import json


ROOT = Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version']
OUT = ROOT / 'artifacts'
FILES = [
    'LICENSE', 'NOTICE.md', 'README.md', 'README.zh-CN.md',
    'docs/format.md', 'docs/format.zh-CN.md',
    'docs/board.png', 'docs/board-zh.png', 'docs/repair.png', 'docs/repair-zh.png',
    'docs/mobile-zh.png',
    'examples/weekend.json', 'examples/busy.json', 'examples/gap.json', 'examples/weekend.csv',
    'portable/rosterfern.html',
]


def content(name):
    source = ROOT / name
    if not source.is_file() or source.is_symlink() or source.resolve() != source:
        raise ValueError(f'Expected regular in-tree file {name}')
    return source.read_bytes()


def main():
    OUT.mkdir(exist_ok=True)
    html = OUT / f'rosterfern-{VERSION}.html'
    archive = OUT / f'rosterfern-{VERSION}-offline.zip'
    html.write_bytes(content('portable/rosterfern.html'))
    # Stored entries and fixed metadata keep results independent of zlib and mtimes.
    with ZipFile(archive, 'w') as bundle:
        for name in sorted(FILES):
            entry = ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            bundle.writestr(entry, content(name))
    with ZipFile(archive) as bundle:
        if bundle.namelist() != sorted(FILES) or any(
            bundle.read(name) != content(name) for name in FILES
        ):
            raise ValueError('Unexpected archive contents')
    checksums = ''.join(
        f'{sha256(path.read_bytes()).hexdigest()}  {path.name}\n'
        for path in sorted([html, archive])
    )
    (OUT / 'SHA256SUMS.txt').write_bytes(checksums.encode('ascii'))
    print(checksums, end='')


if __name__ == '__main__':
    main()
