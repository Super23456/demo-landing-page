# syntax=docker/dockerfile:1
#
# Stage 1 validates and pre-compresses the static assets.
# Stage 2 is the only thing that ships: nginx plus the files it serves.

FROM alpine:3.22 AS assets

WORKDIR /src
COPY site/ ./site/

# Fail the build here rather than at runtime if the entry point is missing,
# then emit .gz siblings for nginx `gzip_static` so compression is not repeated
# on every request.
RUN set -eux; \
    test -s site/index.html; \
    find site -type f \
        \( -name '*.html' -o -name '*.css' -o -name '*.js' -o -name '*.svg' -o -name '*.json' \) \
        -exec sh -c 'gzip -9 -c "$1" > "$1.gz"' _ {} \; ; \
    echo "assets prepared:"; find site -type f | sort


FROM nginx:1.29-alpine AS runtime

ARG BUILD_VERSION=1.0.0
ARG BUILD_REVISION=local

LABEL org.opencontainers.image.title="devops-landing" \
      org.opencontainers.image.description="DevOps toolchain and roadmap landing page" \
      org.opencontainers.image.version="${BUILD_VERSION}" \
      org.opencontainers.image.revision="${BUILD_REVISION}" \
      org.opencontainers.image.source="https://github.com/Super23456/demo-landing-page" \
      org.opencontainers.image.licenses="MIT"

# Drop the stock config and welcome page before adding ours.
RUN rm -f /etc/nginx/conf.d/default.conf && rm -rf /usr/share/nginx/html/*

COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY docker/security-headers.conf /etc/nginx/conf.d/security-headers.conf
COPY --from=assets --chown=101:101 /src/site/ /usr/share/nginx/html/

# uid 101 is the `nginx` user baked into the official alpine image.
USER 101

# Unprivileged port: nothing in this container needs CAP_NET_BIND_SERVICE.
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

STOPSIGNAL SIGQUIT

CMD ["nginx", "-g", "daemon off;"]
