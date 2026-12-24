import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import morgan from 'morgan';
import { env } from './config/env';
import { errorHandler } from './utils/errors';
import authRoutes from './modules/auth/auth.routes';
import usersRoutes from './modules/users/users.routes';
import githubRoutes from './modules/github/github.routes';
import projectsRoutes from './modules/projects/projects.routes';
import deploymentsRoutes from './modules/deployments/deployments.routes';
import envVarsRoutes from './modules/environment-variables/envVars.routes';
import providersRoutes from './modules/providers/providers.routes';
import monitoringRoutes from './modules/monitoring/monitoring.routes';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'cloudpilot-backend', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/github', githubRoutes);
  app.use('/api/projects', projectsRoutes);
  app.use('/api/deployments', deploymentsRoutes);
  app.use('/api/env-vars', envVarsRoutes);
  app.use('/api/providers', providersRoutes);
  app.use('/api/monitoring', monitoringRoutes);

  app.use(errorHandler);

  return app;
}
