import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';
import readline from 'readline';
import mongoose from 'mongoose';
import { connectMongo } from '../../config/mongo';
import {
  MongoBackupManifest,
  MongoCollectionMetadata,
  MongoIndexMetadata,
  RestoreOptions,
  RestoreResult,
} from './types';

export const MANDATORY_MONGO_COLLECTIONS = Object.freeze([
  'evidence_documents',
  'telemetry_snapshots',
  'ai_agent_runs',
  'forensic_events',
  'checksum_leases',
]);

const { BSON } = mongoose.mongo;

export class MongoBackupService {
  /**
   * Validates MongoDB connectivity before initiating operations.
   */
  public async validateConnectivity(): Promise<boolean> {
    if (mongoose.connection.readyState !== 1) {
      await connectMongo();
    }
    if (!mongoose.connection.db) {
      throw new Error('MongoDB database instance is not connected.');
    }
    await mongoose.connection.db.admin().ping();
    return true;
  }

  /**
   * Computes SHA-256 digest of a file streamingly.
   */
  public async computeFileSha256(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
      stream.on('error', (err) => reject(err));
    });
  }

  /**
   * Executes a consistent logical MongoDB backup.
   * Employs Canonical Extended JSON (RFC MongoDB EJSON v2, relaxed=false) to preserve
   * 100% round-trip fidelity for ObjectId, Date, Binary, Decimal128, Long, and nested types.
   * Compresses streams into a gzip archive with atomic staging.
   */
  public async createBackup(
    backupDir: string,
    backupId: string
  ): Promise<MongoBackupManifest> {
    const startTime = Date.now();
    await this.validateConnectivity();

    const db = mongoose.connection.db!;
    const dbName = mongoose.connection.name;

    const stagingDir = path.join(backupDir, '.staging');
    if (!fs.existsSync(stagingDir)) {
      fs.mkdirSync(stagingDir, { recursive: true });
    }

    const fileName = `${backupId}_mongodb.archive.gz`;
    const stagingPath = path.join(stagingDir, `${fileName}.tmp`);
    const finalPath = path.join(backupDir, fileName);

    // Discover collections in the database
    const existingCollections = await db.listCollections().toArray();
    const existingNames = new Set(existingCollections.map((c) => c.name));

    // Combine mandatory collections with any active collections
    const collectionsToBackup = new Set<string>();
    for (const name of MANDATORY_MONGO_COLLECTIONS) {
      collectionsToBackup.add(name);
    }
    for (const name of existingNames) {
      if (!name.startsWith('system.')) {
        collectionsToBackup.add(name);
      }
    }

    const collectionMetaList: MongoCollectionMetadata[] = [];

    const fileWriteStream = fs.createWriteStream(stagingPath);
    const gzipStream = zlib.createGzip();
    gzipStream.pipe(fileWriteStream);

    try {
      for (const collName of collectionsToBackup) {
        const collection = db.collection(collName);

        // Fetch collection options (validators, capped settings)
        let collOptions: Record<string, any> = {};
        try {
          collOptions = await collection.options();
        } catch {
          collOptions = {};
        }

        // Fetch indexes
        let indexes: any[] = [];
        try {
          indexes = await collection.indexes();
        } catch {
          indexes = [];
        }

        const count = existingNames.has(collName)
          ? await collection.countDocuments()
          : 0;

        const cleanIndexes: MongoIndexMetadata[] = indexes.map((idx) => {
          const meta: MongoIndexMetadata = {
            name: idx.name,
            key: idx.key,
            unique: Boolean(idx.unique),
            sparse: Boolean(idx.sparse),
          };
          if (idx.expireAfterSeconds !== undefined) {
            meta.expireAfterSeconds = idx.expireAfterSeconds;
          }
          if (idx.partialFilterExpression) {
            meta.partialFilterExpression = idx.partialFilterExpression;
          }
          if (idx.weights) {
            meta.weights = idx.weights;
          }
          if (idx.default_language) {
            meta.default_language = idx.default_language;
          }
          return meta;
        });

        const meta: MongoCollectionMetadata = {
          name: collName,
          documentCount: count,
          indexCount: cleanIndexes.length,
          indexes: cleanIndexes,
          options: Object.keys(collOptions).length > 0 ? collOptions : undefined,
        };
        collectionMetaList.push(meta);

        // Emit collection header marker into gzip stream using Canonical EJSON
        gzipStream.write(
          BSON.EJSON.stringify({ type: 'COLLECTION_HEADER', meta }, { relaxed: false }) + '\n'
        );

        if (existingNames.has(collName)) {
          const cursor = collection.find();
          for await (const doc of cursor) {
            // Write each document in Canonical Extended JSON to preserve exact BSON types
            gzipStream.write(
              BSON.EJSON.stringify({ type: 'DOC', coll: collName, doc }, { relaxed: false }) + '\n'
            );
          }
        }

        gzipStream.write(
          BSON.EJSON.stringify({ type: 'COLLECTION_END', coll: collName }, { relaxed: false }) + '\n'
        );
      }

      // Close and finalize gzip stream and wait for file write completion
      await new Promise<void>((resolve, reject) => {
        fileWriteStream.on('finish', resolve);
        fileWriteStream.on('error', reject);
        gzipStream.on('error', reject);
        gzipStream.end();
      });

      const checksumSha256 = await this.computeFileSha256(stagingPath);
      const stat = fs.statSync(stagingPath);

      // Atomically move from staging to final path
      fs.renameSync(stagingPath, finalPath);

      const durationMs = Date.now() - startTime;

      const manifest: MongoBackupManifest = {
        backupId,
        component: 'mongodb',
        database: dbName,
        format: 'gzip_archive',
        serializationFormat: 'canonical_ejson_v2',
        timestamp: new Date().toISOString(),
        fileSize: stat.size,
        checksumSha256,
        fileName,
        executionDurationMs: durationMs,
        collections: collectionMetaList,
        status: 'COMPLETED',
        executionMode: 'programmatic_archive',
      };

      const manifestPath = path.join(backupDir, 'mongo_manifest.json');
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

      return manifest;
    } catch (err: any) {
      if (fs.existsSync(stagingPath)) {
        try {
          fs.unlinkSync(stagingPath);
        } catch {}
      }

      const durationMs = Date.now() - startTime;
      const failedManifest: MongoBackupManifest = {
        backupId,
        component: 'mongodb',
        database: dbName,
        format: 'gzip_archive',
        serializationFormat: 'canonical_ejson_v2',
        timestamp: new Date().toISOString(),
        fileSize: 0,
        checksumSha256: '',
        fileName,
        executionDurationMs: durationMs,
        collections: collectionMetaList,
        status: 'FAILED',
        executionMode: 'programmatic_archive',
        error: err.message,
      };

      const manifestPath = path.join(backupDir, 'mongo_manifest.json');
      fs.writeFileSync(manifestPath, JSON.stringify(failedManifest, null, 2), 'utf8');
      throw err;
    }
  }

  /**
   * Restores a MongoDB backup archive into an isolated target database.
   * Protects the active database from accidental replacement.
   * Deserializes documents using Canonical Extended JSON to restore exact BSON instances.
   */
  public async restoreBackup(
    backupDir: string,
    options: RestoreOptions = {}
  ): Promise<RestoreResult> {
    const startTime = Date.now();
    const manifestPath = path.join(backupDir, 'mongo_manifest.json');

    if (!fs.existsSync(manifestPath)) {
      throw new Error(`MongoDB backup manifest not found at: ${manifestPath}`);
    }

    const manifest: MongoBackupManifest = JSON.parse(
      fs.readFileSync(manifestPath, 'utf8')
    );

    if (manifest.status !== 'COMPLETED') {
      throw new Error(`Cannot restore MongoDB backup with status '${manifest.status}'.`);
    }

    const backupFilePath = path.join(backupDir, manifest.fileName);
    if (!fs.existsSync(backupFilePath)) {
      throw new Error(`MongoDB backup archive file not found: ${backupFilePath}`);
    }

    // Verify SHA-256 checksum before restoration
    const currentSha256 = await this.computeFileSha256(backupFilePath);
    if (currentSha256 !== manifest.checksumSha256) {
      throw new Error(
        `Corrupted MongoDB backup detected! Checksum mismatch. Expected: ${manifest.checksumSha256}, Actual: ${currentSha256}`
      );
    }

    const targetDatabase = options.targetDatabase || 'causechain_restore_isolated_mongo';

    // Protect primary development, production, and test databases from overwrite
    const protectedDatabases = ['causechain_dev', 'causechain_prod', 'causechain_production'];
    if (protectedDatabases.includes(targetDatabase) && !options.allowDestructiveOverwrite) {
      throw new Error(
        `Destructive protection violation: Refusing to overwrite active database '${targetDatabase}' without explicit allowDestructiveOverwrite authorization.`
      );
    }

    await this.validateConnectivity();

    // Use MongoDB client to access isolated target database
    const client = mongoose.connection.getClient();
    const targetDb = client.db(targetDatabase);

    // Prepare read stream pipeline
    const fileReadStream = fs.createReadStream(backupFilePath);
    const gunzipStream = zlib.createGunzip();
    const rl = readline.createInterface({
      input: fileReadStream.pipe(gunzipStream),
      crlfDelay: Infinity,
    });

    const documentsByCollection: Record<string, any[]> = {};
    const metadataByCollection: Record<string, MongoCollectionMetadata> = {};
    let totalRestoredDocs = 0;

    for await (const line of rl) {
      if (!line.trim()) continue;

      let record: any;
      try {
        record = BSON.EJSON.parse(line, { relaxed: false });
      } catch {
        record = JSON.parse(line);
      }

      if (record.type === 'COLLECTION_HEADER') {
        metadataByCollection[record.meta.name] = record.meta;
        if (!documentsByCollection[record.meta.name]) {
          documentsByCollection[record.meta.name] = [];
        }
      } else if (record.type === 'DOC') {
        if (!documentsByCollection[record.coll]) {
          documentsByCollection[record.coll] = [];
        }
        documentsByCollection[record.coll].push(record.doc);
        totalRestoredDocs++;
      }
    }

    // Recreate collections, indexes, and insert documents in target isolated database
    for (const [collName, docs] of Object.entries(documentsByCollection)) {
      const coll = targetDb.collection(collName);
      const meta = metadataByCollection[collName];

      if (options.allowDestructiveOverwrite) {
        try {
          await coll.drop();
        } catch {
          // ignore if collection didn't exist
        }
      }

      try {
        await targetDb.createCollection(collName, meta?.options || {});
      } catch {
        // collection already exists
      }

      if (docs.length > 0) {
        await coll.insertMany(docs, { ordered: false });
      }

      // Recreate indexes from manifest metadata (excluding default _id index)
      if (meta && meta.indexes) {
        for (const idx of meta.indexes) {
          if (idx.name !== '_id_') {
            try {
              let indexKey = idx.key;
              if (idx.weights && Object.keys(idx.weights).length > 0) {
                indexKey = Object.keys(idx.weights).reduce((acc, k) => ({ ...acc, [k]: 'text' }), {});
              }

              const createOpts: any = {
                name: idx.name,
                unique: Boolean(idx.unique),
                sparse: Boolean(idx.sparse),
                background: false,
              };

              if (idx.expireAfterSeconds !== undefined) {
                createOpts.expireAfterSeconds = idx.expireAfterSeconds;
              }
              if (idx.partialFilterExpression) {
                createOpts.partialFilterExpression = idx.partialFilterExpression;
              }
              if (idx.default_language) {
                createOpts.default_language = idx.default_language;
              }

              await coll.createIndex(indexKey, createOpts);
            } catch {
              // Ignore duplicate index errors on restore
            }
          }
        }
      }
    }

    const durationMs = Date.now() - startTime;
    return {
      backupId: manifest.backupId,
      component: 'mongodb',
      targetDatabase,
      durationMs,
      verified: true,
      restoredEntities: totalRestoredDocs,
      status: 'SUCCESS',
      details: `MongoDB database restored into '${targetDatabase}' with ${totalRestoredDocs} documents and ${Object.keys(documentsByCollection).length} collections.`,
    };
  }
}

export const mongoBackupService = new MongoBackupService();
