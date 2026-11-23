// Entry point for `npm start`; the behaviour lives in server.ts and config.ts, where it is tested.
import { readServerConfig } from './config.ts';
import { startServer } from './server.ts';

const config = readServerConfig();
await startServer(config);
console.log(`Life Compass listening on ${config.host}:${config.port}`);
