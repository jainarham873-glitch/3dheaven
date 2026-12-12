# 3DHeaven — Community 3D Model Hub (GitHub Pages + Supabase)

An open-source **3D model community website** powered by **Three.js**, **Supabase GitHub OAuth**, and **GitHub Pages**. Visitors browse lightweight static preview images (zero lag on load), inspect models in 3D on click, download files for free, or **Login with GitHub** to upload models and preview images directly into the repository.

## Features

- **Fast Static Image Gallery**: Cards render lightweight PNG/JPG/WebP preview images (`assets/thumbnails/`). Three.js only loads when a user clicks **Inspect 3D**.
- **Real-Time 3D Studio Viewport**: Inspect `.glb`, `.gltf`, `.obj`, `.stl`, `.fbx`, and `.ply` models with orbit controls, lighting presets (`Studio`, `Warm Sunset`, `Cool Arctic`, `Daylight`), wireframe mode, grid toggle, animation playback, and triangle/vertex stats.
- **2-Step Upload (Model → Preview Image)**: Step 1 picks any 3D/asset file (`.glb`, `.gltf`, `.obj`, `.stl`, `.fbx`, `.ply`, `.blend`, `.zip`, etc.), and Step 2 attaches its preview image.
- **1-Click Login with GitHub via Supabase**: Visitors click **Login with GitHub**, authorize **3DHeaven** on GitHub (just like Discord), and upload directly to GitHub (owners commit to `main`; community contributors open a Pull Request automatically).

---

## 1. Host on GitHub Pages (1 Minute)

1. Create a new repository on [GitHub](https://github.com/new) (for example `3dheaven`).
2. Upload everything from this folder (`index.html`, `styles/`, `js/`, `data/`, `assets/`, `.github/`, `.nojekyll`, `README.md`) to the `main` branch.
3. Go to **Settings → Pages** → **Source**: `Deploy from a branch` → `main` / `/ (root)` → **Save**.
4. Your site is live at `https://your-username.github.io/3dheaven/`!

---

## 2. Connect Your Supabase Project for GitHub Login (3 Minutes, Free)

1. Create a free project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. In **Project Settings → API**, copy your:
   - **Project URL** (e.g. `https://xyzcompany.supabase.co`)
   - **anon public key** (`eyJ...`)
3. In **Authentication → URL Configuration**:
   - Set **Site URL** to `https://your-username.github.io/3dheaven/`
   - Under **Redirect URLs**, add `https://your-username.github.io/3dheaven/` (and `http://127.0.0.1:8787/` if testing locally).
4. In **Authentication → Sign In / Providers → GitHub**:
   - Toggle **GitHub** ON and copy Supabase's **Callback URL** (`https://xyzcompany.supabase.co/auth/v1/callback`).
   - Go to [GitHub OAuth Apps](https://github.com/settings/developers) → **New OAuth App**, paste Supabase's Callback URL as **Authorization callback URL**, and paste the generated **Client ID** and **Client Secret** back into Supabase.
5. Add your Supabase URL, Anon Key, and GitHub `owner/repo` into `data/catalog.json` under `"site"`:
   ```json
   "site": {
     "name": "3DHeaven",
     "tagline": "Open Community 3D Model Hub on GitHub",
     "repo": "your-username/3dheaven",
     "supabaseUrl": "https://xyzcompany.supabase.co",
     "supabaseAnonKey": "YOUR_SUPABASE_ANON_KEY"
   }
   ```
   *(You can also paste them right inside the website's **Login with GitHub → Site Owner Setup** to test immediately!)*

---

## Included Starter Models

- `assets/models/dragon.glb` + `assets/thumbnails/dragon.png` — **Dragon** (`Creatures & Characters`, 28,478 triangles)
- `assets/models/random-city.glb` + `assets/thumbnails/random-city.png` — **Random City** (`Architecture & Cities`, 28,076 triangles)
