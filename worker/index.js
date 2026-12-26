// Site público em /, painel em /painel/, dados em /api/.
import { prepara } from './inicial.js';

const DIA = 86400e3, SESSAO = 30 * DIA, CONVITE = 7 * DIA, LIXEIRA = 7 * DIA;
const TIPOS = ['vitrine', 'hero', 'hero-m'], SITUACOES = ['disponivel', 'reservado', 'vendido'];
const MAX_FOTO = 8 * 1024 * 1024;

class Erro extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const falha = (status, msg) => { throw new Erro(status, msg); };
const json = (dados, status = 200, extra = {}) => new Response(JSON.stringify(dados), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra } });
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sorteia = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async t => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
const texto = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f]/g, '').trim().slice(0, max) : '';
const inteiro = (v, max) => Number.isInteger(v) && v >= 0 && v <= max ? v : null;

/* Fotos: "inicial-…" vem junto com o site; as outras ficam no KV */
const url = (id, tipo) => id.startsWith('inicial-') ? `/img/carros/${id.slice(8)}-${tipo}.webp` : `/fotos/${id}/${tipo}`;
async function mapaFotos(db) {
  const { results } = await db.prepare('SELECT id, tipos FROM fotos').all();
  return new Map(results.map(f => [f.id, f.tipos.split(',')]));
}
const paraPainel = (linha, fotos) => {
  const d = JSON.parse(linha.dados);
  return { ...d, id: linha.id, versao: linha.versao, fotos: d.fotos.filter(f => fotos.has(f)).map(id => fotoPainel(id, fotos.get(id))) };
};
const fotoPainel = (id, tipos) => ({ id, tipos, url: url(id, 'galeria'), capa: url(id, tipos.includes('vitrine') ? 'vitrine' : 'galeria'), hero: tipos.includes('hero') ? url(id, 'hero') : null });

function limpaCarro(c) {
  const r = {
    marca: texto(c.marca, 40), modelo: texto(c.modelo, 80), ano: texto(c.ano, 9), km: inteiro(c.km, 9999999), preco: inteiro(c.preco, 99999999),
    motor: texto(c.motor, 40), cambio: texto(c.cambio, 30), cor: texto(c.cor, 40), tipo: texto(c.tipo, 30), observacoes: texto(c.observacoes, 2000),
    situacao: SITUACOES.includes(c.situacao) ? c.situacao : 'disponivel', destaque: c.destaque === true,
    fotos: [...new Set(Array.isArray(c.fotos) ? c.fotos.filter(f => typeof f === 'string') : [])].slice(0, 12),
  };
  if (!r.marca) falha(400, 'Escolha a marca.');
  if (!r.modelo) falha(400, 'Escreva o modelo.');
  if (r.ano && !/^(19|20)\d\d(\/(19|20)\d\d)?$/.test(r.ano)) falha(400, 'Use 2022 ou 2021/2022 no ano.');
  return r;
}
function limpaLoja(l, antes) {
  const r = { ...antes, whatsapp: texto(l.whatsapp, 30), telefone: texto(l.telefone, 30), endereco: texto(l.endereco, 200), horario: texto(l.horario, 200), instagram: texto(l.instagram, 60).replace(/^@|^https?:.*instagram\.com\/|[/?].*$/g, ''), facebook: texto(l.facebook, 200) };
  if (!/^\d{10,13}$/.test(r.whatsapp.replace(/\D/g, ''))) falha(400, 'Digite o WhatsApp com DDD.');
  if (r.facebook && !/^https:\/\//.test(r.facebook)) falha(400, 'O link do Facebook começa com https://');
  return r;
}

async function publico(db) {
  const [carros, loja, fotos] = await Promise.all([
    db.prepare('SELECT * FROM carros WHERE excluido IS NULL ORDER BY ordem, id').all(), db.prepare('SELECT dados FROM loja').first(), mapaFotos(db)]);
  return {
    loja: JSON.parse(loja.dados),
    carros: carros.results.map(l => JSON.parse(l.dados)).filter(c => c.situacao !== 'vendido').map(c => {
      const ids = c.fotos.filter(f => fotos.has(f)), t = fotos.get(ids[0]) || [];
      const r = Object.fromEntries(Object.entries(c).filter(([, v]) => v !== null && v !== ''));
      return { ...r, fotos: ids.map(f => url(f, 'galeria')), ...(ids.length && { capa: url(ids[0], t.includes('vitrine') ? 'vitrine' : 'galeria') }), ...(t.includes('hero') && { hero: url(ids[0], 'hero') }), ...(t.includes('hero-m') && { heroM: url(ids[0], 'hero-m') }) };
    }),
  };
}

/* Imagens */
async function leImagem(req) {
  if (Number(req.headers.get('content-length')) > MAX_FOTO) falha(413, 'A foto é grande demais.');
  const b = await req.arrayBuffer(), v = new Uint8Array(b);
  if (b.byteLength > MAX_FOTO) falha(413, 'A foto é grande demais.');
  const tipo = v[0] === 0xff && v[1] === 0xd8 ? 'image/jpeg' : v[0] === 0x89 && v[1] === 0x50 ? 'image/png' : v[0] === 0x52 && v[8] === 0x57 && v[9] === 0x45 ? 'image/webp' : falha(415, 'Envie uma foto em JPG, PNG ou WebP.');
  return { b, tipo };
}
async function grava(env, id, tipo, img) {
  if (img.tipo === 'image/png') { // Safari não gera WebP; o PNG com transparência ficaria pesado no site
    try { img = { b: await (await env.IMAGES.input(new Blob([img.b]).stream()).output({ format: 'image/webp', quality: 84 })).response().arrayBuffer(), tipo: 'image/webp' }; } catch (e) { console.warn('conversão falhou', e.message); }
  }
  await env.FOTOS.put(`${id}/${tipo}`, img.b, { metadata: { tipo: img.tipo } });
}
/* Apaga de vez o que saiu há mais de uma semana e as fotos que nunca entraram em um carro */
async function limpeza(env) {
  const db = env.BANCO, limite = Date.now() - LIXEIRA;
  await db.batch([
    db.prepare('DELETE FROM carros WHERE excluido < ?').bind(limite), db.prepare('DELETE FROM sessoes WHERE expira < ?').bind(Date.now()),
    db.prepare('DELETE FROM convites WHERE expira < ?').bind(Date.now()), db.prepare('DELETE FROM tentativas WHERE quando < ?').bind(Date.now() - DIA)]);
  const { results } = await db.prepare("SELECT id, tipos FROM fotos WHERE criada > 0 AND criada < ? AND NOT EXISTS (SELECT 1 FROM carros, json_each(carros.dados, '$.fotos') j WHERE j.value = fotos.id) LIMIT 20").bind(limite).all();
  for (const f of results) {
    await Promise.all(f.tipos.split(',').map(t => env.FOTOS.delete(`${f.id}/${t}`)));
    await db.prepare('DELETE FROM fotos WHERE id = ?').bind(f.id).run();
  }
}

/* Acesso. O navegador transforma a senha em uma chave (PBKDF2) e o servidor guarda só o hash dessa chave. */
const cookie = (v, idade) => ({ 'set-cookie': `__Host-sessao=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${idade}` });
const tokenDe = req => /(?:^|;\s*)__Host-sessao=([0-9a-f]{64})/.exec(req.headers.get('cookie') || '')?.[1];
async function quem(req, db) {
  const t = tokenDe(req);
  return t ? db.prepare('SELECT u.id, u.nome, u.usuario, u.papel FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.hash = ? AND s.expira > ?').bind(await sha(t), Date.now()).first() : null;
}
async function abreSessao(db, u) {
  const t = sorteia(32);
  await db.prepare('INSERT INTO sessoes VALUES (?, ?, ?)').bind(await sha(t), u.id, Date.now() + SESSAO).run();
  return json({ nome: u.nome, papel: u.papel }, 200, cookie(t, SESSAO / 1000));
}
async function freio(db, chaves) {
  for (const [k, max] of chaves) {
    const { n } = await db.prepare('SELECT COUNT(*) n FROM tentativas WHERE chave = ? AND quando > ?').bind(k, Date.now() - 15 * 60e3).first();
    if (n >= max) falha(429, 'Muitas tentativas. Espere 15 minutos e tente de novo.');
  }
}
const marca = (db, chaves) => db.batch(chaves.map(([k]) => db.prepare('INSERT INTO tentativas VALUES (?, ?)').bind(k, Date.now())));
const conviteDe = async (db, token) => (typeof token === 'string' && /^[0-9a-f]{64}$/.test(token) && await db.prepare('SELECT c.*, u.usuario, u.nome FROM convites c LEFT JOIN usuarios u ON u.id = c.usuario_id WHERE c.hash = ? AND c.expira > ?').bind(await sha(token), Date.now()).first()) || falha(404, 'Este convite já foi usado ou venceu. Peça outro a quem cuida do painel.');

async function api(req, env, ctx, caminho) {
  const db = env.BANCO, m = req.method, [area, id, sub] = caminho, ip = req.headers.get('cf-connecting-ip') || 'local';
  // Só o próprio painel pode alterar dados
  if (m !== 'GET' && req.headers.get('origin') !== new URL(req.url).origin) falha(403, 'Pedido recusado.');
  const corpo = async () => { if (Number(req.headers.get('content-length')) > 50000) falha(413, 'Pedido grande demais.'); const c = await req.json().catch(() => null); return c && typeof c === 'object' ? c : falha(400, 'Pedido inválido.'); };
  const rota = `${m} ${area}${id ? '/' + (area === 'entrar' || area === 'convite' ? id : ':id') : ''}${sub ? '/' + (area === 'fotos' && m === 'PUT' ? ':tipo' : sub) : ''}`;

  if (rota === 'POST entrar/sal') {
    const u = texto((await corpo()).usuario, 120).toLowerCase(), l = await db.prepare('SELECT sal FROM usuarios WHERE usuario = ?').bind(u).first();
    if (l) return json({ sal: l.sal });
    // Para não revelar quem tem conta, um usuário desconhecido recebe um sal falso e sempre igual
    const { valor } = await db.prepare("SELECT valor FROM ajustes WHERE chave = 'sal'").first();
    return json({ sal: (await sha(valor + u)).slice(0, 32) });
  }
  if (rota === 'POST entrar') {
    const c = await corpo(), u = texto(c.usuario, 120).toLowerCase(), fr = [['ip:' + ip, 10], ['u:' + u, 30]];
    await freio(db, fr);
    const l = await db.prepare('SELECT * FROM usuarios WHERE usuario = ?').bind(u).first(), h = await sha(texto(c.chave, 64));
    if (!l || h !== l.chave) { await marca(db, fr); falha(401, 'E-mail ou senha incorretos.'); }
    return abreSessao(db, l);
  }
  if (rota === 'POST convite/ver') { const c = await conviteDe(db, (await corpo()).token); return json({ nome: c.nome, usuario: c.usuario }); }
  if (rota === 'POST convite/usar') {
    const c = await corpo(), conv = await conviteDe(db, c.token), nome = conv.nome || texto(c.nome, 60), usuario = conv.usuario || texto(c.usuario, 120).toLowerCase();
    if (!nome) falha(400, 'Escreva seu nome.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(usuario)) falha(400, 'Digite um e-mail válido.');
    if (!/^[0-9a-f]{32}$/.test(c.sal) || !/^[0-9a-f]{64}$/.test(c.chave)) falha(400, 'Pedido inválido.');
    if (!conv.usuario && await db.prepare('SELECT 1 FROM usuarios WHERE usuario = ?').bind(usuario).first()) falha(409, 'Já existe um acesso com este e-mail.');
    const uid = conv.usuario_id || sorteia(8), h = await sha(c.chave);
    // O convite sai primeiro: quem chegar depois não consegue usar o mesmo
    if (!(await db.prepare('DELETE FROM convites WHERE hash = ?').bind(conv.hash).run()).meta.changes) falha(404, 'Este convite já foi usado.');
    await db.batch(conv.usuario_id
      ? [db.prepare('UPDATE usuarios SET sal = ?, chave = ? WHERE id = ?').bind(c.sal, h, uid), db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').bind(uid)]
      : [db.prepare('INSERT INTO usuarios VALUES (?, ?, ?, ?, ?, ?)').bind(uid, nome, usuario, conv.papel, c.sal, h)]);
    return abreSessao(db, { id: uid, nome, papel: conv.papel });
  }

  const eu = await quem(req, db) || falha(401, 'Entre para continuar.');
  const linha = async () => await db.prepare('SELECT * FROM carros WHERE id = ?').bind(id).first() || falha(404, 'Este carro não existe mais.');
  const umCarro = async cid => json(paraPainel(await db.prepare('SELECT * FROM carros WHERE id = ?').bind(cid).first(), await mapaFotos(db)));
  const primeiro = '(SELECT COALESCE(MIN(ordem), 1) - 1 FROM carros WHERE excluido IS NULL)';

  switch (rota) {
    case 'GET eu': return json({ nome: eu.nome, papel: eu.papel });
    case 'POST sair': await db.prepare('DELETE FROM sessoes WHERE hash = ?').bind(await sha(tokenDe(req))).run(); return json({}, 200, cookie('', 0));

    case 'GET carros': {
      const [{ results }, fotos] = await Promise.all([db.prepare('SELECT * FROM carros WHERE excluido IS NULL ORDER BY ordem, id').all(), mapaFotos(db)]);
      return json(results.map(l => paraPainel(l, fotos)));
    }
    case 'POST carros': {
      const novo = sorteia(8);
      await db.prepare(`INSERT INTO carros (id, dados, ordem) VALUES (?, ?, ${primeiro})`).bind(novo, JSON.stringify(limpaCarro(await corpo()))).run();
      ctx.waitUntil(limpeza(env));
      return umCarro(novo);
    }
    case 'PUT carros/:id': {
      const c = await corpo(), l = await linha(), dados = limpaCarro(c);
      if (l.excluido) falha(409, 'Este carro foi excluído por outra pessoa.');
      const r = await db.prepare('UPDATE carros SET dados = ?, versao = versao + 1 WHERE id = ? AND versao = ?').bind(JSON.stringify(dados), id, inteiro(c.versao, 1e9)).run();
      if (!r.meta.changes) falha(409, 'Este carro foi alterado por outra pessoa enquanto você editava. Volte para a lista e abra de novo.');
      return umCarro(id);
    }
    case 'PATCH carros/:id': {
      const c = await corpo(); await linha();
      if (SITUACOES.includes(c.situacao)) await db.prepare("UPDATE carros SET dados = json_set(dados, '$.situacao', ?), versao = versao + 1 WHERE id = ?").bind(c.situacao, id).run();
      if (c.primeiro === true) await db.prepare(`UPDATE carros SET ordem = ${primeiro} WHERE id = ?`).bind(id).run();
      if (c.excluido === false) await db.prepare('UPDATE carros SET excluido = NULL WHERE id = ?').bind(id).run();
      return umCarro(id);
    }
    case 'DELETE carros/:id': await linha(); await db.prepare('UPDATE carros SET excluido = ? WHERE id = ?').bind(Date.now(), id).run(); ctx.waitUntil(limpeza(env)); return json({});

    case 'GET loja': return json(JSON.parse((await db.prepare('SELECT dados FROM loja').first()).dados));
    case 'PUT loja': {
      const l = limpaLoja(await corpo(), JSON.parse((await db.prepare('SELECT dados FROM loja').first()).dados));
      await db.prepare('UPDATE loja SET dados = ?').bind(JSON.stringify(l)).run(); return json(l);
    }

    case 'POST fotos': {
      const img = await leImagem(req), novo = sorteia(12);
      await grava(env, novo, 'galeria', img);
      await db.prepare("INSERT INTO fotos VALUES (?, 'galeria', ?)").bind(novo, Date.now()).run();
      return json(fotoPainel(novo, ['galeria']));
    }
    // Devolve a foto sem o fundo; o painel monta o carro no showroom a partir dela
    case 'POST fotos/:id/recorte': {
      if (!await db.prepare('SELECT 1 FROM fotos WHERE id = ?').bind(id).first()) falha(404, 'Foto não encontrada.');
      const foto = await (id.startsWith('inicial-') ? env.ASSETS.fetch(new URL(url(id, 'galeria'), req.url)).then(r => r.body) : env.FOTOS.get(id + '/galeria', 'stream')) || falha(404, 'Foto não encontrada.');
      try { return (await env.IMAGES.input(foto).transform({ segment: 'foreground' }).output({ format: 'image/png' })).response({ headers: { 'cache-control': 'no-store' } }); }
      catch (e) { console.error('recorte falhou', e.message); falha(502, 'Não foi possível recortar a foto agora.'); }
    }
    case 'PUT fotos/:id/:tipo': {
      if (!TIPOS.includes(sub) || id.startsWith('inicial-')) falha(404, 'Não encontrado.');
      if (!await db.prepare('SELECT 1 FROM fotos WHERE id = ?').bind(id).first()) falha(404, 'Foto não encontrada.');
      await grava(env, id, sub, await leImagem(req));
      await db.prepare("UPDATE fotos SET tipos = tipos || ',' || ?1 WHERE id = ?2 AND instr(',' || tipos || ',', ',' || ?1 || ',') = 0").bind(sub, id).run();
      return json(fotoPainel(id, (await db.prepare('SELECT tipos FROM fotos WHERE id = ?').bind(id).first()).tipos.split(',')));
    }
  }

  if (area === 'equipe') {
    if (eu.papel !== 'admin') falha(403, 'Só quem administra o painel pode fazer isso.');
    if (rota === 'GET equipe') return json((await db.prepare('SELECT id, nome, usuario, papel FROM usuarios ORDER BY nome').all()).results.map(u => ({ ...u, eu: u.id === eu.id })));
    if (rota === 'POST equipe') {
      const c = await corpo(), token = sorteia(32), alvo = c.usuario_id ? await db.prepare('SELECT id, papel FROM usuarios WHERE id = ?').bind(String(c.usuario_id)).first() || falha(404, 'Pessoa não encontrada.') : null;
      await db.prepare('INSERT INTO convites VALUES (?, ?, ?, ?)').bind(await sha(token), alvo?.papel || (c.papel === 'admin' ? 'admin' : 'equipe'), alvo?.id || null, Date.now() + CONVITE).run();
      return json({ link: `${new URL(req.url).origin}/painel/#convite-${token}` });
    }
    if (rota === 'DELETE equipe/:id') {
      if (id === eu.id) falha(400, 'Você não pode remover o próprio acesso.');
      await db.batch([db.prepare('DELETE FROM usuarios WHERE id = ?').bind(id), db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').bind(id), db.prepare('DELETE FROM convites WHERE usuario_id = ?').bind(id)]);
      return json({});
    }
  }
  falha(404, 'Não encontrado.');
}

export default {
  async fetch(req, env, ctx) {
    const { pathname } = new URL(req.url), p = pathname.split('/').slice(1);
    try {
      if (p[0] === 'fotos' && /^[0-9a-f]{24}$/.test(p[1]) && ['galeria', ...TIPOS].includes(p[2]) && req.method === 'GET') {
        const { value, metadata } = await env.FOTOS.getWithMetadata(`${p[1]}/${p[2]}`, 'stream');
        return value ? new Response(value, { headers: { 'content-type': metadata.tipo, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } }) : new Response('Foto não encontrada', { status: 404 });
      }
      if (p[0] === 'data' || p[0] === 'api') await prepara(env.BANCO);
      if (pathname === '/data/site.json' && req.method === 'GET') return json(await publico(env.BANCO), 200, { 'cache-control': 'no-cache' });
      if (p[0] === 'api') return await api(req, env, ctx, p.slice(1).filter(Boolean));
      return env.ASSETS.fetch(req);
    } catch (e) {
      if (e instanceof Erro) return json({ erro: e.message }, e.status);
      console.error(e.stack || e);
      return json({ erro: 'Algo deu errado do nosso lado. Tente de novo em instantes.' }, 500);
    }
  },
};
