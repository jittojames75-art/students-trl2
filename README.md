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
- Render's PostgreSQL database is the shared production database. Django applies schema migrations during deploy; it does not delete existing database rows.
- On first connection, the frontend imports browser-cached records into the shared API and merges records by ID. The browser's `localStorage` copy is retained as a recovery copy; records already in PostgreSQL are not removed when importing.
- Existing records in `convosis_local.sqlite3` are separate from browser-cached data. To copy them to the shared PostgreSQL database, set `DATABASE_URL` locally to the Render database's **External Database URL**, then preview and run the insert-only importer:

  ```powershell
  $env:DATABASE_URL = "<Render External Database URL>"
  python manage.py migrate_sqlite_to_shared
  python manage.py migrate_sqlite_to_shared --confirm
  ```

  The preview is read-only. `--confirm` copies only rows whose primary keys are absent in PostgreSQL; it never deletes or replaces rows in either database. Check the reported counts and keep a backup of the SQLite file before importing. Resolve any reported unique-value conflicts manually; the SQLite source remains unchanged.
- Render generates `DJANGO_SECRET_KEY` and supplies `DATABASE_URL`; do not commit real secrets or local `.env` files.
- Keep the original Finance ZIP as a backup. This archive prepares the project layout and deployment configuration; it does not deploy the project.
