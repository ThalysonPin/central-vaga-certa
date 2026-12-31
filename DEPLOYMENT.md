# Publicação da Central TEDSP

Exemplo de produção: https://central.tedsptech.com

> O sistema já se chamou *Central Vaga Certa*. O repositório, o serviço, o volume `central-vaga-certa-data` e o arquivo
> `central-vaga-certa.db` mantêm o nome antigo de propósito: renomear o volume ou o arquivo faria o sistema abrir com um banco vazio.

## Build no Coolify

- Crie um recurso a partir do repositório (GitHub App ou deploy key somente leitura), branch `main`.
- Build pack: **Docker Compose**, arquivo `/docker-compose.coolify.yml`.
- Serviço: `central-vaga-certa`, porta interna `3000`, alias `central-vaga-certa` na rede externa `coolify-edge`.
- Dados (banco SQLite e imagens): volume `central-vaga-certa-data` em `/app/data`. Inclua no backup.
- Variáveis mínimas: `COOKIE_SECURE=true`. As chaves de API podem ser configuradas pelo painel.
- O `npm ci` do build baixa o binário do ffmpeg (pacote `ffmpeg-static`, usado para gerar os Reels) do GitHub,
  e o Dockerfile confere se ele roda. O servidor de build precisa de acesso à internet.

## Instagram (publicação)

- A Meta baixa as imagens e vídeos de `https://seu-dominio/ig-media/<nome-aleatório>`, rota pública sem login.
  Ela precisa estar acessível pela internet com HTTPS válido.
- O endereço público é gravado no primeiro acesso ao painel pelo domínio. Para fixar, defina `PUBLIC_URL`.
  O botão **Testar** em *Instagram → Publicar no Instagram* confere se o endereço responde.
- O token da Meta precisa da permissão `instagram_content_publish`, além das usadas na importação.

## Achadinhos (Shopee e Lomadee)

- O servidor precisa de saída para `open-api.affiliate.shopee.com.br` (API de afiliados) e para o CDN de imagens da Shopee.
- App ID e Senha podem ficar no painel (*Achadinhos → Configuração*) ou em `SHOPEE_APP_ID` e `SHOPEE_SECRET`.
- Lomadee: saída para `api.lomadee.com.br` e para os sites das lojas (fotos, preço e estoque dos produtos). A chave fica no mesmo lugar, ou em `LOMADEE_API_KEY`.

## Proxy / HTTPS

Se o Coolify usa o próprio proxy, basta definir o domínio no recurso.

No servidor de produção, o proxy (Traefik v3 em Docker Swarm) é gerenciado fora do Coolify e só
enxerga serviços Swarm. A rota é feita por um gateway nginx:

- Serviço Swarm `nginx:stable-alpine` conectado à rede do Traefik e à rede `coolify-edge`,
  com a config de `deploy/nginx.conf` montada em `/etc/nginx/nginx.conf`.
- Labels Traefik: ``Host(`seu-dominio`)``, entrypoint HTTPS, certresolver Let's Encrypt, porta 80.
- O nginx encaminha para `http://central-vaga-certa:3000`, com `client_max_body_size 16m` (imagens) e
  `proxy_read_timeout 180s` (IA).

Para mudar o nginx: crie uma config Swarm nova (configs são imutáveis) e troque com
`docker service update --config-rm <config-antiga> --config-add source=<config-nova>,target=/etc/nginx/nginx.conf,mode=0444 <serviço-gateway>`.

### Trocar ou somar um domínio

Adicione um segundo router ao gateway, sem alterar o que já existe. Os dois endereços funcionam ao mesmo tempo:

```bash
docker service update \
  --label-add 'traefik.http.routers.<router-novo>.rule=Host(`novo-dominio`)' \
  --label-add traefik.http.routers.<router-novo>.entrypoints=websecure \
  --label-add traefik.http.routers.<router-novo>.tls.certresolver=letsencryptresolver \
  --label-add traefik.http.routers.<router-novo>.service=<serviço-traefik> \
  <serviço-gateway>
```

Depois, no painel, troque o **Endereço público do sistema** (tela *Instagram*) e use **Testar**. Atualize também a URL
usada pelo n8n (`/api/inbound/mascote`). As notificações e o ícone no celular valem por endereço: cada pessoa precisa
adicionar o site novo à Tela de Início e ativar de novo. Só remova o endereço antigo quando nada mais o usar.

## DNS

Registro A do subdomínio apontando para o IP do servidor.

## Atualizações

Envie as alterações à `main` e use **Redeploy** no Coolify.
