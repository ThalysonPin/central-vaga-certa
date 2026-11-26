# Central Vaga Certa

Painel administrativo para montar uma **biblioteca de vagas** e publicá-las (na hora ou agendadas) em grupos de WhatsApp usando a sua **Evolution API**.

## O que o sistema faz

- **Biblioteca de vagas:** cadastre vagas com imagem e/ou texto, busque, edite, arquive e veja quantas vezes cada uma foi publicada.
- **IA para completar o que falta:**
  - Só tem a **imagem** da vaga? A IA (Claude) lê a imagem e escreve o texto já formatado para o WhatsApp (*negrito*, emojis, seções).
  - Só tem o **texto**? A IA gera uma **arte** da vaga: um card com a sua marca (padrão) ou, se preferir, uma ilustração pela OpenAI (opcional).
  - Também dá para melhorar um texto colado e passar instruções ("tom mais formal", "destacar vaga PCD"…).
- **Publicar ou agendar:** escolha a vaga, edite o texto daquele envio, escolha os grupos e publique na hora ou agende data e hora. Dá para editar, adiantar ou cancelar agendamentos.
- **Histórico:** resultado por grupo, mensagem de erro quando falha, botão para reenviar só as falhas.
- **Grupos:** sincroniza os grupos da instância e você ativa os que podem receber publicações (com botão de mensagem de teste).
- **Administradores:** só administradores têm acesso. O primeiro acesso cria a conta principal.
- **Rodapé automático:** texto padrão adicionado ao fim de toda publicação (configurável).
- **Importação do Instagram (feed):** cadastre os @ de páginas de vagas (contas Comerciais/Criador). A cada 15 min (configurável) as publicações novas entram na biblioteca em **Para revisar**, com a imagem e a legenda originais. O mesmo post nunca entra duas vezes, legendas idênticas são ignoradas e artes muito parecidas entram com aviso de possível duplicata.
- **Revisão antes de publicar:** vagas importadas só podem ser publicadas depois de aprovadas (Aprovar, Aprovar e publicar ou Descartar).
- **Melhorar qualidade da imagem:** nitidez e ampliação local (rápido, não altera o conteúdo) ou restauração com IA (OpenAI, opcional). Sempre com "Desfazer". Imagens pequenas do Instagram podem ser melhoradas automaticamente na importação.

## Requisitos

- Node.js 20 ou superior (ou Docker)
- Uma instância da Evolution API (v2 recomendada; v1 também é aceita) conectada ao número que está nos grupos
- Chave da API da Anthropic (Claude) para as funções de IA — crie em <https://console.anthropic.com>
- Opcional: chave da OpenAI para o gerador de ilustrações

## Como rodar

### Com Docker (recomendado no servidor)

```bash
cp .env.example .env
```

```bash
docker compose up -d --build
```

O painel fica em `http://SEU_SERVIDOR:3000`. Os dados (banco SQLite e imagens) ficam na pasta `./data` — inclua essa pasta no seu backup.

### Sem Docker

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm start
```

## Primeiro acesso

1. Abra o painel e crie o administrador principal.
2. Em **Configurações**, preencha a URL da Evolution API, a API Key e o nome da instância, e a chave da Anthropic. Clique em **Testar conexão**.
3. Em **Grupos do WhatsApp**, clique em **Sincronizar grupos** e ative os grupos onde as vagas serão publicadas.
4. Clique em **Nova vaga**, envie a imagem ou cole o texto, use a IA para completar e salve.
5. Na biblioteca, clique em **Publicar** para enviar na hora ou agendar.

As chaves também podem ser definidas no `.env` (veja `.env.example`). Quando definidas lá, elas têm prioridade e ficam bloqueadas na tela de Configurações.

## Instagram

A leitura usa a API oficial da Meta (Business Discovery), através da **sua** conta comercial do Instagram:

1. Sua conta do Instagram precisa ser Comercial/Criador e estar ligada a uma Página do Facebook.
2. Crie um app em developers.facebook.com e gere um token com `instagram_basic`, `instagram_manage_insights`, `pages_show_list`, `pages_read_engagement` e `business_management` (mais `ads_read` se a Página estiver num portfólio empresarial). De preferência use um Usuário do sistema, cujo token não expira.
3. Na tela **Instagram** do painel, cole o token, clique em **Detectar** e salve.
4. Adicione os @ dos perfis. Eles precisam ser contas Comerciais ou de Criador.

## Em produção

- Coloque o painel atrás de HTTPS (Nginx, Caddy, Traefik…) e defina `COOKIE_SECURE=true` no `.env`.
- O fuso horário dos agendamentos segue o navegador de quem agenda; o servidor guarda tudo em UTC.
- Entre um grupo e outro há uma pausa (`SEND_DELAY_MS`, padrão 3 s) para reduzir o risco de bloqueio do número.
- Se o servidor reiniciar no meio de um envio, ele continua apenas para os grupos que ainda não receberam.
- Legendas com mais de 1000 caracteres são enviadas como imagem seguida de mensagem de texto, porque o WhatsApp corta legendas longas.

## Estrutura

```
src/
  server.js            servidor Express e rotas
  db.js                banco SQLite (better-sqlite3)
  scheduler.js         agendador de publicações
  settings.js          configurações (painel + variáveis de ambiente)
  services/
    evolution.js       integração com a Evolution API
    ai.js              Claude (texto e conteúdo da arte) e OpenAI (ilustração, opcional)
    card.js            gera a arte da vaga (SVG → PNG)
    images.js          tratamento e armazenamento de imagens
  routes/              API (auth, vagas, publicações, sistema)
public/                painel (HTML, CSS e JS, sem etapa de build)
```

## Modelo de IA

Por padrão usa o `claude-opus-5-5` com esforço baixo (rápido e econômico para essa tarefa) e o fallback automático do servidor ativado: se o modelo recusar algum conteúdo por engano, a requisição é refeita em outro modelo. Para trocar o modelo, defina `CLAUDE_MODEL` no `.env`.
