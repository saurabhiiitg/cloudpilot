export const logger = {
  info(msg: string, meta?: Record<string, unknown>) {
    console.log(JSON.stringify({ level: 'info', timestamp: new Date().toISOString(), msg, ...meta }));
  },
  warn(msg: string, meta?: Record<string, unknown>) {
    console.warn(JSON.stringify({ level: 'warn', timestamp: new Date().toISOString(), msg, ...meta }));
  },
  error(msg: string, meta?: Record<string, unknown>) {
    console.error(JSON.stringify({ level: 'error', timestamp: new Date().toISOString(), msg, ...meta }));
  },
};
