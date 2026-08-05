# Deployment Guide

This guide details how to deploy the KSPDB Fault Monitor system to production environments.

## Architecture

The system uses a split-stack architecture for optimal performance and cost-efficiency:
- **Database**: Serverless PostgreSQL (Neon)
- **Backend API**: Node.js Express deployed as a Web Service (Render)
- **Frontend App**: React / Vite deployed to a CDN (Vercel)

## 1. Database (Neon Postgres)
1. Create a project at [Neon.tech](https://neon.tech).
2. Copy the connection string.
3. Locally, export this string as `DATABASE_URL` and run migrations & seed data:
```bash
export DATABASE_URL="postgresql://[user]:[password]@[host]/[dbname]?sslmode=require"
cd backend
npm run migrate up
npm run seed
```

## 2. Backend (Render)
1. Push your code to a GitHub repository.
2. Create a new **Web Service** on [Render.com](https://render.com).
3. Connect your GitHub repository and select the `backend` folder as the Root Directory.
4. **Build Command**: `npm install && npm run build`
5. **Start Command**: `npm run start`
6. **Environment Variables**: Add the following in the Render dashboard:
   - `DATABASE_URL` = `(your neon connection string)`
   - `JWT_SECRET` = `(a secure random string)`
   - `PORT` = `4000` (Render will override this, but good practice)

## 3. Frontend (Vercel)
1. Go to [Vercel.com](https://vercel.com) and click **Add New Project**.
2. Import your GitHub repository.
3. Edit the project settings to set the **Root Directory** to `frontend`.
4. **Framework Preset**: Vite
5. **Build Command**: `npm run build`
6. **Output Directory**: `dist`
7. **Environment Variables**: Add the following:
   - `VITE_API_URL` = `https://your-backend-url.onrender.com` (Use the URL Render gave you in step 2)
8. Click **Deploy**.

## Troubleshooting
- **Missing Data on Frontend**: Ensure `VITE_API_URL` in Vercel exactly matches your Render URL (no trailing slash).
- **Backend Build Fails on Render**: Ensure you set `backend` as the Root Directory so Render knows where to run `npm install`.
- **Database Auth Errors**: Neon connection strings require `sslmode=require`. Ensure this parameter is included in the URL.
