import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { phpBinary } from './php.mjs';
const files = ['public/router.php', ...readdirSync('php').filter(file => file.endsWith('.php')).map(file => `php/${file}`), 'tests/php-unit.php'];
for (const file of files) {
  const result = spawnSync(phpBinary, ['-l', file], { encoding: 'utf8', windowsHide: true });
  if (result.error || result.status !== 0) { console.error(result.error?.message || result.stderr || result.stdout); process.exit(1); }
}
console.log(`${files.length} arquivos PHP sem erros de sintaxe.`);
