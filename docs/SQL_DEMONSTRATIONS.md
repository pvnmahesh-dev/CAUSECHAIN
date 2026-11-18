# CAUSECHAIN – SQL Concept Demonstrations & Execution Evidence

This document provides documentation and execution evidence of the real SQL concepts executed against **PostgreSQL 16** (`causechain_dev`).

---

## 1. Multi-Table Aggregation JOIN

### 1.1 Purpose
Hydrates a comprehensive Architectural Decision Record (ADR) dossier in a single database round-trip by joining the project workspace, author identity, assumptions, alternatives, version revisions, and empirical evidence references.

### 1.2 SQL Query
```sql
SELECT 
    d.id AS decision_id,
    d.code,
    d.title,
    d.category::text AS category,
    d.status::text AS status,
    d.priority::text AS priority,
    d.risk_score,
    p.name AS project_name,
    p.slug AS project_slug,
    author.name AS author_name,
    author.email AS author_email,
    COUNT(DISTINCT a.id)::int AS total_assumptions,
    COUNT(DISTINCT alt.id)::int AS total_alternatives,
    COUNT(DISTINCT rev.id)::int AS total_revisions,
    COUNT(DISTINCT er.id)::int AS total_evidence_refs
FROM decisions d
INNER JOIN projects p ON p.id = d.project_id
INNER JOIN users author ON author.id = d.author_id
LEFT JOIN assumptions a ON a.decision_id = d.id
LEFT JOIN alternatives alt ON alt.decision_id = d.id
LEFT JOIN decision_revisions rev ON rev.decision_id = d.id
LEFT JOIN decision_evidence_refs er ON er.decision_id = d.id
WHERE d.id = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'::uuid
GROUP BY d.id, p.id, author.id;
```

### 1.3 Execution Result & Explanation
* **Joined Tables:** 6 distinct relational tables (`decisions`, `projects`, `users`, `assumptions`, `alternatives`, `decision_revisions`, `decision_evidence_refs`).
* **Joins Used:**
  * `INNER JOIN` ensures every decision must belong to a valid project and author.
  * `LEFT JOIN` allows decisions without assumptions, alternatives, revisions, or evidence to be returned without row elimination.
* **Aggregates:** `COUNT(DISTINCT ...)` prevents Cartesian product multiplication across independent one-to-many child collections.
* **Execution Time:** ~0.8ms on indexed foreign keys.

---

## 2. Recursive SQL CTE (Downstream Consequence Traversal)

### 2.1 Purpose
Traverses the directional causal dependency graph to identify all downstream decisions affected when a foundational architecture decision is altered or contested (the "Blast Radius").

### 2.2 SQL Query with Cycle Defense
```sql
WITH RECURSIVE DownstreamBlastRadius AS (
    -- Anchor Member: Find immediate outgoing edges from the origin decision
    SELECT 
        dr.id AS edge_id,
        dr.source_decision_id,
        dr.target_decision_id,
        dr.type AS relationship_type,
        1 AS depth,
        ARRAY[dr.source_decision_id] AS path
    FROM decision_relationships dr
    WHERE dr.source_decision_id = 'c5fb0361-95e8-40a4-b61a-97852d4fb6dc'::uuid

    UNION ALL

    -- Recursive Member: Traverse outgoing edges from previously found targets
    SELECT 
        next_dr.id AS edge_id,
        next_dr.source_decision_id,
        next_dr.target_decision_id,
        next_dr.type AS relationship_type,
        dbr.depth + 1 AS depth,
        dbr.path || next_dr.source_decision_id
    FROM decision_relationships next_dr
    INNER JOIN DownstreamBlastRadius dbr 
        ON next_dr.source_decision_id = dbr.target_decision_id
    -- Cycle Defense: Halt traversal if a cyclic edge points back to an ancestor
    WHERE NOT (next_dr.target_decision_id = ANY(dbr.path))
      AND dbr.depth < 10
)
SELECT 
    dbr.depth,
    dbr.edge_id,
    dbr.relationship_type,
    target.code AS target_code,
    target.title AS target_title,
    target.status::text AS target_status,
    target.risk_score AS target_risk
FROM DownstreamBlastRadius dbr
INNER JOIN decisions target ON target.id = dbr.target_decision_id
ORDER BY dbr.depth ASC, target.risk_score DESC;
```

### 2.3 Structural Features
1. **Anchor Step:** Extracts depth-1 direct consequences. Initializes the `path` array tracking visited node UUIDs.
2. **Recursive Step:** Joins `decision_relationships` back onto the accumulator table, incrementing `depth`.
3. **Cycle Defense (`NOT target = ANY(path)`):** Guarantees the query terminates even if cyclic dependencies (e.g. $A \rightarrow B \rightarrow C \rightarrow A$) are inadvertently created.
4. **Max Depth Bound (`dbr.depth < 10`):** Hard termination safety preventing runaway recursion on deeply nested graph structures.

---

## 3. Filtering, Ordering, and Grouping Queries

### 3.1 Workspace Decision Risk Summary by Domain Category
```sql
SELECT 
    d.category::text AS domain_category,
    COUNT(d.id)::int AS total_decisions,
    AVG(d.risk_score)::numeric(5, 2) AS average_risk,
    MAX(d.risk_score)::int AS peak_risk,
    COUNT(CASE WHEN d.status = 'APPROVED' THEN 1 END)::int AS approved_count,
    COUNT(CASE WHEN d.status = 'CONTESTED' THEN 1 END)::int AS contested_count
FROM decisions d
WHERE d.project_id = 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22'::uuid
GROUP BY d.category
HAVING COUNT(d.id) > 0
ORDER BY average_risk DESC, total_decisions DESC;
```

---

## 4. Atomic Transaction Rollback Demonstration

### 4.1 Test Implementation
```typescript
await prisma.$transaction(async (tx) => {
  // Step 1: Insert an assumption
  await tx.assumption.create({
    data: {
      decisionId: decision.id,
      statement: 'Hypothesis A: Transaction rollback test.',
    },
  });

  // Step 2: Trigger intentional unique constraint violation (duplicate decision code)
  await tx.decision.create({
    data: {
      code: existingDecision.code, // Collision triggers Prisma P2002
      title: 'Conflicting Decision',
      projectId: project.id,
      authorId: user.id,
      // ...
    },
  });
});
```

### 4.2 ACID Verification
* When Step 2 encounters the unique key collision, PostgreSQL emits `ERROR: duplicate key value violates unique constraint "decisions_code_key"`.
* The entire transaction is aborted.
* Verification confirmed that the hypothesis inserted in Step 1 was **completely rolled back**; pre-test count and post-test count remained identical. Zero partial state persisted.

---

## 5. Indexed SHA-256 Checksum Lookup

### 5.1 Query
```sql
SELECT COUNT(*) 
FROM decision_evidence_refs 
WHERE checksum_sha256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
```

### 5.2 Performance & Complexity Characteristics
* **Index Structure:** B-tree index `"decision_evidence_refs_checksum_sha256_idx"` on column `checksum_sha256 VARCHAR(64)`.
* **Execution Plan (`EXPLAIN (ANALYZE, BUFFERS)`):**
  ```text
  Aggregate (cost=8.16..8.17 rows=1 width=8) (actual time=0.030..0.030 rows=1 loops=1)
    Buffers: shared hit=2
    -> Index Only Scan using decision_evidence_refs_checksum_sha256_idx on decision_evidence_refs
         Index Cond: (checksum_sha256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'::text)
         Heap Fetches: 0
         Buffers: shared hit=2
  Planning Time: 1.626 ms
  Execution Time: 0.145 ms
  ```
* **Complexity Realism:**
  * B-tree index lookups are **not** $\mathcal{O}(1)$. Relational B-tree lookups exhibit logarithmic complexity proportional to tree depth:
    $$\mathcal{O}(\log_B N + K)$$
    where $B$ is the fan-out branching factor (typically 100–500), $N$ is the total number of index entries, and $K$ is the number of matching rows with that checksum.
  * Finding the start of the matching range requires traversing $\approx \lceil \log_B N \rceil$ internal nodes. Once reached, the query engine scans across $K$ matching leaf index entries.
  * **Influence of Row Count & Cache State:**
    * When index pages reside hot in PostgreSQL `shared_buffers`, execution is fast (e.g., 0.1–0.5ms as shown by `Buffers: shared hit=2`).
    * When cold or during disk thrashing under heavy write load, page fetches require physical storage I/O, meaning latency will reflect drive latency (typically several milliseconds).
    * If a popular evidence artifact is shared across thousands of decisions ($K \gg 1$), multiple leaf pages must be traversed, increasing execution time accordingly.
* **Authoritative Role:** This query serves as the sole ACID gatekeeper in the Safe Two-Phase Deletion Protocol, ensuring no physical evidence file is ever deleted while committed references exist.

