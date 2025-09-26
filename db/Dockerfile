FROM node:22-alpine

WORKDIR /app
COPY package.json seed.js ./
RUN npm install --omit=dev
CMD ["node", "seed.js"]