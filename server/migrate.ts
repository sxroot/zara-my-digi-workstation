/**
 * One-shot migration runner: `npm run db:migrate`.
 * Applies migrations/*.sql to the configured MariaDB target and exits.
 */
import { createStore } from './store';

async function main(): Promise<void> {
  const { store, kind } = createStore(process.env);
  // eslint-disable-next-line no-console
  console.log(`[zara-my-digi] store driver: ${kind}`);
  await store.load();
  // eslint-disable-next-line no-console
  console.log('[zara-my-digi] migrations applied and seed verified.');
  await store.close();
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('[zara-my-digi] migration failed:', error);
  process.exit(1);
});
