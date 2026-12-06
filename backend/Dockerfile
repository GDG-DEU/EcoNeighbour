FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY prisma ./prisma
RUN npm run db:generate

COPY . .

EXPOSE 5000

CMD ["sh", "-c", "npm run db:push && npm run dev"]
