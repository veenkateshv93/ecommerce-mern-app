// auth-service/server-gateway.js
// Auth Service configured to work with API Gateway
// Gateway routes /api/auth/* to this service as /*

const express = require('express');
const cors = require('cors');
const axios = require('axios');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = 3001;
const DB_SERVICE_URL = 'http://localhost:4000';
const JWT_SECRET = 'your-secret-key-change-in-production';

app.use(cors());
app.use(express.json());

// ==================== DATABASE HELPER ====================
async function dbQuery(collection, operation, payload) {
  try {
    const response = await axios.post(
      `${DB_SERVICE_URL}/database/${collection}/${operation}`,
      payload
    );
    return response.data;
  } catch (error) {
    console.error('Database Service error:', error.message);
    throw new Error('Database operation failed');
  }
}

// ==================== LOGIN ====================
app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: 'Email and password are required'
      });
    }

    console.log(`[Auth] Login attempt: ${email}`);

    const result = await dbQuery('users', 'findOne', {
      filter: { user_email_tx: email }
    });

    const user = result.data;
    console.log("user:=>",user)
    if (!user) {
      console.log(`[Auth] User not found: ${email}`);
      return res.status(401).json({
        message: 'Invalid email or password'
      });
    }

    if (user.active_yn !== 'Y' && user.active_yn !== 1) {
      console.log(`[Auth] User is inactive: ${email}`);
      return res.status(403).json({
        message: 'Account is inactive. Please contact support.'
      });
    }

    if (user.password_tx !== password) {
      console.log(`[Auth] Invalid password for: ${email}`);
      return res.status(401).json({
        message: 'Invalid email or password'
      });
    }

    const token = jwt.sign(
      {
        userId: user.user_id,
        email: user.user_email_tx
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    const fullName = [
      user.user_first_name_tx,
      user.user_middle_name_tx,
      user.user_last_name_tx
    ].filter(Boolean).join(' ');

    console.log(`[Auth] ✅ Login successful: ${email}`);

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        userId: user.user_id,
        email: user.user_email_tx,
        firstName: user.user_first_name_tx,
        middleName: user.user_middle_name_tx,
        lastName: user.user_last_name_tx,
        fullName: fullName,
        mobile: user.user_mobile_nm,
        active: user.active_yn
      }
    });

  } catch (error) {
    console.error('[Auth] Login error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error during login'
    });
  }
});

// ==================== SIGNUP ====================
app.post('/signup', async (req, res) => {
  try {
    const { firstName, middleName, lastName, email, mobile, password } = req.body;

    if (!firstName || !email || !password) {
      return res.status(400).json({
        message: 'First name, email, and password are required'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: 'Password must be at least 6 characters'
      });
    }

    console.log(`[Auth] Signup attempt: ${email}`);

    const existingUser = await dbQuery('users', 'findOne', {
      filter: { user_email_tx: email }
    });

    if (existingUser.data) {
      console.log(`[Auth] User already exists: ${email}`);
      return res.status(409).json({
        message: 'User with this email already exists'
      });
    }

    const nextUserId = `USR${Date.now()}`;
    const currentDate = new Date().toISOString().slice(0, 19).replace('T', ' ');
    
    const result = await dbQuery('users', 'insert', {
      data: {
        user_id: nextUserId,
        user_first_name_tx: firstName,
        user_middle_name_tx: middleName || null,
        user_last_name_tx: lastName || null,
        user_email_tx: email,
        user_mobile_nm: mobile || null,
        password_tx: password,
        start_dt: currentDate,
        end_dt: null,
        active_yn: 'Y',
        created_dt: currentDate,
        updated_dt: currentDate,
        created_by: 'SYSTEM',
        updated_by: 'SYSTEM',
        build_nm: 'v1.0'
      }
    });

    const token = jwt.sign(
      {
        userId: nextUserId,
        email: email
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    const fullName = [firstName, middleName, lastName].filter(Boolean).join(' ');

    console.log(`[Auth] ✅ Signup successful: ${email}`);

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      token,
      user: {
        userId: nextUserId,
        email: email,
        firstName: firstName,
        middleName: middleName,
        lastName: lastName,
        fullName: fullName,
        mobile: mobile
      }
    });

  } catch (error) {
    console.error('[Auth] Signup error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error during signup'
    });
  }
});

// ==================== VERIFY TOKEN ====================
app.post('/verify', (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        valid: false,
        message: 'Token is required'
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);

    res.json({
      valid: true,
      user: {
        userId: decoded.userId,
        email: decoded.email
      }
    });

  } catch (error) {
    res.json({
      valid: false,
      message: 'Invalid or expired token'
    });
  }
});

// ==================== GET CURRENT USER ====================
app.get('/me', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        message: 'Authorization token required'
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);

    const result = await dbQuery('users', 'findOne', {
      filter: { user_email_tx: decoded.email }
    });

    if (!result.data) {
      return res.status(404).json({
        message: 'User not found'
      });
    }

    const user = result.data;

    const fullName = [
      user.user_first_name_tx,
      user.user_middle_name_tx,
      user.user_last_name_tx
    ].filter(Boolean).join(' ');

    res.json({
      success: true,
      user: {
        userId: user.user_id,
        email: user.user_email_tx,
        firstName: user.user_first_name_tx,
        middleName: user.user_middle_name_tx,
        lastName: user.user_last_name_tx,
        fullName: fullName,
        mobile: user.user_mobile_nm,
        active: user.active_yn
      }
    });

  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        message: 'Invalid token'
      });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        message: 'Token expired'
      });
    }
    res.status(500).json({
      message: 'Server error'
    });
  }
});

// ==================== UPDATE USER ====================
app.put('/update', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        message: 'Authorization token required'
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const { firstName, middleName, lastName, mobile } = req.body;

    const updateData = {};
    if (firstName) updateData.user_first_name_tx = firstName;
    if (middleName !== undefined) updateData.user_middle_name_tx = middleName;
    if (lastName) updateData.user_last_name_tx = lastName;
    if (mobile) updateData.user_mobile_nm = mobile;
    
    updateData.updated_dt = new Date().toISOString().slice(0, 19).replace('T', ' ');
    updateData.updated_by = decoded.userId;

    const result = await dbQuery('users', 'update', {
      filter: { user_email_tx: decoded.email },
      data: updateData
    });

    res.json({
      success: true,
      message: 'Profile updated successfully'
    });

  } catch (error) {
    console.error('[Auth] Update error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Server error during update'
    });
  }
});

// ==================== HEALTH CHECK ====================
app.get('/health', async (req, res) => {
  try {
    await axios.get(`${DB_SERVICE_URL}/health`, { timeout: 2000 });

    res.json({
      status: 'OK',
      service: 'auth-service',
      databaseService: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(503).json({
      status: 'ERROR',
      service: 'auth-service',
      databaseService: 'disconnected',
      timestamp: new Date().toISOString()
    });
  }
});

// ==================== START SERVER ====================
app.listen(PORT, () => {
  console.log('='.repeat(60));
  console.log('🔐 AUTH SERVICE (API Gateway Compatible)');
  console.log('='.repeat(60));
  console.log(`📍 URL: http://localhost:${PORT}`);
  console.log(`🗄️  Database Service: ${DB_SERVICE_URL}`);
  console.log('');
  console.log('⚠️  IMPORTANT: Routes configured for API Gateway');
  console.log('   Gateway maps /api/auth/* → /*');
  console.log('');
  console.log('Direct Access (for testing):');
  console.log('  POST   /login');
  console.log('  POST   /signup');
  console.log('  POST   /verify');
  console.log('  GET    /me');
  console.log('  PUT    /update');
  console.log('  GET    /health');
  console.log('');
  console.log('Through Gateway (production):');
  console.log('  POST   http://localhost:3000/api/auth/login');
  console.log('  POST   http://localhost:3000/api/auth/signup');
  console.log('='.repeat(60));
});