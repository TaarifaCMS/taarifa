FROM node:24-alpine

ENV NODE_ENV=production

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --chown=node:node . .

RUN mkdir -p /app/logs /app/public/media/images /app/public/media/files /app/public/media/audio /app/public/media/docs /app/public/media/videos /app/public/media/vectors /app/.builtin-seed/modules /app/.builtin-seed/themes \
  && cp -r /app/modules/. /app/.builtin-seed/modules/ \
  && cp -r /app/themes/. /app/.builtin-seed/themes/ \
  && chown -R node:node /app/logs /app/public/media /app/modules /app/themes /app/.builtin-seed

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "bin/www.js"]
