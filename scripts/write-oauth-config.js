// Writes src/oauth-client.json from the FT_GOOGLE_CLIENT_ID and FT_GOOGLE_CLIENT_SECRET
// environment variables, so the built app signs in with Google without any setup screen.
// The file is git-ignored. The values are never printed.
'use strict';
const fs = require('fs');
const path = require('path');
const { CLIENT_ID_RE, CLIENT_SECRET_RE } = require('../src/google');

const file = process.env.FT_OAUTH_CONFIG_FILE || path.join(__dirname, '..', 'src', 'oauth-client.json'); // override for tests only
const id = (process.env.FT_GOOGLE_CLIENT_ID || '').trim();
const secret = (process.env.FT_GOOGLE_CLIENT_SECRET || '').trim();

if (!id && !secret) {
  console.log(fs.existsSync(file)
    ? 'Using the Google client already in src/oauth-client.json.'
    : 'No Google client built in: the app will ask for one on its first screen.');
  process.exit(0);
}
if (!CLIENT_ID_RE.test(id)) { console.error('FT_GOOGLE_CLIENT_ID does not look like a Google OAuth client ID (…apps.googleusercontent.com).'); process.exit(1); }
if (!CLIENT_SECRET_RE.test(secret)) { console.error('FT_GOOGLE_CLIENT_SECRET does not look like a Google OAuth client secret.'); process.exit(1); }
fs.writeFileSync(file, JSON.stringify({ client_id: id, client_secret: secret }) + '\n', { mode: 0o600 });
console.log('Built-in Google client written to src/oauth-client.json.');
