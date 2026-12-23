"""Monta o site publicado em _site/.

1. Lê conteudo/loja.json e conteudo/carros/*.json.
2. Prepara cada foto: corrige a rotação, remove dados do aparelho e gera tamanhos leves.
3. Recorta o carro da primeira foto e cria a versão do showroom usada no topo do site.
4. Grava tudo em _site/, com os dados em data/site.json.

Uso: python scripts/montar.py [--sem-recorte]
"""
import hashlib, json, shutil, sys, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter, ImageOps

RAIZ = Path(__file__).resolve().parent.parent
SAIDA, CACHE = RAIZ / '_site', RAIZ / '.cache'
VERSAO = '1'  # mude para refazer todas as imagens
MODELO_URL = 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx'
MODELO_SHA = '5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333'
W, H = 1500, 980  # quadro do carro no topo do site
_sessao = None


def aviso(t):
    print(f'::warning::{t}', flush=True)


def suave(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def sessao():
    global _sessao
    if _sessao is None:
        import onnxruntime as ort
        arq = CACHE / 'modelo' / 'recorte.onnx'
        if not arq.exists():
            arq.parent.mkdir(parents=True, exist_ok=True)
            tmp = arq.with_suffix('.tmp')
            urllib.request.urlretrieve(MODELO_URL, tmp)
            if hashlib.sha256(tmp.read_bytes()).hexdigest() != MODELO_SHA:
                tmp.unlink()
                raise RuntimeError('o modelo de recorte baixado não confere')
            tmp.rename(arq)
        op = ort.SessionOptions()
        op.enable_cpu_mem_arena = False
        _sessao = ort.InferenceSession(str(arq), op, providers=['CPUExecutionProvider'])
    return _sessao


def recorta(im):
    """Máscara do carro, do tamanho da foto."""
    a = np.asarray(im.resize((1024, 1024), Image.BICUBIC), np.float32) / 255
    a = ((a - [.485, .456, .406]) / [.229, .224, .225]).astype(np.float32).transpose(2, 0, 1)[None]
    s = sessao()
    o = s.run(None, {s.get_inputs()[0].name: a})[-1][0, 0]
    m = (255 / (1 + np.exp(-o))).astype('uint8')
    return Image.fromarray(m).resize(im.size, Image.BICUBIC)


def caixa(m):
    a = np.asarray(m) > 128
    cs, rs = np.where(a.sum(0) > a.shape[0] * .012)[0], np.where(a.sum(1) > a.shape[1] * .012)[0]
    return (int(cs[0]), int(rs[0]), int(cs[-1]) + 1, int(rs[-1]) + 1) if len(cs) and len(rs) else None


def recorte_serve(cx, tam):
    """Só vai para o showroom um carro inteiro, visto de lado ou em diagonal."""
    if not cx:
        return False
    w, h = cx[2] - cx[0], cx[3] - cx[1]
    corta = cx[0] <= 2 or cx[2] >= tam[0] - 2
    return w > tam[0] * .35 and 1.15 < w / h < 4 and not corta


def showroom(im, m, cx):
    """Carro recortado com sombra de contato e reflexo no piso."""
    x0, y0, x1, y1 = cx
    fora = np.asarray(m) < 40
    claro = float(np.asarray(im.convert('L'))[fora].mean()) > 60 if fora.any() else False
    s = min(1180 / (x1 - x0), 680 / (y1 - y0))
    f = im.copy()
    f.putalpha(m)
    f = f.transform((W, H), Image.AFFINE, (1 / s, 0, (x0 + x1) / 2 - 750 / s, 0, 1 / s, y1 - 850 / s), Image.BICUBIC)
    A = np.asarray(f, np.float32).copy()
    M = suave(A[..., 3] / 255, .3, .9)
    if claro:  # foto feita de dia: aproxima da luz do showroom
        c = A[..., :3] / 255
        L = (c @ np.array([.3, .59, .11], np.float32))[..., None]
        c = np.clip(L + (c - L) * .75, 0, 1) ** 1.2
        A[..., :3] = np.clip(c * (1 - .2 * suave(L, .6, 1)) * [.94, .97, 1.05], 0, 1) * 255
    solido = M > .5
    base = np.where(solido.any(0), H - 1 - solido[::-1].argmax(0), 0)
    col = np.where(solido.any(0))[0]
    a, b = int(col[0]), int(col[-1])
    vira = base[a:(a + b) // 2].max() > base[(a + b) // 2:b].max()
    if vira:  # trata sempre com a roda mais próxima à direita
        A, M, base = A[:, ::-1], M[:, ::-1], base[::-1]
        a, b = W - 1 - b, W - 1 - a
    lg = b - a
    xr = a + int(np.argmax(base[a:a + int(lg * .3)]))
    xf = a + int(lg * .42) + int(np.argmax(base[a + int(lg * .42):b + 1]))
    yr, yf = base[xr], base[xf]
    x = np.arange(W, dtype=np.float32)
    piso = yr + (x - xr) * (yf - yr) / (xf - xr)
    piso = np.where(x > xf, yf - (x - xf) * (.24 if yf - yr > 25 else 0), piso)
    piso = np.maximum(piso, np.where((x > xf) & (base > 0), base + 4, 0))
    piso = np.convolve(np.pad(piso, 40, 'edge'), np.ones(81) / 81, 'valid')[None]
    yy, xx = np.mgrid[0:H, 0:W]
    d = yy - piso
    sy = np.clip(2 * piso - yy, 0, H - 1).astype(int)
    ra = M[sy, xx] * (d > 0) * np.exp(-np.maximum(d, 0) / 95) * .42
    ref = Image.fromarray(np.dstack([A[sy, xx][..., :3] * .75, ra * 255]).clip(0, 255).astype('uint8'), 'RGBA').filter(ImageFilter.GaussianBlur(3.2))
    so = np.where(d < 0, np.exp(-(d / 70) ** 2), np.exp(-(d / 20) ** 2)) * (M.max(0) > .5)
    so = np.asarray(Image.fromarray((so * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(13)), np.float32) * .94
    chao = Image.fromarray(np.dstack([np.full((H, W, 3), (3, 4, 7), np.uint8), so.astype('uint8')]), 'RGBA')
    chao = np.asarray(Image.alpha_composite(chao, ref)).copy()
    chao[..., 3] = chao[..., 3] * (1 - suave(yy, 880, 975))
    carro = Image.fromarray(np.dstack([A[..., :3], M * 255]).astype('uint8'), 'RGBA')
    fim = Image.alpha_composite(Image.fromarray(chao, 'RGBA'), carro)
    return fim.transpose(Image.FLIP_LEFT_RIGHT) if vira else fim


def corta_3x2(im, cx):
    """Recorte 3:2 para a vitrine, centrado no carro."""
    w, h = im.size
    lw, lh = (w, round(w / 1.5)) if w / h < 1.5 else (round(h * 1.5), h)
    x, y = ((cx[0] + cx[2]) / 2, (cx[1] + cx[3]) / 2) if cx else (w / 2, h / 2)
    x, y = int(min(max(x - lw / 2, 0), w - lw)), int(min(max(y - lh / 2, 0), h - lh))
    return im.crop((x, y, x + lw, y + lh)).resize((1080, 720), Image.LANCZOS)


def prepara(foto, capa, com_recorte):
    """Gera (ou reaproveita) as versões de uma foto. Devolve {tipo: caminho no site}."""
    chave = hashlib.sha256(foto.read_bytes() + f'{VERSAO}{capa}{com_recorte}'.encode()).hexdigest()[:16]
    pasta = CACHE / 'fotos' / chave
    if not (pasta / 'ok').exists():
        pasta.mkdir(parents=True, exist_ok=True)
        im = ImageOps.exif_transpose(Image.open(foto)).convert('RGB')
        im.thumbnail((2000, 2000), Image.LANCZOS)
        g = im.copy()
        g.thumbnail((1400, 1400), Image.LANCZOS)
        g.save(pasta / 'galeria.webp', quality=80, method=5)
        if capa:
            m = cx = None
            if com_recorte:
                m = recorta(im)
                cx = caixa(m)
            corta_3x2(im, cx).save(pasta / 'vitrine.webp', quality=82, method=5)
            if m and recorte_serve(cx, im.size):
                h = showroom(im, m, cx)
                h.save(pasta / 'hero.webp', quality=84, method=5)
                h.resize((900, 588), Image.LANCZOS).save(pasta / 'hero-m.webp', quality=80, method=5)
            elif com_recorte:
                aviso(f'{foto.name}: o carro não aparece inteiro, então ele fica fora do topo do site.')
        (pasta / 'ok').touch()
    fora = SAIDA / 'img' / 'carros'
    fora.mkdir(parents=True, exist_ok=True)
    r = {}
    for f in pasta.glob('*.webp'):
        shutil.copy(f, fora / f'{chave}-{f.name}')
        r[f.stem] = f'img/carros/{chave}-{f.name}'
    return r


def fila(herois):
    """Refaz a faixa de redes sociais com os quatro primeiros carros."""
    if len(herois) < 4:
        return
    p = Image.open(RAIZ / 'site/img/sala.webp').convert('RGB')
    for h, (e, x, y) in reversed(list(zip(herois, [(.72, -90, 285), (.70, 425, 262), (.68, 930, 240), (.66, 1420, 235)]))):
        c = Image.open(SAIDA / h).convert('RGBA').resize((int(W * e), int(H * e)), Image.LANCZOS)
        p.paste(c, (x, y), c)
    p = p.crop((0, 130, 2400, 1000))
    p.save(SAIDA / 'img/linha.webp', quality=78, method=5)
    p.resize((1200, 435), Image.LANCZOS).save(SAIDA / 'img/linha-m.webp', quality=74, method=5)


def main():
    com_recorte = '--sem-recorte' not in sys.argv
    shutil.rmtree(SAIDA, ignore_errors=True)
    shutil.copytree(RAIZ / 'site', SAIDA)
    loja = json.loads((RAIZ / 'conteudo/loja.json').read_text('utf-8'))
    carros = []
    for arq in sorted((RAIZ / 'conteudo/carros').glob('*.json')):
        try:
            c = json.loads(arq.read_text('utf-8'))
        except ValueError as e:
            aviso(f'{arq.name}: arquivo inválido, carro ignorado ({e})')
            continue
        if c.get('situacao') == 'vendido':
            continue
        c = {k: v for k, v in c.items() if v not in (None, '', [])}
        lista = c.get('fotos') or []
        c['fotos'] = []
        for f in [lista] if isinstance(lista, str) else lista:
            foto = (RAIZ / str(f).lstrip('/')).resolve()
            if not foto.is_file() or (RAIZ / 'fotos').resolve() not in foto.parents:
                aviso(f'{arq.name}: foto não encontrada ({f})')
                continue
            try:
                v = prepara(foto, not c['fotos'], com_recorte)
            except (OSError, Image.DecompressionBombError) as e:
                aviso(f'{arq.name}: não foi possível ler a foto {f} ({e})')
                continue
            if not c['fotos']:
                c.update({n: v[k] for n, k in (('capa', 'vitrine'), ('hero', 'hero'), ('heroM', 'hero-m')) if k in v})
            c['fotos'].append(v['galeria'])
        carros.append((c.get('ordem', 999), arq.name, c))
    carros = [c for *_, c in sorted(carros, key=lambda t: t[:2])]
    (SAIDA / 'data').mkdir(exist_ok=True)
    (SAIDA / 'data/site.json').write_text(json.dumps({'loja': loja, 'carros': carros}, ensure_ascii=False, indent=1), 'utf-8')
    fila([c['hero'] for c in carros if 'hero' in c][:4])
    print(f'{len(carros)} carros no site')


if __name__ == '__main__':
    main()
