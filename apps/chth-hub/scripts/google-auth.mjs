// One-time: get the Google refresh token the ideas sync needs. Run on your own computer:
//
//   GOOGLE_CLIENT_ID=… GOOGLE_CLIENT_SECRET=… node scripts/google-auth.mjs
//
// It opens a sign-in link, you allow read/write access to Google Tasks, and it prints
// GOOGLE_REFRESH_TOKEN to paste into the repo's Actions secrets. The client must be an
// OAuth client of type "Desktop app" (loopback redirects are allowed for those).
import { createServer } from 'node:http';

const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) { console.error('Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET first.'); process.exit(1); }

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const code = url.searchParams.get('code');
  if (!code) { res.end('Waiting for Google…'); return; }
  const redirect = `http://127.0.0.1:${server.address().port}`;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: 'authorization_code' }) });
  const data = await r.json();
  res.end(data.refresh_token ? 'Done. Back to the terminal.' : 'No refresh token came back; see the terminal.');
  if (data.refresh_token) console.log(`\nGOOGLE_REFRESH_TOKEN=${data.refresh_token}\n`);
  else console.error('Google answered:', data, '\nRemove the app at https://myaccount.google.com/permissions and run this again.');
  server.close();
});

server.listen(0, '127.0.0.1', () => {
  const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  auth.search = new URLSearchParams({ client_id: id, redirect_uri: `http://127.0.0.1:${server.address().port}`, response_type: 'code', scope: 'https://www.googleapis.com/auth/tasks', access_type: 'offline', prompt: 'consent' });
  console.log(`Open this link and allow access to Google Tasks:\n\n${auth}\n`);
});
