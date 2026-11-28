# This is a Dockerfile intended to be built using `docker buildx`
# for multi-arch support. Building with `docker build` may have unexpected results.

# The nginx-manager target expects a prebuilt frontend. The japka-manager target builds it.

ARG BASE_IMAGE=nginxproxymanager/nginx-full:certbot-node
FROM nginxproxymanager/testca AS testca
FROM rust:1-bookworm AS japka-build
WORKDIR /build
COPY --from=japka_source Cargo.toml Cargo.lock ./
COPY --from=japka_source src ./src
COPY --from=japka_source LICENSE notices/HYPER-LICENSE ./
COPY docker/patches/japka-jpm.patch /tmp/japka-jpm.patch
RUN git apply /tmp/japka-jpm.patch && cargo build --release --locked

FROM $BASE_IMAGE AS frontend-build
ENV VITE_PRODUCT_NAME="Japka Proxy Manager"
WORKDIR /build
COPY frontend/ ./
RUN yarn install --frozen-lockfile --production=false && yarn locale-compile && yarn build

FROM $BASE_IMAGE AS manager

ARG TARGETPLATFORM
ARG BUILD_VERSION
ARG BUILD_COMMIT
ARG BUILD_DATE

# See: https://github.com/just-containers/s6-overlay/blob/master/README.md
ENV SUPPRESS_NO_CONFIG_WARNING=1 \
	S6_BEHAVIOUR_IF_STAGE2_FAILS=1 \
	S6_CMD_WAIT_FOR_SERVICES_MAXTIME=0 \
	S6_FIX_ATTRS_HIDDEN=1 \
	S6_KILL_FINISH_MAXTIME=10000 \
	S6_VERBOSITY=1 \
	NODE_ENV=production \
	NPM_BUILD_VERSION="${BUILD_VERSION}" \
	NPM_BUILD_COMMIT="${BUILD_COMMIT}" \
	NPM_BUILD_DATE="${BUILD_DATE}" \
	NODE_OPTIONS="--openssl-legacy-provider"

RUN echo "fs.file-max = 65535" > /etc/sysctl.conf \
	&& apt-get update \
	&& apt-get install -y --no-install-recommends jq logrotate \
	&& apt-get clean \
	&& rm -rf /var/lib/apt/lists/*

# s6 overlay
COPY docker/scripts/install-s6 /tmp/install-s6
RUN /tmp/install-s6 "${TARGETPLATFORM}" && rm -f /tmp/install-s6

EXPOSE 80 81 443

COPY backend       /app
COPY docker/rootfs /

# Copy test CA cert for use in container and add to trusted certs from a self-signed CA
COPY --from=testca /home/step/certs/root_ca.crt /etc/ssl/certs/NginxProxyManager.crt
WORKDIR /etc/ssl/certs
RUN ln -s NginxProxyManager.crt 1d0e3f10.0 && update-ca-certificates

WORKDIR /app
RUN yarn install \
	&& yarn cache clean

# Remove frontend service not required for prod, dev nginx config as well
RUN rm -rf /etc/s6-overlay/s6-rc.d/user/contents.d/frontend /etc/nginx/conf.d/dev.conf \
	&& chmod 644 /etc/logrotate.d/nginx-proxy-manager

VOLUME [ "/data" ]
ENTRYPOINT [ "/init" ]

LABEL org.label-schema.schema-version="1.0" \
	org.label-schema.license="MIT" \
	org.label-schema.name="nginx-proxy-manager" \
	org.label-schema.description="Docker container for managing Nginx proxy hosts with a simple, powerful interface " \
	org.label-schema.url="https://github.com/jc21/nginx-proxy-manager" \
	org.label-schema.vcs-url="https://github.com/jc21/nginx-proxy-manager.git" \
	org.label-schema.cmd="docker run --rm -ti jc21/nginx-proxy-manager:latest"

FROM manager AS japka-manager
ENV JAPKA_CONFIG=/data/nginx/japka.json \
	LISTEN=0.0.0.0:8080 \
	TLS_LISTEN=0.0.0.0:443 \
	TLS_CERT=/run/japka/fallback.crt \
	TLS_KEY=/run/japka/fallback.key \
	JPM_ACME_WEBROOT=/data/letsencrypt-acme-challenge/.well-known/acme-challenge \
	DOCUMENT_ROOT=/var/www/html \
	JPM_ADMIN_PORT=8181
COPY --from=japka-build --chmod=0555 /build/target/release/japka /usr/local/bin/japka
COPY --from=japka-build --chmod=0444 /build/LICENSE /build/HYPER-LICENSE /usr/share/doc/japka/
RUN /usr/local/bin/japka --version \
	&& sed -i 's/started the Nginx Proxy Manager/started Japka Proxy Manager/' /var/www/html/index.html
COPY --from=frontend-build /build/dist /app/frontend
EXPOSE 8080 8181 443/udp
LABEL org.label-schema.name="japka-proxy-manager" \
	org.label-schema.description="Web interface for managing Japka proxy hosts" \
	org.label-schema.url="https://github.com/avivgr/japka-proxy-manager" \
	org.label-schema.vcs-url="https://github.com/avivgr/japka-proxy-manager.git" \
	org.label-schema.cmd="docker compose up"

FROM manager AS nginx-manager
COPY frontend/dist /app/frontend
