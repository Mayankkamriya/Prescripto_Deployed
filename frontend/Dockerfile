# ---- Prescripto web image: TWO stages ----

# Stage 1 "build": has Node and all the dev tools. Its only job is to produce the static files in /app/dist.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Vite bakes the backend address into the JavaScript AT BUILD TIME (it is not read when the container starts),
# so it has to arrive as a build argument.
ARG VITE_BACKEND_URL
ENV VITE_BACKEND_URL=$VITE_BACKEND_URL
RUN npm run build

# Stage 2 "serve": a fresh tiny image with only nginx and the built files.
# Node, node_modules and the source code of stage 1 are thrown away, so the final image is about 50 MB instead of 1 GB.
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
