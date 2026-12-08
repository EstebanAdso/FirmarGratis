import { buildApp } from './app.mjs';

const app = await buildApp();
const port = Number(process.env.PORT || 4321);
const host = process.env.HOST || '0.0.0.0';

const close = async (signal) => {
  app.log.info({ signal }, 'cerrando');
  try {
    await app.close();
  } finally {
    process.exit(0);
  }
};
process.on('SIGINT', close);
process.on('SIGTERM', close);

try {
  await app.listen({ port, host });
  console.log(`FirmarGratis en http://localhost:${port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
