# Japka Proxy Manager

[![Japka version in the published JPM image](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Favivgr%2Fjapka-proxy-manager%2Fimage-metadata%2Fjapka.json)](https://github.com/avivgr/japka-proxy-manager/pkgs/container/japka-proxy-manager)

Japka Proxy Manager (JPM) configures the Japka reverse proxy from a web admin interface. The fork started from upstream `develop` at [ed29cccd](https://github.com/NginxProxyManager/nginx-proxy-manager/commit/ed29cccd), which includes the full [v2.17.1 release](https://github.com/NginxProxyManager/nginx-proxy-manager/releases/tag/v2.17.1) file tree plus seven upstream development commits.

JPM uses stock Japka. The manager validates one assembled JSON configuration with `japka config test`, publishes it atomically, and signals Japka to reload. The [image workflow](.github/workflows/jpm-image.yml) checks for stable Japka releases twice an hour. It tests the JPM image on AMD64 and ARM64, publishes a `japka-vX.Y.Z` tag for each passing release, and updates `latest` and the version badge for the newest published build.

## Run with Docker Compose

Save this example as `compose.yaml` in a deployment directory.

```yaml
name: japka-proxy-manager
services:
  app:
    image: ghcr.io/avivgr/japka-proxy-manager:latest
    restart: unless-stopped
    environment:
      JAPKA_PREVIOUS_CONFIG: ${JAPKA_PREVIOUS_CONFIG:-}
    ports:
      - "80:8080"
      - "443:443"
      - "443:443/udp"
      - "${JAPKA_ADMIN_BIND_IP:-127.0.0.1}:81:8181"
    volumes:
      - data:/data
      - letsencrypt:/etc/letsencrypt
    healthcheck:
      test: ["CMD", "/usr/bin/check-health"]
      interval: 10s
      timeout: 3s
volumes:
  data:
    name: ${JAPKA_DATA_VOLUME:-japka-proxy-manager_data}
  letsencrypt:
    name: ${JAPKA_CERTIFICATES_VOLUME:-japka-proxy-manager_letsencrypt}
```

```sh
docker compose up -d
```

Open the admin interface at [http://127.0.0.1:81](http://127.0.0.1:81) and complete setup. For LAN access, set `JAPKA_ADMIN_BIND_IP` to the Docker host’s LAN address in a local `.env` file. Add a Proxy Host with a domain name and an upstream reachable from the container. The public proxy listens on ports 80 and 443.

Run `docker compose pull && docker compose up -d` to update. Choose a `japka-vX.Y.Z` image tag to keep a deployment on a specific engine release.

### Upgrade an existing deployment

Keep the existing data and certificate volumes by setting `JAPKA_DATA_VOLUME` and `JAPKA_CERTIFICATES_VOLUME` in `.env`. Use `docker inspect <container> --format '{{range .Mounts}}{{println .Destination .Name}}{{end}}'` to find the volumes mounted at `/data` and `/etc/letsencrypt`. Set `JAPKA_ADMIN_BIND_IP` to your current LAN bind address if applicable.

Run `docker exec <container> printenv JAPKA_CONFIG` before stopping the existing container. If it prints a path other than `/data/nginx/japka.json`, set `JAPKA_PREVIOUS_CONFIG` to that path for the first start. Stop the existing container, then pull and start the published image. Startup moves the assembled config and host fragments to their Japka filenames. Remove `JAPKA_PREVIOUS_CONFIG` from `.env` after the upgrade.

### Build from a checkout

Run `docker compose up --build -d` from the repository to build JPM locally with BuildKit. The source build uses a pinned stock Japka image. Set `JAPKA_IMAGE` to another compatible Japka image reference to test a different engine build.

### Image publishing

Enable the workflow on the fork's default branch to start scheduled checks. Use **Run workflow** with **Rebuild JPM with the newest stable Japka release** selected to publish JPM code changes between Japka releases. Set the GHCR package visibility to **Public** after the first publication so users can pull anonymously.

### Hosts and certificates

JPM supports proxy, redirect, and 404 hosts. Host names accept exact names and leading wildcards such as `*.example.com`. Exact routes take precedence over wildcards, and the most specific wildcard takes precedence among wildcard matches. HTTP and HTTPS upstreams and literal, slash-terminated custom location prefixes are supported.

Select a custom or Let's Encrypt certificate on a host to serve HTTPS. Certbot uses the same webroot for HTTP-01 issuance and renewal, including when Force SSL is active. Use DNS-01 to obtain a wildcard certificate. A wildcard certificate covers one subdomain label. Japka enables HTTP/2 and HTTP/3 on its TLS listener. Force SSL and HSTS apply per host.

The log viewer shows stock Japka access records per host. The error view includes requests that returned HTTP 5xx, with the request path, status and upstream when Japka supplies it.

Access lists, streams, custom default sites, asset caching, exploit blocking, trusted forwarded protocol, and legacy advanced directives remain unsupported. A host that requires an unsupported policy is marked offline with a configuration error. Regenerate previously offline hosts after upgrading to activate newly supported settings.

New API clients use `/api/japka/`. Existing integrations can use the prior API prefix. Certbot continues to use existing certificate lineages.

### Credits

JPM is a fork of [Nginx Proxy Manager](https://github.com/NginxProxyManager/nginx-proxy-manager). The container uses the upstream runtime image for Node.js and Certbot. Both projects retain their MIT licenses.

The UI and docs use the [official Japka artwork](https://github.com/japka-org/japka/tree/00e6e0337242940b145af5945a4f69058c9c3de0/public/brand) under the [Japka MIT license](frontend/public/images/japka-license.txt).
