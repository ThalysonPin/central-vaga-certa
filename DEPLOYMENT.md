# Publicação da Central Vaga Certa

Site: https://central-vagacerta.tedsptech.com

## Build no Coolify

- Projeto **Central Vaga Certa** → ambiente `production`.
- Repositório: `ThalysonPin/central-vaga-certa` (privado, deploy key somente leitura "Central Vaga Certa GitHub read-only").
- Branch: `main`.
- Build strategy: Docker Compose, arquivo `/docker-compose.coolify.yml`.
- Serviço: `central-vaga-certa`, porta interna `3000`, alias `central-vaga-certa` na rede `coolify-edge`.
- Dados (banco SQLite e imagens): volume `central-vaga-certa-data` em `/app/data`. Inclua no backup.

## Proxy / HTTPS

O proxy (Traefik v3, Docker Swarm) e o certificado são gerenciados fora do Coolify (proxy "custom").
A rota é feita por um gateway nginx:

- Serviço Swarm `tedsp_centralvagacerta_gateway` (nginx:stable-alpine), redes `tedspnet` e `coolify-edge`,
  config `centralvagacerta-gateway-v1` ← `/opt/sites/central-vagacerta/nginx.conf` (cópia em `deploy/nginx.conf`).
- Labels Traefik: router `centralvagacerta`, ``Host(`central-vagacerta.tedsptech.com`)``, entrypoint `websecure`,
  certresolver `letsencryptresolver`, porta 80, `traefik.swarm.network=tedspnet`.
- O nginx encaminha para `http://central-vaga-certa:3000`, com `client_max_body_size 16m` (imagens) e
  `proxy_read_timeout 180s` (IA).

Para mudar o nginx: crie uma config nova (`centralvagacerta-gateway-v2`) e rode
`docker service update --config-rm centralvagacerta-gateway-v1 --config-add source=centralvagacerta-gateway-v2,target=/etc/nginx/nginx.conf,mode=0444 tedsp_centralvagacerta_gateway`.

## DNS

Registro A `central-vagacerta` → `207.180.219.43` na Hostinger.

## Atualizações

Envie as alterações à `main` e use **Redeploy** no Coolify.
