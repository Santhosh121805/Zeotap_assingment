#!/bin/bash
# Incident Management System - Setup Script for Linux/macOS
# This script helps set up the development environment

echo ""
echo "============================================"
echo "Incident Management System - Setup"
echo "============================================"
echo ""

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "ERROR: Docker is not installed"
    echo "Please install Docker from https://www.docker.com/"
    exit 1
fi

echo "[✓] Docker is installed"

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo "ERROR: Docker Compose is not installed"
    echo "Please install Docker Compose"
    exit 1
fi

echo "[✓] Docker Compose is installed"

# Create env files if they don't exist
if [ ! -f "backend/.env" ]; then
    echo "[*] Creating backend/.env..."
    cp "backend/.env.example" "backend/.env"
    echo "[✓] Backend environment created"
fi

if [ ! -f "frontend/.env.local" ]; then
    echo "[*] Creating frontend/.env.local..."
    cp "frontend/.env.example" "frontend/.env.local"
    echo "[✓] Frontend environment created"
fi

echo ""
echo "============================================"
echo "Setup Complete!"
echo "============================================"
echo ""
echo "Available commands:"
echo "  docker-compose up -d        - Start all services"
echo "  docker-compose logs -f      - View logs"
echo "  docker-compose down         - Stop all services"
echo ""
echo "  cd backend   && npm run dev  - Start backend only"
echo "  cd frontend  && npm run dev  - Start frontend only"
echo ""
echo "Services will be available at:"
echo "  Frontend: http://localhost:5173"
echo "  Backend API: http://localhost:3001"
echo ""
