import { Plugin } from '@opencode/plugin/tui';
import { createReporter, sessionStatus } from './reporter.ts';

export default Plugin.define({
  id: 'workmux-status',
  async setup(context) {
    // This plugin belongs to the local terminal, not the shared server.
    if (!process.env.TMUX_PANE) return;

    const runWorkmux = async (args: string[]) => {
      const child = Bun.spawn(['workmux', ...args], {
        stdin: 'ignore',
        stdout: 'ignore',
        stderr: 'pipe',
      });
      const stderr = await new Response(child.stderr).text();
      const exitCode = await child.exited;
      if (exitCode !== 0) {
        throw new Error(`workmux ${args.join(' ')}: ${stderr.trim() || exitCode}`);
      }
    };

    await runWorkmux(['register-agent']);
    const reporter = createReporter(
      () => {
        const route = context.ui.router.current();
        return sessionStatus(
          context.data.session,
          route.type === 'session' ? route.sessionID : undefined,
        );
      },
      (status) => runWorkmux(['set-window-status', status]),
      (error) => console.error('[workmux-status]', error),
    );
    // V2's cache consumes event.data and session.execution.*. Reading it also
    // covers sessions already running when this client/plugin attaches.
    const stop = context.data.listen(() => {
      queueMicrotask(() => { void reporter.refresh(); });
    });
    // Cached reads only: detect route changes and repair focus-cleared status
    // without polling the server or spawning a process on every token.
    const timer = setInterval(() => { void reporter.refresh(); }, 1000);
    await reporter.refresh();

    return () => {
      stop();
      clearInterval(timer);
      reporter.dispose();
    };
  },
});
