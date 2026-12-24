import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './config/database';
import { initSocketServer } from './modules/logs/socket';
import { logger } from './utils/logger';

async function main() {
  await prisma.$connect();
  logger.info('Connected to PostgreSQL');

  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);

  server.listen(env.PORT, () => {
    logger.info(`CloudPilot Backend API listening on http://localhost:${env.PORT}`);
  });
}

main().catch((err) => {
  logger.error('Failed to start backend server', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
