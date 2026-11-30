# Build the Vite application with the production API URL, then serve the
# generated static files from a small Nginx image.
FROM node:22-alpine AS build

WORKDIR /app
COPY package*.json ./
RUN npm ci

# Public backend URL used when Coolify does not provide a build argument.
# Override this value in Coolify when the backend domain changes.
ARG VITE_API_URL=http://wx7emdgurfzvrpqvwez7fgbm.162.35.53.26.sslip.io
ENV VITE_API_URL=${VITE_API_URL}

COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS production
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
