import pino from 'pino';

export function createLogger(nodeEnv) {
  const level = nodeEnv === 'production' ? 'info' : 'debug';
  const streams = [
    { stream: pino.destination(1) },
    { stream: pino.destination({ dest: 'backend/logs/app.log', mkdir: true, sync: false }) }
  ];

  return pino({ level }, pino.multistream(streams));
}
