import express from 'express';
import http from 'http';

/**
 * Isolated child-process server harness for testing graceful shutdown semantics.
 * Listens on the port passed via PORT environment variable or args.
 * Simulates active long-lived requests, signal handling (SIGTERM, SIGINT),
 * connection draining, and clean exit.
 */
const port = parseInt(process.env.HARNESS_PORT || '5088', 10);
const app = express();

let activeRequests = 0;
let isShuttingDown = false;

// Middleware to track active in-flight requests and reject new ones during shutdown
app.use((req, res, next) => {
  if (isShuttingDown && req.path !== '/health/live') {
    res.set('Connection', 'close');
    res.status(503).json({ error: 'Server is shutting down' });
    return;
  }
  activeRequests++;
  res.on('finish', () => {
    activeRequests--;
  });
  next();
});

// Liveness probe
app.get('/health/live', (_req, res) => {
  res.status(200).json({ status: 'ok', activeRequests, isShuttingDown });
});

// Long in-progress request simulation
app.get('/slow-request', async (_req, res) => {
  const delayMs = parseInt((_req.query.delay as string) || '1000', 10);
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  res.status(200).json({
    completed: true,
    message: 'Slow request completed successfully',
    delayMs,
  });
});

// Quick request
app.get('/quick-request', (_req, res) => {
  res.status(200).json({
    completed: true,
    message: 'Quick request completed',
  });
});

const server = http.createServer(app);

// Keep connections alive briefly
server.keepAliveTimeout = 5000;

server.listen(port, '127.0.0.1', () => {
  // Output a clear startup marker on stdout
  process.stdout.write(`HARNESS_READY_ON_PORT:${port}\n`);
});

const gracefulShutdown = (signal: string) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  process.stdout.write(`HARNESS_SHUTDOWN_START:${signal}\n`);

  // Stop accepting new incoming TCP connections
  server.close((err) => {
    if (err) {
      process.stderr.write(`HARNESS_SERVER_CLOSE_ERROR:${err.message}\n`);
      process.exit(1);
    }
    process.stdout.write(`HARNESS_SERVER_CLOSED_CLEANLY\n`);
    process.exit(0);
  });

  // Safety drain timeout
  const timer = setTimeout(() => {
    process.stderr.write(`HARNESS_SHUTDOWN_TIMED_OUT\n`);
    process.exit(1);
  }, 8000);
  timer.unref();
};

// Support both IPC messaging (for reliable Windows testing) and native POSIX signals (for Linux/Docker)
if (process.send) {
  process.on('message', (msg: any) => {
    if (msg && msg.signal) {
      gracefulShutdown(msg.signal);
    }
  });
}
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
