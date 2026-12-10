# ---- Prescripto API image ----
# alpine = a tiny Linux (about 5 MB), so the image stays small and has less to attack
FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

# Copy ONLY the package files first. Docker caches each step, so "npm ci" is re-run only when the
# dependencies change, not on every code edit. This one ordering trick saves minutes of build time.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Now the source code (the .dockerignore keeps node_modules, .env and uploads out of the image)
COPY . .

# Never run as root inside a container: if the app is ever exploited, the attacker is a limited user
USER node

EXPOSE 5000

# Docker asks this every 30 seconds; "unhealthy" containers can be spotted (and restarted) automatically
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5000/ || exit 1

CMD ["node", "server.js"]
