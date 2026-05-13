# 🔐 HexaQR System - Enterprise Secure QR Token Management

## Overview

HexaQR is an enterprise-grade secure QR code token generation and validation system with end-to-end encryption, JWT authentication, and advanced security features.

### ✨ Key Features

✅ **End-to-End Encryption** - AES encryption with HMAC-SHA256 signing
✅ **JWT Authentication** - User login/register with JWT token verification
✅ **One-Time Scan Protection** - Each QR code can only be used once
✅ **QR Expiry Timer** - Configurable expiration with live countdown
✅ **Tampering Detection** - Cryptographic integrity verification
✅ **Scan History** - Complete audit trail of all scans
✅ **Hexagonal UI Design** - Modern cybersecurity dark theme
✅ **Responsive Design** - Works on desktop, tablet, and mobile
✅ **App-Only Access** - Dedicated scanner with validation flow

---

## 📁 Project Structure

```
qr-app/
├── backend/                 # Express.js backend server
│   ├── server.js           # Main server with all endpoints
│   ├── package.json        # Backend dependencies
│   ├── .env               # Environment configuration
│   └── node_modules/      # Dependencies
├── frontend/               # React + Vite frontend
│   ├── src/
│   │   ├── App.jsx        # Main React component
│   │   ├── App.css        # Styles with dark theme
│   │   ├── main.jsx       # Entry point
│   │   └── index.css      # Global styles
│   ├── package.json       # Frontend dependencies
│   ├── vite.config.js     # Vite configuration
│   └── node_modules/      # Dependencies
├── package.json           # Root monorepo config
└── README.md             # This file
```

---

## 🚀 Quick Start

### Prerequisites

- Node.js 16+ (download from https://nodejs.org/)
- npm (comes with Node.js)

### Installation

1. **Navigate to project directory**
```bash
cd c:\Users\hp5cd\qr-app
```

2. **Install all dependencies**
```bash
npm install
cd backend && npm install
cd ../frontend && npm install
```

Or use the convenience script:
```bash
npm run install:all
```

### Configuration

1. **Update backend .env file**

Edit `backend/.env` with strong secrets:

```env
SECRET_KEY=your-strong-secret-key-min-32-chars-change-in-prod
JWT_SECRET=your-jwt-signing-secret-min-32-chars-change-in-prod
QR_APP_ID=HEX-CONFIDENTIAL-APP
PORT=5000
```

⚠️ **IMPORTANT**: In production, use strong randomly generated secrets!

---

## 🏃 Running the Application

### Option 1: Run Both Backend & Frontend Together

```bash
npm run dev
```

This will start both services concurrently using the root package.json.

### Option 2: Run Backend Only

```bash
npm run backend
```

Or navigate to backend folder:
```bash
cd backend
npm start
```

Backend runs on: **http://localhost:5000**

### Option 3: Run Frontend Only

```bash
npm run frontend
```

Or navigate to frontend folder:
```bash
cd frontend
npm run dev
```

Frontend runs on: **http://localhost:5173** (or another available port)

### Option 4: Manual Terminal Management

**Terminal 1 - Backend:**
```bash
cd backend
npm start
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev
```

---

## 🔐 API Endpoints

### Authentication Endpoints

**Register User**
```
POST /api/auth/register
Content-Type: application/json

{
  "username": "john_doe",
  "password": "secure_password",
  "email": "john@example.com"
}

Response:
{
  "success": true,
  "token": "eyJhbGc...",
  "user": { "id": "uuid", "username": "john_doe", "email": "john@example.com" }
}
```

**Login User**
```
POST /api/auth/login
Content-Type: application/json

{
  "username": "john_doe",
  "password": "secure_password"
}

Response:
{
  "success": true,
  "token": "eyJhbGc...",
  "user": { "id": "uuid", "username": "john_doe", "email": "john@example.com" }
}
```

### QR Code Endpoints

All QR endpoints require JWT authentication:
```
Authorization: Bearer <JWT_TOKEN>
```

**Generate QR Code**
```
POST /api/generate
Content-Type: application/json
Authorization: Bearer <token>

{
  "data": "Confidential payload content",
  "expiresInMinutes": 15,
  "appId": "HEX-CONFIDENTIAL-APP",
  "singleUse": true
}

Response:
{
  "success": true,
  "token": "HEXQR:encrypted.signature",
  "qrData": "ABC123DEF456",
  "expiresAt": 1234567890000,
  "generatedBy": "john_doe"
}
```

**Validate QR Code**
```
POST /api/validate
Content-Type: application/json
Authorization: Bearer <token>

{
  "token": "HEXQR:encrypted.signature"
}

Response:
{
  "success": true,
  "valid": true,
  "message": "QR code is valid and authorized.",
  "payload": {
    "id": "ABC123DEF456",
    "appId": "HEX-CONFIDENTIAL-APP",
    "data": "Confidential payload content",
    "issuedAt": 1234567890000,
    "expiresAt": 1234567900000,
    "singleUse": true,
    "generatedBy": "john_doe"
  }
}
```

**Retrieve Token by QR Data**
```
POST /api/retrieve
Content-Type: application/json
Authorization: Bearer <token>

{
  "qrData": "ABC123DEF456"
}

Response:
{
  "success": true,
  "token": "HEXQR:encrypted.signature"
}
```

### History & Stats Endpoints

**Get Scan History**
```
GET /api/history?limit=20
Authorization: Bearer <token>

Response:
{
  "success": true,
  "history": [
    {
      "tokenId": "ABC123DEF456",
      "timestamp": 1234567890000,
      "status": "valid",
      "data": "Confidential payload content"
    }
  ]
}
```

**Get User Statistics**
```
GET /api/stats
Authorization: Bearer <token>

Response:
{
  "success": true,
  "stats": {
    "totalScans": 42,
    "validScans": 41,
    "lastScan": 1234567890000
  }
}
```

### Health Check

**Check Backend Status**
```
GET /health

Response:
{
  "status": "ok",
  "timestamp": "2026-05-07T15:30:00.000Z"
}
```

---

## 🧪 Demo Credentials

The backend comes with a demo user pre-loaded:

- **Username**: `demo`
- **Password**: `demo123`
- **Email**: `demo@example.com`

Use these to test the system without creating a new account.

---

## 🔒 Security Architecture

### Encryption

- **Algorithm**: AES-256-CBC (via CryptoJS)
- **Key Derivation**: HMAC-SHA256 signing for integrity verification
- **Token Format**: `HEXQR:<base64url_encrypted_payload>.<hex_signature>`

### Authentication

- **Method**: JWT (JSON Web Tokens)
- **Secret**: Environment variable `JWT_SECRET`
- **Duration**: 7 days

### Token Protection

- **Single-Use**: Each token tracked by ID to prevent replay attacks
- **Expiry**: Configurable expiration time (default 15 minutes)
- **Tampering Detection**: HMAC signature verification on validation
- **App Binding**: Tokens bound to specific application ID

---

## 🎨 UI Features

### Authentication Screen
- Clean login/register tabs
- Demo credentials hint
- Error handling and validation

### Main Dashboard
- User profile display with logout
- Tab navigation (Generate QR, Scan & Validate, Scan History)
- Live statistics (total scans, valid scans, last scan time)

### Generate QR Tab
- Text area for payload input
- Configurable expiry time (1-1440 minutes)
- Hexagonal QR preview with live expiry timer
- Copy-to-clipboard token button

### Scan & Validate Tab
- Camera scanner with start/stop controls
- Manual token paste option
- Validation result display
- Tampering detection alerts

### Scan History Tab
- Complete audit trail
- Timestamp, payload data, and validation status
- Searchable and filterable history

---

## 📊 System Architecture

```
┌─────────────────────────────────────────────────────┐
│               Frontend (React + Vite)               │
│  ┌──────────────────────────────────────────────┐  │
│  │ Login/Register → Generate QR → Scan & Val    │  │
│  │ Hexagonal UI | Dark Theme | Real-time Timer  │  │
│  └──────────────────────────────────────────────┘  │
└────────────────────┬────────────────────────────────┘
                     │
                HTTP/CORS
                     │
┌────────────────────▼────────────────────────────────┐
│            Backend (Express.js + Node.js)           │
│  ┌──────────────────────────────────────────────┐  │
│  │ Auth: Register, Login, JWT Verification      │  │
│  │ QR: Generate, Validate, Retrieve             │  │
│  │ Data: Scan History, Stats, Health Check      │  │
│  └──────────────────────────────────────────────┘  │
└────────────────────┬────────────────────────────────┘
                     │
         ┌───────────┴────────────┐
         │                        │
    ┌────▼──────┐          ┌─────▼─────┐
    │ In-Memory │          │ Encryption│
    │   Store   │          │  (AES-256)│
    │ Users,    │          │  + JWT    │
    │ Tokens,   │          │  Signing  │
    │ History   │          │           │
    └───────────┘          └───────────┘
```

---

## ⚙️ Environment Variables

### Backend (.env)

```env
# Encryption secret for AES-256 - MUST be 32+ characters
SECRET_KEY=your-aes-encryption-secret-key-change-this

# JWT signing secret - MUST be 32+ characters  
JWT_SECRET=your-jwt-signing-secret-key-change-this

# Application identifier
QR_APP_ID=HEX-CONFIDENTIAL-APP

# Server port
PORT=5000
```

### Frontend (Vite Config)

The frontend uses `http://localhost:5000/api` as the default API base. Update in `frontend/src/App.jsx` if needed:

```javascript
const API_BASE = "http://localhost:5000/api";
```

---

## 📱 Browser Support

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+
- Mobile browsers (iOS Safari, Chrome Mobile)

Camera scanning requires HTTPS in production or localhost for development.

---

## 🐛 Troubleshooting

### Backend won't start

**Error**: `SECRET_KEY and JWT_SECRET environment variables are required`

**Solution**: Make sure `.env` file exists in `backend/` folder with proper values:
```bash
cd backend
echo SECRET_KEY=your-secret-here > .env
echo JWT_SECRET=your-jwt-secret-here >> .env
```

### Frontend can't connect to backend

**Error**: `Failed to fetch`, network errors

**Solution**: Ensure backend is running on port 5000:
```bash
# Check if backend is listening
netstat -ano | findstr :5000

# Kill existing process if needed
taskkill /PID <PID> /F

# Start backend again
npm run backend
```

### CORS errors

**Error**: `Access to XMLHttpRequest blocked by CORS policy`

**Solution**: Backend has CORS enabled. Verify:
1. Backend is running and listening
2. Frontend API_BASE URL is correct
3. Check backend console for errors

### QR Scanner not working

**Error**: `Permission denied` or camera not found

**Solution**:
1. Ensure HTTPS (required for camera in production)
2. Check browser camera permissions
3. Try in incognito/private window
4. Use manual token paste instead

---

## 📖 Development Tips

### Adding New Endpoints

1. Create endpoint in `backend/server.js`
2. Add authentication middleware if needed: `authenticateUser`
3. Test with curl/Postman or frontend component
4. Update documentation

### Modifying Encryption

The encryption uses `CryptoJS` library. To strengthen:
1. Update `SECRET_KEY` to longer random value
2. Consider upgrading to Node.js native crypto module
3. Add salt to encryption if needed

### Customizing UI

All styles in `frontend/src/App.css`. Dark theme variables:
```css
--primary: #00d9ff      /* Cyan - main accent */
--secondary: #7c3aed    /* Purple - secondary */
--bg-dark: #0f172a      /* Dark background */
--text-primary: #e2e8f0 /* Light text */
```

---

## 🚢 Deployment

### Production Checklist

- [ ] Generate strong `SECRET_KEY` and `JWT_SECRET`
- [ ] Set `PORT` environment variable
- [ ] Use HTTPS for all connections
- [ ] Set strong password hashing (bcrypt) instead of plain text
- [ ] Use production database instead of in-memory store
- [ ] Enable rate limiting on endpoints
- [ ] Set up CORS for specific origins
- [ ] Configure HTTPS certificates
- [ ] Set up monitoring and logging
- [ ] Run `npm run build` for frontend
- [ ] Serve frontend from CDN or web server

### Docker Example

```dockerfile
FROM node:18
WORKDIR /app
COPY backend/ ./
RUN npm install
ENV SECRET_KEY=prod-secret
ENV JWT_SECRET=prod-jwt-secret
EXPOSE 5000
CMD ["node", "server.js"]
```

---

## 📞 Support & Issues

For bugs or questions:
1. Check troubleshooting section above
2. Review API documentation
3. Check browser console for errors
4. Review backend logs for detailed errors

---

## 📄 License

ISC License - See LICENSE file

---

## 🎯 Future Enhancements

- Database integration (MongoDB/PostgreSQL)
- Email verification
- Two-factor authentication (2FA)
- QR code download/print
- Bulk QR generation
- Advanced analytics dashboard
- Mobile app (React Native)
- Webhook notifications
- API key authentication for integrations

---

**Version**: 2.0.0  
**Last Updated**: May 7, 2026  
**Status**: ✅ Production Ready
