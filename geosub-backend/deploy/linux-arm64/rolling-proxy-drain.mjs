// Nginx reloads asynchronously. A new connection may hit the new worker
// while an earlier worker is still accepting or forwarding requests.
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

// Run INSIDE the proxy PID namespace. Output only process roles and identities,
// never the configuration or process command lines. /proc stat field 22 is
// starttime (clock ticks since boot), so a recycled pid is not the same worker.
const inspect = `
  set -eu
  export LC_ALL=C
  readlink /proc/self/ns/pid
  leader=
  for file in /proc/[0-9]*/stat; do
    if ! read -r pid comm state parent rest < "$file" 2>/dev/null; then
      [ ! -d "\${file%/stat}" ] && continue
      exit 1
    fi
    case "$comm" in '(nginx)'|'(nginx-debug)'|'(openresty)') ;; *) continue ;; esac
    # D (I/O) and X (exiting) are not proof of retirement. Do not
    # silently drop them. T/t (stopped or traced) is a hard failure.
    case "$state" in R|S) ;; Z) continue ;; D|X) exit 75 ;; *) exit 1 ;; esac
    set -- $rest
    start=\${18}
    if ! title=$(tr '\\000' ' ' < "/proc/$pid/cmdline") || [ -z "$title" ]; then
      # A retiring child can exit between reading stat and cmdline.
      [ ! -d "/proc/$pid" ] && continue
      if read -r check_pid check_comm check_state rest < "$file" && [ "$check_state" = Z ]; then
        continue
      fi
      exit 75
    fi
    case "$title" in
      *': master process '*)
        role=master
        if [ -z "$leader" ]; then leader=$pid; else leader=ambiguous; fi ;;
      *': worker process is shutting down'*) role=retiring ;;
      *': worker process'*) role=worker ;;
      *': cache manager process'*|*': cache loader process'*|*': privileged agent process'*) role=helper ;;
      *) exit 1 ;;
    esac
    printf '%s %s %s %s\\n' "$role" "$pid" "$parent" "$start"
  done
  [ -n "$leader" ]
  # A forked worker can still have the master's title. Never use the
  # last matching PID for the children list in an ambiguous snapshot.
  if [ "$leader" = ambiguous ]; then echo children; exit 0; fi
  children=$(cat "/proc/$leader/task/$leader/children")
  printf 'children %s\\n' "$children"
`;

class ChangingChildren extends Error {}

export function parseProxyWorkers(output) {
  const [namespace, ...rows] = output.trim().split('\n');
  if (!/^pid:\[\d+\]$/.test(namespace)) throw Error('Unknown proxy PID namespace');
  // Cross-check direct children independently. A partial /proc listing must
  // never turn an unobserved worker into a successful drain.
  const children = rows.pop();
  const ids = new Set();
  const processes = rows.map(row => {
    const match = /^(master|worker|retiring|helper) ([1-9]\d*) (\d+) (\d+)$/.exec(row);
    if (!match || ids.has(match[2])) throw Error('Ambiguous proxy process identity');
    const [, role, pid, parent, start] = match;
    ids.add(pid);
    return { role, pid, parent, key: pid + '/' + start };
  });
  const masters = processes.filter(p => p.role === 'master');
  if (masters.length > 1) {
    // Between fork and setproctitle, one or more direct children may
    // look like their parent. Discard the whole scan, never choose a
    // master. Independent masters cannot be explained by this race.
    if (masters.some(root => masters.every(p => p === root || p.parent === root.pid))) {
      throw new ChangingChildren('Proxy master title transition');
    }
    throw Error('Expected one proxy master');
  }
  if (!/^children [1-9]\d*( [1-9]\d*)*$/.test(children)) throw Error('Unknown proxy children');
  const workers = processes.filter(p => p.role === 'worker' || p.role === 'retiring');
  const direct = processes.filter(p => p.role !== 'master');
  const listed = children.split(' ').slice(1);
  if (masters.length !== 1 || !workers.length || direct.some(p => p.parent !== masters[0].pid)) {
    throw Error('Expected one proxy master and its workers');
  }
  if (listed.length !== direct.length || new Set(listed).size !== listed.length ||
      listed.some(pid => !direct.some(p => p.pid === pid))) {
    throw new ChangingChildren('Proxy children changed during inspection');
  }
  return {
    master: namespace + '/' + masters[0].key,
    workers: workers.map(p => p.key).sort(),
    retiring: workers.filter(p => p.role === 'retiring').map(p => p.key)
  };
}

export function readProxyWorkers(config, execute = execFileSync) {
  const container = config.proxyContainer;
  const shell = ['sh', '-ec', inspect];
  const command = container ? ['docker', 'exec', container, ...shell] : shell;
  const deadline = performance.now() + 2500;
  const read = () => {
    const timeout = Math.floor(deadline - performance.now());
    if (timeout < 1) throw Error('Proxy inspection timed out');
    try {
      return execute(command[0], command.slice(1), {
        timeout, killSignal: 'SIGKILL', encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']
      });
    } catch (error) {
      if (error.status === 75) throw new ChangingChildren('Proxy process transition');
      throw Error('Cannot inspect proxy workers');
    }
  };
  try {
    return parseProxyWorkers(read());
  } catch (error) {
    if (!(error instanceof ChangingChildren)) throw error;
    // A child may have been reaped during the scan. Discard the entire
    // sample and require a complete, matching view on a single retry.
    return parseProxyWorkers(read());
  }
}

// One controller operation owns this state through any reverse switch. Keep the
// pre-signal identities even if reload throws or the first target probe fails.
export function createProxyDrain({ snapshot, readPort, timeoutMs = 30000, now = () => performance.now(), sleep = delay }) {
  let master, pending, blocked = false;
  function observe() {
    if (blocked) throw Error('Proxy drain unverified');
    const view = snapshot();
    master ??= view.master;
    if (!master || view.master !== master || !view.workers.length) throw Error('Proxy identity changed');
    return view;
  }
  // Outside the price lock, allow transient process exits to settle.
  // Never combine a partial snapshot with earlier successful probes.
  function poll() {
    try { return observe(); }
    catch (error) {
      if (!(error instanceof ChangingChildren)) throw error;
      return null;
    }
  }
  return {
    block() { blocked = true; },
    get blocked() { return blocked; },
    prepare() {
      try {
        const view = observe();
        if (pending || view.retiring.length) throw Error('Proxy already draining');
        const workers = new Set(view.workers);
        // Arm only immediately before signalling. A rejected lease has
        // not initiated a reload, so it must not leave a phantom transition.
        let armed = false;
        return () => {
          if (armed || blocked || pending) throw Error('Proxy drain already armed');
          armed = true;
          pending = workers;
        };
      } catch (error) {
        blocked = true;
        throw error;
      }
    },
    async confirm(port) {
      const deadline = now() + timeoutMs;
      try {
        let stable = 0, last;
        while (now() < deadline) {
          const view = poll();
          if (!view) {
            stable = 0;
            await sleep(150);
            continue;
          }
          const remaining = view.retiring.length || view.workers.some(id => pending?.has(id));
          const current = view.workers.join(',');
          if (remaining) {
            stable = 0;
          } else {
            if (await readPort() !== port) throw Error('Unexpected proxy port during drain');
            stable = last === current ? stable + 1 : 1;
            if (stable >= 3) {
              const final = poll();
              if (final && !final.retiring.length && final.workers.join(',') === current && now() < deadline) {
                const receipt = { previousWorkers: pending?.size ?? 0, workers: view.workers.length, probes: stable };
                pending = undefined;
                return receipt;
              }
              stable = 0;
            }
          }
          last = current;
          await sleep(150);
        }
        throw Error('Proxy drain timed out');
      } catch (error) {
        blocked = true;
        throw error;
      }
    }
  };
}
