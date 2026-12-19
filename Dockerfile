FROM node:24-alpine

WORKDIR /app

COPY Backend/package*.json ./Backend/
RUN cd Backend && npm ci --omit=dev

COPY Backend ./Backend
COPY frontend ./frontend

WORKDIR /app/Backend
EXPOSE 5000

CMD ["npm", "start"]
