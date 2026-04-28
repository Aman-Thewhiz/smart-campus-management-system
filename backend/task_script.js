const pool = require('./src/config/db');
const app = require('./src/app');
const http = require('http');

async function run() {
  try {
    // 1. Update password_hash
    const [result] = await pool.execute(
      'UPDATE admins SET password_hash = ? WHERE email = ?',
      ['', 'aditi.admin@scms.edu']
    );
    console.log('Update result:', result.info || result.affectedRows + ' rows affected');

    // 2. Start app temporarily on port 4018
    const server = http.createServer(app);
    server.listen(4018, async () => {
      console.log('Server started on port 4018');

      // 3. POST to /api/v1/auth/login
      const data = JSON.stringify({
        email: 'aditi.admin@scms.edu',
        password: '123456',
        role: 'admin'
      });

      const options = {
        hostname: 'localhost',
        port: 4018,
        path: '/api/v1/auth/login',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': data.length
        }
      };

      const req = http.request(options, (res) => {
        let body = '';
        res.on('data', (chunk) => body += chunk);
        res.on('end', async () => {
          // 4. Print HTTP status and message
          console.log('HTTP Status:', res.statusCode);
          console.log('Response Body:', body);

          // Cleanly close server
          server.close(() => {
            console.log('Server closed');
            pool.end().then(() => {
              console.log('Pool closed');
              process.exit(0);
            });
          });
        });
      });

      req.on('error', (error) => {
        console.error('Request error:', error);
        server.close();
        process.exit(1);
      });

      req.write(data);
      req.end();
    });
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

run();
