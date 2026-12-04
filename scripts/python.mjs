import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';

const venv = fileURLToPath(new URL(process.platform === 'win32' ? '../.venv/Scripts/python.exe' : '../.venv/bin/python', import.meta.url));
export const pythonBinary = process.env.PYTHON_BINARY || (existsSync(venv) ? venv : process.platform === 'win32' ? 'python' : 'python3');
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const command = process.argv[2] || 'serve';
  const args = command === 'test' ? ['-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_*.py']
    : command === 'serve' ? ['-m', 'server.app']
    : ['-m', 'server.console', command, ...process.argv.slice(3)];
  const child = spawn(pythonBinary, args, { stdio: 'inherit', windowsHide: true, env: { ...process.env, PYTHONUTF8: '1' } });
  child.on('error', error => { console.error(`Não foi possível iniciar o Python: ${error.message}. Configure PYTHON_BINARY ou instale Python 3.10+.`); process.exitCode = 1; });
  child.on('exit', code => { process.exitCode = code ?? 1; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
}
