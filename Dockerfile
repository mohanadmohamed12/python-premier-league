FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json ./
COPY server.js seed.js ./
COPY lib ./lib
COPY public ./public
RUN mkdir -p /app/data && chown -R 1000:1000 /app
USER 1000
ENV PORT=7860
ENV HOST=0.0.0.0
EXPOSE 7860
CMD ["node", "server.js"]
