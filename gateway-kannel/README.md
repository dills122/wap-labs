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

## HTTP readiness and production health tests

Run `node --test docker/kannel/tests/production.test.mjs` from the repository root with
Node, `sh` and `curl`. The suite uses fake Kannel children and a temporary loopback HTTP
server. It redirects the production scripts' container paths to temporary files and runs
real curl requests from both development and production supervisors. Docker and deployed
credentials are unnecessary.

HTTP 4xx and 5xx responses delay startup and fail the production health check. Health also
requires both child PID files to identify live processes. TERM stops the supervisor and
its children during or after startup, with exit status 143. Unexpected child exits still
fail the supervisor with status 1.

## Parity planning

- `PARITY_PLAN.md`: prioritized Kannel-vs-embedded parity matrix and fixture format for migration readiness.

## MVP requirements

- UDP WSP endpoints reachable on `9200` (connectionless) and `9201` (session), per
  `docker-compose.yml` and `docs/wap-test-environment/README.md`
- Mapping to HTTP/WML upstreams
- Stable local dev config for transport service integration
