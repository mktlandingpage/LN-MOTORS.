// Estrutura do banco e dados com que o site começa. Só entra em banco vazio.
export const TABELAS = [
  'CREATE TABLE IF NOT EXISTS carros (id TEXT PRIMARY KEY, dados TEXT NOT NULL, ordem REAL NOT NULL, versao INTEGER NOT NULL DEFAULT 1, excluido INTEGER)',
  'CREATE TABLE IF NOT EXISTS fotos (id TEXT PRIMARY KEY, tipos TEXT NOT NULL, criada INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS loja (id INTEGER PRIMARY KEY CHECK (id = 1), dados TEXT NOT NULL)',
  "CREATE TABLE IF NOT EXISTS usuarios (id TEXT PRIMARY KEY, nome TEXT NOT NULL, usuario TEXT NOT NULL UNIQUE, papel TEXT NOT NULL CHECK (papel IN ('admin', 'equipe')), sal TEXT NOT NULL, chave TEXT NOT NULL)",
  'CREATE TABLE IF NOT EXISTS sessoes (hash TEXT PRIMARY KEY, usuario_id TEXT NOT NULL, expira INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS convites (hash TEXT PRIMARY KEY, papel TEXT NOT NULL, usuario_id TEXT, expira INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS tentativas (chave TEXT NOT NULL, quando INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL)',
  "INSERT OR IGNORE INTO ajustes VALUES ('sal', lower(hex(randomblob(16))))",
  'CREATE INDEX IF NOT EXISTS i_tentativas ON tentativas (chave, quando)',
];
const LOJA = {
  whatsapp: '(37) 99987-1358', telefone: '(37) 99987-1358',
  endereco: 'Rua Noé de Anunciação Prado, 132, Itaúna, MG, 35681-296',
  horario: '', instagram: 'ln_motors_itauna', facebook: '',
  aviso: 'Imagens ilustrativas. Peça fotos do carro pelo WhatsApp.',
  marcas: ['Volkswagen', 'Toyota', 'Jeep', 'Fiat', 'BMW', 'Audi', 'Porsche', 'Volvo'],
};
const CARROS = [
  ['nivus', 'ad9c38db0184385d', { marca: 'Volkswagen', modelo: 'Nivus', ano: '2022', cor: 'Branco', tipo: 'SUV cupê' }],
  ['compass', '1b778d7334003ab5', { marca: 'Jeep', modelo: 'Compass', cor: 'Cinza', tipo: 'SUV' }],
  ['corolla', 'cfc8f87b0a3a8abd', { marca: 'Toyota', modelo: 'Corolla', cor: 'Cinza', tipo: 'Sedã' }],
  ['fastback', 'e9a4b58f7aeb5dd0', { marca: 'Fiat', modelo: 'Fastback', cor: 'Preto', tipo: 'SUV cupê' }],
];

let pronto;
export const prepara = db => pronto ??= (async () => {
  await db.batch(TABELAS.map(t => db.prepare(t)));
  if (await db.prepare('SELECT 1 FROM loja').first()) return;
  // Em lote é tudo ou nada: se dois acessos chegarem juntos, o segundo falha inteiro e não repete carros.
  await db.batch([
    db.prepare('INSERT INTO loja VALUES (1, ?)').bind(JSON.stringify(LOJA)),
    ...CARROS.flatMap(([id, foto, dados], i) => [
      db.prepare('INSERT INTO fotos VALUES (?, ?, 0)').bind('inicial-' + foto, 'galeria,vitrine,hero,hero-m'),
      db.prepare('INSERT INTO carros (id, dados, ordem) VALUES (?, ?, ?)').bind(id, JSON.stringify({ ...dados, situacao: 'disponivel', destaque: true, fotos: ['inicial-' + foto] }), i + 1),
    ]),
  ]).catch(async e => { if (!await db.prepare('SELECT 1 FROM loja').first()) throw e; });
})().catch(e => { pronto = null; throw e; });
