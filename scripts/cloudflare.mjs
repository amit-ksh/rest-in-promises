/**
 * Builds and deploys to Cloudflare Workers: npm run deploy
 * The adapter copies .env files into the code it uploads, so this builds in a clean folder without
 * them, checks that no key got in, and sends the keys as encrypted secrets instead.
 * Options: --build stops before uploading anything.
 */
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const SECRETS = ['SPONSOR_SECRET_KEY', 'GEMINI_API_KEY', 'SOLANA_RPC_URL', 'HIDDEN_PLAYERS', 'GITHUB_TOKEN'];
const local = existsSync('.env.local') ? parseEnv(readFileSync('.env.local', 'utf8')) : {};
const secrets = Object.fromEntries(SECRETS.filter((k) => local[k]).map((k) => [k, local[k]]));
if (!secrets.SOLANA_RPC_URL) {
  // The official server refuses Cloudflare, and these two refuse it when they are busy.
  secrets.SOLANA_RPC_URL = 'https://solana-devnet.api.onfinality.io/public,https://devnet.rpcpool.com';
  console.warn('SOLANA_RPC_URL is empty. Free public servers often refuse Cloudflare, so add one with your own key.');
}
const site = /"SITE_URL": "([^"]+)"/.exec(readFileSync('wrangler.jsonc', 'utf8'))[1];

const dir = mkdtempSync(join(tmpdir(), 'dbqd-'));
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter((f) => f && existsSync(f));
if (files.some((f) => /(^|\/)(\.env(?!\.example)|\.dev\.vars)/.test(f))) throw new Error('An .env file is not ignored by git.');
for (const f of files) cpSync(f, join(dir, f));

const env = { ...process.env, SITE_URL: site, NEXT_TELEMETRY_DISABLED: '1', WRANGLER_HIDE_BANNER: 'true' };
for (const k of SECRETS) delete env[k];
const run = (cmd, more = {}) => execSync(cmd, { cwd: dir, env, stdio: 'inherit', ...more });
try {
  run('npm ci --no-audit --no-fund --loglevel=error');
  run('npx opennextjs-cloudflare build');
  const out = join(dir, '.open-next');
  for (const f of readdirSync(out, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const text = readFileSync(join(f.parentPath, f.name), 'latin1');
    for (const k of ['SPONSOR_SECRET_KEY', 'GEMINI_API_KEY', 'GITHUB_TOKEN']) if (secrets[k] && text.includes(secrets[k])) throw new Error(`${k} is inside ${f.name}. Nothing was uploaded.`);
  }
  console.log('No keys in the build.');
  if (process.argv.includes('--build')) console.log(`Built in ${dir}`);
  else {
    run('npx opennextjs-cloudflare deploy');
    if (Object.keys(secrets).length) run('npx wrangler secret bulk', { input: JSON.stringify(secrets), stdio: ['pipe', 'inherit', 'inherit'] });
    console.log(`Live at ${site}`);
  }
} finally { if (!process.argv.includes('--build')) rmSync(dir, { recursive: true, force: true }); }
