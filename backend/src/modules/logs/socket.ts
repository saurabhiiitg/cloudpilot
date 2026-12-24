import { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { redisSubscriber } from '../../config/redis';
import { logger } from '../../utils/logger';

let io: Server | null = null;

export function initSocketServer(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: env.FRONTEND_URL,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      return next(new Error('Unauthorized'));
    }
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as { userId: string };
      socket.data.userId = decoded.userId;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('subscribe:deployment', (deploymentId: string) => {
      if (typeof deploymentId === 'string' && deploymentId.length > 0) {
        socket.join(`deployment:${deploymentId}`);
      }
    });

    socket.on('unsubscribe:deployment', (deploymentId: string) => {
      socket.leave(`deployment:${deploymentId}`);
    });
  });

  // Subscribe to Redis pub/sub channels from the worker
  redisSubscriber.psubscribe('deployment-events:*', (err) => {
    if (err) {
      logger.error('Failed to subscribe to Redis deployment-events', { error: err.message });
    }
  });

  redisSubscriber.on('pmessage', (_pattern, channel, message) => {
    const deploymentId = channel.replace('deployment-events:', '');
    try {
      const payload = JSON.parse(message);
      if (payload.type === 'log') {
        io?.to(`deployment:${deploymentId}`).emit('deployment:log', payload.data);
      } else if (payload.type === 'status') {
        io?.to(`deployment:${deploymentId}`).emit('deployment:status', payload.data);
      }
    } catch {
      // Ignore malformed pub/sub message
    }
  });

  return io;
}
