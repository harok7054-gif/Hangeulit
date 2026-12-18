"""Package only the compiled offline page and the three phone support files."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
PAGE = 'Hangeulit_Personal_Lab.html'
PACKAGE = ROOT / 'Hangeulit_Phone.zip'


def package():
    page = (ROOT / 'dist' / 'Hangeulit_Offline.html').read_bytes()
    if b'data-offline' not in page or b'githubInk.restore()' not in page:
        raise ValueError('Build the current offline page with python3 build.py first')
    files = {PAGE: page}
    for name in ['PHONE_KO.txt', 'start_phone.py', 'Start_Windows.cmd']:
        data = (ROOT / name).read_bytes().replace(b'\r\n', b'\n')
        files[name] = data.replace(b'\n', b'\r\n') if name.endswith('.cmd') else data
    (ROOT / PAGE).write_bytes(page)
    with ZipFile(PACKAGE, 'w') as archive:
        for name, data in files.items():
            entry = ZipInfo(name, (2026, 12, 18, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(PACKAGE) as archive:
        assert archive.namelist() == list(files)
        assert all(archive.read(k) == v for k, v in files.items())
    print('PASS mobile package', PACKAGE.stat().st_size, 'bytes', *files)


if __name__ == '__main__':
    package()
