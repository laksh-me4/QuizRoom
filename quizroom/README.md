# Quizroom

Quizroom is a public, anonymous multiplayer trivia game. The host opens a room and shares a six-digit code or QR link. Players need only the code and a nickname.

## Run locally

Use Node.js 22.13 or newer in the 22 series, or Node.js 24 LTS. From the project directory:

```sh
npm ci
cp .env.example .env
npm run dev
```

Open the development server on the configured `PORT` and use `/join` for player tabs. The development default is port 3000.

## Upload a custom quiz

From the home page, choose **Host a game** to open host setup at `/host`. Use **Upload questions** on that page. After Quizroom validates the file, check the preview, set the quiz title, and select **Host a game**. Uploads support 1–100 questions, four distinct options per question, and one correct answer. The maximum file size is 5 MB.

- **Excel (.xlsx) and CSV** use a header row with `Question, A, B, C, D, Correct`. Put one question per row and use a letter A–D in the Correct column. Excel reads the first worksheet. You can download the starter CSV beside the uploader.
- **PDF and TXT** use the block below, repeated for each question. Export one-column PDFs with selectable text (up to 40 pages). Image-only or scanned PDFs need OCR before importing.

```text
Question: Which planet is known as the Red Planet?
A: Venus
B: Mars
C: Jupiter
D: Saturn
Correct: B
```

The browser parses the file. The server receives and validates the question data when you host the quiz, then holds it for that game in memory.

To join, type the six-digit code, scan the lobby QR with your phone's Camera app, or choose **Scan QR code** on the join page. The in-app scanner requires HTTPS and camera permission. The phone's Camera app can open the join link directly, with the code filled in.

## Deploy the app

### Vercel frontend and Render game server

Quizroom currently keeps live rooms in one Node process. Deploy the frontend to Vercel and run a single game server on Render. Vercel Functions support WebSockets, but new connections can reach different instances. Running the current in-memory server in Functions would require moving room state into a shared store.

1. Extract the ZIP and push the source to GitHub. Use the folder containing `package.json` and `vercel.json` as the project root on both platforms.
2. On Render, create a **Node Web Service** from that repository. Use `npm ci && npm run build` for the build command, `npm start` for the start command, and `/health` for the health check. Keep one instance and let Render supply `PORT`. Verify the public Render URL plus `/health` returns `{"status":"ok"}`.
3. In Vercel, choose **Add New → Project** and import the same repository. Select **Vite**. The included `vercel.json` sets the build and output folder and serves the join page after a direct visit or refresh.
4. Before deploying the Vercel project, add the Production environment variable `VITE_SERVER_URL` and set it to the Render HTTPS origin, such as `https://quizroom-server.onrender.com`. Use the origin without a path. Deploy and copy the stable Vercel production URL.
5. In Render's **Environment** settings, set `CLIENT_ORIGIN` to that exact Vercel HTTPS origin, such as `https://quizroom.vercel.app`, and apply the change. If you later change `VITE_SERVER_URL`, redeploy Vercel because Vite embeds it during the build.
6. Test the Vercel production URL in an incognito window. Host a game and scan the QR from a phone on mobile data. Refresh the join page and verify another player can still join. Share the Vercel URL with players.

For provider behavior, see [Vercel's WebSocket guidance](https://vercel.com/kb/guide/do-vercel-serverless-functions-support-websocket-connections).

### Recommended first deployment on Render

1. Extract the ZIP. Push the contents of the extracted `quizroom` folder to a Git repository so `package.json` is at the repository root. If you commit the outer folder too, set the service's **Root Directory** to `quizroom`.
2. In Render, choose **New → Web Service**, connect that repository, and select the **Node** runtime. Set build command to `npm ci && npm run build` and start command to `npm start`.
3. Use Node 24 if the host asks for a version. Set the health check path to `/health`. Let Render inject `PORT` and leave `VITE_SERVER_URL` and `CLIENT_ORIGIN` unset for this setup.
4. After deploy, check the service’s public HTTPS URL with `/health` appended. When it returns `{"status":"ok"}`, open the public home page, upload the sample CSV, host a game, and scan the lobby QR from a phone on mobile data.

An upload-only static host cannot run the Node service. If the build reports that it cannot find `package.json`, check the configured root directory. If clients remain on the wake-up screen, check the service logs and `/health`. If `/health` works but the socket is blocked, verify that the service or reverse proxy forwards WebSocket upgrades on `/socket.io/`. If the proxy rewrites Host, set `CLIENT_ORIGIN` to the frontend’s public HTTPS origin.

### Express serves the frontend and backend

Use `npm ci && npm run build` as the build command and `npm start` as the start command. Set your health check path to `/health`. Express binds to all interfaces and uses the host-provided `PORT`.

Leave `VITE_SERVER_URL` and `CLIENT_ORIGIN` blank for a same-origin deployment. The reverse proxy should preserve the public Host header and forward WebSocket upgrades and polling requests on `/socket.io/`. If the proxy rewrites Host, set `CLIENT_ORIGIN` to the public website origin. Visit the public HTTPS URL to host games so QR invites use that public address.

### Separate static frontend and Node backend

1. Set **`VITE_SERVER_URL`** to the public HTTPS origin of the Socket.IO backend before building the static frontend. Publish the generated `dist/` folder. Vite embeds this value at build time, so rebuild when it changes.
2. Set **`CLIENT_ORIGIN`** on the Node backend to the public frontend origin, including the scheme. Use the exact origin without a path. Start the backend with `npm start`, bind it to the injected `PORT`, and keep `/socket.io/` reachable over polling and WebSocket.
3. Configure the static host to rewrite direct visits such as `/join?code=482913` to `/index.html` with HTTP 200. The build includes a `_redirects` rule for hosts that support that format. On other hosts, configure the equivalent SPA rewrite.
4. Serve both origins over HTTPS. Socket.IO uses WSS for HTTPS endpoints and can fall back to polling.

The root `.env.example` lists the frontend and backend variables. Hosting-provider variables can be used directly without a local `.env` file.

## Room lifecycle

- Run **one backend process and one replica**. Every live room and its scores are stored in a shared in-process Map. Rolling deploys, restarts, and sleep that stops the process clear active games and community stats. Scaling across instances requires shared authoritative game state.
- Host controls and player seats use separate, private per-room reconnect tokens. A player joins with a code and nickname, then their browser stores their own token in session storage. Refreshing the same tab can restore their seat, including answers and scores. Host reconnects also use a private room token, without a user account.
- A room closes 60 seconds after the server detects the host disconnect, unless the host has reconnected. A disconnected lobby seat is released after 20 seconds if the game is still in the lobby. During a game, disconnected players can resume their seats.
- Finished rooms expire after 30 minutes. Unfinished rooms expire after 30 minutes without activity. A host can still end a room immediately.
- The server owns the timer and scoring. It validates each response against the current question, accepts one answer per player, and scores based on the time of receipt.
- The Hall of Fame shows the highest scores from the top three finishers of the 12 most recently completed games. The live counters track completed games, successful new seat joins, and accepted answers.

## Post-deployment checklist

- Verify the backend’s `/health` returns HTTP 200 and `{"status":"ok"}`. Open the frontend in a fresh incognito window and confirm it loads without a login prompt.
- Host a room, enter its code in another incognito window, and check that invalid codes, blank nicknames, duplicate nicknames, and late joins show clear errors.
- Scan the QR code with a phone on mobile data. Confirm the public join page opens with the code filled in. Refresh that page and check that it still loads.
- Join with at least five players across incognito tabs and devices on different networks. Start together and check that the roster, countdown, answer reveal, and leaderboard agree across clients.
- Refresh a player tab mid-game and briefly switch the phone offline and back online. Confirm the reconnect banner clears and the player keeps their nickname, score, and locked answer. Refresh the host within 60 seconds and verify the room resumes.
