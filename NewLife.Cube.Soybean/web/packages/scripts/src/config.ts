import process from 'node:process';
import type { CliOption } from './types';

/** 读取 CLI 默认选项。独立仓库只保留构建所需的最小配置。 */
export async function loadCliOptions(): Promise<CliOption> {
  return {
    cwd: process.cwd(),
    cleanupDirs: ['**/dist', '**/pnpm-lock.yaml', '**/node_modules', '!node_modules/**'],
    ncuCommandArgs: ['--deep', '-u'],
    changelogOptions: {},
    gitCommitVerifyIgnores: []
  };
}
