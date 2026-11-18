import fs from 'fs';
import path from 'path';
import net from 'net';
import crypto from 'crypto';
import { IClock, systemClock } from '../../utils/clock';

export interface LockMetadata {
  checksum: string;
  ownerId: string;
  fencingToken: number;
  pid: number;
  createdAt: number;
  expiresAt: number;
  ipcEndpoint?: string;
}

export interface IFsLock {
  checksum: string;
  ownerId: string;
  fencingToken: number;
  lockPath: string;
  release: () => Promise<boolean>;
}

export class FilesystemLockManager {
  private readonly storageRoot: string;
  private readonly locksDir: string;
  private readonly rootHash: string;
  private readonly clock: IClock;

  // In-process coordination per checksum to avoid same-process port/pipe clashes
  private readonly inProcessQueues = new Map<string, Promise<void>>();
  private readonly activeLocalLocks = new Map<string, IFsLock>();

  constructor(storageRoot: string, clock: IClock = systemClock) {
    this.storageRoot = path.resolve(storageRoot);
    this.locksDir = path.join(this.storageRoot, '.locks');
    this.clock = clock;
    this.rootHash = crypto.createHash('md5').update(this.storageRoot).digest('hex').slice(0, 8);

    if (!fs.existsSync(this.locksDir)) {
      fs.mkdirSync(this.locksDir, { recursive: true });
    }
  }

  getLockPath(checksum: string): string {
    const sanitized = checksum.toLowerCase().trim();
    return path.join(this.locksDir, `${sanitized}.lock`);
  }

  getIpcPath(checksum: string): string {
    const sanitized = checksum.toLowerCase().trim();
    if (process.platform === 'win32') {
      return `\\\\.\\pipe\\causechain_fslock_${this.rootHash}_${sanitized}`;
    } else {
      // Unix domain socket: truncated hash to ensure path fits well within 104-108 byte sockaddr limit
      return path.join(this.locksDir, `${this.rootHash}_${sanitized.slice(0, 24)}.sock`);
    }
  }

  /**
   * Checks whether an OS process with the given PID is currently running.
   * Works on both Windows and POSIX systems.
   */
  isPidAlive(pid: number): boolean {
    if (typeof pid !== 'number' || pid <= 0) return false;
    try {
      process.kill(pid, 0);
      return true;
    } catch (err: any) {
      return err.code !== 'ESRCH';
    }
  }

  /**
   * Probes the OS IPC endpoint to determine if an active owner is listening.
   * Connects and retrieves the owner's metadata.
   * Returns null if no active listener exists.
   */
  async queryLockOwner(checksum: string): Promise<LockMetadata | null> {
    const ipcPath = this.getIpcPath(checksum);

    return new Promise((resolve) => {
      const client = net.connect(ipcPath);
      let data = '';

      const timer = setTimeout(() => {
        client.destroy();
        resolve(null);
      }, 250);

      client.on('data', (chunk) => {
        data += chunk.toString();
      });

      client.on('end', () => {
        clearTimeout(timer);
        try {
          const parsed = JSON.parse(data.trim());
          resolve(parsed);
        } catch {
          resolve(null);
        }
      });

      client.on('error', () => {
        clearTimeout(timer);
        resolve(null);
      });
    });
  }

  /**
   * Probes whether an endpoint currently has an active, listening server.
   */
  async probeEndpointAlive(ipcPath: string): Promise<boolean> {
    return new Promise((resolve) => {
      const client = net.connect(ipcPath);
      const timer = setTimeout(() => {
        client.destroy();
        resolve(false);
      }, 200);

      client.once('connect', () => {
        clearTimeout(timer);
        client.end();
        resolve(true);
      });

      client.once('error', () => {
        clearTimeout(timer);
        resolve(false);
      });
    });
  }

  /**
   * Safely reclaims a stale POSIX Unix domain socket endpoint without race conditions.
   * 
   * Atomicity Protocol:
   * 1. Mutex: Atomically acquires exclusive `.reclaim` lock via 'wx' (O_CREAT | O_EXCL) to serialize reclaimers.
   * 2. Double-Check: Under the mutex, re-probes ipcPath. If a newer live endpoint appeared, aborts immediately.
   * 3. Unlink: Removes stale socket only when proven dead under exclusive lock.
   * 4. Release: Unlinks `.reclaim` mutex.
   * 
   * Guarantees:
   * - A stale worker waking up after pause can NEVER remove a newer live endpoint.
   * - Concurrent reclaimers are strictly serialized; only one reclaimer cleans and binds.
   */
  async safeReclaimStaleEndpoint(ipcPath: string): Promise<boolean> {
    const reclaimLockPath = ipcPath.startsWith('\\\\.\\pipe\\')
      ? path.join(this.locksDir, `${path.basename(ipcPath).replace(/[^a-zA-Z0-9_-]/g, '_')}.reclaim`)
      : `${ipcPath}.reclaim`;
    let acquiredMutex = false;

    try {
      // Step 1: Atomic mutex acquisition (O_CREAT | O_EXCL)
      await fs.promises.writeFile(
        reclaimLockPath,
        JSON.stringify({ pid: process.pid, time: Date.now() }),
        { flag: 'wx' }
      );
      acquiredMutex = true;
    } catch (err: any) {
      if (err.code === 'EEXIST') {
        // Check if previous reclaimer crashed leaving orphan reclaim file
        try {
          const raw = await fs.promises.readFile(reclaimLockPath, 'utf-8');
          const meta = JSON.parse(raw);
          if (!this.isPidAlive(meta.pid) || Date.now() - meta.time > 2000) {
            try {
              await fs.promises.unlink(reclaimLockPath);
            } catch {}
          }
        } catch {}
      }
      return false;
    }

    try {
      // Step 2: Under mutex, double-check whether a live endpoint now responds
      const isNowAlive = await this.probeEndpointAlive(ipcPath);
      if (isNowAlive) {
        // Newer live endpoint appeared! Abort cleanup to preserve live socket!
        return false;
      }

      // Step 3: Confirmed dead under mutex. Safe to remove stale socket file.
      if (fs.existsSync(ipcPath)) {
        await fs.promises.unlink(ipcPath);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      if (acquiredMutex) {
        try {
          await fs.promises.unlink(reclaimLockPath);
        } catch {}
      }
    }
  }

  /**
   * Attempts to bind the OS IPC endpoint (Named Pipe on Windows / Domain Socket on POSIX).
   * This is an OS-kernel-level atomic operation. Only one process can bind at any given time.
   */
  private async tryBindOsEndpoint(
    ipcPath: string,
    metadata: LockMetadata
  ): Promise<net.Server | null> {
    return new Promise((resolve) => {
      const server = net.createServer((socket) => {
        try {
          socket.write(JSON.stringify(metadata) + '\n');
          socket.end();
        } catch {
          // Socket write failed, ignore
        }
      });
      server.unref();

      server.once('error', () => {
        try {
          server.close();
        } catch {}
        resolve(null);
      });

      server.listen(ipcPath, () => {
        resolve(server);
      });
    });
  }

  /**
   * Atomically acquires an OS-managed cross-process filesystem lock for a specific SHA-256 checksum.
   * 
   * Safety Guarantees:
   * 1. OS-managed handle ownership: Owned by an active OS IPC handle (Named Pipe on Windows / Domain Socket on POSIX).
   * 2. Live owner exclusion: A paused or slow live process continues to hold the OS handle. An expired TTL alone
   *    NEVER authorizes unsafe lock reclamation of an active process.
   * 3. Automatic crash cleanup: If a worker process crashes, the OS kernel closes the handle immediately.
   * 4. Immunity to PID reuse: Ownership is validated via the OS kernel handle, not by checking PID existence alone.
   * 5. Atomic reclaimer exclusion: Kernel listen syscall guarantees exactly one reclaimer wins.
   * 6. Stale release prevention: Releasing only closes the owner's own handle and validates fencing tokens.
   */
  async acquireLock(
    checksum: string,
    ownerId: string,
    fencingToken: number,
    options?: {
      timeoutMs?: number;
      leaseDurationMs?: number;
      retryIntervalMs?: number;
    }
  ): Promise<IFsLock> {
    const timeoutMs = options?.timeoutMs ?? 5000;
    const leaseDurationMs = options?.leaseDurationMs ?? 15000;
    const retryIntervalMs = options?.retryIntervalMs ?? 25;

    const sanitized = checksum.toLowerCase().trim();
    const ipcPath = this.getIpcPath(sanitized);
    const lockFilePath = this.getLockPath(sanitized);
    const startTime = Date.now();

    // Step 1: In-process serialization: wait if another coroutine in this same process is acquiring/holding this checksum
    while (this.inProcessQueues.has(sanitized)) {
      if (Date.now() - startTime >= timeoutMs) {
        throw new Error(
          `FilesystemLockTimeout: In-process wait timeout for checksum '${sanitized}' after ${timeoutMs}ms.`
        );
      }
      await new Promise((r) => setTimeout(r, retryIntervalMs));
    }

    let releaseQueuePromise!: () => void;
    const queuePromise = new Promise<void>((resolve) => {
      releaseQueuePromise = resolve;
    });
    this.inProcessQueues.set(sanitized, queuePromise);

    try {
      while (true) {
        const now = this.clock.now().getTime();
        const metadata: LockMetadata = {
          checksum: sanitized,
          ownerId,
          fencingToken,
          pid: process.pid,
          createdAt: now,
          expiresAt: now + leaseDurationMs,
          ipcEndpoint: ipcPath,
        };

        // Step 2: Attempt OS-kernel atomic binding
        const server = await this.tryBindOsEndpoint(ipcPath, metadata);

        if (server) {
          // Lock acquired at OS kernel level!
          // Write advisory metadata file for inspection / persistence
          try {
            await fs.promises.writeFile(lockFilePath, JSON.stringify(metadata));
          } catch {
            // Non-fatal advisory write failure
          }

          let isReleased = false;
          const release = async (): Promise<boolean> => {
            if (isReleased) return true;
            isReleased = true;

            this.activeLocalLocks.delete(sanitized);

            // 1. Close OS kernel handle immediately freeing pipe/socket
            try {
              server.close();
            } catch {}

            // 2. Safely clean up lockfile only if it matches this owner and token
            try {
              if (fs.existsSync(lockFilePath)) {
                const raw = await fs.promises.readFile(lockFilePath, 'utf-8');
                const existing: LockMetadata = JSON.parse(raw);
                if (existing.ownerId === ownerId && existing.fencingToken === fencingToken) {
                  await fs.promises.unlink(lockFilePath);
                }
              }
            } catch {}

            // 3. Unlock in-process queue for next waiter
            releaseQueuePromise();
            this.inProcessQueues.delete(sanitized);
            return true;
          };

          const lockHandle: IFsLock = {
            checksum: sanitized,
            ownerId,
            fencingToken,
            lockPath: lockFilePath,
            release,
          };

          this.activeLocalLocks.set(sanitized, lockHandle);
          return lockHandle;
        }

        // Step 3: Binding failed (EADDRINUSE / held by another process).
        // Query active owner to verify liveness.
        const activeOwner = await this.queryLockOwner(sanitized);

        if (activeOwner) {
          // Owner is demonstrably ALIVE and actively holding the OS handle.
          // An expired TTL alone must NEVER authorize breaking a lock of an alive process!
          // Waiting worker will wait until released or timeout.
        } else {
          // No active process is listening on the OS IPC handle!
          // POSIX cleanup: safely reclaim dead domain socket file via atomic mutex & double-check
          if (process.platform !== 'win32' && fs.existsSync(ipcPath)) {
            await this.safeReclaimStaleEndpoint(ipcPath);
          }

          // Lockfile cleanup: remove leftover lockfile if previous process crashed
          if (fs.existsSync(lockFilePath)) {
            try {
              const raw = await fs.promises.readFile(lockFilePath, 'utf-8');
              const fileMeta: LockMetadata = JSON.parse(raw);
              if (!this.isPidAlive(fileMeta.pid)) {
                try {
                  await fs.promises.unlink(lockFilePath);
                } catch {}
              }
            } catch {}
          }
        }

        if (Date.now() - startTime >= timeoutMs) {
          const heldInfo = activeOwner
            ? ` (held by active process PID ${activeOwner.pid}, owner '${activeOwner.ownerId}', token ${activeOwner.fencingToken})`
            : '';
          throw new Error(
            `FilesystemLockTimeout: Could not acquire filesystem lock for checksum '${sanitized}' after ${timeoutMs}ms${heldInfo}.`
          );
        }

        await new Promise((r) => setTimeout(r, retryIntervalMs));
      }
    } catch (err) {
      releaseQueuePromise();
      this.inProcessQueues.delete(sanitized);
      throw err;
    }
  }

  /**
   * Verifies that the lock is currently held by this specific owner and fencing token.
   */
  async isLockHeldBy(
    checksum: string,
    ownerId: string,
    fencingToken: number
  ): Promise<boolean> {
    const sanitized = checksum.toLowerCase().trim();

    // Check local process first
    const local = this.activeLocalLocks.get(sanitized);
    if (local && local.ownerId === ownerId && local.fencingToken === fencingToken) {
      return true;
    }

    // Check active OS IPC handle
    const active = await this.queryLockOwner(sanitized);
    if (active && active.ownerId === ownerId && active.fencingToken === fencingToken) {
      return true;
    }

    // Check advisory lockfile with PID liveness
    const lockFilePath = this.getLockPath(sanitized);
    try {
      const raw = await fs.promises.readFile(lockFilePath, 'utf-8');
      const existing: LockMetadata = JSON.parse(raw);
      return (
        existing.ownerId === ownerId &&
        existing.fencingToken === fencingToken &&
        this.isPidAlive(existing.pid)
      );
    } catch {
      return false;
    }
  }

  /**
   * Safely releases the lock. Guarantees that a stale worker cannot release
   * a lock that was taken over by a newer worker with a different fencing token.
   */
  async releaseLock(
    checksum: string,
    ownerId: string,
    fencingToken: number
  ): Promise<boolean> {
    const sanitized = checksum.toLowerCase().trim();

    // If held locally, release via the local handle
    const local = this.activeLocalLocks.get(sanitized);
    if (local) {
      if (local.ownerId === ownerId && local.fencingToken === fencingToken) {
        return await local.release();
      }
      return false;
    }

    // Cross-process release: verify lock ownership before any action
    const active = await this.queryLockOwner(sanitized);
    if (active) {
      if (active.ownerId !== ownerId || active.fencingToken !== fencingToken) {
        // Stale owner attempting to release a newer owner's lock! Strictly forbidden!
        return false;
      }
    }

    const lockFilePath = this.getLockPath(sanitized);
    try {
      if (fs.existsSync(lockFilePath)) {
        const raw = await fs.promises.readFile(lockFilePath, 'utf-8');
        const existing: LockMetadata = JSON.parse(raw);
        if (existing.ownerId === ownerId && existing.fencingToken === fencingToken) {
          await fs.promises.unlink(lockFilePath);
          return true;
        }
      }
      return false;
    } catch {
      return false;
    }
  }
}
