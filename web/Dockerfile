FROM node:24-bookworm-slim
WORKDIR /srv
COPY package*.json ./
RUN npm ci
COPY app app
COPY public public
COPY next.config.mjs .
ENV NEXT_TELEMETRY_DISABLED=1 API_URL=http://api:8000
RUN npm run build && npm prune --omit=dev && chown -R node .next
USER node
CMD ["npm","start"]
