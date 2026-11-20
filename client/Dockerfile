# Stage 1: Compile TypeScript and build React production bundle
FROM node:22-alpine AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: Serve static files + reverse proxy /api to the Gateway node
FROM nginx:alpine

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

ENV GATEWAY_TARGET=http://gateway:3000
ENV NGINX_ENVSUBST_FILTER=GATEWAY_TARGET

EXPOSE 80