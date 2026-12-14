# Imagen del servicio de campañas. Node 22 corre TypeScript directo: no hay paso de compilación.
FROM node:22-slim

WORKDIR /app

# Primero las dependencias, para que esa capa se reutilice mientras no cambie el lockfile.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
# Facturas de ejemplo de la semilla del modo simulado.
COPY semilla ./semilla

# El libro, las evidencias y las cuentas de prueba viven en un volumen, fuera de la imagen.
ENV DATOS=/datos PUERTO=4010 NODE_ENV=production
VOLUME /datos
EXPOSE 4010

# Los secretos llegan por variables de entorno al arrancar; la imagen no trae ninguno.
CMD ["node", "src/servidor.ts"]
