# AARVETHU server — multi-stage Go build for Render / any Docker host.
# Pins Go 1.22 (matches go.mod) for deterministic builds vs Render's native runtime.
# See docs/DEPLOYMENT.md — cloud topology.
FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /bin/server ./cmd/server

FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata
COPY --from=build /bin/server /bin/server
EXPOSE 8080
CMD ["/bin/server"]
