import dotenv from 'dotenv';
import path from 'path';

// Force load .env and switch to test database before loading Prisma or Express
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const testUrl =
  process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL?.replace('/causechain_dev', '/causechain_test');
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
}
process.env.NODE_ENV = 'test';

import http from 'http';
import { AddressInfo } from 'net';
import prisma from '../config/database';
import { projectRepository } from '../repositories/project.repository';
import { signAccessToken } from '../utils/jwt';
import { hashPassword } from '../utils/password';
import { UserRole } from '@prisma/client';

/**
 * CAUSECHAIN Phase 3.3.2 / Milestone 5
 * Capability-Based RBAC Middleware & Governance Invariants Verification Suite
 *
 * Verifies all 16+ security and governance invariant scenarios against
 * an active Express application instance connected to causechain_test.
 */

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string): void {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`✅ PASS - ${testName} ${detail ? `(${detail})` : ''}`);
  } else {
    failedTests++;
    console.error(`❌ FAIL - ${testName} ${detail ? `(${detail})` : ''}`);
  }
}

export async function runRbacVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 3.3.2 / MILESTONE 5: RBAC & GOVERNANCE SUITE');
  console.log('===============================================================\n');

  // Verify test database isolation guard
  const currentDbUrl = process.env.DATABASE_URL || '';
  if (!currentDbUrl.includes('causechain_test')) {
    throw new Error(`ISOLATION ABORT: RBAC test suite must run against 'causechain_test'. Got: ${currentDbUrl}`);
  }

  const { createApp } = await import('../server');
  const app = createApp();
  let server: http.Server | null = null;
  let baseUrl = '';

  // Track created entities for clean teardown
  const createdUserIds: string[] = [];
  const createdProjectIds: string[] = [];

  try {
    // -------------------------------------------------------------------------
    // Setup: Start ephemeral test server on available local port
    // -------------------------------------------------------------------------
    await new Promise<void>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => {
        server = s;
        const addr = s.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const timestamp = Date.now();
    const dummyPasswordHash = await hashPassword('CorrectHorseBatteryStaple123!');

    // -------------------------------------------------------------------------
    // Setup Test Users in causechain_test
    // -------------------------------------------------------------------------
    // 1. Project Owner User (Alice)
    const ownerUser = await prisma.user.create({
      data: {
        email: `rbac.owner.${timestamp}@causechain.network`,
        name: 'Alice Owner',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(ownerUser.id);

    // 2. Supervisor User 1 (Bob)
    const supervisorUser = await prisma.user.create({
      data: {
        email: `rbac.supervisor1.${timestamp}@causechain.network`,
        name: 'Bob Supervisor',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(supervisorUser.id);

    // 3. Supervisor User 2 (Carol)
    const supervisor2User = await prisma.user.create({
      data: {
        email: `rbac.supervisor2.${timestamp}@causechain.network`,
        name: 'Carol Supervisor',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(supervisor2User.id);

    // 4. Dispatcher User (Dave)
    const dispatcherUser = await prisma.user.create({
      data: {
        email: `rbac.dispatcher.${timestamp}@causechain.network`,
        name: 'Dave Dispatcher',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(dispatcherUser.id);

    // 5. Responder User (Eve)
    const responderUser = await prisma.user.create({
      data: {
        email: `rbac.responder.${timestamp}@causechain.network`,
        name: 'Eve Responder',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(responderUser.id);

    // 6. Reporter User (Frank)
    const reporterUser = await prisma.user.create({
      data: {
        email: `rbac.reporter.${timestamp}@causechain.network`,
        name: 'Frank Reporter',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(reporterUser.id);

    // 7. Global Admin User (Grace)
    const globalAdminUser = await prisma.user.create({
      data: {
        email: `rbac.admin.${timestamp}@causechain.network`,
        name: 'Grace Admin',
        role: UserRole.ADMIN,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(globalAdminUser.id);

    // 8. Non-Member User (Mallory)
    const nonMemberUser = await prisma.user.create({
      data: {
        email: `rbac.nonmember.${timestamp}@causechain.network`,
        name: 'Mallory NonMember',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(nonMemberUser.id);

    // -------------------------------------------------------------------------
    // Setup Test Projects and Memberships
    // -------------------------------------------------------------------------
    // Project Alpha (Primary workspace for RBAC verification)
    const projectAlpha = await prisma.project.create({
      data: {
        name: 'Project Alpha RBAC Test',
        slug: `alpha-${timestamp}`,
        description: 'Primary project for capability verification',
        category: 'ARCHITECTURE',
        ownerId: ownerUser.id,
      },
    });
    createdProjectIds.push(projectAlpha.id);

    // Enroll Owner and Members in Project Alpha
    await prisma.projectMember.createMany({
      data: [
        { projectId: projectAlpha.id, userId: ownerUser.id, roleTitle: 'Supervisor' },
        { projectId: projectAlpha.id, userId: supervisorUser.id, roleTitle: 'Supervisor' },
        { projectId: projectAlpha.id, userId: supervisor2User.id, roleTitle: 'Supervisor' },
        { projectId: projectAlpha.id, userId: dispatcherUser.id, roleTitle: 'Dispatcher' },
        { projectId: projectAlpha.id, userId: responderUser.id, roleTitle: 'Responder' },
        { projectId: projectAlpha.id, userId: reporterUser.id, roleTitle: 'Reporter' },
      ],
    });

    // Project Beta (Owned by Mallory, for cross-project isolation tests)
    const projectBeta = await prisma.project.create({
      data: {
        name: 'Project Beta Isolation Test',
        slug: `beta-${timestamp}`,
        description: 'Separate project for cross-project boundary tests',
        category: 'SECURITY',
        ownerId: nonMemberUser.id,
      },
    });
    createdProjectIds.push(projectBeta.id);

    await prisma.projectMember.create({
      data: {
        projectId: projectBeta.id,
        userId: nonMemberUser.id,
        roleTitle: 'Supervisor',
      },
    });

    // -------------------------------------------------------------------------
    // Mint Access Tokens (Subject + Global Role only, zero project permissions)
    // -------------------------------------------------------------------------
    const ownerToken = signAccessToken({
      sub: ownerUser.id,
      email: ownerUser.email,
      name: ownerUser.name,
      globalRole: ownerUser.role,
    });
    const supervisorToken = signAccessToken({
      sub: supervisorUser.id,
      email: supervisorUser.email,
      name: supervisorUser.name,
      globalRole: supervisorUser.role,
    });
    const dispatcherToken = signAccessToken({
      sub: dispatcherUser.id,
      email: dispatcherUser.email,
      name: dispatcherUser.name,
      globalRole: dispatcherUser.role,
    });
    const responderToken = signAccessToken({
      sub: responderUser.id,
      email: responderUser.email,
      name: responderUser.name,
      globalRole: responderUser.role,
    });
    const reporterToken = signAccessToken({
      sub: reporterUser.id,
      email: reporterUser.email,
      name: reporterUser.name,
      globalRole: reporterUser.role,
    });
    const globalAdminToken = signAccessToken({
      sub: globalAdminUser.id,
      email: globalAdminUser.email,
      name: globalAdminUser.name,
      globalRole: globalAdminUser.role,
    });
    const nonMemberToken = signAccessToken({
      sub: nonMemberUser.id,
      email: nonMemberUser.email,
      name: nonMemberUser.name,
      globalRole: nonMemberUser.role,
    });

    // =========================================================================
    // SCENARIO 1: Unauthenticated User Access Denied
    // =========================================================================
    const res1 = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/access`);
    const body1 = await res1.json();
    const wwwAuth1 = res1.headers.get('www-authenticate') || '';

    assert(
      res1.status === 401 && body1.code === 'AUTHENTICATION_REQUIRED',
      '[Scenario 1] Unauthenticated Project Access Rejection',
      `Status: ${res1.status}, Code: ${body1.code}`
    );
    assert(
      wwwAuth1.includes('Bearer realm="causechain"'),
      '[Scenario 1] RFC 6750 WWW-Authenticate Header Present',
      `Header: ${wwwAuth1}`
    );

    // =========================================================================
    // SCENARIO 2: Authenticated Non-Member Cannot Access Project
    // =========================================================================
    const res2 = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/access`, {
      headers: { Authorization: `Bearer ${nonMemberToken}` },
    });
    const body2 = await res2.json();

    assert(
      res2.status === 403 && body2.code === 'FORBIDDEN_NOT_MEMBER',
      '[Scenario 2] Authenticated Non-Member Denied (403 Forbidden)',
      `Status: ${res2.status}, Code: ${body2.code}`
    );

    // =========================================================================
    // SCENARIO 3: Valid Project Member Can Access Project
    // =========================================================================
    const res3 = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/access`, {
      headers: { Authorization: `Bearer ${reporterToken}` },
    });
    const body3 = await res3.json();

    assert(
      res3.status === 200 && body3.access === 'granted' && body3.memberRole === 'Reporter',
      '[Scenario 3] Valid Project Member Access Granted (200 OK)',
      `Role: ${body3.memberRole}, isOwner: ${body3.isOwner}`
    );

    // =========================================================================
    // SCENARIO 4: Granular Capability Model Verification
    // =========================================================================
    // 4a. DECISION_CREATE: Owner, Supervisor, Dispatcher YES; Responder, Reporter NO
    const resOwnerDec = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/decisions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const resSupDec = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/decisions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${supervisorToken}` },
    });
    const resDispDec = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/decisions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${dispatcherToken}` },
    });
    const resRespDec = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/decisions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${responderToken}` },
    });
    const resRepoDec = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/decisions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${reporterToken}` },
    });

    assert(
      resOwnerDec.status === 200 && resSupDec.status === 200 && resDispDec.status === 200,
      '[Scenario 4a] DECISION_CREATE Permitted for Owner, Supervisor, and Dispatcher',
      `Owner: ${resOwnerDec.status}, Sup: ${resSupDec.status}, Disp: ${resDispDec.status}`
    );
    assert(
      resRespDec.status === 403 && resRepoDec.status === 403,
      '[Scenario 4a] DECISION_CREATE Denied for Responder and Reporter (403)',
      `Responder: ${resRespDec.status}, Reporter: ${resRepoDec.status}`
    );

    // 4b. AI_DELIBERATION_TRIGGER: Owner, Supervisor, Dispatcher YES; Responder, Reporter NO
    const resDispAi = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/ai-deliberate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${dispatcherToken}` },
    });
    const resRespAi = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/ai-deliberate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${responderToken}` },
    });

    assert(
      resDispAi.status === 200 && resRespAi.status === 403,
      '[Scenario 4b] AI_DELIBERATION_TRIGGER Permitted for Dispatcher, Denied for Responder',
      `Dispatcher: ${resDispAi.status}, Responder: ${resRespAi.status}`
    );

    // 4c. PROJECT_MANAGE_SETTINGS: Owner, Supervisor YES; Dispatcher NO
    const resSupSet = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/settings`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${supervisorToken}` },
    });
    const resDispSet = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/settings`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${dispatcherToken}` },
    });

    assert(
      resSupSet.status === 200 && resDispSet.status === 403,
      '[Scenario 4c] PROJECT_MANAGE_SETTINGS Permitted for Supervisor, Denied for Dispatcher',
      `Supervisor: ${resSupSet.status}, Dispatcher: ${resDispSet.status}`
    );

    // 4d. EVIDENCE_UPLOAD: Responder YES; Reporter NO
    const resRespEv = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/evidence`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${responderToken}` },
    });
    const resRepoEv = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/evidence`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${reporterToken}` },
    });

    assert(
      resRespEv.status === 200 && resRepoEv.status === 403,
      '[Scenario 4d] EVIDENCE_UPLOAD Permitted for Responder, Denied for Reporter',
      `Responder: ${resRespEv.status}, Reporter: ${resRepoEv.status}`
    );

    // 4e. AUDIT_LOG_READ: Reporter YES
    const resRepoAudit = await fetch(`${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/audit-logs`, {
      headers: { Authorization: `Bearer ${reporterToken}` },
    });

    assert(
      resRepoAudit.status === 200,
      '[Scenario 4e] AUDIT_LOG_READ Permitted for Reporter (Read-Only)',
      `Reporter: ${resRepoAudit.status}`
    );

    // =========================================================================
    // SCENARIO 5: Unauthorized Capability Rejection Details
    // =========================================================================
    const bodyRespDec = await resRespDec.json();
    assert(
      bodyRespDec.code === 'INSUFFICIENT_CAPABILITY' &&
        bodyRespDec.message.includes('DECISION_CREATE'),
      '[Scenario 5] Unauthorized Capability Error Details Sanitized',
      `Code: ${bodyRespDec.code}, Message: ${bodyRespDec.message}`
    );

    // =========================================================================
    // SCENARIO 6: Project Owner Behavior & Ownership Protection
    // =========================================================================
    // 6a. Supervisor attempting ownership transfer (Denied, owner-only capability)
    const resSupTransfer = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/transfer-ownership`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${supervisorToken}`,
        },
        body: JSON.stringify({ newOwnerId: supervisor2User.id }),
      }
    );
    const bodySupTransfer = await resSupTransfer.json();

    assert(
      resSupTransfer.status === 403 && bodySupTransfer.code === 'FORBIDDEN_NOT_OWNER',
      '[Scenario 6a] Non-Owner Supervisor Cannot Transfer Ownership (403 Forbidden)',
      `Status: ${resSupTransfer.status}, Code: ${bodySupTransfer.code}`
    );

    // 6b. Owner transferring ownership to an existing member (Succeeds atomically)
    const resOwnerTransfer = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/transfer-ownership`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ newOwnerId: supervisor2User.id }),
      }
    );
    const bodyOwnerTransfer = await resOwnerTransfer.json();

    assert(
      resOwnerTransfer.status === 200 &&
        bodyOwnerTransfer.project.ownerId === supervisor2User.id,
      '[Scenario 6b] Project Owner Transferred Ownership Atomically',
      `New Owner: ${bodyOwnerTransfer.project?.ownerId}`
    );

    // Verify in DB that new owner has Supervisor role
    const updatedNewOwnerMember = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: projectAlpha.id, userId: supervisor2User.id } },
    });
    assert(
      updatedNewOwnerMember?.roleTitle.toLowerCase() === 'supervisor',
      '[Scenario 6b] New Owner Elevated to Supervisor Role in PostgreSQL',
      `Role: ${updatedNewOwnerMember?.roleTitle}`
    );

    // Transfer ownership back to Alice for remainder of tests
    await projectRepository.transferOwnershipSafe(
      projectAlpha.id,
      supervisor2User.id,
      ownerUser.id,
      false
    );

    // 6c. Attempting to remove Project Owner from project members is rejected
    const resRemoveOwner = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/members/${ownerUser.id}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${supervisorToken}` },
      }
    );
    const bodyRemoveOwner = await resRemoveOwner.json();

    assert(
      resRemoveOwner.status === 403 && bodyRemoveOwner.code === 'CANNOT_REMOVE_PROJECT_OWNER',
      '[Scenario 6c] Cannot Remove Project Owner from Members (403 Forbidden)',
      `Status: ${resRemoveOwner.status}, Code: ${bodyRemoveOwner.code}`
    );

    // =========================================================================
    // SCENARIO 7: Global Platform Role Disambiguation
    // =========================================================================
    // 7a. User Mallory has global ARCHITECT role but is NOT in Project Alpha
    assert(
      nonMemberUser.role === UserRole.ARCHITECT,
      '[Scenario 7a] Non-Member Has High Global Role (ARCHITECT)',
      `Global Role: ${nonMemberUser.role}`
    );
    assert(
      res2.status === 403,
      '[Scenario 7a] Global ARCHITECT Does NOT Grant Project Alpha Access',
      `Access Denied (403)`
    );

    // 7b. User Frank has global ARCHITECT role, but his project role is Reporter
    assert(
      resRepoDec.status === 403,
      '[Scenario 7b] Global ARCHITECT Does NOT Override Local Reporter Limitations',
      'Reporter cannot DECISION_CREATE despite global ARCHITECT role'
    );

    // 7c. Global ADMIN has administrative override across projects
    const resAdminDec = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/decisions`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${globalAdminToken}` },
      }
    );
    assert(
      resAdminDec.status === 200,
      '[Scenario 7c] Global ADMIN Possesses Cross-Project Administrative Override',
      `Status: ${resAdminDec.status}`
    );

    // =========================================================================
    // SCENARIO 8: Cross-Project Access Rejected
    // =========================================================================
    // Supervisor of Project Alpha attempts to access Project Beta
    const resCrossProject = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectBeta.id}/access`,
      {
        headers: { Authorization: `Bearer ${supervisorToken}` },
      }
    );
    const bodyCrossProject = await resCrossProject.json();

    assert(
      resCrossProject.status === 403 && bodyCrossProject.code === 'FORBIDDEN_NOT_MEMBER',
      '[Scenario 8] Cross-Project Access Strictly Rejected',
      `Status: ${resCrossProject.status}, Code: ${bodyCrossProject.code}`
    );

    // =========================================================================
    // SCENARIO 9: Immediate Membership Revocation
    // =========================================================================
    // Add ephemeral user Zoe to Project Alpha
    const zoeUser = await prisma.user.create({
      data: {
        email: `rbac.zoe.${timestamp}@causechain.network`,
        name: 'Zoe Temp',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(zoeUser.id);

    await prisma.projectMember.create({
      data: {
        projectId: projectAlpha.id,
        userId: zoeUser.id,
        roleTitle: 'Responder',
      },
    });

    const zoeToken = signAccessToken({
      sub: zoeUser.id,
      email: zoeUser.email,
      name: zoeUser.name,
      globalRole: zoeUser.role,
    });

    // Verify Zoe has access initially
    const resZoePre = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/access`,
      { headers: { Authorization: `Bearer ${zoeToken}` } }
    );
    assert(resZoePre.status === 200, '[Scenario 9] Ephemeral Member Has Initial Access (200 OK)');

    // Supervisor removes Zoe from Project Alpha
    await projectRepository.removeMemberSafe(projectAlpha.id, zoeUser.id);

    // Zoe immediately makes request with unchanged token
    const resZoePost = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/access`,
      { headers: { Authorization: `Bearer ${zoeToken}` } }
    );
    const bodyZoePost = await resZoePost.json();

    assert(
      resZoePost.status === 403 && bodyZoePost.code === 'FORBIDDEN_NOT_MEMBER',
      '[Scenario 9] Removed Member Loses Access Immediately with Zero Delay',
      `Status: ${resZoePost.status}, Code: ${bodyZoePost.code}`
    );

    // =========================================================================
    // SCENARIO 10: Changed Membership Permissions Take Effect Immediately
    // =========================================================================
    // Re-add Zoe as Dispatcher
    await prisma.projectMember.create({
      data: {
        projectId: projectAlpha.id,
        userId: zoeUser.id,
        roleTitle: 'Dispatcher',
      },
    });

    // Zoe can create decisions
    const resZoeDecPre = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/decisions`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${zoeToken}` },
      }
    );
    assert(resZoeDecPre.status === 200, '[Scenario 10] Dispatcher Zoe Can Create Decisions');

    // Demote Zoe from Dispatcher to Reporter
    await projectRepository.updateMemberRoleSafe(projectAlpha.id, zoeUser.id, 'Reporter');

    // Zoe immediately attempts to create decision again with identical token
    const resZoeDecPost = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/decisions`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${zoeToken}` },
      }
    );
    const bodyZoeDecPost = await resZoeDecPost.json();

    assert(
      resZoeDecPost.status === 403 && bodyZoeDecPost.code === 'INSUFFICIENT_CAPABILITY',
      '[Scenario 10] Demoted Member Loses Capability Immediately Against Live DB',
      `Status: ${resZoeDecPost.status}, Code: ${bodyZoeDecPost.code}`
    );

    // =========================================================================
    // SCENARIO 11: Missing Project Handled Correctly (404 Not Found)
    // =========================================================================
    const nonExistentProjectId = '00000000-0000-0000-0000-000000000000';
    const res11 = await fetch(
      `${baseUrl}/api/rbac-test/projects/${nonExistentProjectId}/access`,
      { headers: { Authorization: `Bearer ${supervisorToken}` } }
    );
    const body11 = await res11.json();

    assert(
      res11.status === 404 && body11.code === 'PROJECT_NOT_FOUND',
      '[Scenario 11] Missing Project ID Returns 404 Not Found',
      `Status: ${res11.status}, Code: ${body11.code}`
    );

    // =========================================================================
    // SCENARIO 12: Malformed Project ID Handled Correctly (400 Bad Request)
    // =========================================================================
    const res12 = await fetch(`${baseUrl}/api/rbac-test/projects/not-a-valid-uuid/access`, {
      headers: { Authorization: `Bearer ${supervisorToken}` },
    });
    const body12 = await res12.json();

    assert(
      res12.status === 400 && body12.code === 'MALFORMED_PROJECT_ID',
      '[Scenario 12] Malformed Project ID Format Returns 400 Bad Request',
      `Status: ${res12.status}, Code: ${body12.code}`
    );

    // =========================================================================
    // SCENARIO 13: Final Supervisor Cannot Be Removed (409 Conflict)
    // =========================================================================
    // Create Project Gamma with only ONE Supervisor
    const projectGamma = await prisma.project.create({
      data: {
        name: 'Project Gamma Solitary Supervisor',
        slug: `gamma-${timestamp}`,
        description: 'Single supervisor test workspace',
        category: 'GOVERNANCE',
        ownerId: ownerUser.id,
      },
    });
    createdProjectIds.push(projectGamma.id);

    // Add only supervisorUser as Supervisor (do not add owner to members table)
    await prisma.projectMember.create({
      data: {
        projectId: projectGamma.id,
        userId: supervisorUser.id,
        roleTitle: 'Supervisor',
      },
    });

    // Attempt to remove the solitary supervisor
    const resRemoveLastSup = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectGamma.id}/members/${supervisorUser.id}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${ownerToken}` },
      }
    );
    const bodyRemoveLastSup = await resRemoveLastSup.json();

    assert(
      resRemoveLastSup.status === 409 &&
        bodyRemoveLastSup.code === 'CANNOT_REMOVE_LAST_SUPERVISOR',
      '[Scenario 13] Final Supervisor Removal Rejected with 409 Conflict',
      `Status: ${resRemoveLastSup.status}, Code: ${bodyRemoveLastSup.code}`
    );

    // =========================================================================
    // SCENARIO 14: Final Supervisor Cannot Be Demoted (409 Conflict)
    // =========================================================================
    const resDemoteLastSup = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectGamma.id}/members/${supervisorUser.id}/role`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ newRole: 'Responder' }),
      }
    );
    const bodyDemoteLastSup = await resDemoteLastSup.json();

    assert(
      resDemoteLastSup.status === 409 &&
        bodyDemoteLastSup.code === 'CANNOT_DEMOTE_LAST_SUPERVISOR',
      '[Scenario 14] Final Supervisor Demotion Rejected with 409 Conflict',
      `Status: ${resDemoteLastSup.status}, Code: ${bodyDemoteLastSup.code}`
    );

    // =========================================================================
    // SCENARIO 15: Concurrent Requests Cannot Remove or Demote Final Supervisor
    // =========================================================================
    // 15a: Concurrent Removal Race
    // Create Project Delta with exactly TWO supervisors: SupA and SupB
    const projectDelta = await prisma.project.create({
      data: {
        name: 'Project Delta Concurrent Removal',
        slug: `delta-${timestamp}`,
        description: 'Two supervisor concurrent removal workspace',
        category: 'GOVERNANCE',
        ownerId: ownerUser.id,
      },
    });
    createdProjectIds.push(projectDelta.id);

    await prisma.projectMember.createMany({
      data: [
        { projectId: projectDelta.id, userId: supervisorUser.id, roleTitle: 'Supervisor' },
        { projectId: projectDelta.id, userId: supervisor2User.id, roleTitle: 'Supervisor' },
      ],
    });

    // Launch simultaneous concurrent removals for both supervisors
    const [removalA, removalB] = await Promise.allSettled([
      fetch(`${baseUrl}/api/rbac-test/projects/${projectDelta.id}/members/${supervisorUser.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${ownerToken}` },
      }).then((r) => r.json().then((d) => ({ status: r.status, data: d }))),
      fetch(`${baseUrl}/api/rbac-test/projects/${projectDelta.id}/members/${supervisor2User.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${ownerToken}` },
      }).then((r) => r.json().then((d) => ({ status: r.status, data: d }))),
    ]);

    const resA = removalA.status === 'fulfilled' ? removalA.value : null;
    const resB = removalB.status === 'fulfilled' ? removalB.value : null;

    const oneSucceededRemoval =
      (resA?.status === 200 && resB?.status === 409) ||
      (resA?.status === 409 && resB?.status === 200);

    assert(
      oneSucceededRemoval,
      '[Scenario 15a] Concurrent Removal Race: Exactly 1 Succeeded, Exactly 1 Rejected (409)',
      `Op A: ${resA?.status} (${resA?.data?.code || 'OK'}), Op B: ${resB?.status} (${resB?.data?.code || 'OK'})`
    );

    // Authoritative verification in PostgreSQL: Exactly 1 supervisor remains
    const deltaSupervisorCount = await projectRepository.countSupervisors(projectDelta.id);
    assert(
      deltaSupervisorCount === 1,
      '[Scenario 15a] Concurrency Row-Lock Invariant: Delta Retains Exactly 1 Supervisor',
      `Count in DB: ${deltaSupervisorCount}`
    );

    // 15b: Concurrent Demotion Race
    // Create Project Epsilon with exactly TWO supervisors
    const projectEpsilon = await prisma.project.create({
      data: {
        name: 'Project Epsilon Concurrent Demotion',
        slug: `epsilon-${timestamp}`,
        description: 'Two supervisor concurrent demotion workspace',
        category: 'GOVERNANCE',
        ownerId: ownerUser.id,
      },
    });
    createdProjectIds.push(projectEpsilon.id);

    await prisma.projectMember.createMany({
      data: [
        { projectId: projectEpsilon.id, userId: supervisorUser.id, roleTitle: 'Supervisor' },
        { projectId: projectEpsilon.id, userId: supervisor2User.id, roleTitle: 'Supervisor' },
      ],
    });

    const [demotionA, demotionB] = await Promise.allSettled([
      fetch(`${baseUrl}/api/rbac-test/projects/${projectEpsilon.id}/members/${supervisorUser.id}/role`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ newRole: 'Dispatcher' }),
      }).then((r) => r.json().then((d) => ({ status: r.status, data: d }))),
      fetch(`${baseUrl}/api/rbac-test/projects/${projectEpsilon.id}/members/${supervisor2User.id}/role`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ newRole: 'Responder' }),
      }).then((r) => r.json().then((d) => ({ status: r.status, data: d }))),
    ]);

    const demResA = demotionA.status === 'fulfilled' ? demotionA.value : null;
    const demResB = demotionB.status === 'fulfilled' ? demotionB.value : null;

    const oneSucceededDemotion =
      (demResA?.status === 200 && demResB?.status === 409) ||
      (demResA?.status === 409 && demResB?.status === 200);

    assert(
      oneSucceededDemotion,
      '[Scenario 15b] Concurrent Demotion Race: Exactly 1 Succeeded, Exactly 1 Rejected (409)',
      `Op A: ${demResA?.status} (${demResA?.data?.code || 'OK'}), Op B: ${demResB?.status} (${demResB?.data?.code || 'OK'})`
    );

    const epsilonSupervisorCount = await projectRepository.countSupervisors(projectEpsilon.id);
    assert(
      epsilonSupervisorCount === 1,
      '[Scenario 15b] Concurrency Row-Lock Invariant: Epsilon Retains Exactly 1 Supervisor',
      `Count in DB: ${epsilonSupervisorCount}`
    );

    // =========================================================================
    // SCENARIO 16: Multi-Supervisor Project Can Safely Remove & Demote Down to 1
    // =========================================================================
    // Project Zeta has 3 Supervisors: S1 (supervisorUser), S2 (supervisor2User), S3 (zoeUser promoted)
    const projectZeta = await prisma.project.create({
      data: {
        name: 'Project Zeta Multi-Supervisor Safe Lifecycle',
        slug: `zeta-${timestamp}`,
        description: 'Multi supervisor workspace',
        category: 'GOVERNANCE',
        ownerId: ownerUser.id,
      },
    });
    createdProjectIds.push(projectZeta.id);

    await prisma.projectMember.createMany({
      data: [
        { projectId: projectZeta.id, userId: supervisorUser.id, roleTitle: 'Supervisor' },
        { projectId: projectZeta.id, userId: supervisor2User.id, roleTitle: 'Supervisor' },
        { projectId: projectZeta.id, userId: zoeUser.id, roleTitle: 'Supervisor' },
      ],
    });

    // 16a. Remove S1 (Leaves S2 and S3)
    const resZetaRem1 = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectZeta.id}/members/${supervisorUser.id}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${ownerToken}` },
      }
    );
    assert(
      resZetaRem1.status === 200,
      '[Scenario 16a] 1st Supervisor Removal Succeeded (2 Supervisors Remain)',
      `Status: ${resZetaRem1.status}`
    );

    // 16b. Demote S2 to Dispatcher (Leaves S3)
    const resZetaDem2 = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectZeta.id}/members/${supervisor2User.id}/role`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ newRole: 'Dispatcher' }),
      }
    );
    assert(
      resZetaDem2.status === 200,
      '[Scenario 16b] 2nd Supervisor Demotion Succeeded (1 Supervisor Remains)',
      `Status: ${resZetaDem2.status}`
    );

    // 16c. Attempting to remove S3 (Last Supervisor) Fails with 409
    const resZetaRem3 = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectZeta.id}/members/${zoeUser.id}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${ownerToken}` },
      }
    );
    const bodyZetaRem3 = await resZetaRem3.json();

    assert(
      resZetaRem3.status === 409 && bodyZetaRem3.code === 'CANNOT_REMOVE_LAST_SUPERVISOR',
      '[Scenario 16c] 3rd Supervisor Removal Blocked as Final Supervisor (409 Conflict)',
      `Status: ${resZetaRem3.status}, Code: ${bodyZetaRem3.code}`
    );

    // =========================================================================
    // SCENARIO 17: Anti-Enumeration Policy Demonstration
    // =========================================================================
    const resAntiEnumNonMember = await fetch(
      `${baseUrl}/api/rbac-test/projects/${projectAlpha.id}/anti-enumeration`,
      { headers: { Authorization: `Bearer ${nonMemberToken}` } }
    );
    const bodyAntiEnum = await resAntiEnumNonMember.json();

    assert(
      resAntiEnumNonMember.status === 404 && bodyAntiEnum.code === 'PROJECT_NOT_FOUND',
      '[Scenario 17] Anti-Enumeration Policy Returns 404 for Unauthorized Non-Member',
      `Status: ${resAntiEnumNonMember.status}, Code: ${bodyAntiEnum.code}`
    );

    // =========================================================================
    // SCENARIO 18: Public Demonstration Route Unaffected
    // =========================================================================
    const resPublic = await fetch(`${baseUrl}/api/rbac-test/public`);
    const bodyPublic = await resPublic.json();

    assert(
      resPublic.status === 200 && bodyPublic.access === 'public',
      '[Scenario 18] RBAC Public Route Operates Without Authentication',
      `Status: ${resPublic.status}`
    );
  } finally {
    // -------------------------------------------------------------------------
    // Teardown: Stop test server and delete test records from causechain_test
    // -------------------------------------------------------------------------
    if (server) {
      const activeServer = server as http.Server;
      await new Promise<void>((resolve) => activeServer.close(() => resolve()));
    }

    try {
      if (createdProjectIds.length > 0) {
        await prisma.project.deleteMany({
          where: { id: { in: createdProjectIds } },
        });
      }
      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({
          where: { id: { in: createdUserIds } },
        });
      }
      console.log(`[Teardown] Cleaned up test records from causechain_test.`);
    } catch (cleanupErr) {
      console.error('[Teardown Warning] Failed to clean up test records:', cleanupErr);
    }
  }

  console.log('\n===============================================================');
  console.log(`   RBAC SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
  console.log('===============================================================\n');

  return failedTests === 0;
}

// Allow direct CLI execution: tsx src/tests/verifyRbacLayer.ts
if (require.main === module) {
  runRbacVerificationSuite()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((err) => {
      console.error('RBAC Verification Suite encountered fatal error:', err);
      process.exit(1);
    });
}
