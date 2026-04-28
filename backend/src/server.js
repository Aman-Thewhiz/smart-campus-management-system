const app = require('./app');
const env = require('./config/env');

const server = app.listen(env.PORT, () => {
  console.log(`SCMS backend server running on port ${env.PORT}`);
});

process.on('unhandledRejection', (error) => {
  console.error('Unhandled Promise Rejection:', error);
  server.close(() => process.exit(1));
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});
