# CAUSECHAIN — Role-Based Access Control (RBAC) Permission Matrix
## Phase 3.3 Authorization Architecture (Capability-Based Review)

---

## 1. Executive Summary

This document specifies the Role-Based Access Control (RBAC) architecture for **CAUSECHAIN: The AI Decision Archaeologist**.

The authorization design enforces:
1. **Explicit Capability-Based Authorization**: Replaces simplistic linear rank inheritance (`Supervisor > Dispatcher > Responder > Reporter`) with orthogonal, capability-based permission checks tailored to architectural governance.
2. **Strict Separation of Ownership and Membership**: Delineates legal project ownership (`Project.ownerId`) from operational collaboration roles (`project_members`).
3. **Inviolable Governance Invariant**: Enforces that a project can **never** have its final active Supervisor removed or demoted.
4. **Zero Token-Claim Staleness**: Project roles and permissions are **never stored in JWT access tokens**. All authorization checks execute live against indexed PostgreSQL records.
5. **Mandatory Query Scoping**: Every database query for project-contained entities (decisions, reviews, evidence links, causal graphs) explicitly joins `project_members` to eliminate horizontal privilege escalation.
6. **No Multi-Tenant Jargon**: Standardized on enterprise **Projects** (Architectural Workspaces) and collaborative members.

---

## 2. Separation of Project Ownership & Project Membership

### 2.1 Confirmation of `Project.ownerId` in Schema
**Schema Inspection Confirmation**:
`Project.ownerId` **already exists** in the production Prisma schema (`backend/prisma/schema.prisma`):
```prisma
model Project {
  id          String        @id @default(uuid()) @db.Uuid
  slug        String        @unique @db.VarChar(100)
  name        String        @db.VarChar(150)
  description String        @db.Text
  category    String        @db.VarChar(100)
  status      ProjectStatus @default(ACTIVE)
  healthScore Int           @default(100) @map("health_score") // 0-100
  ownerId     String        @map("owner_id") @db.Uuid // <--- CONFIRMED EXISTING
  createdAt   DateTime      @default(now()) @map("created_at") @db.Timestamptz
  updatedAt   DateTime      @updatedAt @map("updated_at") @db.Timestamptz

  owner     User            @relation("ProjectOwner", fields: [ownerId], references: [id], onDelete: Restrict)
  members   ProjectMember[]
  decisions Decision[]

  @@index([ownerId])
  @@index([status])
  @@map("projects")
}
```
**Verdict**: **Zero schema additions are required for project ownership.** The relationship and foreign key constraint are already fully defined and enforced.

---

### 2.2 Ownership vs. Membership Role Delineation

| Dimension | Project Owner (`Project.ownerId`) | Project Member (`project_members.role`) |
| :--- | :--- | :--- |
| **Identity Model** | Single authoritative user UUID on the `projects` table. | Multi-row collaborative association in `project_members`. |
| **Lifecycle Authority** | Authoritative lifecycle power: transfer ownership, archive workspace, delete project. | Operational authority defined strictly by capability flags. |
| **Operational Participation** | Owner is automatically enrolled in `project_members` as `SUPERVISOR` upon project creation. | Holds one of the 4 operational roles: Supervisor, Dispatcher, Responder, Reporter. |
| **Removal Protection** | **Cannot be removed** from `project_members` while holding `ownerId`. | Can be removed by a Supervisor (subject to the final-supervisor protection invariant). |

---

### 2.3 Inviolable Governance Invariant: Protection of Final Supervisor

To prevent orphaned projects where no user possesses administrative control:
1. **The Invariant**: A project must **always possess at least one active member with the `SUPERVISOR` role**.
2. **Enforcement on Member Removal (`DELETE /api/projects/:id/members/:userId`)**:
   - If the target user is a `SUPERVISOR`:
     ```sql
     SELECT COUNT(*) FROM project_members 
     WHERE project_id = :projectId 
       AND role_title = 'Supervisor' 
       AND user_id != :targetUserId;
     ```
   - If the remaining count is `0`, the request is **rejected** with `409 Conflict`:
     `{ "error": "CANNOT_REMOVE_LAST_SUPERVISOR", "message": "A project must have at least one active Supervisor. Appoint a new Supervisor before removing this user." }`
3. **Enforcement on Role Demotion (`PUT /api/projects/:id/members/:userId/role`)**:
   - Demoting a Supervisor to Dispatcher, Responder, or Reporter executes the identical count check. If the demoted user is the last remaining Supervisor, the demotion is rejected with `409 Conflict`.
4. **Owner Removal Block**:
   - Attempting to remove `project.ownerId` from `project_members` is strictly forbidden and rejected with `403 Forbidden: Cannot remove the project owner. Ownership must be transferred first.`

---

### 2.4 Ownership Transfer Protocol

Transferring project ownership is executed inside a **single atomic PostgreSQL transaction**:

```mermaid
sequenceDiagram
    autonumber
    actor CurrentOwner as Current Owner
    participant API as ProjectController
    participant PG as PostgreSQL (ACID)

    CurrentOwner->>API: POST /api/projects/:id/transfer-ownership { newOwnerId }
    Note over API: Verify caller is current ownerId (or Global Admin)
    
    rect rgb(240, 248, 255)
    Note over API,PG: === SINGLE ACID TRANSACTION ===
    API->>PG: BEGIN TRANSACTION;
    API->>PG: SELECT id FROM project_members WHERE project_id = :id AND user_id = :newOwnerId;
    alt Target is NOT a project member
        API-->>CurrentOwner: 400 Bad Request (New owner must be an existing project member)
        API->>PG: ROLLBACK;
    else Target is an existing member
        API->>PG: UPDATE projects SET owner_id = :newOwnerId, updated_at = NOW() WHERE id = :id;
        API->>PG: UPDATE project_members SET role_title = 'Supervisor' WHERE project_id = :id AND user_id = :newOwnerId;
        API->>PG: COMMIT;
        API-->>CurrentOwner: 200 OK (Ownership transferred successfully)
    end
    end
```

---

## 3. Explicit Capability Model

### 3.1 Failure of Simplistic Linear Rank Inheritance
A naive linear rank model (`Supervisor (4) > Dispatcher (3) > Responder (2) > Reporter (1)`) is dangerous in an architectural intelligence system:
- **Flaw 1 (Unassigned Review Approval)**: If a Supervisor automatically inherited all Responder capabilities, a Supervisor could unilaterally approve an architectural decision review without being designated as an assigned reviewer, violating peer-review compliance.
- **Flaw 2 (Runaway AI Deliberation)**: If Dispatcher capabilities were inherited without checks, Responders might trigger high-cost LLM deliberation runs.
- **Flaw 3 (Governance vs Engineering)**: Supervisors govern workspace access and settings, but decision authors (Dispatchers) own the causal graph relationships and architectural rationale.

### 3.2 Granular Capability Matrix

CAUSECHAIN defines **explicit, decoupled capabilities**:

| Capability Code | Operational Description | Owner | Supervisor | Dispatcher | Responder | Reporter | Enforcement Guard |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `PROJECT_TRANSFER` | Transfer project ownership | **✓** | ✗ | ✗ | ✗ | ✗ | `requireOwner()` |
| `PROJECT_ARCHIVE` | Archive or delete project | **✓** | ✗ | ✗ | ✗ | ✗ | `requireOwner()` |
| `PROJECT_MANAGE_SETTINGS` | Modify project metadata, budget limits | **✓** | **✓** | ✗ | ✗ | ✗ | `requireCapability('PROJECT_MANAGE_SETTINGS')` |
| `PROJECT_MANAGE_MEMBERS` | Add/remove members, assign roles | **✓** | **✓** | ✗ | ✗ | ✗ | `requireCapability('PROJECT_MANAGE_MEMBERS')` |
| `DECISION_CREATE` | Draft a new ADR in project | **✓** | **✓** | **✓** | ✗ | ✗ | `requireCapability('DECISION_CREATE')` |
| `DECISION_EDIT_DRAFT` | Modify decision text, alternatives | **✓** | **✓** (Author) | **✓** (Author) | ✗ | ✗ | Must be Decision Author or Dispatcher |
| `DECISION_ASSIGN_REVIEWER`| Assign reviewers to decision | **✓** | **✓** | **✓** | ✗ | ✗ | `requireCapability('DECISION_ASSIGN_REVIEWER')` |
| `DECISION_SUBMIT_REVIEW` | Submit score & review comments | **✓** | **✓** (Assigned) | **✓** (Assigned) | **✓** (Assigned) | ✗ | Caller must be in `decision_reviewers` |
| `DECISION_APPROVE` | Issue final approval on ADR | **✓** | **✓** (Assigned) | **✓** (Assigned) | ✗ | ✗ | Must be assigned reviewer with approval right |
| `EVIDENCE_UPLOAD` | Upload physical evidence files | **✓** | **✓** | **✓** | **✓** | ✗ | `requireCapability('EVIDENCE_UPLOAD')` |
| `EVIDENCE_LINK` | Link evidence to decision | **✓** | **✓** | **✓** | **✓** | ✗ | Author, Assigned Reviewer, or Dispatcher |
| `AI_DELIBERATION_TRIGGER` | Run 4-agent AI Council analysis | **✓** | **✓** | **✓** | ✗ | ✗ | `requireCapability('AI_DELIBERATION_TRIGGER')` |
| `AUDIT_LOG_READ` | Inspect audit trails & revisions | **✓** | **✓** | **✓** | **✓** | **✓** | `requireCapability('PROJECT_READ')` |
| `PROJECT_READ` | View decisions, graphs, evidence | **✓** | **✓** | **✓** | **✓** | **✓** | `requireCapability('PROJECT_READ')` |

---

## 4. JWT Claims & Real-Time Permission Evaluation

### 4.1 Token Payload: Identity Only
Project roles are **never included in JWT claims**:
```json
{
  "sub": "31dece34-87dc-4185-9d82-3b14ae158e1e",
  "email": "elena.rostova@causechain.network",
  "name": "Elena Rostova",
  "globalRole": "USER",
  "type": "access",
  "iat": 1794896000,
  "exp": 1794896900
}
```

### 4.2 Immediate Effect of Administrative Actions
Because permissions are resolved dynamically on each HTTP request:
- **Member Removal**: The moment a user is removed from `project_members`, their very next HTTP request to that project hits `requireProjectMember`, finds no row, and immediately returns `403 Forbidden`. No waiting for 15-minute token expiration!
- **Role Demotion**: If a Dispatcher is demoted to Responder, their very next attempt to trigger an AI Deliberation or create a decision returns `403 Forbidden: Insufficient Capability`.
- **Account Deactivation**: Setting `User.isActive = false` causes `authenticate` middleware to reject in-flight requests immediately (`401 Unauthorized`) and revokes all refresh tokens.

---

## 5. Mandatory Query Joins & Data Isolation

All repository queries for project resources must explicitly join `project_members` to guarantee that horizontal privilege escalation is impossible:

```typescript
// Prisma Repository Pattern Scoped to Membership
export async function getDecisionById(decisionId: string, userId: string, isGlobalAdmin: boolean) {
  return prisma.decision.findFirst({
    where: {
      id: decisionId,
      ...(isGlobalAdmin
        ? {}
        : {
            project: {
              members: {
                some: { userId },
              },
            },
          }),
    },
    include: {
      assumptions: true,
      alternatives: true,
      evidenceRefs: true,
    },
  });
}
```

---

## 6. Express Middleware Architecture

```typescript
/**
 * Capability-Based Authorization Middleware Guard
 * Location: backend/src/middleware/authorizeProject.ts
 */
export function requireCapability(capability: ProjectCapability) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Global Platform Admin has administrative override
    if (user.globalRole === 'ADMIN') {
      return next();
    }

    const projectId = req.params.projectId || req.body.projectId || req.query.projectId;
    if (!projectId) {
      return res.status(400).json({ error: 'Missing projectId context' });
    }

    // Check Project Owner
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { ownerId: true },
    });

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const isOwner = project.ownerId === user.id;

    // Fetch user's membership
    const membership = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: { projectId, userId: user.id },
      },
    });

    if (!membership && !isOwner) {
      return res.status(403).json({ error: 'Forbidden: You are not a member of this project' });
    }

    const role = (membership?.roleTitle || (isOwner ? 'Supervisor' : '')).toUpperCase();
    const hasPermission = checkCapability(role, isOwner, capability);

    if (!hasPermission) {
      return res.status(403).json({
        error: `Forbidden: Missing required capability '${capability}'`,
        userRole: role,
      });
    }

    next();
  };
}
```
