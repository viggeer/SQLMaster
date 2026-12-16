import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadConfig } from '../backend/src/config/env.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const environmentPath = path.resolve(currentDirectory, '../.env');
const backupsDirectory = path.resolve(currentDirectory, '../backups');

function backupFileName(now = new Date()) {
  return `sqlmaster-${now.toISOString().replace(/[:.]/g, '-')}.sql`;
}

export function dumpArguments(config) {
  return [
    `--host=${config.database.host}`,
    `--port=${config.database.port}`,
    `--user=${config.database.root.user}`,
    '--single-transaction',
    '--routines',
    '--events',
    '--databases',
    'sqlmaster'
  ];
}

export async function createBackup(config, runDump = spawn, now = new Date()) {
  await mkdir(backupsDirectory, { recursive: true });
  const outputPath = path.join(backupsDirectory, backupFileName(now));
  const output = createWriteStream(outputPath, { flags: 'wx' });

  try {
    await new Promise((resolve, reject) => {
      const child = runDump(process.env.MYSQLDUMP_PATH || 'mysqldump', dumpArguments(config), {
        env: { ...process.env, MYSQL_PWD: config.database.root.password },
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      let standardError = '';

      child.stdout.pipe(output);
      child.stderr.on('data', (chunk) => {
        standardError += chunk.toString();
      });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0) {
          resolve();
          return;
        }
        reject(new Error(standardError || `mysqldump завершился с кодом ${code}.`));
      });
    });
  } catch (error) {
    output.destroy();
    await rm(outputPath, { force: true });
    throw error;
  }

  return outputPath;
}

async function runCommand() {
  process.loadEnvFile(environmentPath);
  const config = loadConfig();
  const outputPath = await createBackup(config);
  console.log(`Резервная копия создана: ${path.relative(path.resolve(currentDirectory, '..'), outputPath)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCommand().catch((error) => {
    if (error.code === 'ENOENT') {
      console.error('Не найден mysqldump. Установите MySQL Server 8.0 или добавьте его каталог bin в PATH.');
    } else {
      console.error('Не удалось создать резервную копию sqlmaster. Проверьте параметры подключения.');
    }
    process.exitCode = 1;
  });
}
