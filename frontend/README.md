# Mankaleshwar Mahadev — Public Website

React + Vite public-facing temple website, isolated in `frontend/` so the existing backend build and deployment remain unchanged.

## Features
- Homepage-led darshan photo feed using published photos from the existing API.
- Date-range filtering, incremental loading, photo viewer and original download endpoint.
- Guest likes using the backend's idempotent visitor UUID endpoint.
- Optional published announcements section when the announcements API returns content.
- Responsive layout and accessible interaction states.

## Configuration
Set `VITE_API_BASE_URL` to the deployed backend origin (without a trailing slash). The app appends `/api/v1`. If omitted, it uses same-origin `/api/v1`, suitable only when a reverse proxy routes that path to the API.
The backend must allow the deployed frontend origin in its `CORS_ORIGINS` environment variable.

## Render deployment
- Root Directory: `frontend`
- Build Command: `npm install && npm run build`
- Publish Directory: `dist`
- Environment: `VITE_API_BASE_URL` = deployed backend public origin

No backend, database schema, admin frontend, or existing deployment files are changed by this frontend addition.
