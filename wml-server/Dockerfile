FROM golang:1.26.12-alpine@sha256:4d2cf55d41880773be5cf6ad35fbdd53d3555d44e476a7892594482eac973bbe AS build

WORKDIR /src
COPY go.mod ./
COPY cmd ./cmd
COPY internal ./internal

RUN CGO_ENABLED=0 GOOS=linux go build \
    -trimpath \
    -buildvcs=false \
    -ldflags="-s -w -buildid=" \
    -o /out/wml-server \
    ./cmd/wml-server

FROM scratch

COPY --from=build --chown=65532:65532 /out/wml-server /wml-server

USER 65532:65532
EXPOSE 3000 3001
ENTRYPOINT ["/wml-server"]
