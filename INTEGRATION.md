# Local Integration Notes (Historical)

> **Historical notice:** This document originally guided the initial V2 zip extraction and verification (149 server tests / 30 client tests). The project is now finalized at **Engine `1.5.0`** (Phases 1–3 complete: standalone CLI, reusable GitHub Actions contract gate, Docker Compose deployment, and semantic version recommendations). For current setup, sample demonstration, testing, and submission instructions, see [README.md](README.md), [docs/FINAL_PROJECT_VERIFICATION.md](docs/FINAL_PROJECT_VERIFICATION.md), [docs/architecture.md](docs/architecture.md), and [docs/code0-log.md](docs/code0-log.md).

## Current quick-start summary

```powershell
# Server (http://127.0.0.1:5000)
cd C:\SpecDiff\server
copy .env.example .env          # review MONGODB_URI and CLIENT_ORIGIN
npm.cmd ci
npm.cmd run dev

# Client (http://localhost:5173)
cd C:\SpecDiff\client
npm.cmd ci
npm.cmd run dev
```

## Database testing safeguard

Integration tests in `server/tests/helpers/database.js` always generate a uniquely named database matching `/^specdiff_test_[0-9a-z_]+$/`, refuse to touch the application database name from `MONGODB_URI`, and drop the disposable database on teardown.

```powershell
cd C:\SpecDiff\server
$env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017/specdiff_test"
npm.cmd test
```
