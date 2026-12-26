import { montaCapa, paraBlob } from './showroom.js';

const $ = i => document.getElementById(i), app = $('app'), dlg = $('dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ic = n => `<svg aria-hidden="true"><use href="#${n}"/></svg>`;
const MARCAS = ['Audi', 'BMW', 'BYD', 'Caoa Chery', 'Chevrolet', 'Citroën', 'Fiat', 'Ford', 'Honda', 'Hyundai', 'Jeep', 'Kia', 'Mercedes-Benz', 'Mitsubishi', 'Nissan', 'Peugeot', 'Porsche', 'RAM', 'Renault', 'Toyota', 'Volkswagen', 'Volvo'];
const CAMBIO = ['Automático', 'Manual', 'CVT', 'Automatizado'], TIPO = ['Hatch', 'Sedã', 'SUV', 'SUV cupê', 'Picape', 'Minivan', 'Esportivo', 'Moto', 'Utilitário'];
const SIT = [['disponivel', 'Disponível'], ['reservado', 'Reservado'], ['vendido', 'Vendido']];

/* Estado. O cadastro em andamento fica no aparelho até ser publicado */
const S = { eu: null, carros: [], loja: null, equipe: [], filtro: 'todos', busca: '', ultimo: null, convite: null, r: null };
const KEY = 'ln-rascunho';
try { S.r = JSON.parse(localStorage.getItem(KEY)); } catch { /* sem armazenamento */ }
const guarda = () => { try { S.r ? localStorage.setItem(KEY, JSON.stringify(S.r)) : localStorage.removeItem(KEY); } catch { /* idem */ } };

/* Servidor */
class Erro extends Error { constructor(m, status) { super(m); this.status = status; } }
async function api(metodo, caminho, corpo) {
  const bruto = corpo instanceof Blob;
  let r;
  try { r = await fetch('/api/' + caminho, { method: metodo, body: bruto ? corpo : corpo && JSON.stringify(corpo), headers: corpo ? { 'content-type': bruto ? corpo.type : 'application/json' } : {} }); }
  catch { throw new Erro('Sem conexão. Confira a internet e tente de novo.', 0); }
  if (r.ok) return r.headers.get('content-type')?.startsWith('image/') ? r.blob() : r.json();
  const { erro } = await r.json().catch(() => ({}));
  if (r.status === 401 && S.eu) { S.eu = null; desenha(); aviso('Sua sessão terminou. Entre de novo.'); }
  throw new Erro(erro || 'Algo deu errado. Tente de novo.', r.status);
}
const tenta = async (f, b) => { const t = b?.innerHTML; if (b) b.disabled = true; try { return await f(); } catch (e) { if (!(e instanceof Erro)) console.error(e); if (!(e.status === 401 && !S.eu)) aviso(e instanceof Erro ? e.message : 'Algo deu errado. Tente de novo.'); } finally { if (b?.isConnected) { b.disabled = false; b.innerHTML = t; } } };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function chave(senha, sal) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: new TextEncoder().encode(sal) }, k, 256));
}

const nome = v => [v.marca, v.modelo].filter(Boolean).join(' ') || 'Carro sem nome';
const mil = n => Number(n).toLocaleString('pt-BR'), tem = n => typeof n === 'number';
const preco = v => v.preco > 0 ? 'R$ ' + mil(v.preco) : 'Consulte o valor';
const resumo = v => [v.ano, tem(v.km) && mil(v.km) + ' km', v.motor, v.cambio].filter(Boolean);
const img = v => v.fotos[0] ? `<img src="${esc(v.fotos[0].capa)}" alt="${esc(nome(v))}">` : '<img class="sem" src="/img/logo.png" alt="Sem foto">';
const cardSite = v => `<article class="site"><div class="foto">${img(v)}${v.situacao === 'reservado' ? '<span class="selo">Reservado</span>' : ''}${v.fotos.length > 1 ? `<span class="nfotos">Ver ${v.fotos.length} fotos</span>` : ''}</div><div class="t"><h3>${esc(nome(v))}</h3><p>${esc(resumo(v).join(' | ') || 'Ano, km e motor sob consulta')}</p><p class="p">${esc(preco(v))}</p><span class="w">Consultar no WhatsApp ${ic('seta')}</span></div></article>`;
const topo = f => `<div class="show"><img class="sala" src="/img/sala-m.webp" alt=""><img class="car" src="${esc(f.hero)}" alt="O carro no showroom do topo do site"></div>`;

let tempo;
function aviso(txt, desfaz) {
  const a = $('aviso'); clearTimeout(tempo); a.innerHTML = `<span>${esc(txt)}</span>${desfaz ? '<button>Desfazer</button>' : ''}`; a.hidden = false;
  if (desfaz) a.querySelector('button').onclick = () => { a.hidden = true; tenta(desfaz); };
  tempo = setTimeout(() => { a.hidden = true; }, desfaz ? 8000 : 5000);
}
function pergunta(t, p, ops) {
  dlg.innerHTML = `<h2 id="dlg-t">${esc(t)}</h2><p>${esc(p)}</p><div>${ops.map((o, i) => `<button class="b ${o[2] || ''}" data-i="${i}">${esc(o[0])}</button>`).join('')}</div>`;
  dlg.querySelectorAll('button').forEach(b => { b.onclick = () => { dlg.close(); ops[b.dataset.i][1]?.(); }; }); dlg.showModal();
}

const vai = h => { if (location.hash === '#' + h) desenha(); else location.hash = h; };
const moldura = (atual, corpo, pe = '') => { app.className = pe ? 'semnav' : ''; return `<header class="topo"><div><img src="/img/logo.png" alt="LN Motors" width="308" height="360"><b>Painel da loja</b>${pe ? '' : `<nav aria-label="Painel">${[['carros', 'carro', 'Carros'], ['site', 'olho', 'Ver site'], ['loja', 'loja', 'Dados da loja']].map(([h, i, t]) => `<a href="#${h}" ${h === atual ? 'aria-current="page"' : ''}>${ic(i)}${t}</a>`).join('')}</nav>`}</div></header><main>${corpo}</main>${pe ? `<div class="pe"><div>${pe}</div></div>` : ''}`; };
const campo = (id, rot, ctrl, dica = '', op = true) => `<div class="campo"><label for="${id}">${rot}${op ? ' <i>(opcional)</i>' : ''}</label>${ctrl}${dica ? `<span class="dica" id="d-${id}">${dica}</span>` : ''}<span class="erro" id="e-${id}"></span></div>`;
const marcaLogo = '<img src="/img/logo.png" alt="LN Motors" width="308" height="360">';
const seg = (v, n) => `<div class="seg" role="radiogroup" aria-label="Situação do ${esc(nome(v))}">${SIT.map(([k, t]) => `<label>${t}<input type="radio" name="${esc(n)}" value="${k}" ${v.situacao === k ? 'checked' : ''}></label>`).join('')}</div>`;
const plano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const fotos = v => v.fotos.map((f, i) => `<li><div class="foto" style="display:block"><img src="${esc(f.url)}" alt="Foto ${i + 1}${i ? '' : ', capa'}"></div><div>${i ? `<button type="button" data-capa="${i}">Usar como capa</button>` : '<b>Capa</b>'}<button type="button" data-tira="${i}" aria-label="Remover foto ${i + 1}">${ic('lixo')}</button></div></li>`).join('');
function lista() {
  const l = S.carros.filter(v => (S.filtro === 'todos' || v.situacao === S.filtro) && plano(nome(v)).includes(plano(S.busca.trim())));
  return l.map(v => `<article class="carro ${v.situacao === 'vendido' ? 'vend' : ''}"><div class="foto">${img(v)}${v.fotos.length > 1 ? `<span class="nfotos">${v.fotos.length} fotos</span>` : ''}</div><div class="in"><h2><small>${esc(v.marca)}</small>${esc(v.modelo)}</h2><div class="linha"><p>${esc([v.ano || 'Sem ano', tem(v.km) ? mil(v.km) + ' km' : 'Sem km'].join(', '))}</p><span class="p">${v.preco > 0 ? esc(preco(v)) : 'Sem preço'}</span></div><div data-sit="${esc(v.id)}">${seg(v, 's-' + v.id)}</div><div class="acoes"><button class="b" data-a="editar" data-id="${esc(v.id)}" aria-label="Editar ${esc(nome(v))}">Editar</button><button class="b q" data-a="excluir" data-id="${esc(v.id)}" aria-label="Excluir ${esc(nome(v))}">${ic('lixo')}</button></div></div></article>`).join('') || `<div class="vazio"><p>${S.busca ? 'Nenhum carro com esse nome.' : S.filtro === 'todos' ? 'Você ainda não tem carros. Adicione o primeiro.' : 'Nenhum carro nesta situação.'}</p></div>`;
}

/* Telas */
const T = {
  entrar() { app.className = ''; return `<div class="entrar"><form id="f-entrar" novalidate>${marcaLogo}<h1 tabindex="-1">Painel da loja</h1><div class="campo"><label for="usuario">E-mail</label><input id="usuario" type="email" autocomplete="username" autocapitalize="none"></div><div class="campo"><label for="senha">Senha</label><input id="senha" type="password" autocomplete="current-password"></div><p class="erro" id="e-entrar" role="alert"></p><button class="b ouro">Entrar</button><p>Esqueceu a senha? Peça um novo link a quem cuida do painel.</p></form></div>`; },

  convite() {
    const c = S.convite; app.className = '';
    if (c.erro) return `<div class="entrar"><form>${marcaLogo}<h1 tabindex="-1">Convite indisponível</h1><p>${esc(c.erro)}</p><button type="button" class="b" data-a="entrada">Ir para a entrada</button></form></div>`;
    return `<div class="entrar"><form id="f-convite" novalidate>${marcaLogo}<h1 tabindex="-1">${c.usuario ? 'Crie uma nova senha' : 'Crie seu acesso'}</h1>${c.usuario ? '' : '<div class="campo"><label for="c-nome">Seu nome</label><input id="c-nome" autocomplete="name"></div>'}<div class="campo"><label for="usuario">E-mail</label><input id="usuario" type="email" autocomplete="username" autocapitalize="none" value="${esc(c.usuario)}" ${c.usuario ? 'readonly' : ''}></div><div class="campo"><label for="senha">Senha, com 10 letras ou números no mínimo</label><input id="senha" type="password" autocomplete="new-password"></div><p class="erro" id="e-entrar" role="alert"></p><button class="b ouro">Salvar e entrar</button></form></div>`;
  },

  carros() {
    const n = k => k === 'todos' ? S.carros.length : S.carros.filter(v => v.situacao === k).length, no = S.carros.length - n('vendido');
    return moldura('carros', `${S.r?.mexeu ? `<section class="pend" aria-label="Cadastro não publicado"><p><b>${esc(nome(S.r.v))}</b> ainda não foi publicado. Guardamos o que você preencheu.</p><div><button class="b ouro" data-a="continuar">Continuar</button><button class="b nu" data-a="descartar">Descartar</button></div></section>` : ''}
    <div class="cab"><div><h1 tabindex="-1">Seus carros</h1><p>${no === 1 ? '1 carro aparece' : no + ' carros aparecem'} no site agora</p></div><button class="b ouro" data-a="novo">${ic('mais')}Adicionar carro</button></div>
    ${S.carros.length > 5 ? `<div class="busca">${ic('lupa')}<label class="vh" for="busca">Buscar carro</label><input id="busca" type="search" placeholder="Buscar por marca ou modelo" value="${esc(S.busca)}"></div>` : ''}
    <div class="filtros" role="group" aria-label="Filtrar carros">${[['todos', 'Todos'], ['disponivel', 'Disponíveis'], ['reservado', 'Reservados'], ['vendido', 'Vendidos']].map(([k, t]) => `<button data-f="${k}" aria-pressed="${S.filtro === k}">${t} (${n(k)})</button>`).join('')}</div>
    <div class="lista" id="lista">${lista()}</div>`);
  },

  editar() {
    const v = S.r.v, novo = !S.r.id, outra = v.marca && !MARCAS.includes(v.marca) || S.r.outra;
    const rad = (id, rot, l) => `<fieldset class="campo"><legend class="rot" style="margin-bottom:8px">${rot} <i>(opcional)</i></legend><div class="ops">${l.map(o => `<label>${o}<input type="radio" name="${id}" data-c="${id}" value="${o}" ${v[id] === o ? 'checked' : ''}></label>`).join('')}</div></fieldset>`;
    return moldura('', `<button class="volta" data-a="voltar">${ic('esq')}Voltar para os carros</button><div class="cad"><form class="form" id="f-carro" novalidate><h1 tabindex="-1">${novo ? 'Adicionar carro' : 'Editar ' + esc(nome(v))}</h1>
    <section class="grupo"><div><h2>Fotos</h2><p class="dica" style="margin-top:4px">A capa é a primeira foto que o cliente vê. Para o carro entrar no topo do site, mostre ele inteiro, com o celular deitado.</p></div>
     <div class="addf"><label>${ic('gal')}Escolher da galeria<input type="file" id="galeria" accept="image/*" multiple></label><label>${ic('cam')}Tirar foto<input type="file" id="tirar" accept="image/*" capture="environment"></label></div>
     <ul class="fotos" id="fotos">${fotos(v)}</ul><span class="erro" id="e-fotos" role="alert"></span></section>
    <section class="grupo"><h2>O carro</h2><div class="dois">
     ${campo('marca', 'Marca', `<select id="marca" aria-describedby="e-marca"><option value="">Escolha</option>${MARCAS.map(m => `<option ${m === v.marca ? 'selected' : ''}>${m}</option>`).join('')}<option value="+" ${outra ? 'selected' : ''}>Outra marca</option></select><input id="outra" aria-label="Nome da marca" placeholder="Nome da marca" maxlength="40" ${outra ? '' : 'hidden'} value="${outra ? esc(v.marca) : ''}">`, '', false)}
     ${campo('modelo', 'Modelo', `<input id="modelo" data-c="modelo" autocomplete="off" maxlength="80" placeholder="Ex.: Corolla XEi" aria-describedby="e-modelo" value="${esc(v.modelo)}">`, '', false)}
     ${campo('ano', 'Ano', `<input id="ano" inputmode="numeric" autocomplete="off" maxlength="9" placeholder="Ex.: 2021/2022" aria-describedby="e-ano" value="${esc(v.ano)}">`)}
     ${campo('km', 'Quilometragem', `<div class="unid"><input id="km" inputmode="numeric" autocomplete="off" placeholder="Ex.: 45.000" value="${tem(v.km) ? mil(v.km) : ''}"><span class="d">km</span></div>`)}
     ${campo('preco', 'Preço', `<div class="unid"><span class="e">R$</span><input id="preco" inputmode="numeric" autocomplete="off" placeholder="Ex.: 89.900" aria-describedby="d-preco" value="${tem(v.preco) ? mil(v.preco) : ''}"></div>`, 'Em branco, o site mostra “Consulte o valor”.')}
    </div></section>
    <section class="grupo"><h2>Situação</h2>${seg(v, 'sit')}<p class="dica">“Vendido” tira o carro do site e guarda o cadastro aqui.</p></section>
    <details id="detalhes" ${S.r.aberto ? 'open' : ''}><summary>Mais detalhes ${ic('baixo')}</summary><div class="grupo">
     ${rad('cambio', 'Câmbio', CAMBIO)}${rad('tipo', 'Carroceria', TIPO)}
     <div class="dois">${campo('motor', 'Motor', `<input id="motor" data-c="motor" autocomplete="off" maxlength="40" placeholder="Ex.: 1.0 Turbo" value="${esc(v.motor)}">`)}${campo('cor', 'Cor', `<input id="cor" data-c="cor" autocomplete="off" maxlength="40" placeholder="Ex.: Branco" value="${esc(v.cor)}">`)}</div>
     ${campo('obs', 'Observações', `<textarea id="obs" data-c="observacoes" rows="3" maxlength="2000" placeholder="Ex.: Único dono, revisões em dia">${esc(v.observacoes)}</textarea>`, 'Aparece junto com as fotos, quando o carro tem mais de uma.')}
    </div></details>
    <label class="liga"><input type="checkbox" role="switch" id="destaque" ${v.destaque ? 'checked' : ''}><span><b>Mostrar no topo do site</b><span class="dica">O topo mostra até 8 carros.</span></span></label>
    ${novo ? '' : `<div class="grupo" style="gap:10px"><button type="button" class="b" data-a="primeiro" data-id="${esc(S.r.id)}">Colocar em primeiro lugar no site</button><button type="button" class="b" data-a="excluir" data-id="${esc(S.r.id)}">${ic('lixo')}Excluir este carro</button></div>`}
    </form><aside class="lado" aria-label="Prévia"><div><div class="vitrine"><h2>Como vai aparecer</h2><div id="aovivo">${cardSite(v)}</div></div></div></aside></div>`, '<button class="b ouro" data-a="previa">Ver prévia</button>');
  },

  previa() {
    const v = S.r.v, c = v.fotos[0], vend = v.situacao === 'vendido';
    const f = [!c && 'Sem foto, o site mostra a logo no lugar.', !v.preco && 'Sem preço, o site mostra “Consulte o valor”.', (!v.ano || !tem(v.km)) && 'Falta informar ' + [!v.ano && 'o ano', !tem(v.km) && 'a quilometragem'].filter(Boolean).join(' e ') + '.',
      c && v.destaque && c.tipos.includes('vitrine') && !c.hero && 'Na foto de capa, o carro não aparece inteiro. Ele fica na lista, mas não no topo do site.', S.semCorte && c && 'Não foi possível recortar a capa agora, então o carro fica fora do topo. Abra o carro mais tarde para tentar de novo.'].filter(Boolean);
    return moldura('', `<div class="previa"><div><button class="volta" data-a="ajustar">${ic('esq')}Voltar e ajustar</button><h1 tabindex="-1">${vend ? 'Este carro sai do site' : 'É assim que vai aparecer'}</h1>${vend ? '<p style="margin-top:8px">Ele está marcado como vendido. O cadastro continua guardado em Vendidos.</p>' : ''}</div>${!vend && v.destaque && c?.hero ? `<div><h2 style="margin-bottom:10px">No topo do site</h2>${topo(c)}</div><h2 style="margin-bottom:-12px">Na lista de carros</h2>` : ''}<div class="vitrine">${cardSite(v)}</div>${v.observacoes ? `<div><h2>Observações</h2><p style="white-space:pre-line">${esc(v.observacoes)}</p></div>` : ''}${f.length && !vend ? `<div class="falta"><h2>Você pode publicar assim ou ajustar antes</h2><ul class="falta">${f.map(x => `<li>${ic('seta')}${x}</li>`).join('')}</ul></div>` : ''}</div>`,
      `<button class="b" data-a="ajustar">Ajustar</button><button class="b ouro" data-a="publicar">${vend ? 'Salvar' : S.r.id ? 'Publicar alterações' : 'Publicar no site'}</button>`);
  },

  pronto() {
    const v = S.carros.find(c => c.id === S.ultimo), vend = v.situacao === 'vendido';
    return moldura('carros', `<div class="pronto"><span class="ok">${ic('ok')}</span><div><h1 tabindex="-1">${esc(nome(v))} ${vend ? 'está em Vendidos' : 'está no site'}</h1><p style="margin-top:8px">${vend ? 'O cadastro ficou guardado e o carro não aparece mais para os clientes.' : 'Quem abrir o site já vê o carro com estas informações.'}</p></div>${vend ? '' : `<div class="vitrine">${cardSite(v)}</div>`}<button class="b ouro" data-a="carros">Voltar para os carros</button>${vend ? '' : '<a class="b" href="/#estoque" target="_blank" rel="noopener">Ver no site</a>'}</div>`);
  },

  site() { const l = S.carros.filter(v => v.situacao !== 'vendido'); return moldura('site', `<div class="cab" style="margin-bottom:20px"><div><h1 tabindex="-1">Como está o site</h1><p>É esta a lista que os clientes veem, nesta ordem.</p></div><a class="b ouro" href="/" target="_blank" rel="noopener">Abrir o site</a></div><section class="vitrine"><h2>Novidades &amp; Destaques</h2>${l.length ? `<div class="lista">${l.map(cardSite).join('')}</div>` : '<p>Novos carros chegando. Consulte pelo WhatsApp.</p>'}</section>`); },

  loja() {
    const l = S.loja; return moldura('loja', `<form class="form" id="f-loja" style="max-width:720px" novalidate><div><h1 tabindex="-1">Dados da loja</h1><p class="dica" style="margin-top:6px;font-size:16px">Estas informações aparecem no contato e no rodapé do site.</p></div><div class="grupo">
    ${campo('whatsapp', 'WhatsApp com DDD', `<input id="whatsapp" type="tel" aria-describedby="d-whatsapp e-whatsapp" value="${esc(l.whatsapp)}">`, 'Recebe as mensagens de todos os botões do site.', false)}
    ${campo('telefone', 'Telefone com DDD', `<input id="telefone" type="tel" value="${esc(l.telefone)}">`)}
    ${campo('endereco', 'Endereço', `<textarea id="endereco" rows="2">${esc(l.endereco)}</textarea>`)}
    ${campo('horario', 'Horário de atendimento', `<input id="horario" placeholder="Ex.: Segunda a sexta, 8h às 18h" value="${esc(l.horario)}">`)}
    ${campo('instagram', 'Instagram', `<input id="instagram" autocapitalize="none" value="${esc(l.instagram)}">`, 'Só o nome do usuário, sem o @.')}
    ${campo('facebook', 'Link do Facebook', `<input id="facebook" type="url" placeholder="https://" value="${esc(l.facebook)}">`)}
    </div><button class="b ouro">Salvar dados da loja</button>${S.eu.papel === 'admin' ? '<button type="button" class="b" data-a="equipe">Quem pode entrar no painel</button>' : ''}<button type="button" class="b nu" data-a="sair">Sair do painel</button></form>`);
  },

  equipe() {
    return moldura('loja', `<button class="volta" data-a="loja">${ic('esq')}Voltar</button><div class="form" style="max-width:720px"><div><h1 tabindex="-1">Quem pode entrar</h1><p class="dica" style="margin-top:6px;font-size:16px">Cada pessoa recebe um link e cria a própria senha. O link vale por 7 dias e só funciona uma vez.</p></div>
    <div id="link"></div><button class="b ouro" data-a="convidar">${ic('mais')}Convidar uma pessoa</button>
    <ul class="pessoas">${S.equipe.map(u => `<li><div><b>${esc(u.nome)}</b>${u.eu ? ' (você)' : ''}<br><span class="dica">${esc(u.usuario)}${u.papel === 'admin' ? ', administra o painel' : ''}</span></div>${u.eu ? '' : `<div class="q"><button class="b" data-a="novasenha" data-id="${esc(u.id)}">Link para nova senha</button><button class="b" data-a="remover" data-id="${esc(u.id)}">Remover acesso</button></div>`}</li>`).join('')}</ul></div>`);
  },
};

let abriu = false;
function desenha(foco = true) {
  let h = location.hash.slice(1);
  if (S.convite) h = 'convite'; else if (!S.eu) h = 'entrar'; else if (!T[h] || h === 'entrar' || h === 'convite') h = 'carros';
  if ((h === 'editar' || h === 'previa') && !S.r || h === 'pronto' && !S.carros.some(c => c.id === S.ultimo) || h === 'equipe' && S.eu.papel !== 'admin') h = 'carros';
  if (foco && h !== 'carros') S.busca = '';
  app.innerHTML = T[h]();
  if (foco) { scrollTo(0, 0); if (abriu) app.querySelector('h1')?.focus({ preventScroll: true }); }
  abriu = true;
}
const naLista = () => S.eu && ['', '#carros'].includes(location.hash);
const recarrega = async () => { [S.carros, S.loja] = await Promise.all([api('GET', 'carros'), api('GET', 'loja')]); };
const troca = c => { const i = S.carros.findIndex(x => x.id === c.id); if (i < 0) S.carros.unshift(c); else S.carros[i] = c; };

/* Cadastro */
function mexe() { S.r.mexeu = true; guarda(); const a = $('aovivo'); if (a) a.innerHTML = cardSite(S.r.v); }
function abre(id) {
  const ir = () => { const c = S.carros.find(x => x.id === id); S.semCorte = false; S.r = { id: id || null, mexeu: false, v: c ? structuredClone(c) : { marca: '', modelo: '', ano: '', km: null, preco: null, motor: '', cambio: '', cor: '', tipo: '', situacao: 'disponivel', destaque: true, observacoes: '', fotos: [] } }; guarda(); vai('editar'); };
  if (!S.r?.mexeu) return ir();
  if (id && S.r.id === id) return vai('editar');
  pergunta('Você tem um cadastro não publicado', `${nome(S.r.v)} ainda não foi publicado.`, [['Continuar esse cadastro', () => vai('editar'), 'ouro'], ['Descartar e abrir outro', ir], ['Cancelar', null, 'nu']]);
}
function valida() {
  const v = S.r.v, e = { marca: !v.marca.trim() && 'Escolha a marca.', modelo: !v.modelo.trim() && 'Escreva o modelo.', ano: v.ano && !/^(19|20)\d\d(\/(19|20)\d\d)?$/.test(v.ano) && 'Use 2022 ou 2021/2022.' }; let p;
  for (const k in e) { $('e-' + k).textContent = e[k] || ''; const c = $(k); c.setAttribute('aria-invalid', !!e[k]); if (e[k]) p ??= c; }
  p?.focus(); return !p;
}
const abreImg = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };
async function reduz(f) {
  const u = URL.createObjectURL(f);
  try { const i = await abreImg(u), k = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return await paraBlob(c, 'image/jpeg', .84); } finally { URL.revokeObjectURL(u); }
}
let enviando = 0;
async function chegou(input) {
  const r = S.r, l = [...input.files]; input.value = ''; if (!l.length) return;
  const cabe = Math.max(0, 12 - r.v.fotos.length), erros = []; $('e-fotos').textContent = ''; enviando++;
  if (l.length > cabe) erros.push('O limite é de 12 fotos por carro.');
  try {
    for (const [i, f] of l.slice(0, cabe).entries()) {
      aviso(`Enviando foto ${i + 1} de ${Math.min(l.length, cabe)}…`); clearTimeout(tempo);
      let b; try { b = await reduz(f); } catch { erros.push('Uma foto não abriu. Tente em JPG ou PNG.'); continue; }
      try { r.v.fotos.push(await api('POST', 'fotos', b)); } catch (e) { erros.push(e.message); break; }
      if (S.r !== r) return;
      mexe(); if ($('fotos')) $('fotos').innerHTML = fotos(r.v);
    }
  } finally { enviando--; $('aviso').hidden = true; }
  if ($('e-fotos')) $('e-fotos').textContent = [...new Set(erros)].join(' ');
}
/* Recorta a capa e monta a versão do topo. Se falhar, o carro ainda pode ser publicado */
async function preparaCapa(r) {
  const f = r.v.fotos[0]; S.semCorte = false; if (!f || f.tipos.includes('vitrine')) return;
  let corte = null;
  try { const b = URL.createObjectURL(await api('POST', `fotos/${f.id}/recorte`)); try { corte = await abreImg(b); } finally { URL.revokeObjectURL(b); } } catch (e) { if (!S.eu) throw e; S.semCorte = true; return; }
  const partes = await montaCapa(await abreImg(f.url), corte); let novo;
  for (const t of ['hero', 'hero-m', 'vitrine']) if (partes[t]) novo = await api('PUT', `fotos/${f.id}/${t}`, partes[t]);
  Object.assign(f, novo); guarda();
}
const envio = r => ({ ...r.v, fotos: r.v.fotos.map(f => f.id) });

const A = {
  novo: () => abre(), editar: b => abre(b.dataset.id), continuar: () => vai('editar'), carros: () => vai('carros'), ajustar: () => vai('editar'), loja: () => vai('loja'),
  entrada() { S.convite = null; history.replaceState(null, '', location.pathname); desenha(); },
  voltar() { if (!S.r.mexeu) { S.r = null; guarda(); } vai('carros'); },
  descartar() { const r = S.r; S.r = null; guarda(); desenha(false); aviso('Cadastro descartado.', () => { S.r = r; guarda(); desenha(false); }); },
  previa(b) {
    if (!valida()) return; if (enviando) return aviso('Espere as fotos terminarem de subir.');
    const r = S.r; tenta(async () => { if (b && r.v.fotos[0] && !r.v.fotos[0].tipos.includes('vitrine')) b.textContent = 'Preparando a capa…'; await preparaCapa(r); if (S.r === r && location.hash === '#editar') vai('previa'); }, b);
  },
  publicar(b) {
    tenta(async () => { b.textContent = 'Publicando…'; const r = S.r, c = r.id ? await api('PUT', 'carros/' + r.id, envio(r)) : await api('POST', 'carros', envio(r)); troca(c); S.ultimo = c.id; S.r = null; S.filtro = 'todos'; guarda(); history.replaceState(null, '', '#pronto'); desenha(); }, b);
  },
  primeiro(b) { tenta(async () => { await api('PATCH', 'carros/' + b.dataset.id, { primeiro: true }); S.carros = await api('GET', 'carros'); aviso('Este carro agora é o primeiro do site.'); }, b); },
  excluir(b) {
    const id = b.dataset.id, c = S.carros.find(x => x.id === id), sai = () => { if (S.r?.id === id) { S.r = null; guarda(); } if (naLista()) desenha(false); else vai('carros'); };
    const ops = [['Excluir', () => tenta(async () => { await api('DELETE', 'carros/' + id); S.carros = S.carros.filter(x => x.id !== id); sai(); aviso(nome(c) + ' foi excluído.', async () => { await api('PATCH', 'carros/' + id, { excluido: false }); S.carros = await api('GET', 'carros'); if (naLista()) desenha(false); }); })], ['Cancelar', null, 'nu']];
    if (c.situacao !== 'vendido') ops.unshift(['Marcar como vendido', () => situa(id, 'vendido').then(sai), 'ouro']);
    pergunta(`Excluir ${nome(c)}?`, c.situacao !== 'vendido' ? 'O cadastro e as fotos somem. Se o carro foi vendido, marque como vendido: ele sai do site e o cadastro fica guardado.' : 'O cadastro e as fotos somem.', ops);
  },
  equipe(b) { $('aviso').hidden = true; tenta(async () => { S.equipe = await api('GET', 'equipe'); vai('equipe'); }, b); },
  convidar() { pergunta('O que essa pessoa vai fazer?', 'Quem cuida dos carros não vê a lista de acessos.', [['Cuidar dos carros e dos dados da loja', () => convida({ papel: 'equipe' }), 'ouro'], ['Também administrar os acessos', () => convida({ papel: 'admin' })], ['Cancelar', null, 'nu']]); },
  novasenha: b => convida({ usuario_id: b.dataset.id }),
  remover(b) { const u = S.equipe.find(x => x.id === b.dataset.id); pergunta(`Remover o acesso de ${u.nome}?`, 'A pessoa sai do painel na hora. Os carros que ela cadastrou continuam.', [['Remover acesso', () => tenta(async () => { await api('DELETE', 'equipe/' + u.id); S.equipe = await api('GET', 'equipe'); desenha(false); aviso('Acesso removido.'); })], ['Cancelar', null, 'nu']]); },
  copiar() { const t = $('convite-link').value; navigator.clipboard.writeText(t).then(() => aviso('Link copiado.'), () => { $('convite-link').select(); aviso('Toque e segure o link para copiar.'); }); },
  sair(b) { tenta(async () => { await api('POST', 'sair', {}); S.eu = null; S.r = null; guarda(); vai('entrar'); }, b); },
};
const convida = c => tenta(async () => {
  const { link } = await api('POST', 'equipe', c), txt = c.usuario_id ? 'Use este link para criar uma nova senha no painel da LN Motors: ' : 'Use este link para criar seu acesso ao painel da LN Motors: ';
  $('link').innerHTML = `<div class="nota"><label for="convite-link"><b>Link pronto.</b> Envie só para essa pessoa.</label><input id="convite-link" readonly value="${esc(link)}"><button class="b" data-a="copiar">Copiar link</button><a class="b" href="https://wa.me/?text=${encodeURIComponent(txt + link)}" target="_blank" rel="noopener">Enviar pelo WhatsApp</a></div>`;
  $('convite-link').scrollIntoView({ block: 'center' });
});
function situa(id, s) {
  const c = S.carros.find(x => x.id === id), antes = c.situacao;
  const muda = async para => { const n = await api('PATCH', 'carros/' + id, { situacao: para }); troca(n); if (S.r?.id === id) { S.r.v.situacao = para; S.r.v.versao = n.versao; guarda(); } if (naLista()) desenha(false); };
  return tenta(async () => {
    try { await muda(s); } catch (e) { if (naLista()) desenha(false); throw e; }
    aviso(nome(c) + ({ disponivel: ' está disponível no site.', reservado: ' aparece como reservado.', vendido: ' saiu do site.' })[s], () => muda(antes));
  });
}

document.addEventListener('click', e => {
  const b = e.target.closest('#app button'); if (!b) return;
  if (b.dataset.a) return A[b.dataset.a](b);
  if (b.dataset.f) { S.filtro = b.dataset.f; const x = b.parentNode.scrollLeft; desenha(false); const g = app.querySelector('.filtros'); g.scrollLeft = x; g.querySelector('[aria-pressed=true]').focus({ preventScroll: true }); return; }
  const v = S.r?.v, k = b.dataset.capa, t = b.dataset.tira; if (!v || k == null && t == null) return;
  if (k != null) v.fotos.unshift(...v.fotos.splice(k, 1));
  else { const f = v.fotos.splice(t, 1)[0]; aviso('Foto removida.', () => { v.fotos.splice(t, 0, f); if (S.r?.v === v) { mexe(); if ($('fotos')) $('fotos').innerHTML = fotos(v); } }); }
  mexe(); $('fotos').innerHTML = fotos(v);
});
const FORM = {
  'f-carro': () => A.previa(app.querySelector('[data-a=previa]')),
  'f-entrar': b => acesso(b, async () => { const usuario = $('usuario').value.trim(), senha = $('senha').value; if (!usuario || !senha) throw new Erro('Preencha o e-mail e a senha.'); const { sal } = await api('POST', 'entrar/sal', { usuario }); return api('POST', 'entrar', { usuario, chave: await chave(senha, sal) }); }),
  'f-convite': b => acesso(b, async () => { const senha = $('senha').value; if (senha.length < 10) throw new Erro('A senha precisa ter 10 letras ou números no mínimo.'); const sal = hex(crypto.getRandomValues(new Uint8Array(16))); return api('POST', 'convite/usar', { token: S.convite.token, nome: $('c-nome')?.value, usuario: $('usuario').value, sal, chave: await chave(senha, sal) }); }),
  'f-loja': b => tenta(async () => {
    const d = $('whatsapp').value.replace(/\D/g, ''), ok = d.length >= 10 && d.length <= 13; $('e-whatsapp').textContent = ok ? '' : 'Digite o número com DDD.'; $('whatsapp').setAttribute('aria-invalid', !ok); if (!ok) return $('whatsapp').focus();
    S.loja = await api('PUT', 'loja', Object.fromEntries(['whatsapp', 'telefone', 'endereco', 'horario', 'instagram', 'facebook'].map(k => [k, $(k).value]))); aviso('Dados da loja salvos. Já estão no site.');
  }, b),
};
async function acesso(b, f) {
  const t = b.textContent; $('e-entrar').textContent = ''; b.disabled = true; b.textContent = 'Entrando…';
  try { const eu = await f(); S.convite = null; S.eu = eu; history.replaceState(null, '', '#carros'); await recarrega(); desenha(); }
  catch (e) { if (!(e instanceof Erro)) console.error(e); if ($('e-entrar')) { $('e-entrar').textContent = e instanceof Erro ? e.message : 'Algo deu errado. Tente de novo.'; b.disabled = false; b.textContent = t; } }
}
document.addEventListener('submit', e => { e.preventDefault(); FORM[e.target.id]?.(e.target.querySelector('.ouro')); });
const numero = c => { const d = c.value.replace(/\D/g, '').slice(0, c.id === 'km' ? 7 : 8); c.value = d ? mil(d) : ''; return d ? Number(d) : null; };
document.addEventListener('input', e => {
  const c = e.target, id = c.id;
  if (id === 'busca') { S.busca = c.value; $('lista').innerHTML = lista(); return; }
  if (!c.closest('#f-carro') || c.type === 'file') return;
  const v = S.r.v;
  if (id === 'km' || id === 'preco') v[id] = numero(c);
  else if (id === 'ano') { const d = c.value.replace(/\D/g, '').slice(0, 8); c.value = v.ano = d.length > 4 ? d.slice(0, 4) + '/' + d.slice(4) : d; }
  else if (id === 'marca') { const o = c.value === '+'; S.r.outra = o; $('outra').hidden = !o; v.marca = o ? $('outra').value : c.value; if (o) $('outra').focus(); }
  else if (id === 'outra') v.marca = c.value;
  else if (id === 'destaque') v.destaque = c.checked;
  else if (c.name === 'sit') v.situacao = c.value;
  else if (c.dataset.c) v[c.dataset.c] = c.value;
  const k = id === 'outra' ? 'marca' : id; if (k && $('e-' + k)) { $('e-' + k).textContent = ''; $(k).removeAttribute('aria-invalid'); }
  mexe();
});
document.addEventListener('change', e => {
  const c = e.target; if (c.id === 'galeria' || c.id === 'tirar') return chegou(c);
  const s = c.closest('[data-sit]'); if (s) situa(s.dataset.sit, c.value).then(() => document.querySelector(`input[name="${CSS.escape(c.name)}"]:checked`)?.focus({ preventScroll: true }));
});
document.addEventListener('toggle', e => { if (e.target.id === 'detalhes' && S.r) { S.r.aberto = e.target.open; guarda(); } }, true);
async function convite() {
  const token = /^#convite-([0-9a-f]{64})$/.exec(location.hash)?.[1]; if (!token) return false;
  try { S.convite = { token, ...await api('POST', 'convite/ver', { token }) }; } catch (e) { S.convite = { erro: e.message }; }
  return true;
}
addEventListener('hashchange', async () => {
  if (dlg.open) dlg.close(); await convite();
  if (location.hash === '#equipe' && S.eu?.papel === 'admin' && !S.equipe.length) await tenta(async () => { S.equipe = await api('GET', 'equipe'); });
  desenha();
});
/* Ao voltar para o painel, mostra o que outra pessoa mudou */
document.addEventListener('visibilitychange', () => { if (!document.hidden && naLista() && !dlg.open) recarrega().then(() => { if (naLista() && !dlg.open) desenha(false); }).catch(() => {}); });

async function comeca() {
  if (await convite()) return desenha();
  try { S.eu = await api('GET', 'eu'); await recarrega(); if (location.hash === '#equipe' && S.eu.papel === 'admin') S.equipe = await api('GET', 'equipe'); desenha(); }
  catch (e) { if (e.status === 401) { S.eu = null; return desenha(); } app.innerHTML = `<div class="espera"><div class="vazio" style="justify-items:center"><p>${esc(e.message)}</p><button class="b" id="denovo">Tentar de novo</button></div></div>`; $('denovo').onclick = comeca; }
}
comeca();
