# Setup guide: Route 53 console clone

This guide takes you from the zip file to a live demo link, in four parts:

1. Run the app on your computer (about 15 minutes).
2. Put the code on GitHub (about 10 minutes).
3. Put the backend online with Railway (about 10 minutes).
4. Put the frontend online with Vercel (about 10 minutes).

Do the parts in order. Each part ends with a check, so you know it worked before you move on.

The app has two halves that run as separate programs:

- **Backend** (`backend/` folder): Python, FastAPI and a SQLite database file. It serves the data at `/api/...`.
- **Frontend** (`frontend/` folder): Next.js. It serves the web pages and forwards every `/api/...` request to the backend.

Sign in to the app with username **`demo`** and password **`demo1234`**.

---

## Part 1: Run the app on your computer

### 1.1 Install the tools

Install these 4 tools once. If you already have one, skip it.

| Tool | What it is for | How to install |
|------|----------------|----------------|
| **Git** | Version control, needed for GitHub | Download from https://git-scm.com/downloads |
| **Node.js 22 or newer** | Runs the frontend | Download the "LTS" version from https://nodejs.org |
| **pnpm** | Installs the frontend packages | After Node.js is installed, run `npm install -g pnpm` |
| **uv** | Installs Python 3.13 and the backend packages | macOS or Linux: `curl -LsSf https://astral.sh/uv/install.sh \| sh`<br>Windows (PowerShell): `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 \| iex"` |

You do not need to install Python yourself: `uv` downloads the right version.

Close and reopen your terminal after installing, then check that every tool answers with a version number:

```bash
git --version
node --version      # must be v22 or higher
pnpm --version
uv --version
```

### 1.2 Unzip the project

1. Unzip the file to a folder you can find easily, for example your Desktop.
2. Open a terminal in that folder. It is the folder that contains `README.md`, `backend` and `frontend`. Every command in this guide starts from this folder, which the guide calls the **project folder**.
3. If any of these folders exist, delete them. They belong to the sender's computer and will not work on yours. They are rebuilt in the next steps.
   - `frontend/node_modules`
   - `frontend/.next`
   - `backend/.venv`

### 1.3 Start the backend

In the terminal, from the project folder:

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload
```

- `uv sync` installs Python 3.13 and the packages. The first run takes a minute.
- The last command starts the backend. Leave this terminal open; the backend stops when you close it.

**Check:** open http://127.0.0.1:8000/api/health in your browser. It shows `{"status":"ok"}`.

On first start the backend creates the database file `backend/route53.db` and fills it with 3 sample hosted zones.

### 1.4 Start the frontend

Open a **second** terminal in the project folder, then run:

```bash
cd frontend
pnpm install
pnpm dev
```

Leave this terminal open as well.

**Check:** open http://localhost:3000. You see the sign-in page. Sign in with `demo` / `demo1234`, and the "Hosted zones" list shows 3 zones.

Use `localhost`, not `127.0.0.1`, for the frontend address. The development server does not load the page scripts for `127.0.0.1`.

### 1.5 Run the tests (optional)

Stop both servers first (press `Ctrl+C` in each terminal).

```bash
# Backend: 114 tests
cd backend
uv run pytest --cov=app

# Frontend: 10 end-to-end browser tests. They start their own servers.
cd ../frontend
pnpm exec playwright install chromium     # first time only
pnpm exec playwright test
```

The browser tests need macOS or Linux. On Windows, run them in WSL or Git Bash, because the test set-up uses the `rm` command.

---

## Part 2: Put the code on GitHub

You need a free GitHub account: sign up at https://github.com if you don't have one.

The easiest way to upload is the GitHub command-line tool, `gh`.

### 2.1 Install and sign in to `gh`

1. Install it from https://cli.github.com.
2. Run `gh auth login` and answer the questions:
   - GitHub.com
   - HTTPS
   - Login with a web browser
3. Copy the one-time code it shows, then paste it in the browser page that opens.

### 2.2 Tell Git who you are (first time only)

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

### 2.3 Upload the project

From the project folder:

```bash
git init
git add -A
git commit -m "Route 53 console clone"
git branch -M main
gh repo create route53-clone --public --source=. --remote=origin --push
```

What to expect:

- `git init` prints "Reinitialized existing Git repository" if the zip already contains the history. That is fine.
- `git commit` may print "nothing to commit". That is also fine.
- You can replace `route53-clone` with any repository name you like.
- `--public` lets reviewers open the repository without an invitation. If you use `--private` instead, invite each reviewer under the repository's **Settings → Collaborators**.

The database file, `node_modules` and `.venv` are not uploaded: the `.gitignore` files exclude them.

**Check:** run `gh repo view --web`. The repository opens in your browser and shows the `backend` and `frontend` folders.

---

## Part 3: Put the backend online (Railway)

Railway runs the backend from the `backend/Dockerfile`. It also gives the backend a **volume**: a disk that keeps the SQLite database when the app restarts or is redeployed. Without a volume, every change made in the demo would be lost on each deploy.

Railway's free trial is enough for a demo. Keeping the backend running after the trial needs a paid plan; check https://railway.com/pricing.

1. Go to https://railway.com and sign in with your GitHub account.
2. Click **New Project → Deploy from GitHub repo**, and select your repository. If Railway asks for permission to see your repositories, allow it.
3. The first build fails or builds the wrong folder. That is expected; the next step fixes it. Click the service (the box on the canvas), open **Settings**, and set **Root Directory** to `/backend`. Railway then finds the `Dockerfile` there.
4. Open the **Variables** tab and add these 3 variables:

   | Name | Value |
   |------|-------|
   | `DATABASE_URL` | `sqlite:////data/route53.db` (4 slashes: it is the absolute path `/data/route53.db`) |
   | `COOKIE_SECURE` | `true` |
   | `PORT` | `8000` |

   Optional: set `DEMO_PASSWORD` to change the sign-in password. The username stays `demo`, unless you also set `DEMO_USERNAME`.
5. Add the volume: right-click the service on the canvas, or press `Ctrl+K` / `Cmd+K` and type "volume". Choose **Add Volume** for this service, and set the **Mount path** to `/data`.
6. In **Settings → Networking**, click **Generate Domain**. If it asks for a port, enter `8000`. Copy the address it gives, which looks like `https://something.up.railway.app`.
7. Wait for the deploy to show **Active** (or "Success"). If it doesn't redeploy by itself after your changes, click **Deploy** or **Redeploy**.

**Check:** open `https://<your-railway-address>/api/health`. It shows `{"status":"ok"}`. The API documentation is at `https://<your-railway-address>/docs`.

---

## Part 4: Put the frontend online (Vercel)

1. Go to https://vercel.com and sign up with your GitHub account. The free "Hobby" plan is enough.
2. Click **Add New → Project**, then **Import** your repository.
3. Next to **Root Directory**, click **Edit** and choose `frontend`. Vercel detects **Next.js** by itself.
4. Open **Environment Variables** and add these 2:

   | Name | Value |
   |------|-------|
   | `BACKEND_URL` | Your Railway address from Part 3, for example `https://something.up.railway.app`. No `/` at the end. |
   | `ENABLE_EXPERIMENTAL_COREPACK` | `1` (makes Vercel use the pnpm version the project asks for) |

5. Click **Deploy** and wait about 2 minutes.

**Check:** open the address Vercel gives, which looks like `https://route53-clone.vercel.app`. Sign in with `demo` / `demo1234`. Then create a hosted zone, reload the page, and confirm that the zone is still there.

That Vercel address is the **hosted demo link**.

`BACKEND_URL` is built into the frontend during deployment. If you change it later, open the project's **Deployments** tab and choose **Redeploy**.

### 4.1 Add the demo link to the README

1. Open `README.md`.
2. Replace `_add the hosted link here after deployment_` with your Vercel address.
3. Upload the change:

```bash
git add README.md
git commit -m "Add demo link"
git push
```

Railway and Vercel both redeploy by themselves after every `git push` to `main`.

---

## Troubleshooting

| Problem | Cause and fix |
|---------|---------------|
| `command not found: uv` (or `pnpm`, `gh`) | Close and reopen the terminal after installing. On Windows, open a new PowerShell window. |
| `address already in use` when starting a server | Another program uses port 8000 or 3000. Close it, or use another port: `uv run uvicorn app.main:app --port 8001` with `BACKEND_URL=http://127.0.0.1:8001 pnpm dev`. |
| Locally, the page loads but buttons and forms do nothing | You opened `127.0.0.1:3000`. Use http://localhost:3000. |
| Locally, sign-in returns you to the sign-in page | `COOKIE_SECURE` is set to `true` on your computer. Leave it unset locally: it is only for HTTPS. |
| Online, sign-in fails or pages show errors | Check `BACKEND_URL` in Vercel: it must be the full Railway address starting with `https://`, with no `/` at the end. Fix it, then **Redeploy**. Also check `https://<railway-address>/api/health`. |
| Vercel build fails with a pnpm version error | Make sure `ENABLE_EXPERIMENTAL_COREPACK` is set to `1`, then redeploy. |
| Railway build says no Dockerfile found | The Root Directory is not `/backend`. |
| Online data disappears after a redeploy | The volume is missing or not mounted at `/data`, or `DATABASE_URL` is not `sqlite:////data/route53.db` (4 slashes). |

For more detail on the code, the database schema and the API, see `README.md`.
