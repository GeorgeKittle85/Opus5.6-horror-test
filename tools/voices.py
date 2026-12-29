"""Generates every spoken line in NIGHT FEED.

  1. Synthesises each line with Deepgram Aura-2 on Cloudflare Workers AI.
  2. Optionally transcribes the result back (--verify) to catch bad reads.
  3. Bakes the "phone", "tape", "monitor" and "it" treatments and writes MP3s
     to assets/voice/, which build.mjs inlines into the game.

Needs: numpy scipy soundfile, ffmpeg on PATH, and
  CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN in the environment.
Raw takes are cached in $VOICE_CACHE (default: .voice-cache) so re-runs are free.
"""
import concurrent.futures as cf, hashlib, json, os, subprocess, sys, urllib.request
import numpy as np, soundfile as sf
from scipy import signal

SR = 24000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'voice')
CACHE = os.environ.get('VOICE_CACHE', os.path.join(ROOT, '.voice-cache'))
API = 'https://api.cloudflare.com/client/v4/accounts/%s/ai/run/' % os.environ.get('CLOUDFLARE_ACCOUNT_ID', '')

JUNE, NORA, RAY, EDITH = 'helena', 'delia', 'orion', 'hera'

# id: (speaker, effect, [segments: text or pause seconds])
LINES = {
 'greet1':   (NORA, 'phone', ["Hi! You've reached Nora...", .25, "and Wren!", .3, "Leave us a message."]),
 'greet2':   (NORA, 'phone', ["Hi! You've reached Nora.", .9, "Leave a message."]),
 'june_msg': (JUNE, 'phone', [
    "Nora, it's June.", .7, "I got your messages. All eleven of them.", 1.1,
    "I don't... okay. I don't know how to say this, so I'm just going to say it.", .8,
    "You keep talking about the baby.", 1.0, "Nora... you don't have a baby.", 1.6,
    "You've never had a baby. You live alone in that house.", 1.1,
    "And there is something crying, in the background, of every single message.", 1.4,
    "I'm getting in the car right now. Get out of the house. Do not go back upstairs.", .8,
    "And whatever it's asking for... stop feeding it."]),
 'june_road': (JUNE, 'phone', ["Nora, pick up. Please, pick up.", .5,
    "I'm still on the highway. I'm twenty minutes away. Just... don't open the door for anyone, okay?"]),
 'june_car1': (JUNE, 'shout', ["Nora! Nora, get in! Get in the car!"]),
 'june_car2': (JUNE, 'dry',   ["Oh my god.", .3, "What is that? Nora... what is that?"]),
 'june_end1': (JUNE, 'monitor', ["Shh. Shh, shh, shh.", .9, "There we are."]),
 'june_end2': (JUNE, 'monitor', ["She's just hungry, Nora."]),
 'june_end3': (JUNE, 'monitor', ["I can't believe... you almost left her behind."]),
 # It has been listening to the answering machine.
 'it_june':  (JUNE, 'it', ["Nora, it's June."]),
 'it_baby':  (JUNE, 'it', ["You... have a baby."]),
 'it_up':    (JUNE, 'it', ["Go back upstairs."]),
 'it_feed':  (JUNE, 'it', ["Feed it."]),
 'it_door':  (JUNE, 'door', ["Nora?", .8, "It's June.", 1.0, "Open the door."]),
 'it_door2': (JUNE, 'door2', ["Nora.", .5, "Open the door.", .35, "Open the door.", .2, "Open the door."]),
 'it_car':   (JUNE, 'it', ["I'm getting in the car right now."]),
 'it_nora':  (NORA, 'it', ["You've reached Nora."]),
 'it_wren':  (NORA, 'it', ["And Wren."]),
 'it_shh':   (NORA, 'it', ["Shh. Shh, shh."]),
 'it_drink': (NORA, 'it', ["Drink."]),
 'it_mama':  (NORA, 'child', ["Mama?"]),
 'it_more':  (NORA, 'child', ["More."]),
 'it_stay':  (NORA, 'child', ["Mama, don't go."]),
 'tape1': (RAY, 'tape', ["Is this thing... okay.", .5, "My name's Ray Dolan. It's, uh, nineteen eighty seven.", .7,
    "Listen to me. It's blind. They hatch blind. It finds you by the sound you make.", .8,
    "So when it comes close... you don't move. You don't breathe. You let it go right on past you."]),
 'tape2': (EDITH, 'tape', ["The doctor says there was never any baby.", .7,
    "I said, well then, who's been drinking the milk?", 1.2,
    "There's a man's coat in the hall. I don't know whose it is.", .9, "I think I had a husband."]),
 'tape3': (NORA, 'tape', ["If you found this... then you're me.", 1.0,
    "And you've made it down here before.", 1.2,
    "When the last one stops crying, it won't need to pretend anymore. It's going to open its eyes.", .8,
    "Don't look at it.", .5, "Just run."]),
}

def post(model, body, headers):
    req = urllib.request.Request(API + model, data=body, headers={
        'Authorization': 'Bearer ' + os.environ.get('CLOUDFLARE_API_TOKEN', ''),
        'User-Agent': 'voice-builder/1.0', **headers})
    with urllib.request.urlopen(req, timeout=50) as r:
        return r.read()

def take(speaker, text):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, hashlib.sha1(f'{speaker}|{text}'.encode()).hexdigest()[:16] + '.wav')
    if not os.path.exists(p):
        raw = post('@cf/deepgram/aura-2-en', json.dumps({'text': text, 'speaker': speaker,
            'encoding': 'linear16', 'container': 'wav', 'sample_rate': SR}).encode(), {'Content-Type': 'application/json'})
        with open(p, 'wb') as f: f.write(raw)
    # Streamed WAV headers carry a bogus length, so read the samples directly.
    b = open(p, 'rb').read(); i = b.find(b'data') + 8
    x = np.frombuffer(b[i:i + (len(b) - i) // 2 * 2], np.int16).astype(np.float32) / 32768
    loud = np.flatnonzero(np.abs(x) > .012)
    return x[max(0, loud[0] - 700):loud[-1] + 2400] if len(loud) else x

def dry(line):
    spk, _, segs = LINES[line]
    return np.concatenate([np.zeros(int(s * SR), np.float32) if not isinstance(s, str) else take(spk, s) for s in segs])

# ---- treatments -------------------------------------------------------------
rng = np.random.default_rng(307)
def norm(x, peak=.89): return x / (np.abs(x).max() + 1e-9) * peak
def band(x, lo, hi, n=4): return signal.sosfilt(signal.butter(n, [lo, hi], 'band', fs=SR, output='sos'), x)
def low(x, f, n=4): return signal.sosfilt(signal.butter(n, f, 'low', fs=SR, output='sos'), x)
def pitch(x, semis):                                   # duration-preserving shift (ffmpeg)
    r = 2 ** (semis / 12)
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af',
        f'asetrate={int(SR*r)},aresample={SR},atempo={1/r:.5f}', '-f', 'f32le', '-'], input=x.astype(np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(p.stdout, np.float32).copy()
def warp(x, depth, rate):                              # slow wandering playback speed
    n = len(x); t = np.arange(n) / SR
    lfo = np.sin(2*np.pi*rate*t) * .6 + np.sin(2*np.pi*rate*2.7*t + 1) * .4
    return np.interp(np.cumsum(1 + depth * lfo), np.arange(n), x, right=0)
def verb(x, secs, decay, mix):
    n = int(secs * SR); ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * decay)
    w = signal.fftconvolve(x, low(ir, 3800))
    return np.concatenate([x, np.zeros(n - 1)]) * (1 - mix) + norm(w, np.abs(x).max()) * mix
def mixn(*xs):
    n = max(map(len, xs)); return sum(np.pad(x, (0, n - len(x))) for x in xs)

def fx(kind, x):
    if kind == 'phone':
        y = np.tanh(band(x, 320, 3300) * 5) * .6
        return y + band(rng.standard_normal(len(y)), 500, 3000) * .006
    if kind == 'tape':
        y = np.tanh(band(warp(x, .012, .55), 180, 4200) * 4) * .6
        return y + band(rng.standard_normal(len(y)), 900, 6000) * .016 + np.sin(np.arange(len(y)) * 2*np.pi*60/SR) * .008
    if kind == 'monitor':
        y = np.tanh(band(x, 420, 3000) * 6) * .55
        return y + band(rng.standard_normal(len(y)), 800, 5000) * .02
    if kind == 'shout': return verb(np.tanh(x * 3) * .8, .5, 11, .22)
    if kind == 'it':                                    # her voice, played by something with the wrong throat
        a = warp(pitch(x, -3.2), .035, 1.3); b = warp(pitch(x, -12), .02, .8); c = pitch(x, 4.5)
        rasp = b * (.55 + .45 * np.sign(np.sin(2*np.pi*31*np.arange(len(b))/SR)))
        y = mixn(a, rasp * .75, np.roll(c, 900) * .16)
        pre = verb(y[::-1], .55, 9, .55)[::-1]          # reverse reverb: it inhales the words
        return np.tanh(pre * 2.2) * .7
    if kind == 'child':
        a = warp(pitch(x, 6.5), .03, 2.1); b = warp(pitch(x, -8), .02, 1.1)
        return np.tanh(verb(mixn(a, b * .28), .6, 8, .3) * 1.8) * .7
    if kind == 'door':  return low(mixn(pitch(x, -1.0), pitch(x, -12) * .10), 950) * 1.5
    if kind == 'door2': return low(np.tanh(mixn(pitch(x, -4), pitch(x, -12) * .8) * 2.5), 1100)
    return x

def timing(line, scale):                                # subtitle cues: [start, end, text]
    spk, _, segs = LINES[line]; t = 0; out = []
    for s in segs:
        d = len(take(spk, s)) / SR if isinstance(s, str) else s
        if isinstance(s, str): out.append([round(t * scale, 2), round((t + d) * scale, 2), s])
        t += d
    return out

def bake(line):
    x = dry(line); y = norm(np.asarray(fx(LINES[line][1], x), np.float32))
    y[-240:] *= np.linspace(1, 0, 240)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
        '-b:a', '48k', os.path.join(OUT, line + '.mp3')], input=y.astype(np.float32).tobytes(), check=True)
    return line, len(y) / SR, timing(line, 1.0)

def verify(line):
    x = dry(line); p = os.path.join(CACHE, line + '.chk.wav'); sf.write(p, x, SR, 'PCM_16')
    r = json.loads(post('@cf/openai/whisper', open(p, 'rb').read(), {'Content-Type': 'application/octet-stream'}))
    return line, ' '.join(s for s in LINES[line][2] if isinstance(s, str)), r['result']['text'].strip()

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    if len(sys.argv) > 2 and sys.argv[1] == '--audition':   # --audition <line> <speaker>...
        def tryout(s): LINES[s] = (s, 'dry', LINES[sys.argv[2]][2]); return verify(s)
        with cf.ThreadPoolExecutor(6) as ex:
            for l, _, got in ex.map(tryout, sys.argv[3:]): print(l, '=>', got)
        sys.exit()
    jobs = {(l[0], s) for l in LINES.values() for s in l[2] if isinstance(s, str)}
    print('segments', len(jobs), 'characters', sum(len(t) for _, t in jobs))
    with cf.ThreadPoolExecutor(8) as ex:
        list(ex.map(lambda j: take(*j), jobs))
        if '--verify' in sys.argv:
            for l, want, got in ex.map(verify, LINES): print(f'{l:10} WANT {want}\n{"":10} GOT  {got}')
    with cf.ThreadPoolExecutor(4) as ex:
        done = list(ex.map(bake, LINES))
    for l, d, _ in done: print(f'{l}: {d:.1f}s', end='  ')
    json.dump({l: t for l, _, t in done}, open(os.path.join(OUT, 'timing.json'), 'w'), indent=0)
    print('\ntotal KB', sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) // 1024)
