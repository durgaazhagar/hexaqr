const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");

// User Schema
const userSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now },
  lastLogin: { type: Date },
  isAdmin: { type: Boolean, default: false }
});

// QR Code Schema
const qrCodeSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  appId: { type: String, required: true },
  data: { type: String, required: true },
  issuedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  singleUse: { type: Boolean, default: true },
  generatedBy: { type: String, required: true },
  checksum: { type: String },
  isUsed: { type: Boolean, default: false },
  usedAt: { type: Date },
  usedBy: { type: String }
});

// Scan History Schema
const scanHistorySchema = new mongoose.Schema({
  tokenId: { type: String, required: true },
  userId: { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
  status: { type: String, enum: ['valid', 'expired', 'tampered', 'reused'], required: true },
  data: { type: String },
  ipAddress: { type: String },
  userAgent: { type: String }
});

// Models
const User = mongoose.model('User', userSchema);
const QRCode = mongoose.model('QRCode', qrCodeSchema);
const ScanHistory = mongoose.model('ScanHistory', scanHistorySchema);

// In-memory fallback storage
const memoryStorage = {
  users: new Map(),
  qrcodes: new Map(),
  scans: []
};

// Connect to MongoDB
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/hexaqr', {
      serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
      connectTimeoutMS: 5000,
    });
    console.log('✅ MongoDB connected successfully');
    return true;
  } catch (error) {
    console.warn('⚠️  MongoDB connection failed, using in-memory storage:', error.message);
    console.warn('Install MongoDB or use a cloud database for production');
    return false;
  }
};

// Check if MongoDB is connected
const isMongoConnected = () => mongoose.connection.readyState === 1;

// Memory-based operations
const memoryOps = {
  // User operations
  createUser: (userData) => {
    const id = userData.id || uuidv4();
    memoryStorage.users.set(id, { ...userData, id, createdAt: new Date() });
    return memoryStorage.users.get(id);
  },
  findUser: (query) => {
    if (query.id) {
      return memoryStorage.users.get(query.id) || Array.from(memoryStorage.users.values()).find(u => u.id === query.id) || null;
    }
    if (query.username) {
      return Array.from(memoryStorage.users.values()).find(u => u.username === query.username) || null;
    }
    return null;
  },
  findUserByCredentials: (username, email) => {
    return Array.from(memoryStorage.users.values()).find(u => u.username === username || u.email === email) || null;
  },

  // QR operations
  createQR: (qrData) => {
    const id = qrData.id;
    memoryStorage.qrcodes.set(id, qrData);
    return qrData;
  },
  findQR: (id) => memoryStorage.qrcodes.get(id),
  updateQR: (id, updates) => {
    if (memoryStorage.qrcodes.has(id)) {
      memoryStorage.qrcodes.set(id, { ...memoryStorage.qrcodes.get(id), ...updates });
      return memoryStorage.qrcodes.get(id);
    }
    return null;
  },
  deleteQR: (id) => memoryStorage.qrcodes.delete(id),
  getExpiredQRKeys: () => {
    const now = new Date();
    return Array.from(memoryStorage.qrcodes.entries())
      .filter(([, qr]) => new Date(qr.expiresAt) < now)
      .map(([key]) => key);
  },

  // Scan operations
  createScan: (scanData) => {
    memoryStorage.scans.push({ ...scanData, timestamp: new Date() });
    return scanData;
  },
  findScans: (userId, limit = 50) => {
    return memoryStorage.scans
      .filter(s => s.userId === userId)
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, limit);
  },
  getAllScans: (limit = 100) => {
    return [...memoryStorage.scans]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, limit);
  },

  // Stats
  getUserCount: () => memoryStorage.users.size,
  getQRCount: () => memoryStorage.qrcodes.size,
  getScanCount: () => memoryStorage.scans.length,
  getScanStats: () => {
    const stats = {};
    memoryStorage.scans.forEach(scan => {
      stats[scan.status] = (stats[scan.status] || 0) + 1;
    });
    return stats;
  },
  memoryStorage
};

module.exports = { User, QRCode, ScanHistory, connectDB, isMongoConnected, memoryOps };