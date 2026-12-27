# Compose supplies the exact Next image so chunk names and build IDs match.
FROM alpine:3.23 AS assets
RUN apk add --no-cache brotli gzip
COPY --from=next-runtime /app/apps/web/.next/static /static
RUN find /static -type f \( -name '*.js' -o -name '*.css' \) -size +1023c \
    -exec brotli -q 10 {} \; -exec gzip -9k {} \;

FROM alpine:3.23
RUN apk add --no-cache nginx nginx-mod-http-brotli
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=assets /static /srv/_next/static
USER nginx
EXPOSE 3000
CMD ["nginx", "-g", "daemon off;"]
