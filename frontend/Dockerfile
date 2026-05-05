# Frontend Dockerfile for Incident Management System
# Multi-stage build for optimized image
# Base image: node:20-alpine

# Stage 1: Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./

# Install dependencies including dev dependencies for build
RUN npm install --legacy-peer-deps

# Copy all source files and configuration
COPY . .

# Build the Vite application
RUN npm run build

# Stage 2: Serve stage
FROM node:20-alpine

WORKDIR /app

# Install dumb-init and python for potential build tools
RUN apk add --no-cache dumb-init

# Copy package files
COPY package.json package-lock.json ./

# Install only production dependencies
RUN npm install --omit=dev --legacy-peer-deps && npm cache clean --force

# Copy built application from builder stage
COPY --from=builder /app/dist ./dist

# Expose port
EXPOSE 5173

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]

# Start the preview server
CMD ["npm", "run", "preview"]
