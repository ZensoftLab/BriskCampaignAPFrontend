# Briskinternet CEMP frontend deployment

This frontend is packaged as a static Vite build served by Nginx. Coolify should deploy it using the repository `Dockerfile` and expose container port `80`.

## Coolify settings

Create a new application in Coolify using this project directory and configure:

- Build pack: `Dockerfile`
- Dockerfile path: `./Dockerfile`
- Port: `80`
- Health check path: `/healthz`
- Build argument: `VITE_API_URL=http://wx7emdgurfzvrpqvwez7fgbm.162.35.53.26.sslip.io`

The Dockerfile includes the current public backend URL as a default, but set the same value explicitly as a Coolify build argument. `VITE_API_URL` must not be `http://localhost:3001` in production because browser requests to localhost target the visitor's computer.

`VITE_API_URL` is a build-time value. Rebuild/redeploy the frontend after changing it.

## Backend requirements

Set the backend CORS origin to the exact frontend URL in `BINTLBE/.env`:

```env
FRONTEND_URL=http://xeqdlh43kljyyldq9gldopqu.162.35.53.26.sslip.io
```

Also configure the backend database, JWT, WhatsApp, SMS, and other provider variables in the backend service environment. Do not put backend secrets in the frontend environment or Docker build arguments.

## Local production check

```bash
docker build --build-arg VITE_API_URL=https://api.example.com -t briskinternet-cemp:production .
docker run --rm -p 8080:80 briskinternet-cemp:production
```

Open `http://localhost:8080/healthz` and then `http://localhost:8080`. Verify that a browser request to the configured API URL succeeds and that a direct route refresh, such as `/settings`, still loads the application.
