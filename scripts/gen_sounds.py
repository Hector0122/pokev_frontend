"""Genera los efectos de sonido de los minijuegos (estilo 8-bit) en res/raw.
Uso: python3 scripts/gen_sounds.py — sin dependencias, solo stdlib."""
import math, os, struct, wave

RATE = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'android', 'app', 'src', 'main', 'res', 'raw')

def note(freq, ms, vol=0.35, shape='square', slide=0.0):
    n = int(RATE * ms / 1000)
    out = []
    phase = 0.0
    for i in range(n):
        f = freq + slide * i / n
        phase += f / RATE
        x = phase % 1.0
        s = (1.0 if x < 0.5 else -1.0) if shape == 'square' else (4 * abs(x - 0.5) - 1)
        env = min(1.0, i / (RATE * 0.005)) * (1 - i / n) ** 1.5  # ataque corto, caída suave
        out.append(s * env * vol)
    return out

def save(name, samples):
    with wave.open(os.path.join(OUT, name + '.wav'), 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, s)) * 32767)) for s in samples))

C5, E5, G5, C6, E6, G6 = 523, 659, 784, 1047, 1319, 1568
save('sfx_tap', note(880, 50, 0.25))
save('sfx_flip', note(300, 120, 0.25, 'triangle', slide=900))
save('sfx_correct', note(C6, 90) + note(E6, 90) + note(G6, 220))
save('sfx_wrong', note(220, 160, 0.3, 'triangle') + note(165, 300, 0.3, 'triangle', slide=-40))
save('sfx_match', note(E6, 70, 0.25) + note(G6, 70, 0.25) + note(C6 * 2, 160, 0.25))
save('sfx_win', note(C5, 120) + note(E5, 120) + note(G5, 120) + note(C6, 160) + note(G5, 100) + note(C6, 450))
save('sfx_pop', note(400, 90, 0.3, 'square', slide=900) + note(1600, 60, 0.2))
save('sfx_go', note(G5, 120) + note(C6 * 2, 350))
