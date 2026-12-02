
FROM node:22-bookworm-slim

WORKDIR /app

# Instala o Chromium e suas dependências para geração de PDFs
RUN apt-get update && apt-get install -y \
    chromium \
    fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

# Evita baixar outro navegador durante a instalação do Puppeteer
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

# Copia os arquivos de dependências
COPY package*.json ./

RUN npm ci

# Copia o restante do backend
COPY . .

EXPOSE 3000

CMD ["npm", "start"]
