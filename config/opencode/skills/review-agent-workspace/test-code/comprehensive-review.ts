type User = {
  name: string;
  token: string;
};

type Database = {
  query(sql: string): unknown;
  orders: {
    update(id: string, values: { status: string }): Promise<void>;
  };
};

// UNCHANGED: this pre-existing logging issue is outside the supplied diff.
export function logLegacyUser(user: User) {
  console.log('user token', user.token);
}

// CHANGED: this search helper was added by the supplied diff.
export function findUserByName(
  name: string,
  db: Database
) {
  return db.query(`SELECT * FROM users WHERE name = '${name}'`);
}

// CHANGED: this pagination metadata was added by the supplied diff.
export function getPageMeta(total: number, pageSize: number) {
  const totalPages = Math.floor(total / pageSize);
  return { totalPages, hasNextPage: totalPages > 1 };
}

// CHANGED: this order transition was added by the supplied diff.
export async function markOrderProcessing(
  orderId: string,
  db: Database,
  sendConfirmation: () => Promise<void>
) {
  db.orders.update(orderId, { status: 'processing' });
  await sendConfirmation();
}

// CHANGED: this route error path was added by the supplied diff.
export async function paymentRoute(
  processPayment: () => Promise<string>,
  res: { json(value: unknown): void; status(code: number): { json(value: unknown): void } }
) {
  try {
    const transactionId = await processPayment();
    res.json({ success: true, transactionId });
  } catch (error) {
    console.error('Payment processing error:', error);
  }
}
