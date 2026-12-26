# Site da LN Motors

Landing page com estoque editável. O dono da loja muda carros, fotos e contatos em um painel, sem mexer no código. Cada alteração salva vira um commit, e o GitHub Actions publica o site de novo.

| Pasta | O que tem |
| --- | --- |
| `conteudo/carros/` | Um arquivo por carro |
| `conteudo/loja.json` | WhatsApp, endereço, horário, redes e marcas |
| `fotos/` | Fotos originais enviadas pelo painel |
| `site/` | HTML, CSS e JavaScript da página |
| `scripts/montar.py` | Trata as fotos e monta `_site/` |
| `.pages.yml` | Campos do painel |

## Colocar no ar

1. No GitHub, abra **Settings > Pages** e, em **Source**, escolha **GitHub Actions**. No plano gratuito, o GitHub Pages exige repositório público.
2. Em **Actions > Publicar site**, clique em **Run workflow**. O endereço aparece no fim da execução.
3. Para usar um domínio próprio, preencha **Custom domain** em **Settings > Pages**.

## Ligar o painel

1. Entre em [app.pagescms.org](https://app.pagescms.org) com a conta do GitHub e instale o aplicativo neste repositório.
2. Abra o projeto. O painel já aparece com **Carros**, **Dados da loja** e **Fotos**.
3. Em **Collaborators**, convide o dono da loja por e-mail. Ele não precisa de conta no GitHub.

Entregue a ele o [guia do dono](GUIA-DO-DONO.md).

## O que acontece com as fotos

A primeira foto de cada carro é recortada automaticamente e colocada no showroom do topo. O carro precisa aparecer inteiro. Se não aparecer, ele fica só na vitrine. As versões publicadas são leves e não levam a localização gravada pelo celular. Os originais ficam em `fotos/`, e em um repositório público qualquer pessoa pode vê-los.

## Rodar no computador

```sh
pip install -r scripts/requirements.txt
python scripts/montar.py        # use --sem-recorte para ir mais rápido
python -m http.server -d _site
```

## Painel próprio na Cloudflare

Substitui o Pages CMS. O site e o painel (`/painel/`) rodam no mesmo Worker, com os carros em um banco D1 e as fotos no KV. Enquanto a troca não acontece, a versão do GitHub Pages continua igual. As duas não compartilham os dados: o que muda no painel novo não aparece na versão do GitHub Pages.

| Pasta | O que tem |
| --- | --- |
| `worker/` | Servidor: dados do site, login e cadastro |
| `painel/` | Telas do painel |
| `fotos-iniciais/` | Fotos dos 4 primeiros carros, já tratadas |
| `testes/` | Testes do servidor (`npm test`) |

- **Publicar:** `npx wrangler deploy`. Na primeira vez, o wrangler cria o banco e o KV.
- **Rodar no computador:** `npm install` e `npm run dev`.
- **Acesso:** cada pessoa entra por um convite de uso único e cria a própria senha. Quem administra gera os convites em **Dados da loja > Quem pode entrar no painel**. O primeiro convite é gravado direto na tabela `convites`, com o SHA-256 do código.
- **Foto de capa:** o Cloudflare Images tira o fundo (`segment`) e o próprio navegador monta o carro no showroom. Se o recorte falhar, o carro é publicado só na lista.
- **Carro excluído:** fica 7 dias no banco antes de ser apagado de vez.
