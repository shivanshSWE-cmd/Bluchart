export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

const isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';

const formatLog = (level: LogLevel, tag: string, message: string): string => {
  const ts = new Date().toISOString();
  return `[${ts}] [${level}] [${tag}] ${message}`;
};

export const Logger = {
  debug(tag: string, message: string, meta?: unknown): void {
    if (isDev) {
      // eslint-disable-next-line no-console
      console.debug(formatLog('DEBUG', tag, message), meta ?? '');
    }
  },
  info(tag: string, message: string, meta?: unknown): void {
    if (isDev) {
      // eslint-disable-next-line no-console
      console.info(formatLog('INFO', tag, message), meta ?? '');
    }
  },
  warn(tag: string, message: string, meta?: unknown): void {
    // eslint-disable-next-line no-console
    console.warn(formatLog('WARN', tag, message), meta ?? '');
  },
  error(tag: string, message: string, error?: unknown): void {
    // eslint-disable-next-line no-console
    console.error(formatLog('ERROR', tag, message), error ?? '');
  },
};
