#----stage 1: build the react app--------
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY . .

RUN npm run build 

#output goes to /app/dist

#----stage 2: serve with nginx----------------------------------------------------------------

FROM nginx:1.27-alpine

#Remove default nginx static files
RUN rm -rf /usr/share/nginx/html/*

#Copy the build react app

COPY --from=builder /app/dist /usr/share/nginx/html

# Copy our custom Nginx config (proxies /ws and /api to backend)
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]



