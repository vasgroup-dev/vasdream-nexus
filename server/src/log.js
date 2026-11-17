// Tiny JSON-lines logger. Never pass request bodies or tokens to it.
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

export function createLogger(level = 'info', write = (line) => process.stdout.write(line)) {
  const min = LEVELS[level] ?? LEVELS.info;
  const log = (lvl, fields) => {
    if (LEVELS[lvl] < min) return;
    write(JSON.stringify({ t: new Date().toISOString(), level: lvl, ...fields }) + '\n');
  };
  return {
    debug: (f) => log('debug', f),
    info: (f) => log('info', f),
    warn: (f) => log('warn', f),
    error: (f) => log('error', f),
  };
}
