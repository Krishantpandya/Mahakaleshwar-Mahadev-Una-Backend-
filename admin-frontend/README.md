# Mankaleshwar Admin Frontend

React + Vite + TypeScript admin interface, kept separate from the Fastify API in this repository.

## Development
- Node.js 22+
- From this directory: `npm install`
- Start Vite: `npm run dev`
- The Vite dev server proxies `/api` to `http://localhost:4000`.

## Build
`npm run build` creates `dist/`.

## Render Static Site
- Repository: `Krishantpandya/Mahakaleshwar-Mahadev-Una-Backend-`
- Branch: deployment branch after review/merge
- Root Directory: `admin-frontend`
- Build Command: `npm install && npm run build`
- Publish Directory: `dist`
- Environment variable: `VITE_API_BASE_URL` = public HTTPS origin of the backend API (no trailing slash)

The backend must allow the exact admin-site origin in `CORS_ORIGINS`. Admin session cookies require HTTPS in production and cross-site cookie support.

## Current scope
- Single-admin login using the backend HttpOnly session cookie.
- Session restoration and logout.
- Upload and immediately publish one JPEG, PNG, WebP, or AVIF image.
- Admin-selectable `photoDate` is sent separately from the backend-generated upload timestamp.
- Optional caption; backend enforces its own upload-size and image-signature validation.

The current backend does not yet expose an authenticated admin photo listing/edit/delete API. The UI states this limitation rather than displaying fabricated history.
