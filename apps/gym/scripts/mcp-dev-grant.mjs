// Local testing for the MCP endpoint without signing in: makes (or reuses) a demo user in the local
// D1 database and gives it an agent grant, then prints the token.
//
//   npm run d1:migrate:local
//   npm run dev                      # in another terminal
//   node scripts/mcp-dev-grant.mjs [read|write]
//
// It only ever touches the local database (`wrangler d1 execute --local`).
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const access = process.argv[2] === 'read' ? 'read' : 'write';
const token = 'chgym_' + randomBytes(32).toString('base64url');
const hash = createHash('sha256').update(token).digest('hex');
const now = new Date().toISOString();
const user = 'usr_mcp_dev';

const sql = [
  `INSERT OR IGNORE INTO users (id, email, name, created_at, updated_at) VALUES ('${user}', 'mcp-dev@chth.local', 'MCP dev user', '${now}', '${now}');`,
  `INSERT INTO mcp_grants (id, user_id, name, token_hash, token_prefix, access, created_at) VALUES ('mcg_${randomUUID()}', '${user}', 'Local dev (${access})', '${hash}', '${token.slice(0, 12)}', '${access}', '${now}');`,
].join(' ');

const run = spawnSync('npx', ['wrangler', 'd1', 'execute', 'jesm-db', '--local', '--command', sql], { stdio: ['ignore', 'ignore', 'inherit'] });
if (run.status !== 0) process.exit(run.status ?? 1);

console.log(`Grant token (${access}): ${token}`);
console.log('\nTry it:');
console.log(`  curl -s http://localhost:8787/mcp -H 'Authorization: Bearer ${token}' -H 'Content-Type: application/json' \\`);
console.log(`    -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`);
console.log(`  npx @modelcontextprotocol/inspector   # Streamable HTTP, URL http://localhost:8787/mcp, header Authorization: Bearer <token>`);
