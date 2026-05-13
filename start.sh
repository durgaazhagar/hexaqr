#!/bin/bash
# HexaQR System - Quick Start Script
# Run this to set up and start the system

echo "🔐 HexaQR System - Quick Start"
echo "========================================"
echo ""

# Navigate to project
cd c:\Users\hp5cd\qr-app

echo "📦 Installing dependencies..."
npm install >/dev/null 2>&1
cd backend && npm install >/dev/null 2>&1 && cd ..
cd frontend && npm install >/dev/null 2>&1 && cd ..

echo "✅ Dependencies installed"
echo ""

echo "🔑 Checking environment configuration..."
if [ ! -f backend/.env ]; then
    echo "Creating backend/.env..."
    cat > backend/.env << EOF
SECRET_KEY=your-strong-secret-key-32-chars-minimum-change-in-production
JWT_SECRET=your-jwt-secret-key-32-chars-minimum-change-in-production
QR_APP_ID=HEX-CONFIDENTIAL-APP
PORT=5000
EOF
    echo "⚠️  Created backend/.env - Please update with strong secrets!"
fi

echo ""
echo "🚀 Starting HexaQR System..."
echo "========================================"
echo ""
echo "Backend:  http://localhost:5000"
echo "Frontend: http://localhost:5173"
echo ""
echo "Demo credentials: demo / demo123"
echo ""
echo "Press Ctrl+C to stop"
echo ""

# Start both services
npm run dev
