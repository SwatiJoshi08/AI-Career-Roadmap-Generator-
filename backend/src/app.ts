import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { config } from './config/env';
import { errorResponse } from './common/response';
import { AppError } from './common/errors';
import authRoutes from './modules/auth/routes';
import careerProfileRoutes from './modules/career-profile/routes';
import careerGoalRoutes from './modules/goal-selection/routes';
import placementRoutes from './modules/placement/routes';
import skillRoutes from './modules/skill-inventory/routes';
import gapAnalysisRoutes from './modules/gap-analysis/routes';
import roadmapRoutes from './modules/roadmap-builder/routes';
import progressRoutes from './modules/progress-tracking/routes';
import mentorRoutes from './modules/mentor-review/routes';
import notificationRoutes from './modules/notifications/routes';
import dashboardRoutes from './modules/admin/routes';
import uploadRoutes from './modules/upload/routes';
import onetRoutes from './modules/onet/onet.routes';
import { linkHealthQueue } from './jobs/queue';

// Schedule repeatable weekly job (Sunday 03:00)
(async () => {
  await linkHealthQueue.add(
    'weekly-health-check',
    {}, // no payload
    {
      repeat: { pattern: '0 3 * * 0' }, // cron syntax
      removeOnComplete: true,
    }
  );
})();

const app = express();

// Security Middlewares
app.use(helmet());
app.use(
  cors({
    origin: config.APP_ORIGIN,
    credentials: true,
  })
);

// Logging Middleware
if (config.NODE_ENV !== 'test') {
  app.use(morgan(config.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

// Parse Body Middleware
app.use(express.json());

// Rate Limiting on authentication routes
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many authentication attempts, please try again after 15 minutes',
  handler: (_req: Request, res: Response, _next: NextFunction, options) => {
    res.status(429).json(
      errorResponse('TOO_MANY_REQUESTS', options.message, null)
    );
  },
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.NODE_ENV === 'production' ? 300 : 1000,
  skip: (req: Request) => req.path === '/health',
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many requests, please try again later.',
  handler: (_req: Request, res: Response, _next: NextFunction, options) => {
    res.status(429).json(
      errorResponse('TOO_MANY_REQUESTS', options.message, null)
    );
  },
});
app.use('/api/', generalLimiter);

app.use('/api/v1/acrg/auth', authRateLimiter);
app.use('/api/v1/acrg/auth', authRoutes);
app.use('/api/v1/acrg', skillRoutes);
app.use('/api/v1/acrg', gapAnalysisRoutes);
app.use('/api/v1/acrg', roadmapRoutes);
app.use('/api/v1/acrg', progressRoutes);
app.use('/api/v1/acrg', mentorRoutes);
app.use('/api/v1/acrg', notificationRoutes);
app.use('/api/v1/acrg', dashboardRoutes);
app.use('/api/v1/acrg', uploadRoutes);
app.use('/api/v1/acrg', onetRoutes);
// ✅ Career Profile Routes
app.use('/api/v1/acrg', careerProfileRoutes);
// ✅ Career Goal Routes (now after specific routes)
app.use('/api/v1/acrg', careerGoalRoutes);
app.use('/api/v1/acrg', placementRoutes);

app.get('/api/v1/acrg/ai/health', async (_req: Request, res: Response, next: NextFunction) => {
  const { authMiddleware } = await import('./auth/authMiddleware');
  return authMiddleware(_req, res, async (err?: any) => {
    if (err) return next(err);

    const { config } = await import('./config/env');
    const provider = config.AI_PROVIDER;
    const model = provider === 'ollama' ? config.OLLAMA_MODEL : 'llama-3.3-70b-versatile';
    let reachable = false;
    let modelInstalled = false;

    if (provider === 'ollama') {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      try {
        const url = `${config.OLLAMA_BASE_URL.replace(/\/+$/, '')}/api/tags`;
        const response = await fetch(url, { signal: controller.signal });
        if (response.ok) {
          reachable = true;
          const data = (await response.json()) as { models?: Array<{ name?: string }> };
          const models = data?.models || [];
          modelInstalled = models.some(
            (m) => m.name === model || m.name?.startsWith(`${model}:`)
          );
        }
      } catch {
        reachable = false;
        modelInstalled = false;
      } finally {
        clearTimeout(timeoutId);
      }
    }

    return res.status(200).json({
      provider,
      model,
      reachable,
      modelInstalled,
    });
  });
});


// Health Check
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'UP', timestamp: new Date().toISOString() });
});

// Global Error Handler
app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  const requestId = (req.headers['x-request-id'] as string) || 'unknown';
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      data: null,
      meta: { requestId, timestamp: new Date().toISOString() },
      error: { code: err.code, message: err.message, details: err.details },
    });
  }
  console.error(`[Unhandled Exception] requestId=${requestId}:`, err);
  return res.status(500).json({
    data: null,
    meta: { requestId, timestamp: new Date().toISOString() },
    error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred' },
  });
});

export default app;
