# AARVETHU server — multi-stage Go build for Render / any Docker host.
# Pins Go 1.22 (matches go.mod) for deterministic builds vs Render's native runtime.
# See docs/DEPLOYMENT.md — cloud topology.
#
# Ships BOTH binaries as one release: the API and the migration runner. Render's
# preDeployCommand (render.yaml) runs /bin/migrate against the owner DDL DSN
# before the new instance goes live, so the schema and the binary can never
# drift (docs/DEPLOYMENT.md §5). migrations/ is copied to /app and WORKDIR is
# /app so the runner's relative `migrations/*.sql` glob resolves inside the
# image; config.LoadEnvFile(".env") is a documented no-op when the file is
# absent, so /app is safe for the server too. Alpine provides ca-certificates
# for sslmode=require and /bin/sh for the pre-deploy command.
FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /bin/server ./cmd/server \
 && CGO_ENABLED=0 GOOS=linux go build -o /bin/migrate ./cmd/migrate

FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata
COPY --from=build /bin/server /bin/server
COPY --from=build /bin/migrate /bin/migrate
COPY --from=build /src/migrations /app/migrations
WORKDIR /app
EXPOSE 8080
CMD ["/bin/server"]
