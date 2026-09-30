# AARVETHU server — multi-stage Go build for Render / any Docker host.
# Pins Go 1.22 (matches go.mod) for deterministic builds vs Render's native runtime.
# See docs/DEPLOYMENT.md — cloud topology.
#
# Ships ONLY the API. Migrations are NEVER run at deploy time — not from server
# startup and not from a Render pre-deploy hook (there is no preDeployCommand in
# render.yaml). They are applied manually from a developer machine with
# `go run ./cmd/migrate/ --only=NNN_….sql --confirm-host=…` (or
# `--apply-pending`), per docs/DEPLOYMENT.md §5. The image deliberately does NOT
# build or copy /bin/migrate or migrations/, so no Render command can run a
# migration even if one is configured in the dashboard. config.LoadEnvFile(".env")
# is a documented no-op when the file is absent, so /app is safe for the server.
# Alpine provides ca-certificates for sslmode=require and tzdata.
FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /bin/server ./cmd/server

FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata
COPY --from=build /bin/server /bin/server
WORKDIR /app
EXPOSE 8080
CMD ["/bin/server"]
