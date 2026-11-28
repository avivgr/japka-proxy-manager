# Japka Proxy Manager

Japka Proxy Manager uses the Nginx Proxy Manager admin application to configure the Japka reverse proxy. The Compose deployment builds [Japka 0.2.0](https://github.com/dperox/japka/tree/8980f9d8daf122ccf62bd704725209df37ea5513) and uses its native JSON configuration. It validates updates with `japka config test` before publishing them and reloads the running proxy with SIGHUP.

## Run with Docker Compose

Run these commands from the manager checkout with Docker Compose and BuildKit installed. Set `JAPKA_SOURCE` to a local Japka checkout to develop against it.

```sh
docker compose up --build -d
```

Open the admin interface at [http://127.0.0.1:81](http://127.0.0.1:81) and complete setup. For LAN access, set `JAPKA_ADMIN_BIND_IP` to the Docker host’s LAN address in a local `.env` file. Add a Proxy Host with an exact domain name and an upstream reachable from the container. The public HTTP proxy listens on port 80.

To upgrade a running Rill Proxy Manager deployment in place, use its existing Compose project name so Docker replaces the old container and keeps its volumes.

```sh
docker compose -p rill-proxy-manager up --build -d
```

If the previous deployment used a custom project name, use that name with `-p` and set `JAPKA_DATA_VOLUME` and `JAPKA_CERTIFICATES_VOLUME` to its existing Docker volumes. The default volume names and on-disk route filenames are retained for compatibility.

This deployment supports HTTP proxy hosts with HTTP or HTTPS upstreams and literal, slash-terminated custom location prefixes. Japka preserves the request path. Japka handles WebSocket upgrades automatically and uses its own upstream Host and forwarding-header behavior. Treat incoming forwarding headers as client-supplied.

Host TLS and HTTP-01 issuance, access lists, advanced nginx directives, redirection and 404 hosts, streams, custom default sites, and nginx-specific traffic policies are outside this integration. A host that requires an unsupported policy is marked offline with a configuration error. Start with a fresh Compose volume for evaluation. When testing a copy of an existing database, regenerate its host configuration from the manager before routing traffic to it.

The image reuses the upstream base image for Node.js and Certbot. The Japka target starts Japka for public HTTP traffic and serves the admin UI and API from the manager process.

---

## Upstream project

<p align="center">
	<img src="https://nginxproxymanager.com/github.png">
	<br><br>
	<img src="https://img.shields.io/badge/version-2.17.1-green.svg?style=for-the-badge">
	<a href="https://hub.docker.com/repository/docker/jc21/nginx-proxy-manager">
		<img src="https://img.shields.io/docker/stars/jc21/nginx-proxy-manager.svg?style=for-the-badge">
	</a>
	<a href="https://hub.docker.com/repository/docker/jc21/nginx-proxy-manager">
		<img src="https://img.shields.io/docker/pulls/jc21/nginx-proxy-manager.svg?style=for-the-badge">
	</a>
</p>

This project comes as a pre-built Docker image that enables you to easily forward to your websites
running at home or otherwise, including free SSL, without having to know too much about Nginx or Letsencrypt.

- [Quick Setup](#quick-setup)
- [Full Setup](https://nginxproxymanager.com/setup/)
- [Screenshots](https://nginxproxymanager.com/screenshots/)

## Project Goal

I created this project to fill a personal need to provide users with an easy way to accomplish reverse
proxying hosts with SSL termination, and it had to be so easy that a monkey could do it. This goal hasn't changed.
While there might be advanced options, they are optional, and the project should be as simple as possible
so that the barrier to entry here is low.

<a href="https://www.buymeacoffee.com/jc21" target="_blank"><img src="http://public.jc21.com/github/by-me-a-coffee.png" alt="Buy Me A Coffee" style="height: 51px !important;width: 217px !important;" ></a>


## Features

- Beautiful and Secure Admin Interface based on [Tabler](https://tabler.github.io/)
- Easily create forwarding domains, redirections, streams, and 404 hosts without knowing anything about Nginx
- Free SSL using Let's Encrypt or provide your own custom SSL certificates
- Access Lists and basic HTTP Authentication for your hosts
- Advanced Nginx configuration available for super users
- User management, permissions, and audit log

::: warning
`armv7` is no longer supported in version 2.14+. This is due to Nodejs dropping support for armhf. Please
use the `2.13.7` image tag if this applies to you.
:::

## Hosting your home network

I won't go into too much detail here, but here are the basics for someone new to this self-hosted world.

1. Your home router will have a Port Forwarding section somewhere. Log in and find it
2. Add port forwarding for ports 80 and 443 to the server hosting this project
3. Configure your domain name details to point to your home, either with a static ip or a service like
   - DuckDNS
   - [Amazon Route53](https://github.com/jc21/route53-ddns)
   - [Cloudflare](https://github.com/jc21/cloudflare-ddns)
4. Use the Nginx Proxy Manager as your gateway to forward to your other web-based services

## Quick Setup

1. [Install Docker](https://docs.docker.com/install/)
2. Create a docker-compose.yml file similar to this:

```yml
services:
  app:
    image: 'docker.io/jc21/nginx-proxy-manager:latest'
    restart: unless-stopped
    ports:
      - '80:80'
      - '81:81'
      - '443:443'
    volumes:
      - ./data:/data
      - ./letsencrypt:/etc/letsencrypt
```

This is the bare minimum configuration required. See the [documentation](https://nginxproxymanager.com/setup/) for more.

3. Bring up your stack by running

```bash
docker compose up -d
```

4. Log in to the Admin UI

When your docker container is running, connect to it on port `81` for the admin interface.
Sometimes this can take a little bit because of the entropy of keys.

[http://127.0.0.1:81](http://127.0.0.1:81)


## Contributing

All are welcome to create pull requests for this project, against the `develop` branch. Official releases are created from the `master` branch.

CI is used in this project. All PR's must pass before being considered. After passing,
docker builds for PR's are available on dockerhub for manual verifications.

Documentation within the `develop` branch is available for preview at
[https://develop.nginxproxymanager.com](https://develop.nginxproxymanager.com)


### Contributors

Special thanks to [all of our contributors](https://github.com/NginxProxyManager/nginx-proxy-manager/graphs/contributors).


## Getting Support

1. [Found a bug?](https://github.com/NginxProxyManager/nginx-proxy-manager/issues)
2. [Discussions](https://github.com/NginxProxyManager/nginx-proxy-manager/discussions)
3. [Reddit](https://reddit.com/r/nginxproxymanager)
