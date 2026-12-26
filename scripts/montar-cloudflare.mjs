// Junta em dist/ o site, o painel e as fotos dos carros iniciais.
import { cpSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..'), dist = join(raiz, 'dist');
rmSync(dist, { recursive: true, force: true });
cpSync(join(raiz, 'site'), dist, { recursive: true });
cpSync(join(raiz, 'painel'), join(dist, 'painel'), { recursive: true });
cpSync(join(raiz, 'fotos-iniciais'), join(dist, 'img/carros'), { recursive: true });
writeFileSync(join(dist, '_headers'), `/painel/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
  X-Robots-Tag: noindex
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
/img/carros/*
  Cache-Control: public, max-age=31536000, immutable
`);
