import fs from 'fs';
import path from 'path';
import { FilesystemLockManager } from '../../services/storage/filesystemLock.manager';

async function main() {
  const args = process.argv.slice(2);
  let storageRoot = '';
  let checksum = '';
  let ownerId = 'child_proc';
  let fencingToken = 1;
  let timeoutMs = 1000;
  let leaseDurationMs = 5000;
  let mode = 'attempt'; // 'attempt' | 'hold-and-wait' | 'stale-release' | 'query'
  let targetFile = '';
  let writeContent = '';
  let holdMs = 50;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--storage-root') storageRoot = args[++i];
    if (args[i] === '--checksum') checksum = args[++i];
    if (args[i] === '--owner') ownerId = args[++i];
    if (args[i] === '--token') fencingToken = parseInt(args[++i], 10);
    if (args[i] === '--timeout') timeoutMs = parseInt(args[++i], 10);
    if (args[i] === '--lease-duration') leaseDurationMs = parseInt(args[++i], 10);
    if (args[i] === '--mode') mode = args[++i];
    if (args[i] === '--target-file') targetFile = args[++i];
    if (args[i] === '--content') writeContent = args[++i];
    if (args[i] === '--hold') holdMs = parseInt(args[++i], 10);
  }

  if (!storageRoot || !checksum) {
    console.error('Usage: lockProcessWorker --storage-root <path> --checksum <hash> [options]');
    process.exit(2);
  }

  const lockManager = new FilesystemLockManager(storageRoot);

  if (mode === 'query') {
    const owner = await lockManager.queryLockOwner(checksum);
    console.log(`OWNER:${JSON.stringify(owner)}`);
    process.exit(0);
  }

  if (mode === 'stale-release') {
    const released = await lockManager.releaseLock(checksum, ownerId, fencingToken);
    if (released) {
      console.log('RELEASE_SUCCESS');
      process.exit(0);
    } else {
      console.log('RELEASE_DENIED');
      process.exit(2);
    }
  }

  if (mode === 'hold-and-wait') {
    try {
      const lock = await lockManager.acquireLock(checksum, ownerId, fencingToken, {
        timeoutMs,
        leaseDurationMs,
        retryIntervalMs: 20,
      });

      console.log(`LOCK_ACQUIRED:pid=${process.pid}:owner=${ownerId}:token=${fencingToken}`);

      // Wait for resume signal from parent via stdin
      await new Promise<void>((resolve) => {
        process.stdin.once('data', () => {
          resolve();
        });
      });

      if (targetFile && writeContent) {
        fs.mkdirSync(path.dirname(targetFile), { recursive: true });
        fs.writeFileSync(targetFile, writeContent);
      }

      console.log('OPERATION_DONE');
      await lock.release();
      process.exit(0);
    } catch (err: any) {
      console.log(`LOCK_FAILED: ${err.message}`);
      process.exit(1);
    }
  }

  // Default mode: 'attempt'
  try {
    const lock = await lockManager.acquireLock(checksum, ownerId, fencingToken, {
      timeoutMs,
      leaseDurationMs,
      retryIntervalMs: 20,
    });

    console.log(`LOCK_ACQUIRED:pid=${process.pid}:owner=${ownerId}:token=${fencingToken}`);

    if (targetFile && writeContent) {
      fs.mkdirSync(path.dirname(targetFile), { recursive: true });
      fs.writeFileSync(targetFile, writeContent);
    }

    if (holdMs > 0) {
      await new Promise((r) => setTimeout(r, holdMs));
    }

    await lock.release();
    process.exit(0);
  } catch (err: any) {
    console.log(`LOCK_FAILED: ${err.message}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
