import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const { chromium } = require(process.env.CODECAMPUS_PLAYWRIGHT_MODULE
  || '../../../.cache/qa/node_modules/playwright');
export const browserOptions = {
  channel: process.env.CODECAMPUS_BROWSER_CHANNEL || 'msedge',
  headless: true,
  args: ['--no-first-run'],
};
