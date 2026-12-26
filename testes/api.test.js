// Testa as regras do servidor em um banco local e descartável: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unstable_startWorker as inicia } from 'wrangler';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync } from 'node:fs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const pasta = mkdtempSync(join(tmpdir(), 'ln-')), sha = t => createHash('sha256').update(t).digest('hex');
let w, base;
const chama = async (metodo, caminho, corpo, { cookie, origem = base, bruto } = {}) => {
  const r = await fetch(base + caminho, { method: metodo, headers: { ...(cookie && { cookie }), ...(origem && { origin: origem }), 'content-type': bruto ? 'image/png' : 'application/json' }, body: bruto || (corpo && JSON.stringify(corpo)) });
  const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; }
  return { status: r.status, d, cookie: r.headers.get('set-cookie')?.split(';')[0], h: r.headers };
};
const banco = f => { const dir = join(pasta, 'v3/d1/miniflare-D1DatabaseObject'), db = new DatabaseSync(join(dir, readdirSync(dir).find(x => x.endsWith('.sqlite') && x !== 'metadata.sqlite'))); try { return f(db); } finally { db.close(); } };
const convida = (papel = 'admin', expira = Date.now() + 1e6) => { const t = randomBytes(32).toString('hex'); banco(db => db.prepare('INSERT INTO convites VALUES (?, ?, NULL, ?)').run(sha(t), papel, expira)); return t; };
const K = 'a'.repeat(64), SAL = 'b'.repeat(32), carro = { marca: 'Fiat', modelo: 'Argo', ano: '2020/2021', km: 1000, preco: 50000, situacao: 'disponivel', destaque: true, fotos: [] };
let admin;

before(async () => {
  w = await inicia({ config: 'wrangler.jsonc', dev: { persist: pasta, server: { port: 0 }, inspector: false, logLevel: 'error' } });
  base = (await w.url).origin;
  await fetch(base + '/data/site.json');
  admin = (await chama('POST', '/api/convite/usar', { token: convida(), nome: 'Ana', usuario: 'Ana@exemplo.com', sal: SAL, chave: K })).cookie;
});
after(async () => { await w.dispose(); rmSync(pasta, { recursive: true, force: true }); });

test('o site começa com os 4 carros e os dados da loja', async () => {
  const { d } = await chama('GET', '/data/site.json');
  assert.deepEqual(d.carros.map(c => c.modelo), ['Nivus', 'Compass', 'Corolla', 'Fastback']);
  assert.equal(d.loja.instagram, 'ln_motors_itauna');
  for (const u of [d.carros[0].capa, d.carros[0].hero, d.carros[0].heroM, d.carros[0].fotos[0]]) assert.equal((await fetch(base + u)).headers.get('content-type'), 'image/webp');
});
test('sem login ninguém lê nem altera', async () => {
  for (const [m, c] of [['GET', 'carros'], ['POST', 'carros'], ['PUT', 'carros/nivus'], ['PATCH', 'carros/nivus'], ['DELETE', 'carros/nivus'], ['GET', 'loja'], ['PUT', 'loja'], ['POST', 'fotos'], ['GET', 'equipe'], ['POST', 'equipe']]) assert.equal((await chama(m, '/api/' + c, m === 'GET' ? undefined : {})).status, 401, m + c);
  assert.equal((await chama('GET', '/api/carros', undefined, { cookie: '__Host-sessao=' + 'c'.repeat(64) })).status, 401);
});
test('pedido vindo de outro site é recusado', async () => {
  for (const origem of ['https://outro.com', null]) assert.equal((await chama('POST', '/api/carros', carro, { cookie: admin, origem })).status, 403);
});
test('convite vale uma vez e vence', async () => {
  const t = convida('equipe'), c = { token: t, nome: 'Bia', usuario: 'bia@exemplo.com', sal: SAL, chave: K };
  assert.equal((await chama('POST', '/api/convite/usar', c)).status, 200);
  assert.equal((await chama('POST', '/api/convite/usar', { ...c, usuario: 'x@exemplo.com' })).status, 404);
  assert.equal((await chama('POST', '/api/convite/ver', { token: convida('admin', Date.now() - 1) })).status, 404);
  assert.equal((await chama('POST', '/api/convite/usar', { ...c, token: convida('equipe') })).status, 409);
});
test('login, saída, papel e nova senha', async () => {
  const e = await chama('POST', '/api/entrar', { usuario: 'BIA@exemplo.com', chave: K });
  assert.equal(e.status, 200); assert.match(e.h.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await chama('GET', '/api/equipe', undefined, { cookie: e.cookie })).status, 403);
  assert.equal((await chama('POST', '/api/entrar/sal', { usuario: 'bia@exemplo.com' })).d.sal, SAL);
  const f = await Promise.all([1, 2].map(() => chama('POST', '/api/entrar/sal', { usuario: 'ninguem@exemplo.com' })));
  assert.match(f[0].d.sal, /^[0-9a-f]{32}$/); assert.equal(f[0].d.sal, f[1].d.sal);
  const bia = (await chama('GET', '/api/equipe', undefined, { cookie: admin })).d.find(u => u.nome === 'Bia');
  const { link } = (await chama('POST', '/api/equipe', { usuario_id: bia.id }, { cookie: admin })).d;
  assert.equal((await chama('POST', '/api/convite/usar', { token: link.split('convite-')[1], sal: SAL, chave: 'd'.repeat(64) })).status, 200);
  assert.equal((await chama('GET', '/api/eu', undefined, { cookie: e.cookie })).status, 401);
  assert.equal((await chama('POST', '/api/entrar', { usuario: 'bia@exemplo.com', chave: K })).status, 401);
  const n = await chama('POST', '/api/entrar', { usuario: 'bia@exemplo.com', chave: 'd'.repeat(64) });
  assert.equal((await chama('DELETE', '/api/equipe/' + bia.id, undefined, { cookie: admin })).status, 200);
  assert.equal((await chama('GET', '/api/eu', undefined, { cookie: n.cookie })).status, 401);
});
test('cadastro: entra primeiro, valida, detecta edição simultânea, vende, exclui e desfaz', async () => {
  const o = { cookie: admin }, nomes = async () => (await chama('GET', '/data/site.json')).d.carros.map(c => c.modelo);
  assert.equal((await chama('POST', '/api/carros', { ...carro, modelo: '' }, o)).status, 400);
  const c = (await chama('POST', '/api/carros', carro, o)).d;
  assert.equal((await nomes())[0], 'Argo');
  assert.equal((await chama('PUT', '/api/carros/' + c.id, { ...carro, modelo: 'Argo 2', versao: c.versao }, o)).d.modelo, 'Argo 2');
  assert.equal((await chama('PUT', '/api/carros/' + c.id, { ...carro, versao: c.versao }, o)).status, 409);
  await chama('PATCH', '/api/carros/' + c.id, { situacao: 'vendido' }, o); assert.ok(!(await nomes()).includes('Argo 2'));
  await chama('PATCH', '/api/carros/' + c.id, { situacao: 'reservado' }, o); assert.ok((await nomes()).includes('Argo 2'));
  await chama('PATCH', '/api/carros/fastback', { primeiro: true }, o); assert.equal((await nomes())[0], 'Fastback');
  await chama('DELETE', '/api/carros/' + c.id, undefined, o); assert.ok(!(await nomes()).includes('Argo 2'));
  await chama('PATCH', '/api/carros/' + c.id, { excluido: false }, o); assert.ok((await nomes()).includes('Argo 2'));
});
test('fotos: aceita só imagem, publica e limpa as abandonadas', async () => {
  const o = { cookie: admin }, f = (await chama('POST', '/api/fotos', null, { ...o, bruto: PNG })).d, solta = (await chama('POST', '/api/fotos', null, { ...o, bruto: PNG })).d;
  assert.equal((await chama('POST', '/api/fotos', null, { ...o, bruto: Buffer.from('<svg onload=alert(1)>') })).status, 415);
  assert.equal((await fetch(base + f.url)).status, 200);
  assert.ok((await chama('PUT', `/api/fotos/${f.id}/hero`, null, { ...o, bruto: PNG })).d.hero);
  assert.equal((await chama('PUT', '/api/fotos/inicial-ad9c38db0184385d/hero', null, { ...o, bruto: PNG })).status, 404);
  await chama('POST', '/api/carros', { ...carro, modelo: 'Com foto', fotos: [f.id, 'nao-existe'] }, o);
  const p = (await chama('GET', '/data/site.json')).d.carros[0]; assert.deepEqual([p.fotos.length, !!p.hero], [1, true]);
  banco(db => db.exec('UPDATE fotos SET criada = 1 WHERE criada > 0'));
  await chama('POST', '/api/carros', carro, o); await new Promise(r => setTimeout(r, 800));
  assert.equal((await fetch(base + f.url)).status, 200); assert.equal((await fetch(base + solta.url)).status, 404);
});
test('muitas senhas erradas bloqueiam por um tempo', async () => {
  let s; for (let i = 0; i < 12; i++) s = (await chama('POST', '/api/entrar', { usuario: 'ana@exemplo.com', chave: 'e'.repeat(64) })).status;
  assert.equal(s, 429);
});
