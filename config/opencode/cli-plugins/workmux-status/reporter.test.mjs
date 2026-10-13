import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReporter, sessionStatus } from './reporter.ts';

function fixture() {
  const states = new Map();
  const permissions = new Map();
  const forms = new Map();
  const sessions = {
    root: (id) => id === 'child' ? 'root' : id,
    family: (id) => id === 'root' ? ['root', 'child'] : [id],
    status: (id) => states.get(id) ?? 'idle',
    permission: { list: (id) => permissions.get(id) ?? [] },
    form: { list: (id) => forms.get(id) ?? [] },
  };
  return { sessions, states, permissions, forms };
}

test('already-running V2 session is working without a new start event', () => {
  const { sessions, states } = fixture();
  states.set('root', 'running');
  assert.equal(sessionStatus(sessions, 'root'), 'working');
});

test('child execution keeps the pane working after the parent goes idle', () => {
  const { sessions, states } = fixture();
  states.set('child', 'running');
  assert.equal(sessionStatus(sessions, 'root'), 'working');
  assert.equal(sessionStatus(sessions, 'child'), 'working');
  states.set('child', 'idle');
  assert.equal(sessionStatus(sessions, 'root'), 'done');
});

test('permissions and V2 forms take priority until every request resolves', () => {
  const { sessions, states, permissions, forms } = fixture();
  states.set('root', 'running');
  permissions.set('child', [{ id: 'p1' }, { id: 'p2' }]);
  forms.set('root', [{ id: 'f1' }]);
  assert.equal(sessionStatus(sessions, 'root'), 'waiting');
  permissions.set('child', [{ id: 'p2' }]);
  assert.equal(sessionStatus(sessions, 'root'), 'waiting');
  permissions.delete('child');
  assert.equal(sessionStatus(sessions, 'root'), 'waiting');
  forms.delete('root');
  assert.equal(sessionStatus(sessions, 'root'), 'working');
});

test('route changes ignore other session families and home clears status', () => {
  const { sessions, states, forms } = fixture();
  states.set('root', 'running');
  forms.set('child', [{}]);
  assert.equal(sessionStatus(sessions, 'other'), 'done');
  assert.equal(sessionStatus(sessions, undefined), 'clear');
});

test('reporter deduplicates writes and heartbeats active but not done status', async () => {
  let status = 'working';
  let clock = 10000;
  const writes = [];
  const reporter = createReporter(
    () => status,
    async (value) => { writes.push(value); },
    assert.fail,
    () => clock,
  );
  await reporter.refresh();
  await reporter.refresh();
  clock += 5000;
  await reporter.refresh();
  status = 'waiting';
  await reporter.refresh();
  clock += 5000;
  await reporter.refresh();
  status = 'done';
  await reporter.refresh();
  clock += 10000;
  await reporter.refresh();
  assert.deepEqual(writes, ['working', 'working', 'waiting', 'waiting', 'done']);
  reporter.dispose();
  status = 'working';
  await reporter.refresh();
  assert.equal(writes.length, 5);
});

test('failed writes retry without poisoning future status updates', async () => {
  let attempts = 0;
  let status = 'working';
  const errors = [];
  const writes = [];
  const reporter = createReporter(
    () => status,
    async (value) => {
      attempts++;
      if (attempts === 1) throw new Error('temporary failure');
      writes.push(value);
    },
    (error) => errors.push(error),
  );
  await reporter.refresh();
  await reporter.refresh();
  status = 'done';
  await reporter.refresh();
  assert.equal(errors.length, 1);
  assert.deepEqual(writes, ['working', 'done']);
});

test('changes during an in-flight write are serialized using latest state', async () => {
  let status = 'working';
  let release;
  const writes = [];
  const reporter = createReporter(
    () => status,
    async (value) => {
      writes.push(value);
      if (writes.length === 1) await new Promise((resolve) => { release = resolve; });
    },
    assert.fail,
  );
  const first = reporter.refresh();
  status = 'waiting';
  const second = reporter.refresh();
  release();
  await Promise.all([first, second]);
  assert.deepEqual(writes, ['working', 'waiting']);
});
