// Builds one self-contained HTML file (works offline, can be sent over WhatsApp).
// Usage: node build.js
const fs = require('fs');
const path = require('path');

const root = __dirname;
const src = fs.readFileSync(path.join(root, 'src', 'index.src.html'), 'utf8');
const gsap = fs.readFileSync(path.join(root, 'vendor', 'gsap.min.js'), 'utf8');
const font = fs.readFileSync(path.join(root, 'vendor', 'andika.woff2')).toString('base64');
const rubikHe = fs.readFileSync(path.join(root, 'vendor', 'rubik-hebrew.woff2')).toString('base64');
const rubikLat = fs.readFileSync(path.join(root, 'vendor', 'rubik-latin.woff2')).toString('base64');
const topics = fs.readFileSync(path.join(root, 'src', 'topics.data.js'), 'utf8');
const varelaHe = fs.readFileSync(path.join(root, 'vendor', 'varela-hebrew.woff2')).toString('base64');
const varelaLat = fs.readFileSync(path.join(root, 'vendor', 'varela-latin.woff2')).toString('base64');

if (!src.includes('/*GSAP_INLINE*/') || !src.includes('/*FONT_B64*/') || !src.includes('/*RUBIK_HE_B64*/') || !src.includes('/*RUBIK_LAT_B64*/') || !src.includes('/*TOPICS_DATA*/')) {
  throw new Error('placeholders missing in src/index.src.html');
}

if (!src.includes('/*APP_VERSION*/') || !src.includes('/*APP_BUILT*/')) {
  throw new Error('version placeholders missing in src/index.src.html');
}
const full = src
  .replace('/*GSAP_INLINE*/', () => gsap)
  .replace('/*FONT_B64*/', () => font)
  .replace('/*RUBIK_HE_B64*/', () => rubikHe)
  .replace('/*RUBIK_LAT_B64*/', () => rubikLat)
  .replace('/*TOPICS_DATA*/', () => topics)
  .replace('/*VARELA_HE_B64*/', () => varelaHe)
  .replace('/*VARELA_LAT_B64*/', () => varelaLat);

// Version = short hash of the game itself, so it changes only when the game changes.
// The date is kept from the last build of the same version, so rebuilding does not look like an update.
const version = require('crypto').createHash('sha256').update(full).digest('hex').slice(0, 8);
const verFile = path.join(root, 'docs', 'version.json');
let prev = null;
try { prev = JSON.parse(fs.readFileSync(verFile, 'utf8')); } catch (e) {}
const d = new Date();
const two = n => String(n).padStart(2, '0');
const built = prev && prev.version === version ? prev.built
  : `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`;
const page = full
  .replace('/*APP_VERSION*/', version)
  .replace('/*APP_BUILT*/', built);

/* Content security policy: the browser runs only our own inline scripts (each one by its exact fingerprint,
   so injected code does not run), the pinned Firebase library from Google, and Google sign-in.
   Data goes only to Google's Firebase services. No plugins, and forms are not sent anywhere. */
const crypto = require('crypto');
const scriptHashes = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(m => `'sha256-${crypto.createHash('sha256').update(m[1].replace(/\r\n?/g, '\n'), 'utf8').digest('base64')}'`);   // the HTML parser turns CRLF into LF before it checks the fingerprint
const csp = [
  "default-src 'self'",
  `script-src 'self' ${scriptHashes.join(' ')} https://apis.google.com`,   // the Firebase library is on our own site ('self'); apis.google.com = Google sign-in
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob: data:",
  "connect-src 'self' https://*.googleapis.com https://www.gstatic.com",
  "frame-src https://english-letters-game.firebaseapp.com https://accounts.google.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');
if (!page.includes('<meta charset="utf-8">')) throw new Error('charset meta missing: the security policy has no place');
const out = page.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="referrer" content="strict-origin-when-cross-origin">`);

// dist/  -> the single file to send over WhatsApp (not committed)
// docs/  -> served by GitHub Pages (main branch, /docs folder)
const targets = [
  path.join(root, 'dist', 'english-letters-A-H.html'),
  path.join(root, 'docs', 'index.html'),
];
for (const outFile of targets) {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, out, 'utf8');
  console.log('built', outFile, Math.round(out.length / 1024) + 'KB');
}
fs.writeFileSync(path.join(root, 'docs', '.nojekyll'), '');
// the game asks for this file to know if a newer version exists
fs.writeFileSync(verFile, JSON.stringify({ version, built }) + '\n', 'utf8');
console.log('version', version, built);

// vendor/firebase -> docs/firebase: Google's sign-in library, served from our own site
fs.mkdirSync(path.join(root, 'docs', 'firebase'), { recursive: true });
for (const f of ['firebase-app.js', 'firebase-auth.js']) fs.copyFileSync(path.join(root, 'vendor', 'firebase', f), path.join(root, 'docs', 'firebase', f));

// pwa/ -> docs/: install-as-app files (manifest, offline service worker, icons). Used only on the website.
for (const f of fs.readdirSync(path.join(root, 'pwa'))) {
  fs.copyFileSync(path.join(root, 'pwa', f), path.join(root, 'docs', f));
  console.log('copied', f);
}
