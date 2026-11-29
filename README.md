# Japka Proxy Manager

Japka Proxy Manager (JPM) configures the Japka reverse proxy from a web admin interface. The fork started from upstream `develop` at [ed29cccd](https://github.com/NginxProxyManager/nginx-proxy-manager/commit/ed29cccd), which includes the full [v2.17.1 release](https://github.com/NginxProxyManager/nginx-proxy-manager/releases/tag/v2.17.1) file tree plus seven upstream development commits.

Compose builds [Japka 0.3.2](https://github.com/japka-org/japka/releases/tag/v0.3.2) from its release commit. The build applies [JPM's engine patch](docker/patches/japka-jpm.patch) for per-host HTTPS, wildcard routing, and Certbot HTTP-01 challenges. The manager validates one assembled JSON configuration with `japka config test`, publishes it atomically, and signals Japka to reload. Set `JAPKA_SOURCE` to build from another checkout compatible with the patch.

## Run with Docker Compose

Run these commands from the manager checkout with Docker Compose and BuildKit installed.

```sh
docker compose up --build -d
```

Open the admin interface at [http://127.0.0.1:81](http://127.0.0.1:81) and complete setup. For LAN access, set `JAPKA_ADMIN_BIND_IP` to the Docker host’s LAN address in a local `.env` file. Add a Proxy Host with a domain name and an upstream reachable from the container. The public proxy listens on ports 80 and 443.

### Upgrade an existing deployment

Keep the existing data and certificate volumes by setting `JAPKA_DATA_VOLUME` and `JAPKA_CERTIFICATES_VOLUME` in `.env`. Use `docker inspect <container> --format '{{range .Mounts}}{{println .Destination .Name}}{{end}}'` to find the volumes mounted at `/data` and `/etc/letsencrypt`. Set `JAPKA_ADMIN_BIND_IP` to your current LAN bind address if applicable.

Run `docker exec <container> printenv JAPKA_CONFIG` before stopping the existing container. If it prints a path other than `/data/nginx/japka.json`, set `JAPKA_PREVIOUS_CONFIG` to that path for the first start. Stop the existing container, then run `docker compose up --build -d`. Startup moves the assembled config and host fragments to their Japka filenames. Remove `JAPKA_PREVIOUS_CONFIG` from `.env` after the upgrade.

### Hosts and certificates

JPM supports proxy, redirect, and 404 hosts. Host names accept exact names and leading wildcards such as `*.example.com`. Exact routes take precedence over wildcards, and the most specific wildcard takes precedence among wildcard matches. HTTP and HTTPS upstreams and literal, slash-terminated custom location prefixes are supported.

Select a custom or Let's Encrypt certificate on a host to serve HTTPS. Certbot uses the same webroot for HTTP-01 issuance and renewal, including when Force SSL is active. Use DNS-01 to obtain a wildcard certificate. A wildcard certificate covers one subdomain label. Japka enables HTTP/2 and HTTP/3 on its TLS listener. Force SSL and HSTS apply per host.

Access lists, streams, custom default sites, asset caching, exploit blocking, trusted forwarded protocol, and legacy advanced directives remain unsupported. A host that requires an unsupported policy is marked offline with a configuration error. Regenerate previously offline hosts after upgrading to activate newly supported settings.

New API clients use `/api/japka/`. Existing integrations can use the prior API prefix. Certbot continues to use existing certificate lineages.

### Credits

JPM is a fork of [Nginx Proxy Manager](https://github.com/NginxProxyManager/nginx-proxy-manager). The container uses the upstream runtime image for Node.js and Certbot. Both projects retain their MIT licenses.

The UI and docs use the [official Japka artwork](https://github.com/japka-org/japka/tree/00e6e0337242940b145af5945a4f69058c9c3de0/public/brand) under the [Japka MIT license](frontend/public/images/japka-license.txt).
