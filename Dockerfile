FROM node:24-alpine
WORKDIR /app
COPY index.html server.js ./
# volumes nomeados novos herdam o dono destas pastas
RUN mkdir /data /backup && chown node:node /data /backup
USER node
CMD ["node", "server.js"]
