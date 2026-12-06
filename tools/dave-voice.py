#!/usr/bin/env python3
"""Regenerate Captain Dave's voice clips for site/mind-over-mast.html.

Run this whenever DAVE lines change in the game. It reads every line straight from the
game (allDaveLines() in the page) and writes one MP3 per line to site/mind-over-mast-voice/.

Voice: Piper neural TTS, model en_GB-vctk-medium, speaker p237 (a man from Fife).
Licence: CC BY 4.0 (VCTK corpus); the game's title screen carries the credit.

Needs: pip install piper-tts playwright; ffmpeg; the model files next to this script or in
--model-dir (en_GB-vctk-medium.onnx and .onnx.json from huggingface.co/rhasspy/piper-voices,
under en/en_GB/vctk/medium/). The model is large and is not committed.

    python3 tools/dave-voice.py --model-dir /path/to/models
"""
import argparse, json, os, re, subprocess, sys, tempfile, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument('--model-dir', default=str(pathlib.Path(__file__).resolve().parent))
ap.add_argument('--speaker', default='p237')
a = ap.parse_args()
model = os.path.join(a.model_dir, 'en_GB-vctk-medium.onnx')
spk = str(json.load(open(model + '.json'))['speaker_id_map'][a.speaker])

# 1. every line the game can say, from the game itself
js = """
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://%s'); await p.waitForTimeout(300);
  process.stdout.write(JSON.stringify(await p.evaluate(() => allDaveLines()))); await b.close(); })();
""" % (ROOT / 'site' / 'mind-over-mast.html')
lines = json.loads(subprocess.run(['node', '-e', js], check=True, capture_output=True, text=True).stdout)

# 2. one clip per line
out = ROOT / 'site' / 'mind-over-mast-voice'; out.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    for key, text in lines.items():
        spoken = re.sub(r"\b[A-Z][A-Z'’]+\b", lambda w: w.group(0)[0] + w.group(0)[1:].lower(), text).replace('’', "'")
        wav = os.path.join(tmp, key + '.wav')
        subprocess.run([sys.executable, '-m', 'piper', '-m', model, '-s', spk, '--length-scale', '0.92', '--noise-scale', '0.75', '-f', wav],
                       input=spoken.encode(), check=True, capture_output=True)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-af',
                        'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-16:TP=-1.5',
                        '-ac', '1', '-ar', '22050', '-b:a', '40k', str(out / (key + '.mp3'))], check=True)
stale = [f for f in out.glob('*.mp3') if f.stem not in lines]
for f in stale: f.unlink()
print(f'{len(lines)} clips written to {out}' + (f', {len(stale)} stale removed' if stale else ''))
