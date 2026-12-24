# ChessMentor

An AI chess tutoring platform. Status: **M9, ready to release**.

- `frontend/`: React, TypeScript, Vite, Tailwind CSS
- `backend/`: Java 21, Spring Boot, Flyway
- `docker-compose.yml`: PostgreSQL for local development
- `Dockerfile`, `docker-compose.production.yml`: the released app

## Run it

You need Java 21, Node 22.12 or newer, and Docker. Use one terminal each for the backend and frontend.

```powershell
docker compose up -d --wait
```

```powershell
cd backend; .\mvnw.cmd spring-boot:run
```

```powershell
cd frontend; npm install; npm run dev
```

Open http://localhost:5174. The page shows whether the API and database are up.

| Service | Port |
|---|---|
| Frontend | 5174 |
| Backend | 8080 |
| PostgreSQL | 5434 |

## The coach

The Coach tab explains mistakes, gives hints and suggests what to practise. It needs no account, API key or outside service: Stockfish finds the moves in the visitor's browser, and `frontend/src/features/coach/` turns them into words.

- `tactics.ts` works out what a line of moves wins and how: a fork, a skewer, an unprotected piece and so on. It only names what it can check on the board.
- `explain.ts` holds the sentences, the tips, and the puzzles and lessons each kind of mistake leads to.
- `node scripts/check-coach.mjs` in `frontend/` compares what `tactics.ts` recognises with the labels Lichess gave the same puzzles, in under a minute.

The board also points out the best move before it is played, with a short reason from `whyBest` in `explain.ts`: the piece slides to its square and back once (`useMovePreview.ts`), and both squares stay marked. With reduced motion there are only the marks. This starts the engine (about 1.8 MB) on the first visit to the board. The "Show best move" switch turns it off, and the browser remembers that. It stays hidden while the Coach tab is open, where the hints ask the player to find the move.

Every move also gets a category with a badge on its square and in the move list, while you play (as long as the best move or the engine is on) and in a game review. `classify.ts` follows the rules Chess.com publishes: the winning chance a move gives away decides between best, excellent (under 2%), good (5%), inaccuracy (10%), mistake (20%) and blunder. Brilliant is a sound piece sacrifice, great is the only good move, and a miss lets the opponent's mistake go unpunished. Chess.com doesn't publish numbers for those three, so ours are our own and the results can differ. The opening moves in `book.ts` count as book moves.

## Check it

```powershell
cd backend; .\mvnw.cmd verify
```

```powershell
cd frontend; npm run check
```

Backend tests start their own temporary PostgreSQL container, so Docker must be running.

```powershell
cd frontend; npm run e2e
```

This opens the finished app in Edge and goes through the main tasks, the accessibility checks and the security headers. Run both commands above first, because it uses what they build. It starts its own app on port 8090 with an empty database, and removes both afterwards. Set `E2E_BROWSER=chrome` to use Chrome, or `E2E_URL` to test an app that is already running (this creates test accounts there).

## Put it online

The Docker image holds the whole app: the backend also serves the pages. It needs a PostgreSQL 16 database, about 768 MB of memory and an HTTPS address.

**On your own server.** Add a long random `PRODUCTION_DB_PASSWORD` to `.env`, then:

```powershell
docker compose -f docker-compose.production.yml up -d --build --wait
```

If the build can't download anything, your connection may be IPv6-only, which Docker's own network doesn't support. Run `docker build --network host -t chessmentor .` first, then the command above without `--build`.

The app then answers on http://localhost:8081, for that machine only. Put an HTTPS proxy such as Caddy in front of it. The proxy must send `X-Forwarded-For` and `X-Forwarded-Proto`, which Caddy does by itself. Without them, logins aren't limited to HTTPS and everyone shares the same login limit.

**With a hosting service.** Let it build the `Dockerfile`, use `/api/health` as the health check, and set:

| Setting | Value |
|---|---|
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | The database |
| `SPRING_DATASOURCE_URL` | Instead of the first three, if the database needs encryption: `jdbc:postgresql://host:5432/name?sslmode=require` |
| `PORT` | Only if the service doesn't set it itself |

**On Vercel.** Vercel builds the `Dockerfile` by itself. `vercel.json` picks Singapore; keep the database in the same region. Connect a Neon database to the project, which sets the `PG...` values, and add:

| Setting | Value |
|---|---|
| `SPRING_PROFILES_ACTIVE` | `production,vercel` |
| `PORT` | `8080` |

After 5 minutes without visitors Vercel stops the app, so the next visitor waits while it starts. Vercel may also run several copies when it is busy, and each counts login attempts by itself.

**Password reset emails.** ChessMentor sends them through any mail account that supports SMTP. Until these are set, visitors who ask for a reset are told it isn't available yet:

| Setting | Value |
|---|---|
| `SITE_URL` | The site's public address, such as `https://chess.example.com` |
| `MAIL_HOST` | The mail server, for example `smtp.gmail.com` |
| `MAIL_USERNAME`, `MAIL_PASSWORD` | Its login. Gmail needs an [app password](https://myaccount.google.com/apppasswords), not the normal one |
| `MAIL_FROM` | The sender's address, if it isn't the username |
| `MAIL_PORT` | Only if it isn't 587 |

During development the backend writes the reset link to its log instead.

Elsewhere, run a single copy of the app: the limits on logins and sign-ups are kept in its memory.

**Back up the database** regularly, for example once a day:

```powershell
docker compose -f docker-compose.production.yml exec postgres pg_dump -U chessmentor -d chessmentor -Fc -f /tmp/backup.dump; docker compose -f docker-compose.production.yml cp postgres:/tmp/backup.dump .
```

## Database changes

Add a new file such as `backend/src/main/resources/db/migration/V8__add_goals.sql`. Flyway runs it at startup. Never edit a migration that has already been shared. `V1__accounts_and_games.sql` creates the users, games and login session tables, `V2__coach_usage.sql` belongs to an earlier coach and is no longer used, `V3__puzzles.sql` holds puzzles and each user's attempts, `V4__lessons.sql` holds lessons and each user's progress, `V5__openings.sql` holds opening lines and each user's review schedule, `V6__password_resets.sql` holds open password resets, and `V7__chess_com_username.sql` adds the user's Chess.com profile.

Every table with a user's data must have a `user_id` that references `users` with `ON DELETE CASCADE`, so deleting an account removes it.

## Puzzles

The 19,811 puzzles come from the [Lichess puzzle database](https://database.lichess.org/#puzzles), which is in the public domain (CC0). The backend loads them from `backend/src/main/resources/puzzles/puzzles.csv.gz` at its first start.

`frontend/scripts/build-puzzles.mjs` makes that file from a Lichess download; its first 16 MB are enough. A database that already has puzzles is not changed by a new file.

## Lessons

Each file in `backend/src/main/resources/lessons/` is one course. The backend copies them into the database at every start, so to change a lesson, edit its file and restart.

- Raise a lesson's `version` when you add, remove or reorder its steps. Unfinished progress then starts over; completed lessons stay completed.
- Moves are written as `e2e4` or `e7e8q`. The reader plays White.
- `npm test` in `frontend/` checks that every position and move is legal. `node scripts/check-lessons.mjs` there asks Stockfish whether the moves are good, in about half a minute.

## Openings

`backend/src/main/resources/openings/openings.json` holds the opening lines. The backend copies them into the database at every start.

- Moves use standard notation from the start of the game, and the last one belongs to the side the user plays. `reasons` explains each of the user's moves.
- `npm test` in `frontend/` checks that the lines are legal and complete. `node scripts/check-openings.mjs` there asks Stockfish whether any move is a mistake.
- A line played without a mistake comes back after 1, 3, 7, 14, 30, 60 and then 120 days. After a mistake it comes back in 10 minutes and starts again from 1 day. `ReviewSchedule.java` sets these times.

## Progress

The dashboard at `/progress` has no tables of its own. `GET /api/puzzles/progress` works out the rating history and themes from the latest 100 finished puzzles; lessons, openings and games come from their own endpoints. `suggest` in `frontend/src/features/progress/progress.ts` picks the next step.

## Home page

The home page at `/` is a chess player's desk seen from above, where each object opens a part of the site. `frontend/src/features/home/objects.tsx` draws the objects as SVG and HTML, without image files, and the `.paper` class in `index.css` turns the colours around for anything that lies on paper. The board on the desk shows the game as the player left it. The playing board is at `/board`.

## Playing the mentor

`/mentor` is a game against an opponent of the player's own strength. It starts at the rating the player gives, or the one on their Chess.com profile, and moves after each game. `frontend/src/features/mentor/mentor.ts` decides how it plays: a rating sets how far Stockfish looks ahead and how readily the mentor picks a lesser move, so it errs about as often as people of that rating do. It also plays up to 400 points better while it is losing and up to 200 worse once it is clearly winning, which keeps games close. The ratings are estimates: they were tuned by measuring the winning chance given away per move, not by games against rated people. The rating and the current game are kept in the browser.

## Chess.com games

Anyone can paste the link to a public Chess.com profile under My games, or from the button beside the board. `frontend/src/features/chesscom/` reads its ratings and games in the visitor's browser from Chess.com's [public API](https://www.chess.com/news/view/published-data-api), which needs no key. With an account the server remembers the username, and only that. Without one it stays in the browser. Chess.com offers no way to check whose profile it is, and refreshes its data about once a day. `SecurityConfig.java` lists the address the page may read from.

## Board shortcuts

| Key | Action |
|---|---|
| Left / Right | Previous / next move |
| Home / End | First / last move |
| F | Flip the board |
| Ctrl+Z | Undo |

## Third-party engine

Analysis uses the unmodified lite build of [Stockfish.js 19.0.2](https://github.com/nmrugg/stockfish.js/tree/v19.0.2), licensed under GPL-3.0. It runs in its own browser worker. The page footer links to its licence and source, and those links must stay while the engine is shipped.
