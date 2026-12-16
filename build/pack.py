# -*- coding: utf-8 -*-
# Packs extension/ into dist/subtitle-translator-<version>.zip for the Chrome Web Store.
#
# The version is read from the manifest, not from an argument: otherwise sooner or later
# an archive named after one version would carry the manifest of another, and the store would silently accept it.
#
# PRIVACY.md is not packed - the policy is published as a separate document linked
# from the store listing; there is no reason to duplicate it as a file inside the extension.
# CREDITS.md is packed: it holds third-party attributions, which belong with the code.
#
#   python build/pack.py           - build the archive
#   python build/pack.py --verify  - compare the archive with the contents of extension/
from __future__ import unicode_literals
import io
import json
import os
import sys
import zipfile

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT = os.path.join(BASE, 'extension')
DIST = os.path.join(BASE, 'dist')

SKIP_NAMES = {'PRIVACY.md'}
SKIP_SUFFIX = ('.map', '.orig', '.bak', '.check.js')
SKIP_DIRS = {'__pycache__', '.git'}


def collect():
    """Extension files in an order that does not depend on the file system."""
    out = []
    for root, dirs, files in os.walk(EXT):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS)
        for name in sorted(files):
            if name in SKIP_NAMES or name.endswith(SKIP_SUFFIX):
                continue
            full = os.path.join(root, name)
            rel = os.path.relpath(full, EXT).replace(os.sep, '/')
            out.append((rel, full))
    return out


manifest = json.loads(io.open(os.path.join(EXT, 'manifest.json'), encoding='utf-8').read())
version = manifest['version']
zip_path = os.path.join(DIST, 'subtitle-translator-%s.zip' % version)
files = collect()

if '--verify' in sys.argv:
    if not os.path.exists(zip_path):
        raise SystemExit('no archive %s - build it first' % os.path.relpath(zip_path, BASE))
    z = zipfile.ZipFile(zip_path)
    in_zip = set(z.namelist())
    on_disk = set(rel for rel, _ in files)
    problems = []
    for rel in sorted(on_disk - in_zip):
        problems.append('missing from the archive: %s' % rel)
    for rel in sorted(in_zip - on_disk):
        problems.append('extra in the archive: %s' % rel)
    for rel, full in files:
        if rel in in_zip and z.read(rel) != io.open(full, 'rb').read():
            problems.append('content differs: %s' % rel)
    zver = json.loads(z.read('manifest.json').decode('utf-8'))['version']
    if zver != version:
        problems.append('version in the archive %s, on disk %s' % (zver, version))
    print('archive : %s' % os.path.relpath(zip_path, BASE))
    print('files   : %d' % len(in_zip))
    print('version : %s' % zver)
    for p in problems:
        print('  PROBLEM: %s' % p)
    print('DIFFERENCES: %d' % len(problems))
    sys.exit(1 if problems else 0)

if not os.path.isdir(DIST):
    os.makedirs(DIST)

with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as z:
    for rel, full in files:
        z.write(full, rel)

print('built   : %s' % os.path.relpath(zip_path, BASE))
print('files   : %d, bytes %d' % (len(files), os.path.getsize(zip_path)))
for rel, _ in files:
    print('  %s' % rel)
