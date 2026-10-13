export type WorkmuxStatus = 'working' | 'waiting' | 'done' | 'clear';

type SessionData = {
  root(id: string): string;
  family(id: string): string[];
  status(id: string): string;
  permission: { list(id: string): unknown[] | undefined };
  form: { list(id: string): unknown[] | undefined };
};

export function sessionStatus(
  sessions: SessionData,
  activeID: string | undefined,
): WorkmuxStatus {
  if (!activeID) return 'clear';
  const root = sessions.root(activeID);
  const family = new Set([root, activeID, ...sessions.family(root)]);
  for (const id of family) {
    if (sessions.permission.list(id)?.length || sessions.form.list(id)?.length) {
      return 'waiting';
    }
  }
  for (const id of family) {
    if (sessions.status(id) === 'running') return 'working';
  }
  return 'done';
}

export function createReporter(
  read: () => WorkmuxStatus,
  write: (status: WorkmuxStatus) => Promise<void>,
  onError: (error: unknown) => void,
  now = Date.now,
) {
  let lastReported: WorkmuxStatus | undefined;
  let lastWritten = 0;
  let pending = false;
  let running: Promise<void> | undefined;
  let disposed = false;

  async function drain() {
    while (pending && !disposed) {
      pending = false;
      const status = read();
      // Workmux acknowledges waiting/done on focus. Reassert a still-blocked
      // or working session, but leave acknowledged completion cleared.
      const heartbeat = (status === 'working' || status === 'waiting') &&
        now() - lastWritten >= 5000;
      if (status === lastReported && !heartbeat) continue;
      try {
        await write(status);
        lastReported = status;
        lastWritten = now();
      } catch (error) {
        onError(error);
        // Do not cache a failed write; the next refresh retries it.
        break;
      }
    }
  }

  return {
    refresh() {
      if (disposed) return Promise.resolve();
      pending = true;
      running ??= drain().finally(() => { running = undefined; });
      return running;
    },
    dispose() { disposed = true; },
  };
}
