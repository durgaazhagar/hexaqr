require("dotenv").config();
const express = require("express");
const cors = require("cors");
const CryptoJS = require("crypto-js");
const jwt = require("jsonwebtoken");
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcryptjs");
const { User, QRCode, ScanHistory, connectDB, isMongoConnected, memoryOps } = require("./models");

const app = express();
const PORT = process.env.PORT || 5000;

// Security Configuration
const SECRET_KEY = process.env.SECRET_KEY;
const JWT_SECRET = process.env.JWT_SECRET;
const APP_ID = process.env.QR_APP_ID || "HEX-CONFIDENTIAL-APP";

// Validate required secrets on startup
if (!SECRET_KEY || !JWT_SECRET) {
  console.error("❌ ERROR: SECRET_KEY and JWT_SECRET environment variables are required!");
  console.error("Set them before running the server:");
  console.error("  export SECRET_KEY='your-secret-key'");
  console.error("  export JWT_SECRET='your-jwt-secret'");
  process.exit(1);
}

app.use(cors({
  origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

const API_BASE = "/api";

// Connect to database
let mongoConnected = false;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@example.com";

const cleanExpiredQRCodes = async () => {
  try {
    if (mongoConnected) {
      const result = await QRCode.deleteMany({ expiresAt: { $lt: new Date() } });
      if (result.deletedCount > 0) {
        console.log(`🗑️ Removed ${result.deletedCount} expired QR records`);
      }
    } else {
      const expiredKeys = memoryOps.getExpiredQRKeys();
      expiredKeys.forEach((key) => memoryOps.deleteQR(key));
      if (expiredKeys.length > 0) {
        console.log(`🗑️ Removed ${expiredKeys.length} expired in-memory QR records`);
      }
    }
  } catch (error) {
    console.warn("⚠️  Failed to clean expired QR codes:", error.message);
  }
};

connectDB().then(async (connected) => {
  mongoConnected = connected;

  // Create demo and admin accounts when using memory storage or local MongoDB fallback
  try {
    if (mongoConnected) {
      const existingAdmin = await User.findOne({ username: ADMIN_USERNAME });
      if (!existingAdmin) {
        const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 12);
        await new User({
          id: uuidv4(),
          username: ADMIN_USERNAME,
          password: hashedPassword,
          email: ADMIN_EMAIL,
          isAdmin: true
        }).save();
        console.log(`👑 Admin user created: ${ADMIN_USERNAME}/${ADMIN_PASSWORD}`);
      }
    }

    const existingDemo = memoryOps.findUser({ username: "demo" });
    if (!existingDemo) {
      const hashedPassword = await bcrypt.hash("demo123", 12);
      memoryOps.createUser({
        username: "demo",
        password: hashedPassword,
        email: "demo@example.com",
        isAdmin: false
      });
      console.log("👤 Demo user created: demo/demo123");
    }
  } catch (error) {
    console.warn("⚠️  Failed to create starter users:", error.message);
  }

  setInterval(cleanExpiredQRCodes, 5 * 60 * 1000);
  cleanExpiredQRCodes();

  // Start server after database connection
  app.listen(PORT, () => {
    console.log(`✅ Secure HexaQR Backend v2.0 listening on http://localhost:${PORT}`);
    console.log(`📝 API Base: ${API_BASE}`);
    console.log(`🔐 Security: AES Encryption + JWT Authentication + ${mongoConnected ? 'MongoDB' : 'In-Memory Storage'}`);
    console.log(`\n📚 Available Endpoints:`);
    console.log(`  POST ${API_BASE}/auth/register - Register new user`);
    console.log(`  POST ${API_BASE}/auth/login - Login user`);
    console.log(`  POST ${API_BASE}/auth/logout - Logout user`);
    console.log(`  POST ${API_BASE}/generate - Generate QR token (requires auth)`);
    console.log(`  POST ${API_BASE}/validate - Validate QR token (requires auth)`);
    console.log(`  POST ${API_BASE}/retrieve - Retrieve token by QR data (requires auth)`);
    console.log(`  GET ${API_BASE}/history - Get scan history (requires auth)`);
    console.log(`  GET ${API_BASE}/stats - Get user stats (requires auth)`);
    console.log(`  GET ${API_BASE}/admin/dashboard - Admin dashboard (admin only)`);
    console.log(`  GET ${API_BASE}/admin/stats - Admin stats (admin only)`);
    console.log(`  GET ${API_BASE}/admin/logs - Admin logs (admin only)`);
    console.log(`  GET /health - Health check\n`);
  });
}).catch((error) => {
  console.error("❌ Failed to initialize database:", error);
  process.exit(1);
});

// ============== UTILITY FUNCTIONS ==============

function base64UrlEncode(value) {
  const base64 = typeof value === "string" ? value : Buffer.from(value).toString("base64");
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(value) {
  const padding = "===".slice((value.length + 3) % 4);
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + padding;
  return base64;
}

function sign(message) {
  return CryptoJS.HmacSHA256(message, SECRET_KEY).toString(CryptoJS.enc.Hex);
}

function encryptPayload(payload) {
  const text = JSON.stringify(payload);
  const encrypted = CryptoJS.AES.encrypt(text, SECRET_KEY).toString();
  return base64UrlEncode(encrypted);
}

function decryptPayload(cipherBase) {
  try {
    const base64 = base64UrlDecode(cipherBase);
    const bytes = CryptoJS.AES.decrypt(base64, SECRET_KEY);
    const decrypted = bytes.toString(CryptoJS.enc.Utf8);
    if (!decrypted) throw new Error("Decryption failed - empty result");
    return decrypted;
  } catch (error) {
    throw new Error("Unable to decrypt token payload: " + error.message);
  }
}

function buildToken(payload) {
  const cipherBase = encryptPayload(payload);
  const signature = sign(cipherBase);
  return `HEXQR:${cipherBase}.${signature}`;
}

function parseToken(token) {
  if (!token || typeof token !== "string") {
    throw new Error("Token must be a string.");
  }

  if (!token.startsWith("HEXQR:")) {
    throw new Error("Token format is invalid.");
  }

  const tokenBody = token.slice(6);
  const parts = tokenBody.split(".");
  if (parts.length !== 2) {
    throw new Error("Token parts are missing.");
  }

  const [cipherBase, signature] = parts;
  const expectedSignature = sign(cipherBase);
  if (expectedSignature !== signature) {
    throw new Error("Token integrity check failed - tampering detected.");
  }

  const plaintext = decryptPayload(cipherBase);
  return JSON.parse(plaintext);
}

// ============== MIDDLEWARE ==============

function authenticateUser(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, message: "Missing or invalid authorization header" });
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: "Invalid or expired JWT token" });
  }
}

function authenticateAdmin(req, res, next) {
  if (!req.user.isAdmin) {
    return res.status(403).json({ success: false, message: "Admin access required" });
  }
  next();
}

// ============== AUTH ENDPOINTS ==============

app.post(`${API_BASE}/auth/register`, async (req, res) => {
  try {
    const { username, password, email } = req.body || {};

    if (!username || !password || !email) {
      return res.status(400).json({ success: false, message: "Username, password, and email are required" });
    }

    if (mongoConnected) {
      // Check if user exists
      const existingUser = await User.findOne({ $or: [{ username }, { email }] });
      if (existingUser) {
        return res.status(409).json({ success: false, message: "User already exists" });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 12);

      const userId = uuidv4();
      const user = new User({
        id: userId,
        username,
        password: hashedPassword,
        email
      });

      await user.save();
    } else {
      // Memory storage
      const existingUser = memoryOps.findUserByCredentials(username, email);
      if (existingUser) {
        return res.status(409).json({ success: false, message: "User already exists" });
      }

      const hashedPassword = await bcrypt.hash(password, 12);
      memoryOps.createUser({
        username,
        password: hashedPassword,
        email
      });
    }

    const jwtToken = jwt.sign(
      { id: uuidv4(), username, email, isAdmin: false },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    return res.json({
      success: true,
      message: "User registered successfully",
      token: jwtToken,
      user: { username, email }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

app.post(`${API_BASE}/auth/login`, async (req, res) => {
  try {
    const { username, password } = req.body || {};

    if (!username || !password) {
      return res.status(400).json({ success: false, message: "Username and password are required" });
    }

    let user;
    if (mongoConnected) {
      user = await User.findOne({ username });
      if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(401).json({ success: false, message: "Invalid username or password" });
      }

      // Update last login
      user.lastLogin = new Date();
      await user.save();
    } else {
      console.log("Looking for user:", username);
      const availableUserKeys = memoryOps.memoryStorage?.users ? Array.from(memoryOps.memoryStorage.users.keys()) : [];
      console.log("Available users:", availableUserKeys);
      user = memoryOps.findUser({ username });
      console.log("Found user:", user);
      if (!user || !(await bcrypt.compare(password, user.password))) {
        console.log("Password check failed for user:", username);
        return res.status(401).json({ success: false, message: "Invalid username or password" });
      }
    }

    const jwtToken = jwt.sign(
      { id: user.id, username: user.username, email: user.email, isAdmin: user.isAdmin || false },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    return res.json({
      success: true,
      message: "Login successful",
      token: jwtToken,
      user: { id: user.id, username: user.username, email: user.email, isAdmin: user.isAdmin || false }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

app.post(`${API_BASE}/auth/logout`, authenticateUser, (req, res) => {
  try {
    return res.json({ success: true, message: "Logout successful" });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ============== QR GENERATION & VALIDATION ==============

app.post(`${API_BASE}/generate`, authenticateUser, async (req, res) => {
  try {
    const { data, expiresInMinutes = 15, appId = APP_ID, singleUse = true } = req.body || {};

    if (!data || typeof data !== "string") {
      return res.status(400).json({ success: false, message: "Please provide confidential data to encode." });
    }

    if (appId !== APP_ID) {
      return res.status(400).json({ success: false, message: "Application identity is not authorized." });
    }

    const issuedAt = new Date();
    const expiresAt = new Date(issuedAt.getTime() + Number(expiresInMinutes) * 60_000);
    const tokenId = uuidv4().replace(/-/g, "").substring(0, 16).toUpperCase();

    const payload = {
      version: "v2-hex",
      id: tokenId,
      appId,
      data,
      issuedAt: issuedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      nonce: uuidv4().replace(/-/g, ""),
      singleUse: Boolean(singleUse),
      generatedBy: req.user.username,
      checksum: Math.random().toString(36).substring(7)
    };

    // Store in database or memory
    if (mongoConnected) {
      const qrCode = new QRCode({
        id: tokenId,
        appId,
        data,
        issuedAt,
        expiresAt,
        singleUse,
        generatedBy: req.user.username,
        checksum: payload.checksum
      });
      await qrCode.save();
    } else {
      memoryOps.createQR({
        id: tokenId,
        appId,
        data,
        issuedAt,
        expiresAt,
        singleUse,
        generatedBy: req.user.username,
        checksum: payload.checksum,
        isUsed: false
      });
    }

    const token = buildToken(payload);

    return res.json({
      success: true,
      token,
      qrData: tokenId,
      expiresAt: expiresAt.toISOString(),
      appId: payload.appId,
      generatedBy: req.user.username
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

app.post(`${API_BASE}/validate`, authenticateUser, async (req, res) => {
  try {
    const { token } = req.body || {};

    if (!token) {
      return res.status(400).json({ success: false, message: "Token is required for validation." });
    }

    const payload = parseToken(token);
    const tokenId = payload.id;

    let qrCode;
    if (mongoConnected) {
      qrCode = await QRCode.findOne({ id: tokenId });
    } else {
      qrCode = memoryOps.findQR(tokenId);
    }

    if (!qrCode) {
      if (mongoConnected) {
        await ScanHistory.create({
          tokenId,
          userId: req.user.id,
          status: 'tampered',
          data: payload.data,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent')
        });
      } else {
        memoryOps.createScan({
          tokenId,
          userId: req.user.id,
          status: 'tampered',
          data: payload.data
        });
      }

      return res.status(404).json({
        success: false,
        valid: false,
        message: "QR code not found.",
        tampered: true
      });
    }

    // Check if already used
    if (qrCode.isUsed) {
      if (mongoConnected) {
        await ScanHistory.create({
          tokenId,
          userId: req.user.id,
          status: 'reused',
          data: payload.data,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent')
        });
      } else {
        memoryOps.createScan({
          tokenId,
          userId: req.user.id,
          status: 'reused',
          data: payload.data
        });
      }

      return res.status(409).json({
        success: false,
        valid: false,
        message: "This QR has already been scanned. Replay prevented.",
        tampered: false
      });
    }

    // Check app ID
    if (payload.appId !== APP_ID) {
      if (mongoConnected) {
        await ScanHistory.create({
          tokenId,
          userId: req.user.id,
          status: 'tampered',
          data: payload.data,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent')
        });
      } else {
        memoryOps.createScan({
          tokenId,
          userId: req.user.id,
          status: 'tampered',
          data: payload.data
        });
      }

      return res.status(403).json({
        success: false,
        valid: false,
        message: "This QR code does not belong to the authorized application.",
        tampered: true
      });
    }

    // Check expiry
    const now = new Date();
    const expiresAt = mongoConnected ? qrCode.expiresAt : new Date(qrCode.expiresAt);
    if (now > expiresAt) {
      if (mongoConnected) {
        await ScanHistory.create({
          tokenId,
          userId: req.user.id,
          status: 'expired',
          data: payload.data,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent')
        });
      } else {
        memoryOps.createScan({
          tokenId,
          userId: req.user.id,
          status: 'expired',
          data: payload.data
        });
      }

      return res.status(410).json({
        success: false,
        valid: false,
        message: "This QR code has expired.",
        expired: true
      });
    }

    // Mark as used
    if (payload.singleUse) {
      if (mongoConnected) {
        qrCode.isUsed = true;
        qrCode.usedAt = new Date();
        qrCode.usedBy = req.user.username;
        await qrCode.save();
      } else {
        memoryOps.updateQR(tokenId, {
          isUsed: true,
          usedAt: new Date(),
          usedBy: req.user.username
        });
      }
    }

    // Record successful scan
    if (mongoConnected) {
      await ScanHistory.create({
        tokenId,
        userId: req.user.id,
        status: 'valid',
        data: payload.data,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      });
    } else {
      memoryOps.createScan({
        tokenId,
        userId: req.user.id,
        status: 'valid',
        data: payload.data
      });
    }

    return res.json({
      success: true,
      valid: true,
      message: "QR code is valid and authorized.",
      payload: {
        id: payload.id,
        appId: payload.appId,
        data: payload.data,
        issuedAt: payload.issuedAt,
        expiresAt: payload.expiresAt,
        singleUse: payload.singleUse,
        generatedBy: payload.generatedBy
      }
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      valid: false,
      message: error.message,
      tampered: true
    });
  }
});

app.post(`${API_BASE}/retrieve`, authenticateUser, async (req, res) => {
  try {
    const { qrData } = req.body || {};

    if (!qrData) {
      return res.status(400).json({ success: false, message: "QR data is required." });
    }

    let qrCode;
    if (mongoConnected) {
      qrCode = await QRCode.findOne({ id: qrData });
    } else {
      qrCode = memoryOps.findQR(qrData);
    }

    if (!qrCode) {
      return res.status(404).json({ success: false, message: "QR data not found or expired." });
    }

    // Check expiry
    const now = new Date();
    const expiresAt = mongoConnected ? qrCode.expiresAt : new Date(qrCode.expiresAt);
    if (now > expiresAt) {
      if (mongoConnected) {
        await QRCode.deleteOne({ id: qrData });
      } else {
        memoryOps.deleteQR(qrData);
      }
      return res.status(410).json({ success: false, message: "QR data has expired." });
    }

    const payload = {
      version: "v2-hex",
      id: qrCode.id,
      appId: qrCode.appId,
      data: qrCode.data,
      issuedAt: mongoConnected ? qrCode.issuedAt.toISOString() : qrCode.issuedAt,
      expiresAt: mongoConnected ? qrCode.expiresAt.toISOString() : qrCode.expiresAt,
      nonce: uuidv4().replace(/-/g, ""),
      singleUse: qrCode.singleUse,
      generatedBy: qrCode.generatedBy,
      checksum: qrCode.checksum
    };

    return res.json({ success: true, token: buildToken(payload) });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Error retrieving token." });
  }
});

// ============== HISTORY & STATS ==============

app.get(`${API_BASE}/history`, authenticateUser, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;

    let history;
    if (mongoConnected) {
      history = await ScanHistory.find({ userId: req.user.id })
        .sort({ timestamp: -1 })
        .limit(limit);
    } else {
      history = memoryOps.findScans(req.user.id, limit);
    }

    return res.json({
      success: true,
      history: history.map(h => ({
        tokenId: h.tokenId,
        timestamp: mongoConnected ? h.timestamp : h.timestamp,
        status: h.status,
        data: h.data
      }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

app.get(`${API_BASE}/stats`, authenticateUser, async (req, res) => {
  try {
    let history;
    if (mongoConnected) {
      history = await ScanHistory.find({ userId: req.user.id });
    } else {
      history = memoryOps.findScans(req.user.id);
    }

    const validScans = history.filter(h => h.status === 'valid').length;

    return res.json({
      success: true,
      stats: {
        totalScans: history.length,
        validScans,
        lastScan: history.length > 0 ? (mongoConnected ? history[0].timestamp : history[0].timestamp) : null
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ============== ADMIN ENDPOINTS ==============

app.get(`${API_BASE}/admin/dashboard`, authenticateUser, authenticateAdmin, async (req, res) => {
  try {
    let totalUsers, totalQRCodes, totalScans, recentScans;

    if (mongoConnected) {
      totalUsers = await User.countDocuments();
      totalQRCodes = await QRCode.countDocuments();
      totalScans = await ScanHistory.countDocuments();
      recentScans = await ScanHistory.find()
        .sort({ timestamp: -1 })
        .limit(10)
        .populate('userId', 'username');
    } else {
      totalUsers = memoryOps.getUserCount();
      totalQRCodes = memoryOps.getQRCount();
      totalScans = memoryOps.getScanCount();
      recentScans = memoryOps.getAllScans(10);
    }

    return res.json({
      success: true,
      dashboard: {
        totalUsers,
        totalQRCodes,
        totalScans,
        recentScans: recentScans.map(s => ({
          tokenId: s.tokenId,
          user: mongoConnected ? (s.userId?.username || 'Unknown') : 'Unknown',
          timestamp: mongoConnected ? s.timestamp : s.timestamp,
          status: s.status
        }))
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

app.get(`${API_BASE}/admin/stats`, authenticateUser, authenticateAdmin, async (req, res) => {
  try {
    let stats;
    if (mongoConnected) {
      stats = await ScanHistory.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ]);
    } else {
      stats = memoryOps.getScanStats();
    }

    const statusCounts = {};
    if (mongoConnected) {
      stats.forEach(stat => {
        statusCounts[stat._id] = stat.count;
      });
    } else {
      Object.assign(statusCounts, stats);
    }

    return res.json({
      success: true,
      stats: {
        valid: statusCounts.valid || 0,
        expired: statusCounts.expired || 0,
        tampered: statusCounts.tampered || 0,
        reused: statusCounts.reused || 0
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

app.get(`${API_BASE}/admin/logs`, authenticateUser, authenticateAdmin, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 100;

    let logs;
    if (mongoConnected) {
      logs = await ScanHistory.find()
        .sort({ timestamp: -1 })
        .limit(limit)
        .populate('userId', 'username');
    } else {
      logs = memoryOps.getAllScans(limit);
    }

    return res.json({
      success: true,
      logs: logs.map(log => ({
        tokenId: log.tokenId,
        user: mongoConnected ? (log.userId?.username || 'Unknown') : 'Unknown',
        timestamp: mongoConnected ? log.timestamp : log.timestamp,
        status: log.status,
        ipAddress: log.ipAddress || 'N/A',
        userAgent: log.userAgent || 'N/A'
      }))
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// Global error handler
app.use((error, req, res, next) => {
  console.error('Unhandled error:', {
    message: error.message,
    stack: error.stack,
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });

  if (!res.headersSent) {
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// ============== HEALTH CHECK ==============

app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Server will be started after database connection