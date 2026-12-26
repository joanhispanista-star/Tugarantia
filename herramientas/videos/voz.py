"""LA VOZ DE LOS VIDEOS — 25 de diciembre de 2026

    python herramientas/videos/voz.py [em_alex | ef_dora | em_santa] [carpeta]

Graba solo los videos cuyas palabras (o su segundo) cambiaron: los demás se quedan con la pista
que ya tienen, y así no hay que volver a armarlos. TG_TODAS=1 los graba todos.

POR QUÉ HAY VOZ. Gara mueve la boca, y un personaje que mueve la boca y no se oye parece un
error: Joan ya lo había pedido corregir en otro de sus videos. Las letras se quedan, porque en
WhatsApp mucha gente los ve en silencio; la voz dice lo mismo, a la misma hora.

DE QUIÉN ES. De nadie: es Kokoro-82M (licencia Apache 2.0, se puede usar en un producto que se
vende), y corre en este computador, sin internet y sin pagar por frase. No imita a ninguna
persona. Si algún día Joan graba la suya: se corta por frases, cada una va en su segundo (main) y
boca() le mide la fuerza; lo demás queda igual.

QUÉ DEJA, en herramientas/videos/voz/:
    <cuál>.m4a   la pista entera, con cada frase en su segundo
    voz.json     quién habla, qué dice, y la fuerza de la voz 30 veces por segundo: con eso
                 pelicula.js le mueve la boca a Gara
La prueba falla si las letras cambian y la voz se quedó diciendo lo de antes.

NECESITA python con numpy y onnxruntime, ffmpeg, y el modelo en C:/datos/voces/kokoro (o donde
diga TG_KOKORO): onnx/model.onnx, tokenizer.json y voices/<voz>.bin, de
huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX. Para armar los videos no hace falta nada de
esto: la pista ya va en el repositorio."""
import json, os, re, subprocess, sys
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
MODELO = os.environ.get('TG_KOKORO', 'C:/datos/voces/kokoro')
VOZ = sys.argv[1] if len(sys.argv) > 1 else 'em_alex'
SALE = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else os.path.join(AQUI, 'voz')
SR, FPS, PASO = 48000, 30, float(os.environ.get('TG_PASO', '1.0'))
ENTRA, AIRE = .10, .10          # la voz entra un poquito después que sus letras, y deja un respiro antes de las que siguen
APURO = 1.14                    # lo más que se acelera una frase para que quepa: más, ya suena a afán

# ---------------------------------------------------------------- de las letras a los sonidos
# Kokoro no lee letras: lee sonidos, con los signos de espeak. Estas son las reglas del español de
# América (la c y la z suenan a s; la ll, a y).
VOC = 'aeiouáéíóúü'; FUERTE = 'aeoáéíóú'; SIN = dict(zip('áéíóúü', 'aeiouu'))
# palabras que en una frase no llevan golpe de voz
ATONAS = set('el la los las un una de del al a en con por para que y e o u ni si se me te le lo nos les su sus mi mis tu tus como cuando donde sin'.split())
# espeak escribe así los diptongos que terminan en i o en u, y el modelo los espera de esa forma
JUNTOS = {'aɪ': 'I', 'aʊ': 'W', 'eɪ': 'A', 'oʊ': 'O'}

def nucleos(p):
    """las vocales de cada sílaba: [(desde, hasta)]"""
    i, sal = 0, []
    while i < len(p):
        c = p[i]
        if c == 'y' and i == len(p) - 1 and (i == 0 or p[i - 1] in VOC):
            if sal and sal[-1][1] == i: sal[-1][1] = i + 1
            else: sal.append([i, i + 1])
        elif c in VOC:
            if c == 'u' and i and i + 1 < len(p) and (p[i - 1] == 'q' or (p[i - 1] == 'g' and p[i + 1] in 'eiéí')): i += 1; continue
            if sal and sal[-1][1] == i and not (p[i - 1] in FUERTE and c in FUERTE) and not (sal[-1][1] - sal[-1][0] >= 3): sal[-1][1] = i + 1
            else: sal.append([i, i + 1])
        i += 1
    return sal

def palabra(p):
    """una palabra → sus sonidos, con ˈ delante de la vocal del golpe"""
    N = nucleos(p); golpe = -1
    if N and p not in ATONAS:
        con = [k for k, (a, b) in enumerate(N) if any(c in 'áéíóú' for c in p[a:b])]
        golpe = con[0] if con else len(N) - 1 if len(N) == 1 or p[-1] not in 'aeiouns' else len(N) - 2
    nuc = {}
    for k, (a, b) in enumerate(N):
        v = p[a:b]; f = next((j for j, c in enumerate(v) if c in 'áéíóú'), None)
        if f is None: f = next((j for j, c in enumerate(v) if c in 'aeo'), len(v) - 1)
        t = ''.join({'i': 'j', 'u': 'w', 'ü': 'w'}.get(c, SIN.get(c, c)) for c in v[:f])
        fin = ''.join({'i': 'ɪ', 'u': 'ʊ', 'y': 'ɪ'}.get(c, SIN.get(c, c)) for c in v[f + 1:])
        n = SIN.get(v[f], v[f]).replace('y', 'i'); n = JUNTOS.get(n + fin, n + fin); nuc[a] = (b, t + ('ˈ' if k == golpe else '') + n)
    s, i = '', 0
    while i < len(p):
        if i in nuc: j, t = nuc[i]; s += t; i = j; continue
        c, d = p[i], p[i:i + 2]; sig = p[i + 1] if i + 1 < len(p) else ''; blanda = sig != '' and sig in 'eiéí'
        if d == 'ch': s += 'ʧ'; i += 2
        elif d == 'll': s += 'ʝ'; i += 2
        elif d == 'rr': s += 'r'; i += 2
        elif d == 'qu': s += 'k'; i += 2
        elif d == 'gu' and p[i + 2:i + 3] and p[i + 2] in 'eiéí': s += 'ɡ'; i += 2
        else:
            if c == 'r': s += 'r' if i == 0 or p[i - 1] in 'nls' else 'ɾ'
            elif c == 'c': s += 's' if blanda else 'k'
            elif c == 'g': s += 'x' if blanda else 'ɡ'
            elif c != 'h': s += {'v': 'b', 'z': 's', 'j': 'x', 'ñ': 'ɲ', 'y': 'ʝ', 'x': 'ks'}.get(c, c)
            i += 1
    return s

def sonidos(t):
    t = re.sub(r'[¿¡«»"“”]', '', t.lower())
    t = ' '.join(palabra(x) if re.match(r'[a-záéíóúüñ]', x) else x for x in re.findall(r'[a-záéíóúüñ]+|[.,;:!?…]', t))
    t = re.sub(r' ([.,;:!?…])', r'\1', t)
    # b, d y g se ablandan salvo al empezar o después de n/m (y la d, también después de l)
    t = re.sub(r'(?<=[^\s.,;:!?…nmŋ])( ?)b', r'\1β', t); t = re.sub(r'(?<=[^\s.,;:!?…nml])( ?)d', r'\1ð', t); t = re.sub(r'(?<=[^\s.,;:!?…nmŋ])( ?)ɡ', r'\1ɣ', t)
    t = re.sub(r'n(?= ?[kɡx])', 'ŋ', t); t = re.sub(r'n(?= ?[bpm])', 'm', t)
    return re.sub(r's(?= ?[bdɡβðɣmnlrʝ])', 'z', t)

# ---------------------------------------------------------------- la voz
class Kokoro:
    def __init__(self):
        import onnxruntime as ort
        falta = [f for f in ('onnx/model.onnx', 'tokenizer.json', 'voices/%s.bin' % VOZ) if not os.path.exists(os.path.join(MODELO, f))]
        if falta: raise SystemExit('Falta en %s: %s' % (MODELO, ', '.join(falta)))
        o = ort.SessionOptions(); o.intra_op_num_threads = 4
        self.S = ort.InferenceSession(os.path.join(MODELO, 'onnx/model.onnx'), o, providers=['CPUExecutionProvider'])
        self.V = json.load(open(os.path.join(MODELO, 'tokenizer.json'), encoding='utf8'))['model']['vocab']
        self.estilo = np.fromfile(os.path.join(MODELO, 'voices/%s.bin' % VOZ), dtype=np.float32).reshape(-1, 1, 256)
    def dice(self, texto, paso):
        q = sonidos(texto); raros = sorted({c for c in q if c not in self.V})
        if raros: raise SystemExit('El modelo no conoce %s en «%s» (%s)' % (raros, texto, q))
        ids = [self.V[c] for c in q]
        a = self.S.run(None, {'input_ids': np.array([[0] + ids + [0]], dtype=np.int64), 'style': self.estilo[len(ids)], 'speed': np.array([paso], dtype=np.float32)})[0].reshape(-1)
        return limpia(a)

def limpia(a):
    """a 48 kHz, sin graves de más ni silencios en las orillas, y todas las frases igual de fuertes"""
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', '24000', '-ac', '1', '-i', '-', '-af',
                        'highpass=f=80,acompressor=threshold=-22dB:ratio=2.2:attack=6:release=110:makeup=1.5,equalizer=f=3400:t=q:w=1.1:g=2.5', '-ar', str(SR), '-f', 'f32le', '-'],
                       input=a.astype('<f4').tobytes(), capture_output=True)
    if r.returncode: raise SystemExit('ffmpeg: ' + r.stderr.decode('utf8', 'replace'))
    x = np.frombuffer(r.stdout, np.float32).astype(float); m = SR // 50
    s = np.cumsum(np.concatenate([[0], x ** 2])); i = np.arange(len(x)); e = np.sqrt(np.maximum(0, s[np.minimum(len(x), i + m // 2)] - s[np.maximum(0, i - m // 2)]) / m)
    tope = np.percentile(e, 98); hay = np.where(e > tope * .035)[0]; d = max(0, hay[0] - int(.02 * SR)); h = min(len(x), hay[-1] + int(.07 * SR)); x, e = x[d:h], e[d:h]
    x *= 10 ** (-19 / 20) / (np.sqrt((x[e > tope * .2] ** 2).mean()) + 1e-9); x = np.tanh(x * 1.02) * .97
    f = int(.006 * SR); x[:f] *= np.linspace(0, 1, f); x[-f * 4:] *= np.linspace(1, 0, f * 4)
    return x

def boca(x):
    """la fuerza de la voz, un número del 0 al 9 por cada cuadro del video"""
    n = int(np.ceil(len(x) / SR * FPS)); q = np.array([np.sqrt((x[int(k / FPS * SR):int((k + 1) / FPS * SR)] ** 2).mean() + 1e-12) for k in range(n)])
    t = np.percentile(q[q > q.max() * .05], 92)
    return ''.join(str(int(min(9, round(9 * min(1, v / t) ** .8)))) if v > t * .07 else '0' for v in q)

def main():
    sys.stdout.reconfigure(encoding='utf8'); os.makedirs(SALE, exist_ok=True)
    r = subprocess.run(['node', os.path.join(AQUI, 'armar.js'), 'decir'], capture_output=True)
    if r.returncode: raise SystemExit(r.stderr.decode('utf8', 'replace'))
    D = json.loads(r.stdout.decode('utf8')); K = None; sal = {'quien': 'kokoro:' + VOZ, 'videos': {}}; mal = 0
    try: antes = json.load(open(os.path.join(SALE, 'voz.json'), encoding='utf8'))
    except (OSError, ValueError): antes = {}
    for cual, g in D.items():
        v = antes.get('videos', {}).get(cual); pide = [[f['dice'], round(max(0, f['desde']) + ENTRA, 2)] for f in g['frases']]
        if v and antes['quien'] == sal['quien'] and [[f['dice'], f['desde']] for f in v['frases']] == pide and len(v['boca']) == int(round(g['dura'] * FPS)) \
                and os.path.exists(os.path.join(SALE, cual + '.m4a')) and not os.environ.get('TG_TODAS'):
            sal['videos'][cual] = v; print('%s: sus palabras no cambiaron, se queda con su voz' % cual); continue
        K = K or Kokoro()
        pista = np.zeros(int(round(g['dura'] * SR))); fuerza = np.zeros(int(round(g['dura'] * FPS)), int); F = []
        for k, f in enumerate(g['frases']):
            desde = max(0, f['desde']) + ENTRA; hasta = (g['frases'][k + 1]['desde'] + ENTRA if k + 1 < len(g['frases']) else g['dura']) - AIRE
            paso = PASO; x = K.dice(f['dice'], paso)
            while len(x) / SR > hasta - desde and paso < APURO * PASO: paso = min(APURO * PASO, max(paso * 1.02, paso * len(x) / SR / (hasta - desde) * 1.005)); x = K.dice(f['dice'], paso)
            sobra = hasta - desde - len(x) / SR
            if sobra < 0: mal += 1
            a = int(desde * SR); m = min(len(x), len(pista) - a); pista[a:a + m] += x[:m]
            b = boca(x); i = int(round(desde * FPS)); q = np.array([int(c) for c in b])[:len(fuerza) - i]; fuerza[i:i + len(q)] = np.maximum(fuerza[i:i + len(q)], q)
            F.append({'desde': round(desde, 2), 'dura': round(len(x) / SR, 2), 'dice': f['dice']})
            print('%5.1f  %4.2f s de %4.2f  ×%.2f  %s%s' % (desde, len(x) / SR, hasta - desde, paso, f['dice'], '   ← NO CABE' if sobra < 0 else ''))
        p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'aac', '-b:a', '96k', '-map_metadata', '-1', os.path.join(SALE, cual + '.m4a')], input=pista.astype('<f4').tobytes(), capture_output=True)
        if p.returncode: raise SystemExit(p.stderr.decode('utf8', 'replace'))
        sal['videos'][cual] = {'frases': F, 'boca': ''.join(str(int(c)) for c in fuerza)}
    with open(os.path.join(SALE, 'voz.json'), 'w', encoding='utf8', newline='\n') as w: json.dump(sal, w, ensure_ascii=False, indent=1); w.write('\n')
    if mal: raise SystemExit('%d frases no caben en su tiempo' % mal)

if __name__ == '__main__': main()
