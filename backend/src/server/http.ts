import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { authRouter } from '../routes/auth-routes';
import { adminRouter } from '../routes/admin-routes';
import { meetingRouter } from '../routes/meeting-routes';
import { notificationRouter } from '../routes/notification-routes';
import { supportRouter } from '../routes/support-routes';
import { whiteboardRouter } from '../routes/whiteboard-routes';
import { apiMetricsMiddleware } from '../middleware/api-metrics';

export function createHttpServer() {
  const app = express();

  app.use(apiMetricsMiddleware);

  const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map(s => s.trim())
    : ['https://faceonn.com', 'https://turn.faceonn.com', 'http://localhost:8080', 'http://localhost:3000', 'http://127.0.0.1:8080'];

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (like mobile apps, curl, or same-origin)
        if (!origin) return callback(null, true);
        if (allowedOrigins.indexOf(origin) !== -1 || process.env.NODE_ENV !== 'production') {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Correlation-Id', 'X-Admin-Confirm'],
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Authentication, Admin, Meeting, Notification & Support API routes
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/meetings', meetingRouter);
  app.use('/api/notifications', notificationRouter);
  app.use('/api/support', supportRouter);
  app.use('/api/whiteboards', whiteboardRouter);

  // 404 handler for API routes
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
  });

  return app;
}
