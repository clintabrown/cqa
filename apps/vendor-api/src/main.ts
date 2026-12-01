import path from 'node:path';
import { createLogger } from '@cqa/shared';
import dotenv from 'dotenv';
import { loadVendorConfig } from './config';
import { createVendorApp } from './server';
import { registerShutdown } from './shutdown';

// The env files live at the repository root. Resolve the path from this file so
// the app finds the files no matter which directory the process starts in.
// In Docker, Compose injects the environment and these files do not exist.
const repoRoot = path.resolve(__dirname, '../../..');
dotenv.config({ path: path.join(repoRoot, '.env'), quiet: true });
dotenv.config({ path: path.join(repoRoot, '.local-secrets'), quiet: true });

const config = loadVendorConfig();
const logger = createLogger('vendor-api');
const app = createVendorApp(config, { logger });

const server = app.listen(config.port, config.host, () => {
  logger.info('The vendor API started', {
    task: 'startup',
    port: config.port,
    host: config.host,
  });
});

registerShutdown(server, { logger });
