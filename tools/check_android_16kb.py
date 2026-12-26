#!/usr/bin/env python3
"""Fail if an Android shared library has a LOAD segment below 16 KB alignment."""

import glob
import os
import subprocess
import sys


def find_readelf(ndk):
    pattern = os.path.join(ndk, 'toolchains', 'llvm', 'prebuilt', '*', 'bin', 'llvm-readelf*')
    candidates = [path for path in glob.glob(pattern) if not path.endswith('.cmd')]
    if not candidates:
        raise SystemExit(f'llvm-readelf not found under {ndk}')
    return candidates[0]


def main():
    if len(sys.argv) < 3:
        raise SystemExit('usage: check_android_16kb.py <ndk-path> <libnode.so> [...]')
    readelf = find_readelf(sys.argv[1])
    failed = False
    for library in sys.argv[2:]:
        output = subprocess.check_output([readelf, '-lW', library], text=True)
        alignments = []
        for line in output.splitlines():
            fields = line.split()
            if fields and fields[0] == 'LOAD':
                alignments.append(int(fields[-1], 0))
        if not alignments:
            print(f'{library}: no LOAD segments found')
            failed = True
        elif min(alignments) < 0x4000:
            print(f'{library}: LOAD alignment {hex(min(alignments))} is below 0x4000')
            failed = True
        else:
            print(f'{library}: 16 KB compatible (LOAD alignments: {", ".join(hex(a) for a in alignments)})')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
