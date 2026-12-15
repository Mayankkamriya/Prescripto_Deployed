# Running Prescripto with Docker

## Start everything
```
docker compose up --build          # first time (builds the images), add -d to run in the background
docker compose exec backend node scripts/seedDemo.js    # once: adds 12 demo doctors (password for all: doctor123)
```
| What | Address |
|---|---|
| Website | http://localhost:8080 |
| API | http://localhost:5001 |
| Mail inbox (Mailpit) | http://localhost:8025 |
| MongoDB (Compass) | mongodb://localhost:27018 |
| Redis | redis://localhost:6380 |

Needs Docker Desktop running and a `backend/.env` containing `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and the `CLOUDINARY_*` values.
The database address in that file is ignored here: the stack uses its own local MongoDB.

## Everyday commands
```
docker compose ps                  # what is running, and is it healthy
docker compose logs -f backend     # live logs of one service
docker compose exec backend sh     # open a shell inside the running container
docker compose down                # stop and remove containers (data is kept)
docker compose down -v             # ...and ALSO delete the database volume (fresh start)
docker compose up --build backend  # rebuild one service after changing its code or dependencies
docker system df                   # how much disk Docker is using
```

## Files
- `backend/Dockerfile`, `backend/.dockerignore`: the API image
- `frontend/Dockerfile` (two stages), `frontend/nginx.conf`, `frontend/.dockerignore`: the website image
- `docker-compose.yml`: wires the 6 services together
- `backend/scripts/seedDemo.js`: demo data (refuses to run against Atlas)

## After you change code
A container runs the code that was copied into its image, so editing a file on your PC changes nothing by itself.

| You changed | Run (in the project root) | Takes |
|---|---|---|
| Backend code | `docker compose up -d --build backend` | about 4 s |
| Frontend code | `docker compose up -d --build web` | about 15 s |
| Anything, automatically | `docker compose watch` (keep it running in its own terminal) | backend: about 3 s, frontend: about 15 s |

`docker compose watch` copies backend files into the running container and restarts the API on every save.
It rebuilds the website image when `frontend/src`, `frontend/public` or a `package.json` changes.
For fast frontend work (instant hot reload) keep using `npm run dev` instead.

## Redis (shared counters and cache)
The API uses Redis when `REDIS_URL` is set (compose sets it). Without Redis it still works: limits are counted in memory and the cache is skipped.
```
docker compose exec redis redis-cli --scan          # list keys (rl:* limiter, doctors:* cache)
docker compose exec redis redis-cli ttl <key>       # seconds left before a key expires
curl -I "http://localhost:5001/api/doctor/list?limit=3"   # X-Cache: MISS, then HIT (BYPASS = no Redis)
docker compose stop redis                           # the site keeps working, just without the cache
```
Vercel has no Redis, so production keeps the in-memory fallback until a hosted Redis (e.g. Upstash) is added.
