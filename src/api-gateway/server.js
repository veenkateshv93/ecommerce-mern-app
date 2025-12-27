// api-gateway/server.js
// API Gateway - Single entry point for all microservices

const express = require('express');
const cors = require('cors');
const axios = require('axios');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// ==================== SERVICE REGISTRY ====================
// Configure all microservice URLs here
const SERVICES = {
  auth: process.env.AUTH_SERVICE_URL || 'http://localhost:3001',
  database: process.env.DB_SERVICE_URL || 'http://localhost:4000',
  products: process.env.PRODUCT_SERVICE_URL || 'http://localhost:3002',
  cart: process.env.CART_SERVICE_URL || 'http://localhost:3003',
  orders: process.env.ORDER_SERVICE_URL || 'http://localhost:3004',
  reports: process.env.REPORTS_SERVICE_URL || 'http://localhost:3005',
  logger: 'http://localhost:3006',
};

// ==================== MIDDLEWARE ====================

// CORS - Allow requests from React app
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173', // Vite default
  credentials: true
}));

// Parse JSON bodies
app.use(express.json());

// Request logging
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// Rate limiting - Prevent abuse
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/', limiter);

// ==================== AUTHENTICATION MIDDLEWARE ====================
const authenticate = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required - No token provided'
      });
    }

    // Verify token
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    
    // Add user info to headers for downstream services
    req.headers['x-user-id'] = decoded.userId;
    req.headers['x-user-email'] = decoded.email;
    
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired - Please login again'
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Invalid token'
    });
  }
};

// ==================== ADMIN MIDDLEWARE ====================
const requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Admin access required'
    });
  }
  next();
};

// ==================== PROXY HELPER ====================
const proxyRequest = async (serviceUrl, req, res) => {
  try {
    const response = await axios({
      method: req.method,
      url: `${serviceUrl}${req.url}`,
      data: req.body,
      headers: {
        'Content-Type': req.headers['content-type'] || 'application/json',
        'Authorization': req.headers.authorization,
        'x-user-id': req.headers['x-user-id'],
        'x-user-email': req.headers['x-user-email'],
      },
      timeout: 30000, // 30 second timeout
    });

    res.status(response.status).json(response.data);
  } catch (error) {
    console.error(`Proxy error to ${serviceUrl}:`, error.message);
    
    if (error.response) {
      // Service responded with error
      res.status(error.response.status).json(error.response.data);
    } else if (error.code === 'ECONNREFUSED') {
      // Service is down
      res.status(503).json({
        success: false,
        message: 'Service temporarily unavailable',
        service: serviceUrl
      });
    } else if (error.code === 'ECONNABORTED') {
      // Timeout
      res.status(504).json({
        success: false,
        message: 'Service timeout - Request took too long'
      });
    } else {
      // Other errors
      res.status(500).json({
        success: false,
        message: 'Internal gateway error'
      });
    }
  }
};

// ==================== GATEWAY HEALTH CHECK ====================
app.get('/health', async (req, res) => {
  const healthStatus = {
    status: 'OK',
    timestamp: new Date().toISOString(),
    services: {}
  };

  // Check each service
  for (const [name, url] of Object.entries(SERVICES)) {
    try {
      const response = await axios.get(`${url}/health`, { timeout: 3000 });
      healthStatus.services[name] = {
        status: 'UP',
        url: url
      };
    } catch (error) {
      healthStatus.services[name] = {
        status: 'DOWN',
        url: url,
        error: error.message
      };
      healthStatus.status = 'DEGRADED';
    }
  }

  const statusCode = healthStatus.status === 'OK' ? 200 : 503;
  res.status(statusCode).json(healthStatus);
});

// ==================== ROUTES ====================

// Gateway info
app.get('/', (req, res) => {
  res.json({
    name: 'E-Commerce API Gateway',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      auth: '/api/auth/*',
      products: '/api/products/*',
      cart: '/api/cart/*',
      orders: '/api/orders/*',
      reports: '/api/reports/*',
      health: '/health'
    }
  });
});

// ==================== AUTH ROUTES (No authentication required) ====================
app.use('/api/auth', async (req, res) => {
  await proxyRequest(SERVICES.auth, req, res);
});

// ==================== PRODUCT ROUTES (Public read, Auth for write) ====================

// Public: Get products, search
app.get('/api/products*', async (req, res) => {
  await proxyRequest(SERVICES.products, req, res);
});

// Protected: Create, update, delete products
app.post('/api/products*', authenticate, async (req, res) => {
  await proxyRequest(SERVICES.products, req, res);
});

app.put('/api/products*', authenticate, async (req, res) => {
  await proxyRequest(SERVICES.products, req, res);
});

app.delete('/api/products*', authenticate, async (req, res) => {
  await proxyRequest(SERVICES.products, req, res);
});

// ==================== CART ROUTES (Authentication required) ====================
app.use('/api/cart*', authenticate, async (req, res) => {
  await proxyRequest(SERVICES.cart, req, res);
});

// ==================== ORDER ROUTES (Authentication required) ====================
app.use('/api/orders*', authenticate, async (req, res) => {
  await proxyRequest(SERVICES.orders, req, res);
});

// ==================== REPORTS ROUTES (Admin only) ====================
app.use('/api/reports*', authenticate, requireAdmin, async (req, res) => {
  await proxyRequest(SERVICES.reports, req, res);
});

// ==================== LOGGER ROUTES (Internal use) ====================
app.use('/api/logs*', authenticate, async (req, res) => {
  await proxyRequest(SERVICES.logger, req, res);
});

// ==================== DATABASE SERVICE (Internal use only) ====================
// This should NOT be exposed through API Gateway
// Services call Database Service directly

// ==================== ERROR HANDLER ====================
app.use((err, req, res, next) => {
  console.error('Gateway error:', err);
  res.status(500).json({
    success: false,
    message: 'Internal gateway error',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// ==================== 404 HANDLER ====================
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.originalUrl
  });
});

// ==================== START SERVER ====================
app.listen(PORT, () => {
  console.log('='.repeat(70));
  console.log('🚪 API GATEWAY RUNNING');
  console.log('='.repeat(70));
  console.log(`📍 Gateway URL: http://localhost:${PORT}`);
  console.log('');
  console.log('📡 Service Registry:');
  Object.entries(SERVICES).forEach(([name, url]) => {
    console.log(`  • ${name.padEnd(15)} → ${url}`);
  });
  console.log('');
  console.log('🔐 Public Routes (No auth):');
  console.log('  • POST   /api/auth/login');
  console.log('  • POST   /api/auth/signup');
  console.log('  • GET    /api/products (read only)');
  console.log('');
  console.log('🔒 Protected Routes (Auth required):');
  console.log('  • POST   /api/products (create)');
  console.log('  • PUT    /api/products (update)');
  console.log('  • DELETE /api/products (delete)');
  console.log('  • ALL    /api/cart/*');
  console.log('  • ALL    /api/orders/*');
  console.log('');
  console.log('👑 Admin Routes (Admin only):');
  console.log('  • ALL    /api/reports/*');
  console.log('');
  console.log('🏥 Health Check:');
  console.log('  • GET    /health');
  console.log('='.repeat(70));
  console.log('');
  console.log('🌐 React app should now use:');
  console.log(`   http://localhost:${PORT}/api/* for ALL requests`);
  console.log('='.repeat(70));
});

// ==================== GRACEFUL SHUTDOWN ====================
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down API Gateway gracefully...');
  process.exit(0);
});

module.exports = app;