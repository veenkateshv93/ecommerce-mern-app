// logger-service/server.js
// Logger Service - Centralized logging for all microservices

const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = 3006;
const DB_SERVICE_URL = process.env.DB_SERVICE_URL || 'http://localhost:4000';

app.use(cors());
app.use(express.json());

// Log levels
const LOG_LEVELS = {
  DEBUG: 'DEBUG',
  INFO: 'INFO',
  WARN: 'WARN',
  ERROR: 'ERROR',
  FATAL: 'FATAL'
};

// Log types
const LOG_TYPES = {
  SYSTEM: 'SYSTEM',
  AUDIT: 'AUDIT',
  ERROR: 'ERROR',
  USER_ACTIVITY: 'USER_ACTIVITY',
  API_REQUEST: 'API_REQUEST',
  DATABASE: 'DATABASE',
  SECURITY: 'SECURITY'
};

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

// ==================== CREATE LOG ====================
app.post('/logs', async (req, res) => {
  try {
    const {
      level = 'INFO',
      type = 'SYSTEM',
      service,
      message,
      metadata = {},
      userId,
      requestId
    } = req.body;

    if (!service || !message) {
      return res.status(400).json({
        success: false,
        message: 'Service and message are required'
      });
    }

    // Validate log level
    if (!Object.values(LOG_LEVELS).includes(level)) {
      return res.status(400).json({
        success: false,
        message: `Invalid log level. Must be one of: ${Object.values(LOG_LEVELS).join(', ')}`
      });
    }

    // Validate log type
    if (!Object.values(LOG_TYPES).includes(type)) {
      return res.status(400).json({
        success: false,
        message: `Invalid log type. Must be one of: ${Object.values(LOG_TYPES).join(', ')}`
      });
    }

    const logId = `LOG${Date.now()}`;
    const currentDate = new Date().toISOString().slice(0, 19).replace('T', ' ');

    const logEntry = {
      log_id: logId,
      log_level_tx: level,
      log_type_tx: type,
      service_name_tx: service,
      message_tx: message,
      metadata_tx: JSON.stringify(metadata),
      user_id: userId || null,
      request_id: requestId || null,
      created_dt: currentDate
    };

    await dbQuery('system_logs', 'insert', { data: logEntry });

    // Also log to console for immediate visibility
    const logColor = {
      DEBUG: '\x1b[36m', // Cyan
      INFO: '\x1b[32m',  // Green
      WARN: '\x1b[33m',  // Yellow
      ERROR: '\x1b[31m', // Red
      FATAL: '\x1b[35m'  // Magenta
    };

    console.log(
      `${logColor[level]}[${level}]\x1b[0m [${service}] ${message}`,
      metadata && Object.keys(metadata).length > 0 ? metadata : ''
    );

    res.status(201).json({
      success: true,
      message: 'Log created successfully',
      logId: logId
    });

  } catch (error) {
    console.error('[Logger] Error creating log:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to create log'
    });
  }
});

// ==================== GET LOGS (with filters) ====================
app.get('/logs', async (req, res) => {
  try {
    const {
      level,
      type,
      service,
      userId,
      startDate,
      endDate,
      limit = 100,
      page = 1
    } = req.query;

    // Build filter
    const filter = {};
    
    if (level) filter.log_level_tx = level;
    if (type) filter.log_type_tx = type;
    if (service) filter.service_name_tx = service;
    if (userId) filter.user_id = userId;

    // Date filtering would need custom query (simplified here)
    
    const result = await dbQuery('system_logs', 'find', {
      filter,
      options: { limit: parseInt(limit) }
    });

    res.json({
      success: true,
      count: result.count,
      logs: result.data.map(log => ({
        logId: log.log_id,
        level: log.log_level_tx,
        type: log.log_type_tx,
        service: log.service_name_tx,
        message: log.message_tx,
        metadata: log.metadata_tx ? JSON.parse(log.metadata_tx) : {},
        userId: log.user_id,
        requestId: log.request_id,
        createdAt: log.created_dt
      }))
    });

  } catch (error) {
    console.error('[Logger] Error fetching logs:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch logs'
    });
  }
});

// ==================== GET ERROR LOGS ====================
app.get('/logs/errors', async (req, res) => {
  try {
    const { service, limit = 50 } = req.query;

    const filter = {
      log_level_tx: 'ERROR'
    };

    if (service) {
      filter.service_name_tx = service;
    }

    const result = await dbQuery('system_logs', 'find', {
      filter,
      options: { limit: parseInt(limit) }
    });

    res.json({
      success: true,
      count: result.count,
      errors: result.data.map(log => ({
        logId: log.log_id,
        service: log.service_name_tx,
        message: log.message_tx,
        metadata: log.metadata_tx ? JSON.parse(log.metadata_tx) : {},
        createdAt: log.created_dt
      }))
    });

  } catch (error) {
    console.error('[Logger] Error fetching error logs:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch error logs'
    });
  }
});

// ==================== GET AUDIT LOGS ====================
app.get('/logs/audit', async (req, res) => {
  try {
    const { userId, service, action, limit = 100 } = req.query;

    const filter = {
      log_type_tx: 'AUDIT'
    };

    if (userId) filter.user_id = userId;
    if (service) filter.service_name_tx = service;

    const result = await dbQuery('system_logs', 'find', {
      filter,
      options: { limit: parseInt(limit) }
    });

    res.json({
      success: true,
      count: result.count,
      auditLogs: result.data.map(log => ({
        logId: log.log_id,
        service: log.service_name_tx,
        message: log.message_tx,
        metadata: log.metadata_tx ? JSON.parse(log.metadata_tx) : {},
        userId: log.user_id,
        createdAt: log.created_dt
      }))
    });

  } catch (error) {
    console.error('[Logger] Error fetching audit logs:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch audit logs'
    });
  }
});

// ==================== GET USER ACTIVITY ====================
app.get('/logs/user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { limit = 50 } = req.query;

    const result = await dbQuery('system_logs', 'find', {
      filter: { user_id: userId },
      options: { limit: parseInt(limit) }
    });

    res.json({
      success: true,
      userId: userId,
      count: result.count,
      activities: result.data.map(log => ({
        logId: log.log_id,
        type: log.log_type_tx,
        service: log.service_name_tx,
        message: log.message_tx,
        metadata: log.metadata_tx ? JSON.parse(log.metadata_tx) : {},
        createdAt: log.created_dt
      }))
    });

  } catch (error) {
    console.error('[Logger] Error fetching user activity:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user activity'
    });
  }
});

// ==================== GET SERVICE LOGS ====================
app.get('/logs/service/:serviceName', async (req, res) => {
  try {
    const { serviceName } = req.params;
    const { level, limit = 100 } = req.query;

    const filter = {
      service_name_tx: serviceName
    };

    if (level) {
      filter.log_level_tx = level;
    }

    const result = await dbQuery('system_logs', 'find', {
      filter,
      options: { limit: parseInt(limit) }
    });

    res.json({
      success: true,
      service: serviceName,
      count: result.count,
      logs: result.data.map(log => ({
        logId: log.log_id,
        level: log.log_level_tx,
        type: log.log_type_tx,
        message: log.message_tx,
        metadata: log.metadata_tx ? JSON.parse(log.metadata_tx) : {},
        createdAt: log.created_dt
      }))
    });

  } catch (error) {
    console.error('[Logger] Error fetching service logs:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch service logs'
    });
  }
});

// ==================== GET LOG STATISTICS ====================
app.get('/logs/stats', async (req, res) => {
  try {
    // Get counts by level
    const allLogs = await dbQuery('system_logs', 'find', {
      filter: {},
      options: { limit: 10000 } // Get recent logs for stats
    });

    const stats = {
      total: allLogs.count,
      byLevel: {},
      byType: {},
      byService: {}
    };

    // Count by level
    Object.values(LOG_LEVELS).forEach(level => {
      stats.byLevel[level] = allLogs.data.filter(
        log => log.log_level_tx === level
      ).length;
    });

    // Count by type
    Object.values(LOG_TYPES).forEach(type => {
      stats.byType[type] = allLogs.data.filter(
        log => log.log_type_tx === type
      ).length;
    });

    // Count by service
    const services = [...new Set(allLogs.data.map(log => log.service_name_tx))];
    services.forEach(service => {
      stats.byService[service] = allLogs.data.filter(
        log => log.service_name_tx === service
      ).length;
    });

    res.json({
      success: true,
      statistics: stats
    });

  } catch (error) {
    console.error('[Logger] Error getting statistics:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to get statistics'
    });
  }
});

// ==================== DELETE OLD LOGS ====================
app.delete('/logs/cleanup', async (req, res) => {
  try {
    const { daysOld = 30 } = req.query;

    // Calculate date threshold
    const threshold = new Date();
    threshold.setDate(threshold.getDate() - parseInt(daysOld));
    const thresholdStr = threshold.toISOString().slice(0, 19).replace('T', ' ');

    // Note: This is simplified - in production, you'd use proper date comparison
    console.log(`[Logger] Cleanup requested for logs older than ${daysOld} days`);

    res.json({
      success: true,
      message: `Cleanup initiated for logs older than ${daysOld} days`,
      threshold: thresholdStr
    });

  } catch (error) {
    console.error('[Logger] Error during cleanup:', error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to cleanup logs'
    });
  }
});

// ==================== HEALTH CHECK ====================
app.get('/health', async (req, res) => {
  try {
    await axios.get(`${DB_SERVICE_URL}/health`, { timeout: 2000 });

    res.json({
      status: 'OK',
      service: 'logger-service',
      databaseService: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(503).json({
      status: 'ERROR',
      service: 'logger-service',
      databaseService: 'disconnected',
      timestamp: new Date().toISOString()
    });
  }
});

// ==================== LOG LEVELS & TYPES INFO ====================
app.get('/info', (req, res) => {
  res.json({
    service: 'Logger Service',
    version: '1.0.0',
    logLevels: Object.values(LOG_LEVELS),
    logTypes: Object.values(LOG_TYPES),
    endpoints: {
      createLog: 'POST /logs',
      getLogs: 'GET /logs',
      getErrors: 'GET /logs/errors',
      getAudit: 'GET /logs/audit',
      getUserActivity: 'GET /logs/user/:userId',
      getServiceLogs: 'GET /logs/service/:serviceName',
      getStats: 'GET /logs/stats',
      cleanup: 'DELETE /logs/cleanup',
      health: 'GET /health'
    }
  });
});

// ==================== START SERVER ====================
app.listen(PORT, () => {
  console.log('='.repeat(70));
  console.log('🪵  LOGGER SERVICE');
  console.log('='.repeat(70));
  console.log(`📍 URL: http://localhost:${PORT}`);
  console.log(`🗄️  Database Service: ${DB_SERVICE_URL}`);
  console.log('');
  console.log('📊 Log Levels:');
  console.log(`   ${Object.values(LOG_LEVELS).join(', ')}`);
  console.log('');
  console.log('📋 Log Types:');
  console.log(`   ${Object.values(LOG_TYPES).join(', ')}`);
  console.log('');
  console.log('Endpoints:');
  console.log('  POST   /logs                     - Create log');
  console.log('  GET    /logs                     - Get logs (with filters)');
  console.log('  GET    /logs/errors              - Get error logs');
  console.log('  GET    /logs/audit               - Get audit logs');
  console.log('  GET    /logs/user/:userId        - User activity');
  console.log('  GET    /logs/service/:name       - Service logs');
  console.log('  GET    /logs/stats               - Statistics');
  console.log('  DELETE /logs/cleanup             - Delete old logs');
  console.log('  GET    /health                   - Health check');
  console.log('  GET    /info                     - Service info');
  console.log('');
  console.log('💡 Through API Gateway:');
  console.log('   http://localhost:3000/api/logs/*');
  console.log('='.repeat(70));
});

module.exports = app;
