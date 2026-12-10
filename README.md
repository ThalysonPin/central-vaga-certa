<div align="center">

# ✅ Central Vaga Certa

**Biblioteca de vagas com IA e publicação automática em grupos de WhatsApp**

Cadastre ou importe vagas do Instagram, complete texto e arte com IA, revise e publique (na hora ou agendado) em vários grupos de WhatsApp pela Evolution API.

![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?logo=sqlite&logoColor=white)
![Claude](https://img.shields.io/badge/IA-Claude%20API-D97757)
![Docker](https://img.shields.io/badge/Docker-multi--stage-2496ED?logo=docker&logoColor=white)
![WhatsApp](https://img.shields.io/badge/WhatsApp-Evolution%20API-25D366?logo=whatsapp&logoColor=white)

<img src="docs/screenshots/painel.jpg" alt="Painel da Central Vaga Certa" width="900">

</div>

> **English summary.** Central Vaga Certa is an admin panel for a job-posting WhatsApp community. Admins keep a library of job openings, import new posts from Instagram business profiles (Meta Graph API), let Claude write the WhatsApp-formatted text from an image or render a branded poster from the text, review everything, and publish immediately or on a schedule to many WhatsApp groups through the Evolution API. Built with Node.js, Express, SQLite and a no-build vanilla JS front end, deployed with Docker on Coolify behind a Traefik (Swarm) gateway.

---

## Sumário

- [O problema](#o-problema)
- [O que o sistema faz](#o-que-o-sistema-faz)
- [Telas](#telas)
- [Arquitetura](#arquitetura)
- [Decisões técnicas e desafios](#decisões-técnicas-e-desafios)
- [Stack](#stack)
- [Como rodar](#como-rodar)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Deploy](#deploy)
- [Próximos passos](#próximos-passos)

## O problema

Grupos de WhatsApp de vagas de emprego são mantidos por poucas pessoas, que passam o dia copiando divulgações de outras páginas, reescrevendo texto, ajustando imagem e colando a mesma mensagem em vários grupos, um por um. Isso gera vagas repetidas, textos mal formatados, imagens borradas e horário de envio irregular.

A **Central Vaga Certa** centraliza esse trabalho num painel: as vagas chegam (cadastradas ou importadas), a IA completa o que falta, um administrador revisa e o sistema publica em todos os grupos, na hora certa.

## O que o sistema faz

| Área | Funcionalidades |
|---|---|
| **Biblioteca de vagas** | Cadastro com imagem e/ou texto, busca, status (*Para revisar*, *Aprovada*, *Arquivada*), ordenação por última atualização, próximo agendamento ou último envio, contador de publicações por vaga. |
| **IA (Claude)** | Lê a **imagem** da vaga e escreve a publicação já formatada para o WhatsApp (*negrito*, emojis, seções), sem inventar dados. A partir do **texto**, extrai o conteúdo e gera uma **arte** com a identidade visual da marca. Aceita instruções ("tom formal", "destacar PCD"). |
| **Importação do Instagram** | Acompanha perfis comerciais de páginas de vagas (Business Discovery da Graph API). Posts novos do feed entram em *Para revisar* com imagem e legenda originais, a cada N minutos. |
| **Sem duplicatas** | O mesmo post nunca entra duas vezes. Legendas idênticas são ignoradas, e artes muito parecidas entram com aviso de *possível duplicata*. |
| **Revisão** | Só vagas aprovadas podem ser publicadas. A revisão permite aprovar, editar, restaurar a legenda original ou descartar. |
| **Imagem** | Melhoria de qualidade local (ampliação + nitidez, sem alterar o conteúdo) ou restauração com IA (OpenAI, opcional), sempre com *desfazer*. |
| **Publicação** | Envio imediato ou agendado para vários grupos, com o texto editável por envio, prévia fiel ao WhatsApp e rodapé automático. |
| **Agendamentos** | Alterar a data, editar, enviar agora ou cancelar, a partir da biblioteca, do editor da vaga ou da agenda. |
| **Histórico** | Resultado por grupo, erros detalhados e reenvio apenas das falhas. |
| **Administração** | Vários administradores, sessões seguras, configurações pelo painel ou por variáveis de ambiente. |

## Telas

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/biblioteca.jpg" alt="Biblioteca de vagas"><br><sub><b>Biblioteca</b>: vagas aprovadas ordenadas pelo próximo agendamento, com status e ações rápidas.</sub></td>
    <td width="50%"><img src="docs/screenshots/revisao.jpg" alt="Vagas para revisar"><br><sub><b>Para revisar</b>: vagas importadas do Instagram, com origem, data do post e aviso de possível duplicata.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/editor-revisao.jpg" alt="Editor de revisão"><br><sub><b>Revisão</b>: link para o post original, alerta de duplicata, texto com IA e melhoria de imagem.</sub></td>
    <td><img src="docs/screenshots/publicar.jpg" alt="Publicar vaga"><br><sub><b>Publicar</b>: texto editável por envio, agendamento, escolha de grupos e prévia como no WhatsApp.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/agendamentos.jpg" alt="Agendamentos"><br><sub><b>Agendamentos</b>: enviar agora, alterar a data, editar ou cancelar.</sub></td>
    <td><img src="docs/screenshots/historico.jpg" alt="Histórico de envios"><br><sub><b>Histórico</b>: resultado por grupo, erro da API e reenvio só das falhas.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/instagram.jpg" alt="Importação do Instagram"><br><sub><b>Instagram</b>: perfis acompanhados e conexão com a Meta Graph API.</sub></td>
    <td align="center"><img src="docs/screenshots/arte-gerada.png" alt="Arte gerada" width="300"><br><sub><b>Arte gerada</b>: o Claude extrai o conteúdo e o servidor desenha o card com layout adaptativo (SVG → PNG).</sub></td>
  </tr>
</table>

> As telas usam dados fictícios gerados por `scripts/demo-seed.js`.

## Arquitetura

```mermaid
flowchart LR
  admin(["👤 Administrador<br/>(navegador)"])

  subgraph host["Servidor (Docker / Coolify)"]
    traefik["Traefik<br/>HTTPS + Let's Encrypt"]
    gw["Gateway nginx"]
    subgraph app["Central Vaga Certa · Node.js + Express"]
      api["API REST + painel SPA"]
      sched[["Agendador<br/>de publicações"]]
      imp[["Importador<br/>do Instagram"]]
      img["Imagens (sharp)<br/>arte · melhoria · hash"]
    end
    db[("SQLite + uploads<br/>volume persistente")]
  end

  claude["Claude API<br/>visão + JSON estruturado"]
  openai["OpenAI Images<br/>(opcional)"]
  meta["Meta Graph API<br/>Business Discovery"]
  evo["Evolution API"]
  wpp(["📱 Grupos de WhatsApp"])

  admin --> traefik --> gw --> api
  api --- db
  sched --- db
  imp --- db
  api --> claude
  api --> openai
  api --> img
  imp --> meta
  imp --> img
  sched --> evo --> wpp
  api --> evo
```

### Fluxo de importação do Instagram

```mermaid
flowchart TD
  A[Agendador do importador<br/>a cada N minutos] --> B[Business Discovery:<br/>últimos posts do perfil]
  B --> C{Post já visto?<br/>ID registrado}
  C -- sim --> X[Ignora]
  C -- não --> D{Mais antigo que o período<br/>da primeira importação?}
  D -- sim --> X2[Registra como visto e ignora]
  D -- não --> E[Baixa a imagem<br/>foto · capa do vídeo · 1ª do carrossel]
  E --> F{Legenda idêntica a<br/>uma vaga recente?}
  F -- sim --> X3[Registra como duplicata e ignora]
  F -- não --> G{Imagem muito parecida?<br/>dHash + diferença de pixels}
  G -- sim --> H[Marca como possível duplicata]
  G -- não --> I
  H --> I[Melhora a imagem se for pequena]
  I --> J[Vaga em 'Para revisar']
```

### Fluxo de publicação

1. O administrador agenda um envio para N grupos; cada grupo vira um **alvo** com status próprio.
2. O agendador **reserva** a publicação com um `UPDATE ... WHERE status IN (...)` atômico, para que nunca seja enviada duas vezes.
3. Cada alvo é enviado pela Evolution API (`sendMedia` com legenda ou `sendText`), com pausa entre grupos para reduzir o risco de bloqueio.
4. O status final é consolidado (*enviada*, *parcial* ou *falhou*). Falhas podem ser reenviadas só para os grupos que falharam.

## Decisões técnicas e desafios

**IA com saída estruturada e sem "alucinação" de dados.** Os prompts proíbem inventar salário, contato ou requisitos, e as respostas usam `output_config.format` com JSON Schema. O resultado preenche título, empresa, local e texto sem *parsing* frágil. Esforço baixo e *fallback* do lado do servidor deixam cada chamada rápida e barata (centavos por vaga).

**Arte da vaga sem modelo de geração de imagem.** Em vez de pedir uma imagem a um modelo, que costuma errar o texto, o Claude extrai só o conteúdo (cargo, destaques, chamada) e o servidor renderiza um template SVG com quebra de linha e layout adaptativo (reduz fonte e espaçamento e corta destaques até caber), convertido em PNG pelo `sharp`. O texto sai sempre legível e com a identidade visual da marca. A geração por IA (OpenAI) continua disponível como opção.

**Duplicatas: medir antes de automatizar.** O primeiro desenho descartava automaticamente artes parecidas usando *perceptual hash*. Os testes mostraram que duas vagas **diferentes** feitas no mesmo template visual ficam tão próximas quanto um repost recomprimido, porque só o texto muda. A regra final:
- ID do post do Instagram → nunca importa duas vezes.
- Legenda normalizada (SHA-1) idêntica → descarte automático, com alta confiança.
- dHash 256 bits + diferença média de pixels → apenas **aviso** na revisão, para não perder vagas legítimas.

**Agendador resiliente.** Cada grupo de destino tem status próprio. Se o servidor reiniciar no meio de um envio, a publicação continua só para os grupos pendentes. Legendas maiores que o limite do WhatsApp são enviadas como imagem seguida de texto.

**Regras de negócio no servidor.** Só vagas *Aprovadas* podem ser publicadas. Tirar uma vaga de *Aprovada* exige cancelar os agendamentos dela: a API devolve `409` com `needs_confirm` e o painel pede confirmação antes de repetir a ação.

**Segurança.** Senhas com bcrypt, sessão em cookie `httpOnly` com expiração, limite de tentativas de login, segredos mascarados na interface (e bloqueados quando vêm de variáveis de ambiente), uploads validados e normalizados para JPEG com nome aleatório, e imagens servidas apenas para usuários autenticados.

**Deploy num proxy fora do padrão.** No servidor de produção o HTTPS é feito por um Traefik em **Docker Swarm**, que só enxerga serviços Swarm, e não pelo proxy do Coolify. A solução foi publicar o app numa rede *overlay* compartilhada e criar um pequeno gateway nginx como serviço Swarm com os labels do Traefik. Detalhes em [DEPLOYMENT.md](DEPLOYMENT.md).

**Front-end sem etapa de build.** O painel é uma SPA em JavaScript puro (módulos ES, roteamento por hash), responsiva e com tema próprio, o que simplifica o deploy (um único container) e a manutenção.

## Stack

| Camada | Tecnologias |
|---|---|
| Back-end | Node.js 22, Express 5, better-sqlite3 (WAL), multer, bcryptjs |
| Imagens | sharp (SVG → PNG, Lanczos, normalização, nitidez, dHash) |
| IA | Claude API (`@anthropic-ai/sdk`, visão + saída estruturada) · OpenAI Images (opcional) |
| Integrações | Evolution API v1/v2 (WhatsApp) · Meta Graph API v27 (Business Discovery) |
| Front-end | HTML, CSS e JavaScript puro (sem framework e sem build) |
| Infra | Docker multi-stage com healthcheck · Coolify · Traefik (Swarm) · nginx · Let's Encrypt |

## Como rodar

**Requisitos:** Node.js 20+ (ou Docker), uma instância da [Evolution API](https://doc.evolution-api.com/) e uma chave da [API da Anthropic](https://console.anthropic.com). Chave da OpenAI e token da Meta são opcionais.

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm start
```

Abra `http://localhost:3000`, crie o primeiro administrador e configure a Evolution API e a chave da Anthropic em **Configurações**. As chaves também podem vir do `.env`; quando definidas lá, têm prioridade e ficam bloqueadas no painel.

### Demonstração com dados fictícios

```bash
npm run demo
```

```bash
DATA_DIR=./demo-data npm start
```

Login da demo: `demo@centralvagacerta.local` / `demo12345`.

### Com Docker

```bash
docker compose up -d --build
```

Os dados (banco SQLite e imagens) ficam no volume `./data`.

### Instagram (opcional)

A leitura usa a API oficial da Meta (Business Discovery) através de uma conta comercial do Instagram ligada a uma Página do Facebook. O token precisa das permissões `instagram_basic`, `instagram_manage_insights`, `pages_show_list`, `pages_read_engagement` e `business_management`. O passo a passo está na própria tela **Instagram** do painel.

### Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `PORT`, `DATA_DIR`, `COOKIE_SECURE` | Porta, pasta de dados e cookie seguro (HTTPS) |
| `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_INSTANCE`, `EVOLUTION_API_VERSION` | Conexão com o WhatsApp |
| `ANTHROPIC_API_KEY`, `CLAUDE_MODEL` | IA de texto e de conteúdo das artes |
| `OPENAI_API_KEY`, `IMAGE_PROVIDER` | Ilustração e restauração de imagem com IA (opcional) |
| `META_ACCESS_TOKEN`, `IG_BUSINESS_ID`, `GRAPH_API_VERSION` | Importação do Instagram (opcional) |
| `SCHEDULER_INTERVAL_SECONDS`, `SEND_DELAY_MS` | Frequência do agendador e pausa entre grupos |

## Estrutura do projeto

```
src/
  server.js              Express, rotas, arquivos estáticos e limpeza periódica
  db.js                  esquema SQLite e migrações de colunas
  settings.js            configurações (painel + variáveis de ambiente)
  auth.js                sessões, senhas e proteção das rotas
  scheduler.js           agendador de publicações (alvos por grupo, retomada)
  importer.js            importação do Instagram e detecção de duplicatas
  routes/                auth · vagas e IA · publicações · Instagram · sistema
  services/
    ai.js                Claude (texto e conteúdo da arte) e OpenAI (opcional)
    card.js              arte da vaga: template SVG adaptativo → PNG
    evolution.js         cliente da Evolution API (v1 e v2)
    instagram.js         cliente da Graph API (Business Discovery)
    images.js            normalização, melhoria, hash perceptual
public/                  painel SPA (HTML, CSS e JS sem build)
scripts/demo-seed.js     dados fictícios para demonstração
deploy/nginx.conf        gateway para o Traefik em Swarm
docs/screenshots/        imagens deste README
```

## Deploy

Em produção, a aplicação roda no **Coolify** a partir deste repositório (Docker Compose, arquivo `docker-compose.coolify.yml`), com o banco e as imagens num volume persistente. O HTTPS é feito pelo Traefik do servidor através do gateway nginx descrito em [DEPLOYMENT.md](DEPLOYMENT.md). Atualizar é enviar para a `main` e clicar em **Redeploy**.

## Próximos passos

- Confirmação de duplicatas com IA, comparando as duas vagas antes de exibir o aviso.
- Métricas de engajamento por grupo e por horário de envio.
- Testes automatizados de integração (Evolution e Graph API com servidores simulados).

---

<div align="center">

Desenvolvido por **Thalyson Emanuel** · [tedsptech.com](https://tedsptech.com) · [GitHub](https://github.com/ThalysonPin)

</div>
