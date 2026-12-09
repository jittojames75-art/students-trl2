# Convosis Finance Portal

This repository follows the Django-at-root layout used by the supplied ConvosisBooks project. The React/Vite user interface is kept in `frontend/` so Render can deploy it as a separate static site.

## Project layout

```text
Finance-main/
├── apps/                       # Django applications
├── config/                     # Django settings, URLs, WSGI
├── frontend/                   # React + Vite frontend
│   ├── public/
│   ├── src/
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
├── manage.py
├── requirements.txt
├── build.sh
├── Procfile
└── render.yaml
```

## Deploy to Render

1. Extract the ZIP file.
2. Open the extracted `Finance-main` folder.
3. Upload the **contents of this folder** to the root of a GitHub repository. Do not upload an extra nested `Finance-main` directory.
4. In Render, select **New + → Blueprint** and connect that GitHub repository.
5. Render reads `render.yaml` and creates the Django backend, React static frontend, and PostgreSQL database.
6. Open the frontend URL after both services finish deploying. The frontend's `VITE_API_URL` is connected to the backend hostname by the Blueprint.

The backend runs `bash build.sh`, which installs Python requirements, collects static files, and applies migrations. The frontend runs `npm ci && npm run build` from `frontend/` and publishes `dist/`.

## Local development

- Backend: from this folder, install `requirements.txt`, then run `python manage.py runserver`.
- Frontend: run `npm ci` and `npm run dev` from `frontend/`.
- The frontend defaults to `http://127.0.0.1:8000` for local API requests. Set `VITE_API_URL` in the frontend build environment to override it.

## PDF template customization

Administrators can open **Settings → PDF Template** to customize the certificate, receipt, and invoice print views. The settings include paper size, orientation, header layout, colors, font family, logo and watermark visibility, organization and payment details, signature visibility, footer text, and the terms heading.

Save the configuration before using **Print / Save PDF**. Browser print settings still control the final PDF destination and printer-specific margins.

## Data and secrets

- `.env`, the local SQLite database, `.venv`, `node_modules`, Git metadata, and generated build/static output are not included.
- Render's PostgreSQL database starts empty. Existing local SQLite records are not migrated by this packaging step.
- Render generates `DJANGO_SECRET_KEY` and supplies `DATABASE_URL`; do not commit real secrets or local `.env` files.
- Keep the original Finance ZIP as a backup. This archive prepares the project layout and deployment configuration; it does not deploy the project.
