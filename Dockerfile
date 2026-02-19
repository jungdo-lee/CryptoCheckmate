FROM node:20-slim

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm install

# Copy source files
COPY . .

# Run seller.ts with tsx
CMD ["npx", "tsx", "seller.ts"]
