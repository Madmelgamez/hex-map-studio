# Hex Map Studio

A small React/Vite app for viewing public master maps and copying them into a private local editor.

## What users can do
- Open the public gallery
- View a map read-only
- Duplicate a map into their own editor on their device
- Edit only their local copy

## What you can do
- Replace `public/maps.json` with your own published maps
- Deploy the project to GitHub Pages

## Run locally
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
```

## GitHub Pages
This project includes a GitHub Actions workflow in `.github/workflows/deploy.yml`.
When you push to the `main` branch, GitHub will build the app and publish the site.

## Editing public maps
Edit `public/maps.json` and redeploy. Those maps are read-only in the app, so viewers must click **Copy to my editor** to edit their own version.
