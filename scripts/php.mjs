import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';

export const phpBinary = process.env.PHP_BINARY || (process.platform === 'win32' && existsSync('C:/xampp/php/php.exe') ? 'C:/xampp/php/php.exe' : 'php');
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const command = process.argv[2] || 'serve';
  const args = command === 'test' ? ['tests/php-unit.php'] : command === 'serve'
    ? ['-d', 'display_errors=0', '-d', 'display_startup_errors=0', '-S', `0.0.0.0:${process.env.PORT || 3001}`, '-t', 'public', 'public/router.php']
    : ['php/console.php', command, ...process.argv.slice(3)];
  const child = spawn(phpBinary, args, { stdio: 'inherit', windowsHide: true });
  child.on('error', error => { console.error(`Não foi possível iniciar PHP: ${error.message}. Configure PHP_BINARY ou instale PHP 8.2+.`); process.exitCode = 1; });
  child.on('exit', code => { process.exitCode = code ?? 1; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
}
