import path from 'node:path';
import dotenv from 'dotenv';
import { createLogger } from '@cqa/shared';
import { loadVendorConfig } from './config';
import { registerShutdown } from './shutdown';
import { createVendorApp } from './server';

// The env files live at the repository root. Resolve the path from this file so
// the app finds the files no matter which directory the process starts in.
// In Docker, Compose injects the environment and these files do not exist.
const repoRoot = path.resolve(__dirname, '../../..');
dotenv.config({ path: path.join(repoRoot, '.env'), quiet: true });
dotenv.config({ path: path.join(repoRoot, '.local-secrets'), quiet: true });

const config = loadVendorConfig();
const logger = createLogger('vendor-api');
const app = createVendorApp(config, { logger });

const server = app.listen(config.port, () => {
  logger.info('The vendor API started', { task: 'startup', port: config.port });
});

registerShutdown(server, { logger });
