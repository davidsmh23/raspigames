#!/usr/bin/env python3
"""Genera video.html a partir de video.tpl.html metiéndole el nº de fotogramas reales de ../out/video-frames/<escena>/ (los graba capture.js).
Uso: python3 build.py   ·   luego: node render.js es   y   node render.js en   (ver README.md)"""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
FR = os.path.join(HERE, '..', 'out', 'video-frames')
frames = {d: len([f for f in os.listdir(os.path.join(FR, d)) if f.endswith('.jpg')]) for d in sorted(os.listdir(FR))} if os.path.isdir(FR) else {}
tpl = open(os.path.join(HERE, 'video.tpl.html'), encoding='utf-8').read()
assert '/*@@FRAMES@@*/{}' in tpl
open(os.path.join(HERE, 'video.html'), 'w', encoding='utf-8').write(tpl.replace('/*@@FRAMES@@*/{}', json.dumps(frames)))
print('video.html listo', frames)
