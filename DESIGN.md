# CloudPulse design notes

## Why PostgreSQL

CloudPulse stores checks, incidents, steps, sessions, and service history. PostgreSQL keeps those relationships durable and makes the project deployable on Render. SQLite would be simpler for a single laptop, but PostgreSQL better represents a live multi-user service.

## Why the monitor is in the API process today

The monitor is kept in the same Node process to keep the project readable and easy to deploy on a small plan. The process owns one timer and a `busy` set prevents the same service from being checked twice in this process. If the project is scaled horizontally, the next change should be a separate worker with Redis locks.

## How flapping is avoided

A bad result first produces `DEGRADED`. Three consecutive bad checks open an incident. Three consecutive good checks resolve it. The last two recovery steps are automatic and can only be completed by measurements.

## How private targets are protected

The health-check client rejects loopback, private, link-local, carrier-grade NAT, and private IPv6 ranges unless `ALLOW_PRIVATE_URLS=true`. The local demo enables that flag; production should leave it disabled.

## Why the Recovery Checklist is explainable

Every incident gets three human steps and two measurement-driven steps. The first steps tell the responder what to investigate; the final steps prove the service actually recovered. This is deliberately plain SQL and plain functions so it is easy to test and explain.
