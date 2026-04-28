const express = require('express');
const path = require('path');
const cors = require('cors');
const morgan = require('morgan');
const healthRoutes = require('./routes/healthRoutes');
const authRoutes = require('./routes/authRoutes');
const studentsRoutes = require('./routes/studentsRoutes');
const facultyRoutes = require('./routes/facultyRoutes');
const departmentsRoutes = require('./routes/departmentsRoutes');
const coursesRoutes = require('./routes/coursesRoutes');
const enrollmentsRoutes = require('./routes/enrollmentsRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const resultsRoutes = require('./routes/resultsRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const noticesRoutes = require('./routes/noticesRoutes');
const facilitiesRoutes = require('./routes/facilitiesRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const AppError = require('./utils/AppError');
const env = require('./config/env');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const app = express();

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || origin === env.CLIENT_ORIGIN) {
        return callback(null, true);
      }

      return callback(new AppError('CORS origin is not allowed', 403));
    },
    credentials: true,
  })
);

app.use(express.json());
app.use(morgan('dev'));

app.get('/api/v1', (req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      service: 'SCMS API',
      version: 'v1',
    },
    message: 'SCMS API is running',
  });
});

app.use('/api/v1', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/students', studentsRoutes);
app.use('/api/v1/faculty', facultyRoutes);
app.use('/api/v1/departments', departmentsRoutes);
app.use('/api/v1/courses', coursesRoutes);
app.use('/api/v1/enrollments', enrollmentsRoutes);
app.use('/api/v1/attendance', attendanceRoutes);
app.use('/api/v1/results', resultsRoutes);
app.use('/api/v1/schedule', scheduleRoutes);
app.use('/api/v1/notices', noticesRoutes);
app.use('/api/v1/facilities', facilitiesRoutes);
app.use('/api/v1/analytics', analyticsRoutes);

if (env.NODE_ENV === 'production') {
  const frontendDistPath = path.resolve(__dirname, '../../frontend/dist');

  app.use(express.static(frontendDistPath));

  app.get(/^(?!\/api\/).*/, (req, res) => {
    return res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
