import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

// A bind mount can lag behind an atomic host rename. Only a missing
// guest path may be sampled again. Never retry a signal or a failed -t.
export async function verifyProxyRoute(config, expected, {
  execute = execFileSync, sleep = delay, now = () => performance.now()
} = {}) {
  const file = config.proxyRouteFile || config.routeFile;
  const deadline = now() + 2000;
  const checkLocal = name => {
    if (!readFileSync(name).equals(Buffer.from(expected))) throw Error('Local proxy route changed');
  };
  checkLocal(config.routeFile);
  if (!config.proxyContainer) {
    checkLocal(file);
    return;
  }
  for (;;) {
    const timeout = Math.floor(deadline - now());
    if (timeout < 1) throw Error('Proxy route visibility timed out');
    let bytes;
    try {
      bytes = execute('docker', ['exec', config.proxyContainer, 'sh', '-ec',
        '[ -e "$1" ] || exit 75; exec cat "$1"', 'route', file], {
        timeout, killSignal: 'SIGKILL', stdio: ['ignore','pipe','pipe'], maxBuffer: 1024 * 1024
      });
    } catch (error) {
      if (error.status !== 75) throw Error('Cannot read proxy route inside container');
      await sleep(100);
      continue;
    }
    if (!bytes.equals(Buffer.from(expected))) throw Error('Mounted proxy route differs');
    checkLocal(config.routeFile);
    if (now() >= deadline) throw Error('Proxy route visibility timed out');
    return;
  }
}
