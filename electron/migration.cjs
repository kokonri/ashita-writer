'use strict';

const path = require('node:path');
const fsp = require('node:fs').promises;

async function pathExists(target) {
  try {
    await fsp.access(target);
    return true;
  } catch {
    return false;
  }
}

async function directoryHasEntries(target) {
  try {
    return (await fsp.readdir(target)).length > 0;
  } catch {
    return false;
  }
}

async function copyFileIfMissing(source, target) {
  if (!(await pathExists(source)) || (await pathExists(target))) return false;
  await fsp.mkdir(path.dirname(target), { recursive: true });
  await fsp.copyFile(source, target);
  return true;
}

/**
 * 只迁移设置与密钥文件；已有新文件时不覆盖，旧目录保留不动。
 */
async function migrateLegacyDataFiles(legacyDataDir, dataDir) {
  const copied = [];
  for (const name of ['settings.json', 'secrets.json']) {
    if (await copyFileIfMissing(path.join(legacyDataDir, name), path.join(dataDir, name))) {
      copied.push(name);
    }
  }
  return copied;
}

async function copyDirectoryContents(sourceDir, targetDir) {
  const parentDir = path.dirname(targetDir);
  await fsp.mkdir(parentDir, { recursive: true });
  const stagingDir = path.join(
    parentDir,
    `.ashita-library-migrating-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
  );
  await fsp.mkdir(stagingDir, { recursive: false });
  const entries = await fsp.readdir(sourceDir, { withFileTypes: true });
  try {
    for (const entry of entries) {
      await fsp.cp(
        path.join(sourceDir, entry.name),
        path.join(stagingDir, entry.name),
        { recursive: true, force: false, errorOnExist: true },
      );
    }
    // 先完整复制到同级临时文件夹，再一次性改名，避免中途失败留下“半个书库”。
    if (await directoryHasEntries(targetDir)) {
      throw new Error('目标书库在迁移过程中出现了新内容，已放弃复制。');
    }
    try {
      await fsp.rmdir(targetDir);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    await fsp.rename(stagingDir, targetDir);
  } catch (error) {
    await fsp.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

function normalizeForCompare(value) {
  const resolved = path.resolve(value);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/**
 * 决定本次启动使用的书库位置。
 *
 * 优先级：用户自定义的位置 > 命令行/测试环境覆盖 > 新默认位置。
 * 若旧版默认书库有内容而新默认书库为空，会把旧书库复制到新默认位置，旧目录保留。
 * 旧版设置里若仍记录着旧默认位置，会自动改指向新默认位置。
 */
async function prepareLibraryDirectory({
  legacyDefaultDir,
  newDefaultDir,
  configuredDir = null,
  envDir = null,
}) {
  const legacyDefault = path.resolve(legacyDefaultDir);
  const newDefault = path.resolve(newDefaultDir);
  const configured = configuredDir ? path.resolve(configuredDir) : null;
  const environment = envDir ? path.resolve(envDir) : null;
  const configuredIsLegacyDefault = Boolean(
    configured && normalizeForCompare(configured) === normalizeForCompare(legacyDefault),
  );

  if (configured && !configuredIsLegacyDefault) {
    return { libraryDir: configured, migrated: false, settingShouldUpdate: false };
  }
  if (environment) {
    return { libraryDir: environment, migrated: false, settingShouldUpdate: false };
  }

  try {
    if (!(await directoryHasEntries(newDefault)) && (await directoryHasEntries(legacyDefault))) {
      await copyDirectoryContents(legacyDefault, newDefault);
      return {
        libraryDir: newDefault,
        migrated: true,
        settingShouldUpdate: configuredIsLegacyDefault && normalizeForCompare(newDefault) !== normalizeForCompare(legacyDefault),
      };
    }
  } catch {
    // 复制失败时保留旧默认位置，至少保证本次可以正常打开书稿。
    return { libraryDir: legacyDefault, migrated: false, settingShouldUpdate: false };
  }
  return {
    libraryDir: newDefault,
    migrated: false,
    settingShouldUpdate: configuredIsLegacyDefault && normalizeForCompare(newDefault) !== normalizeForCompare(legacyDefault),
  };
}

module.exports = {
  migrateLegacyDataFiles,
  prepareLibraryDirectory,
  directoryHasEntries,
};
