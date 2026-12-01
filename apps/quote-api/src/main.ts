import path from 'node:path';
import dotenv from 'dotenv';
import { createLogger } from '@cqa/shared';
import { loadQuoteApiConfig } from './config';
import { registerShutdown } from './shutdown';
import { createQuoteApiApp } from './server';

// Local development: load the repo-root env files.
// In Docker, Compose injects the environment and these files do not exist.
dotenv.config({ path: path.resolve(process.cwd(), '.env'), quiet: true });
dotenv.config({ path: path.resolve(process.cwd(), '.local-secrets'), quiet: true });

const config = loadQuoteApiConfig();
const logger = createLogger('quote-api');
const app = createQuoteApiApp(config, { logger });

const server = app.listen(config.port, () => {
  logger.info('The quote API started', { task: 'startup', port: config.port });
});

registerShutdown(server, { logger });
