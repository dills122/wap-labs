# gateway-kannel

This folder tracks the gateway role for the modern browser track.

## Current status

Runtime/config files already exist in:

- `docker/kannel/Dockerfile`
- `docker/kannel/kannel.conf`
- `docker/kannel/start.sh`

Use this folder for future gateway-specific docs, profiles, and integration tests focused on WSP/WDP behavior.

## Development supervisor tests

Run `sh docker/kannel/tests/start.test.sh` from the repository root. The suite runs the
development `start.sh` against fake Kannel processes and readiness probes without Docker
or network access. It checks that wapbox starts only after readiness, including on the last
allowed probe, and that startup failures, child exits and TERM leave no children running.

## Parity planning

- `PARITY_PLAN.md`: prioritized Kannel-vs-embedded parity matrix and fixture format for migration readiness.

## MVP requirements

- UDP WSP endpoints reachable on `9200` (connectionless) and `9201` (session), per
  `docker-compose.yml` and `docs/wap-test-environment/README.md`
- Mapping to HTTP/WML upstreams
- Stable local dev config for transport service integration
