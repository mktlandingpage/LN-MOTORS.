/* Os dados vêm de conteudo/, juntados em data/site.json por scripts/montar.py */
(async () => {
const $ = id => document.getElementById(id);
let dados;
try { dados = window.DADOS || await (await fetch('data/site.json', { cache: 'no-cache' })).json(); }
catch { $('trilho').innerHTML = '<p class="vazio">Não foi possível carregar o estoque. Consulte pelo WhatsApp.</p>'; document.querySelector('.seletor').hidden = true; return; }
const LOJA = dados.loja, CARROS = dados.carros, MARCAS = LOJA.marcas || [];
/* No topo, só carros recortados. Sem nenhum recorte, usa as fotos inteiras. */
const topo = CARROS.filter(v => v.destaque && v.capa), VEICULOS = (topo.some(v => v.hero) ? topo.filter(v => v.hero) : topo).slice(0, 8), N = VEICULOS.length;
const calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const nome = v => `${v.marca || ''} ${v.modelo || ''}`.trim();
const alt = v => esc(`${nome(v)} ${(v.cor || '').toLowerCase()}`.trim());
LOJA.instagram = (LOJA.instagram || '').replace(/^@|^https?:.*instagram\.com\/|[/?].*$/g, '');
const insta = LOJA.instagram && `https://www.instagram.com/${LOJA.instagram}`;
const icone = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;

/* Canais: usa os dados oficiais quando existirem */
const so = t => String(t || '').replace(/\D/g, ''), com55 = t => { const d = so(t); return d.length <= 11 ? '55' + d : d; };
const fmt = t => com55(t).replace(/^55(\d\d)(\d+)(\d{4})$/, '($1) $2-$3');
const FONE = LOJA.telefone || LOJA.whatsapp, numero = fmt(LOJA.whatsapp);
const wa = msg => `https://wa.me/${com55(LOJA.whatsapp)}?text=${encodeURIComponent(msg)}`;
const interesse = v => { const falta = [!v.ano && 'ano', !v.km && v.km !== 0 && 'quilometragem', !v.preco && 'valor'].filter(Boolean); return wa(`Olá, LN Motors! Tenho interesse no ${nome(v)}${v.ano ? ' ' + v.ano : ''}. ${falta.length ? `Pode me passar ${falta.join(', ').replace(/, ([^,]*)$/, ' e $1')}?` : 'Ainda está disponível?'}`); };
const textos = { 'telefone-num': fmt(FONE), 'whatsapp-num': numero, endereco: LOJA.endereco, horario: LOJA.horario, aviso: LOJA.aviso };
document.querySelectorAll('[data-texto]').forEach(e => { const t = textos[e.dataset.texto]; if (t) e.textContent = t; });
document.querySelectorAll('[data-tel]').forEach(a => { a.href = 'tel:+' + com55(FONE); });
document.querySelectorAll('[data-mapa]').forEach(a => { a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(LOJA.endereco || 'LN Motors Itaúna'); });
document.querySelectorAll('[data-wa]').forEach(a => { a.href = wa(a.dataset.wa); });
const redes = [['instagram', 'Instagram', insta, LOJA.instagram && '@' + LOJA.instagram], ['facebook', 'Facebook', /^https?:/.test(LOJA.facebook || '') && LOJA.facebook, ''], ['whatsapp', 'WhatsApp', wa('Olá, LN Motors! Vim pelo site.'), numero]];
$('redes').innerHTML = redes.map(([i, n, u, d]) => `<li>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">` : '<span>'}${icone(i)}<b>${n}</b><small>${esc(d || (u ? 'Abrir' : 'A confirmar')).replace(/_/g, '_<wbr>')}</small>${u ? '</a>' : '</span>'}</li>`).join('');
$('mini').innerHTML = redes.filter(r => r[2]).map(([i, n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener" aria-label="${n}">${icone(i)}</a>`).join('');
$('ano').textContent = new Date().getFullYear();

/* Velocímetro do hero */
if (N) {
const CX = 100, CY = 98, R = 82, PASSO = 150 / N, ANG = VEICULOS.map((_, i) => -75 + PASSO * (i + .5));
const pt = (r, g) => { const a = g * Math.PI / 180; return [CX + r * Math.sin(a), CY - r * Math.cos(a)].map(n => n.toFixed(1)); };
$('arcos').innerHTML = ANG.map(g => `<path d="M${pt(R, g - PASSO / 2 + 2)}A${R} ${R} 0 0 1 ${pt(R, g + PASSO / 2 - 2)}"/>`).join('');
$('escalas').innerHTML = VEICULOS.map((v, i) => { const [x, y] = pt(R - 4, ANG[i]); return `<button data-i="${i}" style="left:${x / 2}%;top:${y / 1.04}%" aria-label="${esc(nome(v))}" title="${esc(v.modelo)}"></button>`; }).join('');
$('carros').innerHTML = VEICULOS.map(v => `<div class="carro${v.hero ? '' : ' inteira'}" aria-hidden="true"><img data-src="${esc(innerWidth < 768 && v.heroM || v.hero || v.capa)}" alt="${alt(v)}" width="1500" height="980"></div>`).join('');
const carros = [...$('carros').children], escalas = [...$('escalas').children], marcas = [...$('arcos').children];
let atual = -1;
const carrega = i => { const im = carros[i].querySelector('img'); if (im.dataset.src) { im.src = im.dataset.src; delete im.dataset.src; } };
const aponta = g => { $('ponteiro').style.transform = `rotate(${g}deg)`; marcas.forEach((m, i) => m.classList.toggle('on', ANG[i] <= g + 1)); };
function escolhe(i) {
  i = (i + N) % N; if (i === atual) return;
  carrega(i);
  carros.forEach((c, j) => { c.classList.toggle('saiu', j === atual); c.classList.toggle('on', j === i); c.setAttribute('aria-hidden', j !== i); });
  escalas.forEach((b, j) => b.setAttribute('aria-pressed', j === i));
  atual = i; aponta(ANG[i]); $('atual').textContent = nome(VEICULOS[i]); $('ver-atual').href = interesse(VEICULOS[i]);
}
escolhe(0);
/* Partida: o ponteiro varre a escala uma vez, como um painel ao ligar */
if (!calmo) { aponta(-75); setTimeout(() => aponta(75), 150); setTimeout(() => aponta(ANG[atual]), 950); }
setTimeout(() => VEICULOS.forEach((_, i) => carrega(i)), 1200);
$('ant').hidden = $('prox').hidden = N < 2;
$('escalas').onclick = e => { const b = e.target.closest('button'); if (b) escolhe(+b.dataset.i); };
$('ant').onclick = () => escolhe(atual - 1);
$('prox').onclick = () => escolhe(atual + 1);
$('escalas').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); escolhe(atual + d); escalas[atual].focus(); } };
let x0 = null;
$('palco').addEventListener('pointerdown', e => { x0 = e.clientX; });
addEventListener('pointerup', e => { if (x0 !== null && Math.abs(e.clientX - x0) > 45) escolhe(atual + (e.clientX < x0 ? 1 : -1)); x0 = null; });
addEventListener('pointercancel', () => { x0 = null; });
$('palco').addEventListener('dragstart', e => e.preventDefault());
} else document.querySelector('.seletor').hidden = true;

/* Vitrine */
const km = v => typeof v.km === 'number' ? v.km.toLocaleString('pt-BR') + ' km' : v.km;
const resumo = v => [v.ano, km(v), v.motor, v.cambio].filter(Boolean).join(' | ') || 'Ano, km e motor sob consulta';
const preco = v => typeof v.preco === 'number' && v.preco > 0 ? v.preco.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }) : 'Consulte o valor';
$('trilho').innerHTML = CARROS.map((v, i) => `<article class="card"><div class="foto">${v.capa ? `<img src="${esc(v.capa)}" alt="${alt(v)}" loading="lazy" width="1080" height="720">` : '<img class="sem" src="img/logo.png" alt="Foto em breve" loading="lazy">'}${v.situacao === 'reservado' ? '<span class="selo">Reservado</span>' : ''}${v.fotos.length > 1 ? `<button class="mais" data-g="${i}" aria-label="Ver ${v.fotos.length} fotos do ${esc(nome(v))}">Ver ${v.fotos.length} fotos</button>` : ''}</div><div class="card-info"><h3>${esc(nome(v))}</h3><p>${esc(resumo(v))}</p><p class="preco">${esc(preco(v))}</p><a href="${esc(interesse(v))}" target="_blank" rel="noopener" aria-label="Consultar o ${esc(nome(v))} no WhatsApp">Consultar no WhatsApp${icone('seta')}</a></div></article>`).join('') || '<p class="vazio">Novos carros chegando. Consulte pelo WhatsApp.</p>';

/* Galeria */
const gal = $('galeria');
$('trilho').addEventListener('click', e => {
  const b = e.target.closest('[data-g]'); if (!b) return;
  const v = CARROS[+b.dataset.g];
  $('g-nome').textContent = nome(v); $('g-texto').textContent = v.observacoes || ''; $('g-wa').href = interesse(v);
  $('g-fotos').innerHTML = v.fotos.map((f, i) => `<img src="${esc(f)}" alt="Foto ${i + 1} do ${esc(nome(v))}" ${i ? 'loading="lazy"' : ''}>`).join('');
  gal.showModal(); $('g-fotos').scrollLeft = 0;
});
$('g-fecha').onclick = () => gal.close();
gal.onclick = e => { if (e.target === gal) gal.close(); };
const tr = $('trilho'), passo = d => tr.scrollBy({ left: d * tr.firstElementChild.offsetWidth, behavior: calmo ? 'auto' : 'smooth' });
const limites = () => { $('v-ant').disabled = tr.scrollLeft < 4; $('v-prox').disabled = tr.scrollLeft + tr.clientWidth > tr.scrollWidth - 4; };
tr.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); passo(d); } };
$('v-ant').onclick = () => passo(-1); $('v-prox').onclick = () => passo(1);
tr.addEventListener('scroll', limites, { passive: true }); addEventListener('resize', limites); limites();

$('ver-todos').onclick = () => { const s = tr.classList.toggle('todos'); $('ver-todos').setAttribute('aria-expanded', s); $('ver-todos').firstElementChild.textContent = s ? 'Ver em carrossel' : 'Ver todo o estoque'; $('estoque').classList.toggle('aberta', s); limites(); };

/* Marcas */
$('montadoras').innerHTML = MARCAS.filter(m => document.getElementById('i-' + m.toLowerCase())).map(m => `<li><svg role="img" aria-label="${esc(m)}"><use href="#i-${esc(m.toLowerCase())}"/></svg></li>`).join('');

/* Contato */
$('veiculo').insertAdjacentHTML('beforeend', CARROS.map(v => `<option>${esc(nome(v))}</option>`).join(''));
const regras = {
  nome: v => v.trim().length > 1 ? '' : 'Escreva seu nome.',
  celular: v => /^\d{10,11}$/.test(v.replace(/\D/g, '')) ? '' : 'Digite o celular com DDD, com 10 ou 11 números.'
};
const valida = id => { const e = $(id), m = regras[id](e.value); $('e-' + id).textContent = m; e.setAttribute('aria-invalid', !!m); e.classList.toggle('ok', !m); return !m; };
Object.keys(regras).forEach(id => { $(id).addEventListener('blur', () => { if ($(id).value) valida(id); }); $(id).addEventListener('input', () => { if ($(id).getAttribute('aria-invalid') === 'true') valida(id); }); });
/* Abre a conversa e deixa o link na tela, caso o navegador bloqueie a nova aba */
function abreWa(msg, saida) {
  const a = document.createElement('a');
  a.href = wa(msg); a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Abrir a conversa no WhatsApp';
  saida.replaceChildren('Mensagem pronta. ', a); a.click();
}
$('form').addEventListener('input', () => { $('estado').textContent = ''; });
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const ruins = Object.keys(regras).filter(id => !valida(id));
  if (ruins.length) { $(ruins[0]).focus(); return; }
  const v = $('veiculo').value, r = $('recado').value.trim();
  const msg = `Olá, LN Motors! Meu nome é ${$('nome').value.trim()}.\n${v ? `Veículo: ${v}\n` : ''}Assunto: ${$('assunto').value}\nCelular: ${$('celular').value.trim()}${r ? `\n${r}` : ''}`;
  abreWa(msg, $('estado'));
});

/* Novidades: o pedido segue pelo WhatsApp da loja */
$('form-novas').addEventListener('submit', e => {
  e.preventDefault();
  const c = $('email'), ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.value.trim()), out = $('e-email');
  c.setAttribute('aria-invalid', !ok); c.classList.toggle('ok', ok);
  if (!ok) { out.textContent = 'Digite um e-mail válido, como nome@exemplo.com.'; c.focus(); return; }
  abreWa(`Olá, LN Motors! Quero receber as novidades do estoque no e-mail ${c.value.trim()}.`, out);
});
$('email').addEventListener('input', () => { $('e-email').textContent = ''; $('email').removeAttribute('aria-invalid'); $('email').classList.remove('ok'); });

/* Menu no celular */
const mb = $('abre-menu'), menu = $('menu'), abreMenu = s => { menu.classList.toggle('aberto', s); mb.setAttribute('aria-expanded', s); mb.setAttribute('aria-label', s ? 'Fechar menu' : 'Abrir menu'); };
mb.onclick = () => abreMenu(!menu.classList.contains('aberto'));
menu.onclick = e => { if (e.target.closest('a')) abreMenu(false); };
addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('aberto')) { abreMenu(false); mb.focus(); } });
})();
