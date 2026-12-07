# syntax=docker/dockerfile:1
# Baut beide Frontends und das Backend zu einem Image (ARCHITECTURE.md, Abschnitt 9).
# Renovate hält die Basis-Images aktuell; in Produktion per Digest festlegen.
# Unit-Tests laufen nicht im Build, sondern als eigene Jobs in .github/workflows/tests.yml (Anforderung #55).

FROM node:24-alpine AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json frontend/.npmrc ./
RUN npm ci
COPY api /src/api
COPY frontend ./
# Vite schreibt nach ../backend/internal/web/dist/public
RUN npm run build

FROM node:24-alpine AS redaktion
WORKDIR /src/frontend-redaktion
COPY frontend-redaktion/package.json frontend-redaktion/package-lock.json frontend-redaktion/.npmrc ./
RUN npm ci
COPY api /src/api
COPY frontend-redaktion ./
# Vite schreibt nach ../backend/internal/web/dist/redaktion
RUN npm run build

FROM golang:1.27-alpine AS backend
WORKDIR /src/backend
COPY backend/go.mod backend/go.sum ./
# Lädt und übersetzt vorab genau die Pakete, die das Binary einbindet. Der Layer bleibt im Build-Cache, solange
# go.mod und go.sum gleich bleiben; der Build unten übersetzt dann nur noch die eigenen Pakete (#154).
# `go mod download` lüde zusätzlich alle Module der Werkzeuge aus dem tool-Block von go.mod (sqlc, oapi-codegen).
# Neue Abhängigkeiten hier ergänzen. Fehlt eine, lädt und übersetzt sie der Build unten; er wird dann nur langsamer.
RUN CGO_ENABLED=0 go build -trimpath std \
      github.com/oapi-codegen/runtime github.com/pressly/goose/v3 \
      golang.org/x/crypto/argon2 golang.org/x/image/draw golang.org/x/image/webp golang.org/x/term \
      modernc.org/sqlite
COPY backend ./
COPY --from=frontend /src/backend/internal/web/dist/public ./internal/web/dist/public
COPY --from=redaktion /src/backend/internal/web/dist/redaktion ./internal/web/dist/redaktion
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/server ./cmd/server \
 && mkdir -p /out/data/db /out/data/media

FROM gcr.io/distroless/static:nonroot
COPY --from=backend /out/server /server
COPY --from=backend --chown=nonroot:nonroot /out/data /data
USER nonroot
ENV ADDR=:8080 \
    DATABASE_PATH=/data/db/app.db \
    MEDIA_PATH=/data/media
EXPOSE 8080
ENTRYPOINT ["/server"]
