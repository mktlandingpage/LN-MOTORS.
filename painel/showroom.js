/* Coloca o carro recortado no showroom, com sombra e reflexo no piso. Mesma receita de scripts/montar.py. */
const W = 1500, H = 980;
const suave = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const tela = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
export const paraBlob = (c, tipo, q) => new Promise((ok, ruim) => c.toBlob(b => b ? ok(b) : ruim(new Error('imagem')), tipo, q));

/* Três passadas de média aproximam o desfoque gaussiano; o Safari não tem ctx.filter */
function desfoca(a, sigma) {
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2)), n = 2 * r + 1, t = new Float32Array(a.length);
  const passa = (de, para, linhas, tam, pl, pp) => { for (let l = 0; l < linhas; l++) { const o = l * pl; let s = 0; for (let i = -r; i <= r; i++) s += de[o + Math.min(tam - 1, Math.max(0, i)) * pp]; for (let i = 0; i < tam; i++) { para[o + i * pp] = s / n; s += de[o + Math.min(tam - 1, i + r + 1) * pp] - de[o + Math.max(0, i - r) * pp]; } } };
  for (let k = 0; k < 3; k++) { passa(a, t, H, W, W, 1); passa(t, a, W, H, 1, W); }
  return a;
}

export function caixa(alfa, w, h) {
  const cs = new Uint32Array(w), rs = new Uint32Array(h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (alfa[i * 4 + 3] > 128) { cs[x]++; rs[y]++; }
  const p = (v, m) => [v.findIndex(n => n > m), v.findLastIndex(n => n > m) + 1];
  const [x0, x1] = p(cs, h * .012), [y0, y1] = p(rs, w * .012);
  return x0 < 0 || y0 < 0 ? null : [x0, y0, x1, y1];
}
/* Só vai para o topo um carro inteiro, visto de lado ou em diagonal */
const serve = (c, w) => { if (!c) return false; const l = c[2] - c[0], p = l / (c[3] - c[1]); return l > w * .35 && p > 1.15 && p < 4 && c[0] > 2 && c[2] < w - 2; };

function vitrine(foto, w, h, c) {
  const [lw, lh] = w / h < 1.5 ? [w, w / 1.5] : [h * 1.5, h], cx = c ? (c[0] + c[2]) / 2 : w / 2, cy = c ? (c[1] + c[3]) / 2 : h / 2;
  const [t, g] = tela(1080, 720); g.imageSmoothingQuality = 'high';
  g.drawImage(foto, Math.min(Math.max(cx - lw / 2, 0), w - lw), Math.min(Math.max(cy - lh / 2, 0), h - lh), lw, lh, 0, 0, 1080, 720);
  return t;
}

function showroom(foto, corte, alfa, w, h, [x0, y0, x1, y1]) {
  const [, gf] = tela(w, h); gf.drawImage(foto, 0, 0, w, h);
  const o = gf.getImageData(0, 0, w, h).data; let soma = 0, n = 0;
  for (let i = 0; i < o.length; i += 16) if (alfa[i + 3] < 40) { soma += .299 * o[i] + .587 * o[i + 1] + .114 * o[i + 2]; n++; }
  const claro = n && soma / n > 60, s = Math.min(1180 / (x1 - x0), 680 / (y1 - y0));
  const [, g] = tela(W, H); g.imageSmoothingQuality = 'high';
  g.setTransform(s, 0, 0, s, 750 - s * (x0 + x1) / 2, 850 - s * y1); g.drawImage(corte, 0, 0, w, h);
  let px = g.getImageData(0, 0, W, H).data;
  const mede = () => { const base = new Int32Array(W); let a = -1, b = -1; for (let x = 0; x < W; x++) for (let y = H - 1; y >= 0; y--) if (suave(px[(y * W + x) * 4 + 3] / 255, .3, .9) > .5) { base[x] = y; if (a < 0) a = x; b = x; break; } return [base, a, b]; };
  const maior = (v, a, b) => { let k = a; for (let i = a; i < b; i++) if (v[i] > v[k]) k = i; return k; };
  let [base, a, b] = mede(); const meio = (a + b) >> 1, vira = base[maior(base, a, meio)] > base[maior(base, meio, b)];
  if (vira) { // trata sempre com a roda mais próxima à direita
    const q = new Uint8ClampedArray(px.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 4; k++) q[(y * W + x) * 4 + k] = px[(y * W + W - 1 - x) * 4 + k];
    px = q; [base, a, b] = mede();
  }
  const T = W * H, M = new Float32Array(T), cor = new Float32Array(T * 3), topo = new Float32Array(W);
  for (let i = 0; i < T; i++) {
    M[i] = suave(px[i * 4 + 3] / 255, .3, .9); topo[i % W] = Math.max(topo[i % W], M[i]);
    let c = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
    if (claro && M[i]) { const L = (.3 * c[0] + .59 * c[1] + .11 * c[2]) / 255, d = 1 - .2 * suave(L, .6, 1); c = c.map((v, k) => 255 * Math.min(1, Math.pow(Math.min(1, Math.max(0, L + (v / 255 - L) * .75)), 1.2) * d * [.94, .97, 1.05][k])); }
    cor.set(c, i * 3);
  }
  const lg = b - a, xr = maior(base, a, a + (lg * .3 | 0)), xf = maior(base, a + (lg * .42 | 0), b + 1), yr = base[xr], yf = base[xf];
  const bruto = Float32Array.from({ length: W }, (_, x) => { let p = x > xf ? yf - (x - xf) * (yf - yr > 25 ? .24 : 0) : yr + (x - xr) * (yf - yr) / (xf - xr); return Math.max(p, x > xf && base[x] > 0 ? base[x] + 4 : 0); });
  const piso = bruto.map((_, x) => { let t = 0; for (let i = -40; i <= 40; i++) t += bruto[Math.min(W - 1, Math.max(0, x + i))]; return t / 81; });
  const refl = [0, 1, 2, 3].map(() => new Float32Array(T)), som = new Float32Array(T);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const d = y - piso[x], j = Math.min(H - 1, Math.max(0, Math.trunc(2 * piso[x] - y))) * W + x;
    if (d > 0) { const r = M[j] * Math.exp(-d / 95) * .42; refl[3][i] = r; for (let k = 0; k < 3; k++) refl[k][i] = cor[j * 3 + k] * .75 * r; }
    if (topo[x] > .5) som[i] = Math.exp(-((d / (d < 0 ? 70 : 20)) ** 2));
  }
  refl.forEach(r => desfoca(r, 3.2)); desfoca(som, 13);
  const [fim, gx] = tela(W, H), id = gx.createImageData(W, H), S = [3, 4, 7];
  for (let y = 0, i = 0; y < H; y++) { const some = 1 - suave(y, 880, 975); for (let x = 0; x < W; x++, i++) {
    const so = som[i] * .94, ra = refl[3][i], ac = (ra + so * (1 - ra)) * some, m = M[i], at = m + ac * (1 - m), z = (y * W + (vira ? W - 1 - x : x)) * 4;
    if (at <= 0) continue;
    for (let k = 0; k < 3; k++) { const chao = (refl[k][i] + S[k] * so * (1 - ra)) * some; id.data[z + k] = (cor[i * 3 + k] * m + chao * (1 - m)) / at; }
    id.data[z + 3] = at * 255;
  } }
  gx.putImageData(id, 0, 0); return fim;
}

/* Devolve as imagens da capa. "corte" é a foto sem fundo, do mesmo formato da original, ou null. */
export async function montaCapa(foto, corte) {
  const w = foto.naturalWidth, h = foto.naturalHeight;
  let c = null, alfa;
  if (corte) { const [, g] = tela(w, h); g.drawImage(corte, 0, 0, w, h); alfa = g.getImageData(0, 0, w, h).data; c = caixa(alfa, w, h); }
  const r = { vitrine: await paraBlob(vitrine(foto, w, h, c), 'image/jpeg', .84) };
  if (corte && serve(c, w)) {
    const grande = showroom(foto, corte, alfa, w, h, c), [menor, g] = tela(900, 588); g.imageSmoothingQuality = 'high'; g.drawImage(grande, 0, 0, 900, 588);
    r.hero = await paraBlob(grande, 'image/webp', .84); r['hero-m'] = await paraBlob(menor, 'image/webp', .8);
  }
  return r;
}
