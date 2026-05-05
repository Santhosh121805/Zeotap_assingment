@echo off
REM Incident Management System - Setup Script for Windows
REM This script helps set up the development environment

echo.
echo ============================================
echo Incident Management System - Setup
echo ============================================
echo.

REM Check if Docker is installed
docker --version > nul 2>&1
if errorlevel 1 (
    echo ERROR: Docker is not installed or not in PATH
    echo Please install Docker Desktop from https://www.docker.com/
    exit /b 1
)

echo [✓] Docker is installed

REM Check if Docker Compose is installed
docker-compose --version > nul 2>&1
if errorlevel 1 (
    echo ERROR: Docker Compose is not installed
    echo Please install Docker Compose
    exit /b 1
)

echo [✓] Docker Compose is installed

REM Create env files if they don't exist
if not exist "backend\.env" (
    echo [*] Creating backend\.env...
    copy "backend\.env.example" "backend\.env"
    echo [✓] Backend environment created
)

if not exist "frontend\.env.local" (
    echo [*] Creating frontend\.env.local...
    copy "frontend\.env.example" "frontend\.env.local"
    echo [✓] Frontend environment created
)

echo.
echo ============================================
echo Setup Complete!
echo ============================================
echo.
echo Available commands:
echo   docker-compose up -d        - Start all services
echo   docker-compose logs -f      - View logs
echo   docker-compose down         - Stop all services
echo.
echo   cd backend   ^&^& npm run dev  - Start backend only
echo   cd frontend  ^&^& npm run dev  - Start frontend only
echo.
echo Services will be available at:
echo   Frontend: http://localhost:5173
echo   Backend API: http://localhost:3001
echo.
