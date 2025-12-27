// simplified-server.js
// Database Service that works with your existing ecommerce database

const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const { MongoClient } = require('mongodb');

const app = express();
const PORT = 4000;

// MySQL connection for client-a (your existing database)
const mysqlPool = mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: 'root', // Change to your MySQL password
  database: 'ecommerce', // Your existing database
  waitForConnections: true,
  connectionLimit: 10
});

app.use(cors());
app.use(express.json());

console.log('='.repeat(60));
console.log('🗄️  SIMPLIFIED DATABASE SERVICE');
console.log('='.repeat(60));
console.log('Using your existing ecommerce database');
console.log('Tables: users (and more can be added)');
console.log('='.repeat(60));

// ==================== FIND ====================
app.post('/database/:collection/find', async (req, res) => {
  try {
    const { collection } = req.params;
    const { filter = {}, options = {} } = req.body;
    
    // Build WHERE clause
    let whereClause = '';
    const values = [];
    
    if (Object.keys(filter).length > 0) {
      const conditions = [];
      for (const [key, value] of Object.entries(filter)) {
        conditions.push(`${key} = ?`);
        values.push(value);
      }
      whereClause = 'WHERE ' + conditions.join(' AND ');
    }
    
    let query = `SELECT * FROM ${collection} ${whereClause}`;
    
    // Add LIMIT
    if (options.limit) {
      query += ` LIMIT ${options.limit}`;
    }
    
    const [rows] = await mysqlPool.query(query, values);
    
    res.json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error('Find error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==================== FIND ONE ====================
app.post('/database/:collection/findOne', async (req, res) => {
  try {
    const { collection } = req.params;
    const { filter = {} } = req.body;
    
    // Build WHERE clause
    const conditions = [];
    const values = [];
    
    for (const [key, value] of Object.entries(filter)) {
      conditions.push(`${key} = ?`);
      values.push(value);
    }
    
    const whereClause = conditions.length > 0 
      ? 'WHERE ' + conditions.join(' AND ') 
      : '';
    
    const query = `SELECT * FROM ${collection} ${whereClause} LIMIT 1`;
    
    const [rows] = await mysqlPool.query(query, values);
    
    res.json({
      success: true,
      data: rows.length > 0 ? rows[0] : null
    });
  } catch (error) {
    console.error('FindOne error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==================== INSERT ====================
app.post('/database/:collection/insert', async (req, res) => {
  try {
    const { collection } = req.params;
    const { data } = req.body;
    
    if (!data) {
      return res.status(400).json({
        success: false,
        error: 'Data is required'
      });
    }
    
    const keys = Object.keys(data);
    const values = Object.values(data);
    const placeholders = keys.map(() => '?').join(', ');
    
    const query = `INSERT INTO ${collection} (${keys.join(', ')}) VALUES (${placeholders})`;
    
    const [result] = await mysqlPool.query(query, values);
    
    res.json({
      success: true,
      data: {
        insertedId: result.insertId,
        insertedCount: result.affectedRows
      }
    });
  } catch (error) {
    console.error('Insert error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==================== UPDATE ====================
app.post('/database/:collection/update', async (req, res) => {
  try {
    const { collection } = req.params;
    const { filter = {}, data } = req.body;
    
    if (!data) {
      return res.status(400).json({
        success: false,
        error: 'Update data is required'
      });
    }
    
    // Build SET clause
    const setClause = Object.keys(data)
      .map(key => `${key} = ?`)
      .join(', ');
    const setValues = Object.values(data);
    
    // Build WHERE clause
    const conditions = [];
    const whereValues = [];
    
    for (const [key, value] of Object.entries(filter)) {
      conditions.push(`${key} = ?`);
      whereValues.push(value);
    }
    
    const whereClause = conditions.length > 0 
      ? 'WHERE ' + conditions.join(' AND ') 
      : '';
    
    const query = `UPDATE ${collection} SET ${setClause} ${whereClause}`;
    
    const [result] = await mysqlPool.query(query, [...setValues, ...whereValues]);
    
    res.json({
      success: true,
      data: {
        matchedCount: result.affectedRows,
        modifiedCount: result.changedRows
      }
    });
  } catch (error) {
    console.error('Update error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==================== DELETE ====================
app.post('/database/:collection/delete', async (req, res) => {
  try {
    const { collection } = req.params;
    const { filter = {} } = req.body;
    
    const conditions = [];
    const values = [];
    
    for (const [key, value] of Object.entries(filter)) {
      conditions.push(`${key} = ?`);
      values.push(value);
    }
    
    const whereClause = conditions.length > 0 
      ? 'WHERE ' + conditions.join(' AND ') 
      : '';
    
    const query = `DELETE FROM ${collection} ${whereClause}`;
    
    const [result] = await mysqlPool.query(query, values);
    
    res.json({
      success: true,
      data: {
        deletedCount: result.affectedRows
      }
    });
  } catch (error) {
    console.error('Delete error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==================== HEALTH CHECK ====================
app.get('/health', async (req, res) => {
  try {
    await mysqlPool.query('SELECT 1');
    res.json({
      status: 'OK',
      database: 'ecommerce',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(503).json({
      status: 'ERROR',
      error: error.message
    });
  }
});

// ==================== START SERVER ====================
app.listen(PORT, () => {
  console.log('');
  console.log('='.repeat(60));
  console.log('✅ Database Service Started!');
  console.log('='.repeat(60));
  console.log(`📍 URL: http://localhost:${PORT}`);
  console.log(`💾 Database: ecommerce (MySQL)`);
  console.log(`📊 Tables: users (and others)`);
  console.log('');
  console.log('Endpoints:');
  console.log('  POST /database/:collection/find');
  console.log('  POST /database/:collection/findOne');
  console.log('  POST /database/:collection/insert');
  console.log('  POST /database/:collection/update');
  console.log('  POST /database/:collection/delete');
  console.log('  GET  /health');
  console.log('='.repeat(60));
});