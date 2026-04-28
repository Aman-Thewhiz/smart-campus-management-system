const mysql = require('mysql2/promise');
const axios = require('axios');
require('dotenv').config();
const app = require('./src/app');
const http = require('http');

const newHash = '.BVXUC3W5UNGozfaEDHGNR2g81hGN9ie';

const payloads = [
  { email: 'aarav.mehta@scms.edu', password: '123456', role: 'student' },
  { email: 'neha.iyer@scms.edu', password: '123456', role: 'faculty' },
  { email: 'aditi.admin@scms.edu', password: '123456', role: 'admin' }
];

async function run() {
  const pool = await mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT
  });

  try {
    console.log('Updating passwords...');
    await pool.execute('UPDATE students SET password_hash = ?', [newHash]);
    await pool.execute('UPDATE faculty SET password_hash = ?', [newHash]);
    await pool.execute('UPDATE admins SET password_hash = ?', [newHash]);

    const server = http.createServer(app);
    await new Promise(resolve => server.listen(4020, resolve));
    console.log('Server started on port 4020');

    for (const payload of payloads) {
      try {
        const res = await axios.post('http://localhost:4020/api/v1/auth/login', payload);
        console.log('Login ' + payload.role + ': Status ' + res.status + ', Message: ' + (res.data.status || 'Success'));
      } catch (err) {
        console.log('Login ' + payload.role + ': Status ' + (err.response ? err.response.status : 'Error') + ', Message: ' + (err.response && err.response.data ? err.response.data.message : err.message));
      }
    }

    server.close();
    console.log('Server closed');
  } finally {
    await pool.end();
  }
}

run().catch(console.error);