FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY package.json ./
RUN npm install --omit=dev || true
COPY . .
# مفيش seed وقت البناء: server.js بيعمل seed أول تشغيل لما الداتابيز تبقى فاضية
# (كده ADMIN_PASSWORD بيتقرا وقت التشغيل مش وقت البناء)
EXPOSE 3000
CMD ["node", "server.js"]
