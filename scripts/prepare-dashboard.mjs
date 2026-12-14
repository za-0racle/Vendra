import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
import { format } from 'prettier';
fs.mkdirSync('supabase/dashboard', { recursive: true });
const shared = [
  'supabase/functions/_shared/catalog.js',
  'supabase/functions/_shared/ghana.js',
  'supabase/functions/_shared/orders.js',
  'supabase/functions/_shared/http.ts',
]
  .map((path) => fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
  .join('\n\n');
for (const name of ['place-order', 'admin-orders', 'track-order']) {
  const entry = fs
    .readFileSync(`supabase/functions/${name}/index.ts`, 'utf8')
    .replace(/^\uFEFF/, '')
    .replace(/^import\s[\s\S]*?;\r?\n/gm, '');
  const code =
    '// Generated dashboard copy. Paste the entire file into Supabase index.ts.\n// Regenerate with: npm run prepare:dashboard\n' +
    (shared + '\n\n' + entry).replace(/^import\s[\s\S]*?;\r?\n/gm, '').replace(/^export /gm, '');
  new vm.Script(stripTypeScriptTypes(code));
  fs.writeFileSync(
    `supabase/dashboard/${name}.ts`,
    await format(code, {
      filepath: `supabase/dashboard/${name}.ts`,
      singleQuote: true,
      printWidth: 100,
    }),
  );
  console.log(`Prepared supabase/dashboard/${name}.ts (standalone; syntax checked)`);
}

const health = fs
  .readFileSync('supabase/functions/backend-health/index.ts', 'utf8')
  .replace(/^\uFEFF/, '');
new vm.Script(stripTypeScriptTypes(health));
fs.writeFileSync(
  'supabase/dashboard/backend-health.ts',
  await format(
    '// Paste this entire file into the backend-health function in Supabase.\n' + health,
    { filepath: 'supabase/dashboard/backend-health.ts', singleQuote: true, printWidth: 100 },
  ),
);
console.log('Prepared supabase/dashboard/backend-health.ts (standalone; syntax checked)');
