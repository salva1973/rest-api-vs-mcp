FROM node:22-alpine

# Update apk packages to reduce vulnerabilities
RUN apk update && apk upgrade
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev
COPY server.js ./
EXPOSE 3000
CMD ["node", "server.js"]