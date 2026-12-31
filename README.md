<div align="center">

# ✅ Central TEDSP

**Biblioteca de vagas com IA, achadinhos de afiliados e publicação automática no WhatsApp e no Instagram**

Cadastre ou importe vagas do Instagram, complete texto e arte com IA, revise e publique (na hora, agendado ou no automático) em grupos de WhatsApp pela Evolution API e no feed, nos stories e nos reels do Instagram. Também divulga produtos como afiliado da Shopee, com link rastreado por grupo.

![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?logo=sqlite&logoColor=white)
![OpenRouter](https://img.shields.io/badge/IA-OpenRouter-EA580C)
![Docker](https://img.shields.io/badge/Docker-multi--stage-2496ED?logo=docker&logoColor=white)
![WhatsApp](https://img.shields.io/badge/WhatsApp-Evolution%20API-25D366?logo=whatsapp&logoColor=white)
![Instagram](https://img.shields.io/badge/Instagram-Graph%20API-E4405F?logo=instagram&logoColor=white)
![Shopee](https://img.shields.io/badge/Shopee-Affiliate%20API-EE4D2D?logo=shopee&logoColor=white)

<img src="docs/screenshots/painel.jpg" alt="Painel da Central TEDSP" width="900">

</div>

> **English summary.** Central TEDSP is an admin panel for a job-posting WhatsApp community. Admins keep a library of job openings, import new posts from Instagram business profiles (Meta Graph API), let an AI model (through OpenRouter) write the WhatsApp-formatted text from an image or render a branded poster from the text, review everything, and publish immediately or on a schedule to many WhatsApp groups through the Evolution API and to the feed, stories and reels of connected Instagram accounts (Content Publishing API, with reels rendered from the poster by ffmpeg). Approved jobs can be queued to Instagram automatically, non-job posts (tips, announcements) have their own library, affiliate deals from the Shopee Affiliate Open API (search, price and commission data, one tracked short link per group) can be posted to deal groups, and every AI call is metered with tokens and estimated cost. Built with Node.js, Express, SQLite and a no-build vanilla JS front end, deployed with Docker on Coolify behind a Traefik (Swarm) gateway.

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

A **Central TEDSP** centraliza esse trabalho num painel: as vagas chegam (cadastradas ou importadas), a IA completa o que falta, um administrador revisa e o sistema publica em todos os grupos, na hora certa.

## O que o sistema faz

| Área | Funcionalidades |
|---|---|
| **Biblioteca de vagas** | Cadastro com imagem e/ou texto, busca, status (*Para revisar*, *Aprovada*, *Arquivada*), ordenação por última atualização, próximo agendamento ou último envio, contador de publicações por vaga. |
| **IA** | Pela OpenRouter, com uma chave só e o modelo que você escolher em Configurações (ou, se preferir, com chaves separadas da Anthropic e da OpenAI). Lê a **imagem** da vaga e escreve a publicação já formatada para o WhatsApp (*negrito*, emojis, seções), sem inventar dados. A partir do **texto**, extrai o conteúdo e gera uma **arte** com a identidade visual da marca. Aceita instruções ("tom formal", "destacar PCD"). |
| **Importação do Instagram** | Acompanha perfis comerciais de páginas de vagas (Business Discovery da Graph API). Posts novos do feed entram em *Para revisar* com imagem e legenda originais, a cada N minutos. |
| **Sem duplicatas** | O mesmo post nunca entra duas vezes. Legendas idênticas são ignoradas, e artes muito parecidas entram com aviso de *possível duplicata*. |
| **Revisão** | Só vagas aprovadas podem ser publicadas. A revisão permite aprovar, editar, restaurar a legenda original ou descartar. |
| **Imagem** | Melhoria de qualidade local (ampliação + nitidez, sem alterar o conteúdo) ou restauração com IA (opcional), sempre com *desfazer*. |
| **Publicação** | Envio imediato ou agendado para grupos de WhatsApp e contas do Instagram no mesmo envio, com o texto editável, prévia fiel de cada canal e rodapé automático nas vagas (outros posts vão sem rodapé). |
| **Instagram: feed, stories e reels** | Publica nas contas profissionais conectadas. A arte é adaptada a cada formato (4:5 no feed, 9:16 com fundo desfocado no story) e o Reels é um vídeo vertical gerado da própria arte. A legenda sai sem a formatação do WhatsApp e ganha um rodapé de hashtags. |
| **Automação do Instagram** | Por conta: cada vaga aprovada entra sozinha na fila, nos formatos escolhidos, respeitando um intervalo mínimo e uma janela de horário. A conta pode receber todas as vagas ou só as que têm certas tags (ex.: a cidade da página). Os envios automáticos aparecem em *Agendamentos*, onde dá para mudar a data ou cancelar. |
| **Evolução no Instagram** | O *Painel* mostra seguidores, alcance, visualizações e interações de cada conta conectada, por dia, em 7, 30 ou 90 dias, com a variação em relação ao período anterior. Os números vêm da Meta e ficam guardados no sistema, então o histórico continua além dos 90 dias que ela mantém. |
| **Outros posts** | Biblioteca separada para avisos, dicas e divulgações que não são vagas, com texto e arte por IA (rótulos como *DICA* ou *AVISO*) e o mesmo fluxo de publicação. |
| **Achadinhos (afiliados)** | Ofertas da Shopee pelo link do produto ou pela busca da API de afiliados (preço, desconto, comissão e vendas), com texto montado por um modelo editável ou pela IA e imagem com a foto do produto ou uma arte com preço. Cada grupo recebe um link com sub IDs próprios, para o relatório da Shopee mostrar qual grupo vendeu. Também aceita cadastro manual, sem a API. |
| **Posts prontos (Lomadee)** | O painel busca produtos por tema na API de afiliados da Lomadee e deixa posts prontos para os grupos, com foto, descrição curta, preço, desconto e link de afiliado. Há filtros de loja, desconto e preço, e a fila é reposta toda manhã sem repetir produtos. Ao publicar, cada grupo recebe um link com identificador próprio. |
| **Modelos de IA** | Prompts salvos para gerar as artes no seu padrão visual, com o gerador escolhido por modelo: desenho em SVG (a IA de texto desenha a arte em vetor, com os textos sempre corretos) ou gerador de imagem (Gemini, Seedream, FLUX, GPT Image…), com campos como `{titulo}` e `{destaques}` preenchidos a partir do texto e arte de referência opcional, e modelos de descrição com estrutura e tom fixos para o texto gerado pela IA. Cada tipo pode ter um modelo padrão para vagas e outro para posts. |
| **Vagas do Mascote** | Um workflow do n8n entrega vagas captadas em outras fontes (Facebook, sites…) por `POST /api/inbound/mascote`, com token. Elas entram para revisão com fonte, origem, data da publicação, link e o payload completo, e ganham a tag da cidade. A imagem é baixada do link recebido ou do post original, quando está aberta ao público (posts de grupos fechados entram sem imagem). Cada vaga já chega com o texto escrito pela IA no modelo padrão (o original fica guardado e pode ser restaurado). |
| **Match** | Revisão das Vagas do Mascote em cartões, feita para o celular: arraste para a esquerda para arquivar ou para a direita para aprovar e publicar. Ao aprovar, editar texto e dados é opcional; quando e onde publicar são obrigatórios, com os destinos que combinam com as tags da vaga já marcados. Dá para pular, desfazer e filtrar por tag, com o dedo, o mouse ou o teclado. É a página inicial de quem tem acesso a ele, com meta diária, sequência de dias, níveis, confete e sons (com botão de silenciar). Publicar e arquivar contam igual, para o jogo não empurrar ninguém a aprovar vaga ruim. |
| **Notificações** | Avisos no iPhone, no Android e no computador, mesmo com o painel fechado: vagas novas no Match (agrupadas quando chegam juntas, com o total no ícone) e, toda segunda às 8h de MS, o ganho de seguidores da semana por conta. Cada pessoa ativa em cada aparelho e escolhe quais receber. |
| **Tags por perfil** | Perfis do Instagram acompanhados recebem tags (ex.: cidade), uma a uma ou em lote, e a biblioteca de vagas filtra pela tag do perfil de origem. |
| **Grupos por finalidade** | Cada grupo do WhatsApp recebe vagas e posts, achadinhos ou os dois. Com tags (ex.: cidade), o grupo só vem marcado nas vagas que têm uma delas; sem tags, vem sempre desmarcado. Grupos novos do número entram na lista sozinhos. |
| **Agendamentos** | Alterar a data, editar, enviar agora ou cancelar, a partir da biblioteca, do editor da vaga ou da agenda. |
| **Histórico** | Resultado por destino (grupo ou conta e formato do Instagram, com link do post), erros detalhados e reenvio apenas das falhas. |
| **Custos de IA** | Tokens e custo de cada chamada à IA (na OpenRouter, o valor que ela informa; nas chamadas diretas, estimado), por dia, tipo de uso, modelo e usuário, com projeção para 30 dias e conversão para reais. |
| **Usuários e cargos** | Cada cargo define o acesso a cada seção (sem acesso, ver ou editar) e a três recursos: aprovar e publicar, usar a IA e excluir. Um usuário pode ter um acesso próprio, diferente do cargo. Só o Administrador gerencia acessos. |
| **Administração** | Sessões seguras, configurações pelo painel ou por variáveis de ambiente. |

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
    <td><img src="docs/screenshots/publicar-instagram.jpg" alt="Publicar no WhatsApp e no Instagram"><br><sub><b>WhatsApp + Instagram</b>: grupos e contas no mesmo envio, com feed, story ou reels por conta e prévia do Instagram.</sub></td>
    <td><img src="docs/screenshots/instagram-publicar.jpg" alt="Contas do Instagram para publicar"><br><sub><b>Contas do Instagram</b>: contas conectadas, automação por conta, rodapé das legendas e duração do Reels.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/agendamentos.jpg" alt="Agendamentos"><br><sub><b>Agendamentos</b>: envios manuais e automáticos, com enviar agora, alterar a data, editar ou cancelar.</sub></td>
    <td><img src="docs/screenshots/historico.jpg" alt="Histórico de envios"><br><sub><b>Histórico</b>: resultado por destino, link do post no Instagram e reenvio só das falhas.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/achadinhos.jpg" alt="Achadinhos"><br><sub><b>Achadinhos</b>: ofertas da Shopee com preço, desconto, comissão e a arte com preço gerada pelo servidor.</sub></td>
    <td><img src="docs/screenshots/achadinhos-config.jpg" alt="Configuração dos achadinhos"><br><sub><b>Configuração dos achadinhos</b>: API de afiliados, rastreio por grupo e modelo do texto com prévia.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/outros-posts.jpg" alt="Outros posts"><br><sub><b>Outros posts</b>: avisos e dicas que não são vagas, com arte e texto por IA.</sub></td>
    <td><img src="docs/screenshots/custos.jpg" alt="Custos de IA"><br><sub><b>Custos de IA</b>: gasto por dia, por tipo de uso e por modelo, com projeção e cotação do dólar.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/instagram.jpg" alt="Importação do Instagram"><br><sub><b>Importação</b>: perfis acompanhados e conexão com a Meta Graph API.</sub></td>
    <td align="center"><img src="docs/screenshots/arte-gerada.png" alt="Arte gerada" width="300"><br><sub><b>Arte gerada</b>: a IA extrai o conteúdo e o servidor desenha o card com layout adaptativo (SVG → PNG).</sub></td>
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
    subgraph app["Central TEDSP · Node.js + Express"]
      api["API REST + painel SPA"]
      sched[["Agendador<br/>de publicações"]]
      imp[["Importador<br/>do Instagram"]]
      img["Mídia: sharp + ffmpeg<br/>arte · formatos · Reels · hash"]
    end
    db[("SQLite + uploads<br/>volume persistente")]
  end

  openrouter["OpenRouter<br/>textos, visão e imagens"]
  direct["Anthropic e OpenAI<br/>(alternativa)"]
  meta["Meta Graph API<br/>Business Discovery<br/>Content Publishing"]
  evo["Evolution API"]
  wpp(["📱 Grupos de WhatsApp"])
  igp(["📸 Feed, Stories e Reels"])

  admin --> traefik --> gw --> api
  api --- db
  sched --- db
  imp --- db
  api --> openrouter
  api -.-> direct
  api --> img
  imp --> meta
  imp --> img
  sched --> evo --> wpp
  sched --> img
  sched --> meta --> igp
  meta -.->|baixa a mídia| traefik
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

1. O administrador agenda um envio para grupos de WhatsApp e/ou contas do Instagram; cada grupo, e cada par conta + formato (feed, story, reels), vira um **alvo** com status próprio.
2. O agendador **reserva** a publicação com um `UPDATE ... WHERE status IN (...)` atômico, para que nunca seja enviada duas vezes.
3. WhatsApp: cada alvo é enviado pela Evolution API (`sendMedia` com legenda ou `sendText`), com pausa entre grupos para reduzir o risco de bloqueio.
4. Instagram: o servidor prepara a mídia do formato, cria o *container* na Graph API, acompanha o processamento (`status_code`) e chama `media_publish`. O ID do container fica salvo: se o vídeo ainda estiver processando, o alvo continua pendente e o próximo ciclo retoma o mesmo container, sem gerar outro vídeo.
5. O status final é consolidado (*enviada*, *parcial* ou *falhou*). Falhas podem ser reenviadas só para os destinos que falharam.

**Automação.** Quando uma vaga com imagem passa a *Aprovada*, ela entra na fila de cada conta com a automação ligada, no próximo horário livre: depois do último envio automático da conta mais o intervalo mínimo, ajustado para dentro da janela do dia. Contas limitadas por tag só recebem vagas com pelo menos uma das tags escolhidas, da própria vaga ou herdada do perfil de origem. A comparação ignora acentos, maiúsculas e a sigla do estado: "Ponta Porã" e "Ponta Porã/MS" são a mesma cidade, mas "Bonito/MS" e "Bonito/PE" não. As tags são avaliadas no momento da aprovação. O conteúdo é lido da vaga na hora do envio, então edições feitas depois do agendamento valem.

## Decisões técnicas e desafios

**IA com saída estruturada e sem "alucinação" de dados.** Os prompts proíbem inventar salário, contato ou requisitos, e as respostas usam `output_config.format` com JSON Schema. O resultado preenche título, empresa, local e texto sem *parsing* frágil. Esforço baixo e *fallback* do lado do servidor deixam cada chamada rápida e barata (centavos por vaga).

**Arte da vaga sem modelo de geração de imagem.** Em vez de pedir uma imagem a um modelo, que costuma errar o texto, a IA extrai só o conteúdo (cargo, destaques, chamada) e o servidor renderiza um template SVG com quebra de linha e layout adaptativo (reduz fonte e espaçamento e corta destaques até caber), convertido em PNG pelo `sharp`. O texto sai sempre legível e com a identidade visual da marca. A ilustração por IA continua disponível como opção.

**Duplicatas: medir antes de automatizar.** O primeiro desenho descartava automaticamente artes parecidas usando *perceptual hash*. Os testes mostraram que duas vagas **diferentes** feitas no mesmo template visual ficam tão próximas quanto um repost recomprimido, porque só o texto muda. A regra final:
- ID do post do Instagram → nunca importa duas vezes.
- Legenda normalizada (SHA-1) idêntica → descarte automático, com alta confiança.
- dHash 256 bits + diferença média de pixels → apenas **aviso** na revisão, para não perder vagas legítimas.

**Agendador resiliente.** Cada grupo de destino tem status próprio. Se o servidor reiniciar no meio de um envio, a publicação continua só para os grupos pendentes. Legendas maiores que o limite do WhatsApp são enviadas como imagem seguida de texto.

**Instagram sem armazenamento externo.** A API de publicação da Meta não recebe upload: ela baixa a mídia de uma URL pública. O servidor gera o arquivo no formato certo (JPEG entre 4:5 e 1.91:1 no feed, 1080×1920 com fundo desfocado no story e um MP4 H.264 com zoom suave, gerado pelo ffmpeg a partir da arte, no Reels) e o serve numa rota pública com nome aleatório de 128 bits, apagado depois de 3 dias. O endereço público é detectado no primeiro acesso autenticado pelo domínio, e o painel tem um botão para testar se ele está acessível.

**Custo de IA medido em cada chamada.** Toda resposta das APIs traz o uso de tokens; o sistema grava operação, modelo, tokens e custo pela tabela de preços. Com o *fallback* do lado do servidor, uma chamada pode ter duas tentativas cobradas (`usage.iterations`), e cada uma é registrada com o modelo que realmente respondeu. A tela de custos mostra o gasto por dia, tipo de uso, modelo e usuário.

**Achadinhos com link rastreado por grupo.** A API de afiliados da Shopee é GraphQL com assinatura SHA-256 (App ID + timestamp + corpo + senha). O texto da biblioteca guarda um link de afiliado padrão; na hora do envio, o agendador troca esse link por um gerado com sub IDs do destino (sub ID do painel, canal, nome do grupo e número da oferta) e guarda o resultado, então reenvios usam o mesmo link. Se a Shopee falhar nesse momento, a mensagem sai com o link padrão: o rastreio nunca impede o envio. A IA pode reescrever a divulgação, mas o servidor confere se o link de afiliado continua intacto e o recoloca se ele sumir.

**Posts prontos da Lomadee.** A API REST usa a chave `x-api-key` com os escopos `products:read`, `brands:read`, `channels:read` e `shortener:write`. O servidor alterna entre os temas, usa a variação disponível mais barata, confere preço e estoque na página da loja (o preço da API costuma estar desatualizado; produtos fora do ar ou esgotados são descartados), extrai as primeiras frases úteis da descrição da loja (sem preços, frete ou links, que mudam) e cria o link curto pelo encurtador, no canal escolhido. Lojas que ainda não aprovaram o canal são puladas. Os posts ficam como ofertas em espera e viram ofertas ativas ao publicar; os que ninguém editou saem da fila em 3 dias, porque o preço envelhece.

**Regras de negócio no servidor.** Só vagas *Aprovadas* podem ser publicadas. Tirar uma vaga de *Aprovada* exige cancelar os agendamentos dela: a API devolve `409` com `needs_confirm` e o painel pede confirmação antes de repetir a ação.

**Acesso negado por padrão.** Cada rota da API tem uma regra em `src/access.js`; uma rota sem regra só responde ao Administrador, então esquecer uma regra nunca libera acesso a mais. A tela esconde o que a pessoa não pode usar, mas quem barra é o servidor. Aprovar uma vaga exige a permissão de publicar, porque a aprovação pode colocá-la na fila automática do Instagram. Se duas pessoas abrem a mesma vaga no Match, só a primeira decisão vale.

**Notificações sem intermediário.** O envio usa o padrão Web Push com o `crypto` do Node: conteúdo criptografado para o aparelho (RFC 8291) e assinatura VAPID, com chaves geradas no primeiro uso e guardadas no banco. O servidor só envia para os serviços de push conhecidos (Apple, Google, Mozilla e Microsoft) e apaga as inscrições que eles informam como encerradas.

**Segurança.** Senhas com bcrypt, sessão em cookie `httpOnly` com expiração, limite de tentativas de login, segredos mascarados na interface (e bloqueados quando vêm de variáveis de ambiente), uploads validados e normalizados para JPEG com nome aleatório, e imagens servidas apenas para usuários autenticados.

**Deploy num proxy fora do padrão.** No servidor de produção o HTTPS é feito por um Traefik em **Docker Swarm**, que só enxerga serviços Swarm, e não pelo proxy do Coolify. A solução foi publicar o app numa rede *overlay* compartilhada e criar um pequeno gateway nginx como serviço Swarm com os labels do Traefik. Detalhes em [DEPLOYMENT.md](DEPLOYMENT.md).

**Front-end sem etapa de build.** O painel é uma SPA em JavaScript puro (módulos ES, roteamento por hash), responsiva e com tema próprio, o que simplifica o deploy (um único container) e a manutenção.

## Stack

| Camada | Tecnologias |
|---|---|
| Back-end | Node.js 22, Express 5, better-sqlite3 (WAL), multer, bcryptjs |
| Imagens e vídeo | sharp (SVG → PNG, Lanczos, normalização, nitidez, dHash) · ffmpeg (`ffmpeg-static`, Reels a partir da arte) |
| IA | OpenRouter (visão + saída estruturada + imagens) · alternativa: Claude API (`@anthropic-ai/sdk`) e OpenAI Images |
| Integrações | Evolution API v1/v2 (WhatsApp) · Meta Graph API v27 (Business Discovery e Content Publishing) · Shopee Affiliate Open API (GraphQL) · Lomadee Affiliate API (REST) |
| Front-end | HTML, CSS e JavaScript puro (sem framework e sem build) |
| Infra | Docker multi-stage com healthcheck · Coolify · Traefik (Swarm) · nginx · Let's Encrypt |

## Como rodar

**Requisitos:** Node.js 20+ (ou Docker), uma instância da [Evolution API](https://doc.evolution-api.com/) e uma chave da [OpenRouter](https://openrouter.ai/settings/keys) com créditos. O token da Meta é opcional.

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm start
```

Abra `http://localhost:3000`, crie o primeiro administrador e configure a Evolution API e a chave da OpenRouter em **Configurações**. As chaves também podem vir do `.env`; quando definidas lá, têm prioridade e ficam bloqueadas no painel.

### Demonstração com dados fictícios

```bash
npm run demo
```

```bash
DATA_DIR=./demo-data npm start
```

Login da demo: `demo@centraltedsp.local` / `demo12345`. Com a mesma senha, `conteudo@centraltedsp.local` entra como Editor e `match@centraltedsp.local` como Revisor do Match.

### Com Docker

```bash
docker compose up -d --build
```

Os dados (banco SQLite e imagens) ficam no volume `./data`.

### Notificações no iPhone

Precisa do iOS 16.4 ou mais novo e do sistema em um endereço com HTTPS.

1. No Safari, abra o endereço do sistema e toque em **Compartilhar → Adicionar à Tela de Início**. Se o ícone já existia antes deste recurso, apague e adicione de novo.
2. Abra pelo ícone, entre e vá em **Notificações e conta → Ativar notificações**.
3. Use **Enviar teste** para conferir.

### Instagram (opcional)

A leitura usa a API oficial da Meta (Business Discovery) através de uma conta comercial do Instagram ligada a uma Página do Facebook. O token precisa das permissões `instagram_basic`, `instagram_manage_insights`, `pages_show_list`, `pages_read_engagement` e `business_management`. O passo a passo está na própria tela **Instagram** do painel.

A mesma permissão `instagram_manage_insights` alimenta a **Evolução no Instagram** do Painel. A primeira busca traz até 88 dias, aos poucos (até 30 consultas a cada meia hora, somando as contas), para não gastar o limite de chamadas da Meta. Os números de um dia podem mudar por até 48 horas, e a Meta só informa o histórico de seguidores a partir de 07/07/2026 e para contas com 100 seguidores ou mais.

Para **publicar** no Instagram, o mesmo token precisa também de `instagram_content_publish`, e as contas precisam ser Comerciais ou de Criador, ligadas a uma Página. Como a Meta baixa as imagens e vídeos do próprio sistema, ele precisa estar num endereço público com HTTPS (detectado automaticamente ou definido em `PUBLIC_URL`). A Meta limita cada conta a 100 publicações a cada 24 horas.

### Achadinhos da Shopee (opcional)

Peça acesso à **Open API** no portal de afiliados da Shopee (affiliate.shopee.com.br). Depois de aprovado, cole o App ID e a Senha em **Achadinhos → Configuração**. Sem a API, as ofertas podem ser cadastradas manualmente com o link gerado no portal. Em **Grupos do WhatsApp**, marque quais grupos recebem achadinhos.

### Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `PORT`, `DATA_DIR`, `COOKIE_SECURE` | Porta, pasta de dados e cookie seguro (HTTPS) |
| `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_INSTANCE`, `EVOLUTION_API_VERSION` | Conexão com o WhatsApp |
| `ALERT_WHATSAPP` | Número que recebe o aviso quando o WhatsApp é pareado de novo (opcional: também pode ser definido no painel) |
| `OPENROUTER_API_KEY`, `OPENROUTER_TEXT_MODEL` | IA de textos e imagens (os outros modelos são escolhidos em Configurações) |
| `AI_PROVIDER` | `openrouter` (padrão) ou `direct` (chaves separadas da Anthropic e da OpenAI) |
| `ANTHROPIC_API_KEY`, `CLAUDE_MODEL`, `OPENAI_API_KEY` | Usadas só com `AI_PROVIDER=direct` |
| `IMAGE_PROVIDER` | Arte padrão: `card` (marca) ou `openai` (ilustração com IA) |
| `MASCOTE_TOKEN` | Token que o n8n envia ao entregar as Vagas do Mascote (opcional: também pode ser gerado no painel) |
| `META_ACCESS_TOKEN`, `IG_BUSINESS_ID`, `GRAPH_API_VERSION` | Importação e publicação no Instagram (opcional) |
| `SHOPEE_APP_ID`, `SHOPEE_SECRET` | API de afiliados da Shopee (opcional; também podem ser definidos no painel) |
| `PUBLIC_URL` | Endereço público com HTTPS de onde a Meta baixa as mídias (opcional: é detectado no primeiro acesso) |
| `FFMPEG_PATH` | Caminho de outro ffmpeg, se não quiser usar o que vem com o `ffmpeg-static` |
| `SCHEDULER_INTERVAL_SECONDS`, `SEND_DELAY_MS` | Frequência do agendador e pausa entre grupos |

## Estrutura do projeto

```
src/
  server.js              Express, rotas, arquivos estáticos e limpeza periódica
  db.js                  esquema SQLite e migrações de colunas
  settings.js            configurações (painel + variáveis de ambiente)
  auth.js                sessões, senhas e proteção das rotas
  permissions.js         catálogo de permissões e cargos iniciais
  access.js              regra de acesso de cada rota (sem regra = só Administrador)
  notifications.js       avisos de vagas novas e resumo semanal de seguidores
  match.js               progresso no Match: meta, sequência e níveis
  scheduler.js           agendador de publicações (alvos por destino, retomada)
  automation.js          fila automática do Instagram (tags, intervalo e janela por conta)
  metrics.js             evolução das contas do Instagram: coleta diária e resumo do Painel
  watchdog.js            vigia do WhatsApp: avisa quando o número é pareado de novo
  offers.js              achadinhos: modelo de texto, imagem, links rastreados por grupo
  importer.js            importação do Instagram e detecção de duplicatas
  routes/                auth · vagas, posts e IA · publicações · Instagram · achadinhos · custos · usuários e cargos · notificações · sistema
  services/
    ai.js                Textos, artes e imagens com IA, no provedor escolhido
    openrouter.js        Cliente da OpenRouter (modelos, textos em JSON e imagens)
    card.js              arte da vaga, do post ou da oferta: template SVG adaptativo → PNG
    shopee.js            cliente da API de afiliados da Shopee (GraphQL assinado)
    evolution.js         cliente da Evolution API (v1 e v2)
    instagram.js         cliente da Graph API (Business Discovery e erros)
    igpublish.js         publicação no Instagram: formatos, Reels com ffmpeg, containers
    webpush.js           envio de notificações (Web Push: criptografia e VAPID)
    usage.js             tokens e custo estimado de cada chamada de IA
    images.js            normalização, melhoria, hash perceptual
public/                  painel SPA (HTML, CSS e JS sem build), manifesto e service worker das notificações
scripts/demo-seed.js     dados fictícios para demonstração
deploy/nginx.conf        gateway para o Traefik em Swarm
docs/screenshots/        imagens deste README
```

## Deploy

Em produção, a aplicação roda no **Coolify** a partir deste repositório (Docker Compose, arquivo `docker-compose.coolify.yml`), com o banco e as imagens num volume persistente. O HTTPS é feito pelo Traefik do servidor através do gateway nginx descrito em [DEPLOYMENT.md](DEPLOYMENT.md). Atualizar é enviar para a `main` e clicar em **Redeploy**.

## Próximos passos

- Confirmação de duplicatas com IA, comparando as duas vagas antes de exibir o aviso.
- Relatório de vendas e comissões por grupo dentro do painel (relatório de conversões da Shopee) e outras lojas de afiliados.
- Métricas de engajamento por grupo e por horário de envio, e alcance dos posts do Instagram (Insights).
- Testes automatizados de integração (Evolution e Graph API com servidores simulados).

---

<div align="center">

Desenvolvido por **Thalyson Emanuel** · [tedsptech.com](https://tedsptech.com) · [GitHub](https://github.com/ThalysonPin)

</div>
