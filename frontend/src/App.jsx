import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import QrScanner from "qr-scanner";
import { QRCodeCanvas } from "qrcode.react";
import "./App.css";

const API_BASE = "http://localhost:5000/api";
const DEFAULT_APP_ID = "HEX-CONFIDENTIAL-APP";
const QR_PREFIX = "HEXQR:";

// Secure Hexagonal QR Code Component
const HexaQRCode = ({ value, size = 512 }) => {
  const qrSize = size - 96;
  return (
    <div className="qr-hexagon" style={{ width: size, height: size, position: "relative" }}>
      <div className="qr-hexagon-inner" style={{
        position: "absolute",
        inset: "16px",
        background: "#ffffff",
        borderRadius: "24px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        boxShadow: "inset 0 0 0 1px rgba(0, 217, 255, 0.12)"
      }}>
        {value ? (
          <QRCodeCanvas
            value={QR_PREFIX + value}
            size={qrSize}
            bgColor="#ffffff"
            fgColor="#000000"
            level="H"
            includeMargin={true}
            renderAs="canvas"
            style={{ width: "100%", height: "100%" }}
          />
        ) : (
          <div style={{ color: "#00d9ff", fontWeight: 700 }}>Generating QR…</div>
        )}
      </div>
      <div style={{
        position: "absolute",
        bottom: 14,
        left: "50%",
        transform: "translateX(-50%)",
        color: "#00d9ff",
        fontWeight: 700,
        fontSize: "0.85rem",
        letterSpacing: "0.2em"
      }}>
        HEXAQR
      </div>
    </div>
  );
};

// Timer component for QR expiry
const ExpiryTimer = ({ expiresAt }) => {
  const [timeLeft, setTimeLeft] = useState(0);

  useEffect(() => {
    const updateTimer = () => {
      const now = Date.now();
      const remaining = Math.max(0, expiresAt - now);
      setTimeLeft(remaining);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [expiresAt]);

  const minutes = Math.floor(timeLeft / 60000);
  const seconds = Math.floor((timeLeft % 60000) / 1000);

  return (
    <div className={`expiry-timer ${timeLeft < 60000 ? "critical" : ""}`}>
      ⏱️ {minutes}:{seconds.toString().padStart(2, "0")}
    </div>
  );
};

const parseJwt = (jwtToken) => {
  try {
    const base64Url = jwtToken.split('.')[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => `%${('00' + c.charCodeAt(0).toString(16)).slice(-2)}`)
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
};

// Main App Component
export default function App() {
  // Auth State
  const [isLoggedIn, setIsLoggedIn] = useState(!!localStorage.getItem("jwtToken"));
  const [currentUser, setCurrentUser] = useState(localStorage.getItem("username") || "");
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ username: "demo", password: "demo123", email: "" });
  const [authError, setAuthError] = useState("");

  // Main App State
  const [appMode, setAppMode] = useState("generate");
  const [message, setMessage] = useState("Confidential access token for secure app.");
  const [expiresIn, setExpiresIn] = useState(15);
  const [token, setToken] = useState("");
  const [qrData, setQrData] = useState("");
  const [expiresAt, setExpiresAt] = useState(null);
  const [manualToken, setManualToken] = useState("");
  const [validation, setValidation] = useState(null);
  const [scannerStatus, setScannerStatus] = useState("stopped");
  const [scannerError, setScannerError] = useState("");
  const [cameraDevices, setCameraDevices] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState(null);
  const [cameraFile, setCameraFile] = useState(null);
  const [history, setHistory] = useState([]);
  const [stats, setStats] = useState(null);
  const [adminStats, setAdminStats] = useState(null);
  const [adminLogs, setAdminLogs] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState({ auth: false, generate: false, validate: false, history: false, admin: false });
  const qrScannerRef = useRef(null);

  // Get JWT Token
  const getAuthHeader = () => ({
    headers: { Authorization: `Bearer ${localStorage.getItem("jwtToken")}` }
  });

  // ============ AUTH HANDLERS ============

  const handleLogin = async () => {
    setAuthError("");
    setLoading((prev) => ({ ...prev, auth: true }));
    try {
      console.log('Attempting login to:', `${API_BASE}/auth/login`);
      const response = await axios.post(`${API_BASE}/auth/login`, {
        username: authForm.username,
        password: authForm.password
      });
      localStorage.setItem("jwtToken", response.data.token);
      localStorage.setItem("username", response.data.user.username);
      setCurrentUser(response.data.user.username);
      setIsAdmin(response.data.user.isAdmin);
      setIsLoggedIn(true);
      setAuthForm({ username: "", password: "", email: "" });
      setAuthError("");
      setLoading((prev) => ({ ...prev, auth: false }));
      loadHistory();
      loadStats();
    } catch (error) {
      console.error('Login error:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status,
        url: error.config?.url
      });
      setAuthError(error.response?.data?.message || error.message);
      setLoading((prev) => ({ ...prev, auth: false }));
    }
  };

  const handleRegister = async () => {
    setAuthError("");
    if (!authForm.email) {
      setAuthError("Email is required");
      return;
    }
    setLoading((prev) => ({ ...prev, auth: true }));
    try {
      const response = await axios.post(`${API_BASE}/auth/register`, {
        username: authForm.username,
        password: authForm.password,
        email: authForm.email
      });
      localStorage.setItem("jwtToken", response.data.token);
      localStorage.setItem("username", response.data.user.username);
      setCurrentUser(response.data.user.username);
      setIsAdmin(response.data.user.isAdmin);
      setIsLoggedIn(true);
      setAuthForm({ username: "", password: "", email: "" });
      setAuthError("");
      setLoading((prev) => ({ ...prev, auth: false }));
      loadHistory();
      loadStats();
    } catch (error) {
      setAuthError(error.response?.data?.message || error.message);
      setLoading((prev) => ({ ...prev, auth: false }));
    }
  };

  const handleLogout = async () => {
    try {
      await axios.post(`${API_BASE}/auth/logout`, {}, getAuthHeader());
    } catch (error) {
      console.error("Logout error:", error);
    }
    localStorage.removeItem("jwtToken");
    localStorage.removeItem("username");
    setIsLoggedIn(false);
    setIsAdmin(false);
    setCurrentUser("");
    setHistory([]);
    setStats(null);
    setAdminStats(null);
    setAdminLogs([]);
    setToken("");
    setQrData("");
    setValidation(null);
    stopScanner();
  };

  const handleSessionInvalid = (message) => {
    setAuthError(message);
    handleLogout();
  };

  // ============ QR HANDLERS ============

  const generateToken = async () => {
    setValidation(null);
    setScannerError("");
    setLoading((prev) => ({ ...prev, generate: true }));
    try {
      console.log('Generating token, API call to:', `${API_BASE}/generate`);
      const response = await axios.post(
        `${API_BASE}/generate`,
        {
          data: message,
          expiresInMinutes: Number(expiresIn),
          appId: DEFAULT_APP_ID,
          singleUse: true
        },
        getAuthHeader()
      );

      setToken(response.data.token);
      setManualToken(response.data.token);
      setQrData(response.data.qrData);
      setExpiresAt(new Date(response.data.expiresAt).getTime());
      setLoading((prev) => ({ ...prev, generate: false }));
      loadHistory();
      loadStats();
    } catch (error) {
      console.error('Generate token error:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status,
        url: error.config?.url
      });
      setScannerError(error.response?.data?.message || error.message);
      setToken("");
      setLoading((prev) => ({ ...prev, generate: false }));
    }
  };

  const validateToken = async (payloadToken) => {
    if (!payloadToken) {
      setValidation({ success: false, message: "Enter or scan a token to validate." });
      return;
    }
    setLoading((prev) => ({ ...prev, validate: true }));

    try {
      const response = await axios.post(
        `${API_BASE}/validate`,
        { token: payloadToken },
        getAuthHeader()
      );
      setValidation(response.data);
      setScannerError("");
      if (response.data.success) loadHistory();
    } catch (error) {
      const errorMsg = error.response?.data?.message || error.message;
      setValidation({
        success: false,
        message: errorMsg,
        tampered: error.response?.data?.tampered || false
      });
    } finally {
      setLoading((prev) => ({ ...prev, validate: false }));
    }
  };

  const onScanSuccess = async (decodedText) => {
    stopScanner();
    const normalized = decodedText?.trim();
    if (!normalized || !normalized.startsWith(QR_PREFIX)) {
      setScannerError("Only HexaQR app codes are accepted.");
      return;
    }

    const tokenValue = normalized.slice(QR_PREFIX.length);
    if (!tokenValue) {
      setScannerError("Scanned QR code is missing the secure token identifier.");
      return;
    }

    // If the scanned QR value is only the stored QR ID, retrieve the full secure token.
    if (!tokenValue.includes(".")) {
      try {
        const retrieveResponse = await axios.post(
          `${API_BASE}/retrieve`,
          { qrData: tokenValue },
          getAuthHeader()
        );
        if (retrieveResponse.data.success) {
          setManualToken(retrieveResponse.data.token);
          await validateToken(retrieveResponse.data.token);
          return;
        }
      } catch (error) {
        setScannerError(error.response?.data?.message || "Unable to retrieve the secure token from the backend.");
        return;
      }
    }

    setManualToken(normalized);
    await validateToken(normalized);
  };

  const onScanError = (errorMessage) => {
    setScannerError(errorMessage);
  };

  const getCameraDevices = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((device) => device.kind === "videoinput");
    } catch (error) {
      return [];
    }
  };

  const findPreferredCameraId = (devices = []) => {
    if (!devices.length) return null;
    const backCamera = devices.find((device) => /back|rear|environment|wide/i.test(device.label));
    return backCamera?.deviceId || devices[0]?.deviceId;
  };

  const checkCameraSupport = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Your browser does not support camera access. Use HTTPS or localhost and allow camera permissions.");
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((track) => track.stop());
      return true;
    } catch (error) {
      throw error;
    }
  };

  const startScanner = async () => {
    if (qrScannerRef.current) return;
    setScannerError("");
    setScannerStatus("starting");

    try {
      await checkCameraSupport();
      const devices = await getCameraDevices();
      setCameraDevices(devices);
      const preferredCameraId = findPreferredCameraId(devices);
      const cameraId = selectedCameraId || preferredCameraId;
      if (!selectedCameraId && cameraId) {
        setSelectedCameraId(cameraId);
      }

      const videoElement = document.getElementById("scanner");
      if (!videoElement) {
        throw new Error("Scanner video element not found");
      }

      const qrScanner = new QrScanner(
        videoElement,
        async (result) => {
          await onScanSuccess(result.data);
        },
        {
          onDecodeError: (error) => {
            // Only show errors for actual scanning issues, not normal "no QR found"
            if (error !== QrScanner.NO_QR_CODE_FOUND) {
              console.warn("QR decode error:", error);
            }
          },
          highlightScanRegion: true,
          highlightCodeOutline: true,
          returnDetailedScanResult: true
        }
      );

      qrScannerRef.current = qrScanner;

      // Set camera if specified
      if (cameraId) {
        await qrScanner.setCamera(cameraId);
      }

      await qrScanner.start();
      setScannerStatus("running");
    } catch (error) {
      const message = error?.message || "Unable to start camera scanner.";
      setScannerError(
        message.includes("NotReadableError") || message.includes("NotAllowedError")
          ? "Camera access denied or unavailable. Allow camera permissions and reload the page."
          : message.includes("OverconstrainedError")
          ? "No compatible camera found. Try another device or use the image upload fallback."
          : "Unable to start camera scanner. Ensure you are using HTTPS/localhost and allow camera access."
      );
      setScannerStatus("stopped");
      if (qrScannerRef.current) {
        try {
          await qrScannerRef.current.stop();
        } catch (clearError) {
          console.warn("Failed to stop scanner after error", clearError);
        }
        qrScannerRef.current = null;
      }
    }
  };

  const switchCamera = async () => {
    if (!cameraDevices.length) {
      setScannerError("No camera devices found to switch.");
      return;
    }
    const nextIndex = cameraDevices.findIndex((device) => device.deviceId === selectedCameraId) + 1;
    const nextCamera = cameraDevices[nextIndex % cameraDevices.length];
    setSelectedCameraId(nextCamera.deviceId);
    setScannerError("");
    if (scannerStatus === "running" && qrScannerRef.current) {
      try {
        await qrScannerRef.current.setCamera(nextCamera.deviceId);
      } catch (error) {
        setScannerError("Failed to switch camera: " + error.message);
      }
    }
  };

  const retryScanner = async () => {
    await stopScanner();
    setScannerStatus("retrying");
    setScannerError("");
    await startScanner();
  };

  const scanImageFile = async (file) => {
    if (!file) return;
    setScannerError("");
    setLoading((prev) => ({ ...prev, validate: true }));

    try {
      // Create image element for preprocessing
      const img = new Image();
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = URL.createObjectURL(file);
      });

      // Preprocessing: resize and enhance contrast
      const maxSize = 800;
      let { width, height } = img;

      if (width > height) {
        if (width > maxSize) {
          height = (height * maxSize) / width;
          width = maxSize;
        }
      } else {
        if (height > maxSize) {
          width = (width * maxSize) / height;
          height = maxSize;
        }
      }

      canvas.width = width;
      canvas.height = height;
      ctx.drawImage(img, 0, 0, width, height);

      // Apply basic image enhancement
      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;

      // Simple contrast enhancement
      for (let i = 0; i < data.length; i += 4) {
        // Convert to grayscale and enhance contrast
        const gray = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
        const enhanced = Math.min(255, Math.max(0, (gray - 128) * 1.2 + 128));
        data[i] = data[i + 1] = data[i + 2] = enhanced;
      }

      ctx.putImageData(imageData, 0, 0);

      // Try scanning the enhanced image
      let result;
      try {
        result = await QrScanner.scanImage(canvas, {
          returnDetailedScanResult: true,
          alsoTryWithoutScanRegion: true
        });
      } catch (scanError) {
        // If enhanced image fails, try original
        result = await QrScanner.scanImage(img, {
          returnDetailedScanResult: true,
          alsoTryWithoutScanRegion: true
        });
      }

      if (result && result.data) {
        await onScanSuccess(result.data);
      } else {
        throw new Error("No QR code found in the image");
      }

      // Clean up
      URL.revokeObjectURL(img.src);

    } catch (error) {
      setScannerError(error?.message || "Unable to scan the uploaded image. Please try a different photo or ensure the QR code is clearly visible.");
    } finally {
      setLoading((prev) => ({ ...prev, validate: false }));
    }
  };

  const stopScanner = async () => {
    if (qrScannerRef.current) {
      try {
        await qrScannerRef.current.stop();
      } catch (error) {
        console.warn("Failed to stop scanner", error);
      }
      qrScannerRef.current = null;
    }
    setScannerStatus("stopped");
  };

  // ============ DATA LOADERS ============

  const loadHistory = async () => {
    setLoading((prev) => ({ ...prev, history: true }));
    try {
      const response = await axios.get(`${API_BASE}/history?limit=20`, getAuthHeader());
      setHistory(response.data.history);
    } catch (error) {
      console.error("Failed to load history:", error);
    } finally {
      setLoading((prev) => ({ ...prev, history: false }));
    }
  };

  const loadStats = async () => {
    try {
      const response = await axios.get(`${API_BASE}/stats`, getAuthHeader());
      setStats(response.data.stats);
    } catch (error) {
      console.error("Failed to load stats:", error);
    }
  };

  const loadAdminDashboard = async () => {
    setLoading((prev) => ({ ...prev, admin: true }));
    try {
      const [dashboardResponse, statsResponse, logsResponse] = await Promise.all([
        axios.get(`${API_BASE}/admin/dashboard`, getAuthHeader()),
        axios.get(`${API_BASE}/admin/stats`, getAuthHeader()),
        axios.get(`${API_BASE}/admin/logs?limit=10`, getAuthHeader())
      ]);
      setAdminStats(statsResponse.data.stats);
      setAdminLogs(logsResponse.data.logs);
      setStats((prev) => ({ ...prev, totalQRCodes: dashboardResponse.data.dashboard.totalQRCodes }));
    } catch (error) {
      console.error("Failed to load admin dashboard:", error);
    } finally {
      setLoading((prev) => ({ ...prev, admin: false }));
    }
  };

  useEffect(() => {
    const token = localStorage.getItem("jwtToken");
    const username = localStorage.getItem("username");
    if (token && username) {
      const payload = parseJwt(token);
      if (!payload || (payload.exp && Date.now() / 1000 > payload.exp)) {
        handleSessionInvalid("Session expired. Please login again.");
        return;
      }
      setCurrentUser(username);
      setIsAdmin(Boolean(payload?.isAdmin));
      setIsLoggedIn(true);
      loadHistory();
      loadStats();
    }

    const interceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401 || error.response?.status === 403) {
          handleSessionInvalid("Session expired or unauthorized. Please log in again.");
        }
        return Promise.reject(error);
      }
    );

    return () => {
      axios.interceptors.response.eject(interceptor);
      stopScanner();
    };
  }, []);

  // ============ LOGIN SCREEN ============

  if (!isLoggedIn) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <div className="auth-header">
            <h1>🔐 HexaQR</h1>
            <p>Enterprise Secure QR Token System</p>
          </div>

          <div className="auth-tabs">
            <button
              className={authMode === "login" ? "active" : ""}
              onClick={() => setAuthMode("login")}
            >
              Login
            </button>
            <button
              className={authMode === "register" ? "active" : ""}
              onClick={() => setAuthMode("register")}
            >
              Register
            </button>
          </div>

          <div className="auth-form">
            <input
              type="text"
              placeholder="Username"
              value={authForm.username}
              onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
            />
            <input
              type="password"
              placeholder="Password"
              value={authForm.password}
              onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
            />
            {authMode === "register" && (
              <input
                type="email"
                placeholder="Email"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
              />
            )}
            {authError && <p className="error-message">{authError}</p>}
            <button
              className="auth-btn"
              onClick={authMode === "login" ? handleLogin : handleRegister}
            >
              {authMode === "login" ? "Login" : "Register"}
            </button>

            <div className="demo-hint">
              💡 Try demo / demo123 to login
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============ MAIN APP SCREEN ============

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="header-content">
          <h1>🔐 HexaQR System</h1>
          <p>Enterprise Secure QR Token Management</p>
        </div>
        <div className="header-user">
          <span>👤 {currentUser}</span>
          <button className="logout-btn" onClick={handleLogout}>Logout</button>
        </div>
      </header>

      <nav className="tab-bar">
        <button className={appMode === "generate" ? "active" : ""} onClick={() => setAppMode("generate")}>
          Generate QR
        </button>
        <button className={appMode === "scan" ? "active" : ""} onClick={() => setAppMode("scan")}>
          Scan & Validate
        </button>
        <button className={appMode === "history" ? "active" : ""} onClick={() => { setAppMode("history"); loadHistory(); }}>
          Scan History
        </button>
        {isAdmin && (
          <button className={appMode === "admin" ? "active" : ""} onClick={() => { setAppMode("admin"); loadAdminDashboard(); }}>
            Admin Dashboard
          </button>
        )}
      </nav>

      <main className="app-main">
        {/* GENERATE TAB */}
        {appMode === "generate" && (
          <div className="grid-layout">
            <section className="card">
              <h2>Generate Secure QR</h2>
              <label>Confidential Payload</label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
                placeholder="Enter data to encode in QR..."
              />
              
              <label>Expiry (minutes)</label>
              <input
                type="number"
                min="1"
                max="1440"
                value={expiresIn}
                onChange={(e) => setExpiresIn(e.target.value)}
              />
              
              <button className="primary-btn" onClick={generateToken}>
                ✨ Create Secure QR
              </button>
              
              {scannerError && <p className="error-message">{scannerError}</p>}
            </section>

            <section className="card preview-card">
              <h2>QR Preview</h2>
              {qrData ? (
                <div className="qr-display">
                  <HexaQRCode value={qrData} size={512} />
                  <p className="qr-id">ID: {qrData}</p>
                  {expiresAt && <ExpiryTimer expiresAt={expiresAt} />}
                  
                  {token && (
                    <div className="token-box">
                      <p className="token-label">Encrypted Token</p>
                      <code className="token-code">{token.substring(0, 50)}...</code>
                      <button
                        className="copy-btn"
                        onClick={() => {
                          navigator.clipboard.writeText(token);
                          alert("Token copied!");
                        }}
                      >
                        📋 Copy Token
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="placeholder">Click "Create Secure QR" to generate</p>
              )}
            </section>
          </div>
        )}

        {/* SCAN TAB */}
        {appMode === "scan" && (
          <section className="card">
            <h2>Scan & Validate QR Code</h2>
            
            <div className="scanner-controls">
              <button
                className="primary-btn"
                onClick={startScanner}
                disabled={scannerStatus === "running" || scannerStatus === "starting"}
              >
                📷 Start Scanner
              </button>
              <button
                className="secondary-btn"
                onClick={stopScanner}
                disabled={scannerStatus !== "running"}
              >
                ⏹️ Stop Scanner
              </button>
              <button
                className="secondary-btn"
                onClick={retryScanner}
                disabled={scannerStatus === "starting" || scannerStatus === "running"}
              >
                🔁 Retry Camera
              </button>
              <button
                className="secondary-btn"
                onClick={switchCamera}
                disabled={cameraDevices.length <= 1}
              >
                🔄 Switch Camera
              </button>
              <span className={`status-badge ${scannerStatus}`}>{scannerStatus}</span>
            </div>

            <div className="scanner-container">
              <video id="scanner" className="scanner-video" playsInline muted></video>
            </div>

            <div className="scanner-fallback">
              <label htmlFor="scanner-file">Upload QR image fallback</label>
              <input
                id="scanner-file"
                type="file"
                accept="image/*"
                onChange={(e) => setCameraFile(e.target.files?.[0] || null)}
              />
              <button
                className="secondary-btn"
                onClick={() => scanImageFile(cameraFile)}
                disabled={!cameraFile}
              >
                📤 Scan Image
              </button>
              {cameraDevices.length > 0 && (
                <p className="scanner-hint">{cameraDevices.length} camera device(s) available.</p>
              )}
            </div>

            <div className="manual-input">
              <label>Or paste token directly</label>
              <textarea
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                rows={4}
                placeholder="Paste QR token here..."
              />
              <button className="primary-btn" onClick={() => validateToken(manualToken)}>
                ✅ Validate Token
              </button>
            </div>

            {scannerError && <p className="error-message">{scannerError}</p>}

            {validation && (
              <div className={`validation-result ${validation.success ? "valid" : "invalid"}`}>
                <h3>{validation.message}</h3>
                {validation.tampered && <p className="tamper-alert">⚠️ Token tampering detected!</p>}
                {validation.payload && (
                  <div className="payload-details">
                    <p><strong>App ID:</strong> {validation.payload.appId}</p>
                    <p><strong>Data:</strong> {validation.payload.data}</p>
                    <p><strong>Issued:</strong> {new Date(validation.payload.issuedAt).toLocaleString()}</p>
                    <p><strong>Expires:</strong> {new Date(validation.payload.expiresAt).toLocaleString()}</p>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* HISTORY TAB */}
        {appMode === "history" && (
          <section className="card">
            <h2>📜 Scan History</h2>
            {stats && (
              <div className="stats-grid">
                <div className="stat-item">
                  <span>Valid Scans</span>
                  <strong>{stats.validScans}</strong>
                </div>
                <div className="stat-item">
                  <span>Last Scan</span>
                  <strong>{stats.lastScan ? new Date(stats.lastScan).toLocaleTimeString() : "Never"}</strong>
                </div>
              </div>
            )}
            {history.length === 0 ? (
              <p className="placeholder">No scans yet</p>
            ) : (
              <div className="history-list">
                {history.map((item, idx) => (
                  <div key={idx} className="history-item">
                    <div className="history-time">{new Date(item.timestamp).toLocaleString()}</div>
                    <div className="history-data">{item.data}</div>
                    <div className={`history-status ${item.status}`}>{item.status}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {appMode === "admin" && isAdmin && (
          <section className="card">
            <h2>Admin Dashboard</h2>
            <div className="admin-grid">
              <div className="stat-item">
                <span>Valid Scans</span>
                <strong>{adminStats?.valid ?? 0}</strong>
              </div>
              <div className="stat-item">
                <span>Expired Scans</span>
                <strong>{adminStats?.expired ?? 0}</strong>
              </div>
              <div className="stat-item">
                <span>Tampered Scans</span>
                <strong>{adminStats?.tampered ?? 0}</strong>
              </div>
              <div className="stat-item">
                <span>Reused Attempts</span>
                <strong>{adminStats?.reused ?? 0}</strong>
              </div>
            </div>
            <div className="history-list">
              <h3>Recent Scan Logs</h3>
              {adminLogs.length === 0 ? (
                <p className="placeholder">No logs available yet</p>
              ) : (
                adminLogs.map((log, idx) => (
                  <div key={idx} className="history-item">
                    <div className="history-time">{new Date(log.timestamp).toLocaleString()}</div>
                    <div className="history-data">{log.tokenId}</div>
                    <div className={`history-status ${log.status}`}>{log.status}</div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </main>

      <footer className="app-footer">
        <div className="feature-list">
          <p>✅ End-to-end encrypted QR tokens</p>
          <p>✅ JWT authentication</p>
          <p>✅ One-time scan protection</p>
          <p>✅ Expiry timer</p>
          <p>✅ Tampering detection</p>
          <p>✅ Scan history tracking</p>
        </div>
      </footer>
    </div>
  );
}
