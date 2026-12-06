// Static checks that need no dependencies:
//  1. every browser script parses
//  2. no secrets, real project URLs or private files are committed
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.resolve(__dirname, '..');
let failed = false;
const fail = m => { console.error('FAIL ' + m); failed = true; };

for (const f of fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js'))) {
  try { execFileSync(process.execPath, ['--check', path.join(root, 'js', f)], { stdio: 'pipe' }); console.log('ok   js/' + f); }
  catch (e) { fail('syntax error in js/' + f + '\n' + e.stderr); }
}

// Files to scan: what git tracks (so a local, ignored config.js is not flagged); fall back to a directory walk.
function listFiles() {
  try {
    return execFileSync('git', ['ls-files'], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').filter(Boolean)
      .map(f => path.join(root, f)).filter(f => fs.existsSync(f));
  } catch (e) {
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
      if (['node_modules', '.git', 'private'].includes(e.name) || e.name === 'config.js') return [];
      const p = path.join(d, e.name);
      return e.isDirectory() ? walk(p) : [p];
    });
    return walk(root);
  }
}
const files = listFiles();
const textExt = /\.(js|mjs|css|html|sql|md|json|yml|yaml|txt)$/;
const patterns = [
  [/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\./, 'looks like a JWT or API key'],
  [/sb_(publishable|secret)_[A-Za-z0-9_-]{10,}/, 'looks like a Supabase key'],
  [/\b[a-z0-9]{20}\.supabase\.co/, 'a real Supabase project URL'],
  [/@gmail\.com|@outlook\.com|@yahoo\.com/i, 'a personal email address']
];
for (const f of files.filter(f => textExt.test(f) && !/package-lock\.json$/.test(f))) {
  const s = fs.readFileSync(f, 'utf8');
  for (const [re, why] of patterns) if (re.test(s)) fail(path.relative(root, f) + ': ' + why);
}
for (const forbidden of ['config.js', 'private']) {
  if (files.some(f => path.relative(root, f).split(path.sep)[0] === forbidden)) fail(forbidden + ' must not be committed');
}
if (!failed) console.log('ok   no secrets or private files tracked (' + files.length + ' files scanned)');
process.exit(failed ? 1 : 0);
