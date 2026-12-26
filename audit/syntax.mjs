import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
const scripts = readdirSync('src').filter((file) => file.endsWith('.js'));
for (const file of scripts) execFileSync(process.execPath, ['--check', 'src/' + file], { stdio: 'inherit' });
console.log('Parsed', scripts.length, 'game scripts');
