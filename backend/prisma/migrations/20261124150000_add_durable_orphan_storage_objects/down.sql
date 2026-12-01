-- Down Migration: 20261124150000_add_durable_orphan_storage_objects
DROP TABLE IF EXISTS "orphan_storage_objects";
DROP TYPE IF EXISTS "OrphanObjectStatus";
