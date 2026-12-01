/**
 * CAUSECHAIN — JavaScript Hoisting Verification Suite
 *
 * Kalvium Concept #17: JS Hoisting
 *
 * Exhaustive, deterministic test suite proving the mechanics and edge cases of:
 * 1. Function declaration hoisting
 * 2. 'var' declaration hoisting & initial 'undefined' binding
 * 3. 'let' and 'const' Temporal Dead Zone (TDZ) ReferenceError guarantees
 * 4. Function expressions vs arrow functions (TypeError vs ReferenceError)
 * 5. Scope differences (function scope leakage vs block scope confinement & loop closures)
 * 6. Declaration vs Initialization vs Assignment lifecycle phases
 * 7. Asynchronous microtask evaluation order with hoisted variable bindings
 */

import {
  demonstrateFunctionHoisting,
  demonstrateVarHoisting,
  demonstrateTemporalDeadZone,
  demonstrateFunctionExpressions,
  demonstrateScopeDifferences,
  demonstrateDeclarationVsInitialization,
  demonstrateBackendAsyncHoisting,
  runFullHoistingAudit,
} from '../utils/hoistingDemo';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string): void {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${testName}`);
  } else {
    failedTests++;
    console.error(`  [FAIL] ${testName}${detail ? ` — ${detail}` : ''}`);
  }
}

export async function runHoistingVerificationSuite(): Promise<boolean> {
  console.log('\n====================================================================');
  console.log('  CAUSECHAIN PHASE 5.3.7 — JAVASCRIPT HOISTING VERIFICATION SUITE  ');
  console.log('====================================================================\n');

  // Section 1: Function Declaration Hoisting
  console.log('--- Section 1: Function Declaration Hoisting ---');
  const fnHoisting = demonstrateFunctionHoisting();
  assert(
    fnHoisting.hoisted === true,
    'Function declaration is hoisted to the top of its enclosing scope during creation phase'
  );
  assert(
    fnHoisting.output.includes('CAUSECHAIN: Forensic Decision Intelligence initialized'),
    'Function declaration can be successfully invoked before its syntactic line of definition'
  );

  // Section 2: 'var' Declaration Hoisting
  console.log('\n--- Section 2: var Declaration Hoisting & Initialization ---');
  const varHoisting = demonstrateVarHoisting();
  assert(
    varHoisting.beforeAssignment === undefined,
    "var declaration is hoisted and initialized to 'undefined' prior to assignment"
  );
  assert(
    varHoisting.afterAssignment === 'EVIDENCE_BLOB_SHA256_VERIFIED',
    'var variable receives concrete assignment value at its physical execution line'
  );

  // Section 3: 'let' and 'const' Temporal Dead Zone (TDZ)
  console.log('\n--- Section 3: let and const Temporal Dead Zone (TDZ) ---');
  const tdz = demonstrateTemporalDeadZone();
  assert(
    tdz.letTdzError.caught === true && tdz.letTdzError.errorName === 'ReferenceError',
    'Accessing let variable before declaration throws ReferenceError (Temporal Dead Zone)'
  );
  assert(
    tdz.constTdzError.caught === true && tdz.constTdzError.errorName === 'ReferenceError',
    'Accessing const variable before declaration throws ReferenceError (Temporal Dead Zone)'
  );

  // Section 4: Function Expression vs Arrow Function Hoisting
  console.log('\n--- Section 4: Function Expression vs Arrow Function Hoisting ---');
  const fnExpr = demonstrateFunctionExpressions();
  assert(
    fnExpr.varExpressionTypeError === true,
    'Invoking var-assigned function expression before definition raises TypeError (undefined is not a function)'
  );
  assert(
    fnExpr.constArrowReferenceError === true,
    'Invoking const-assigned arrow function before definition raises ReferenceError (TDZ)'
  );

  // Section 5: Scope Differences & Closure Bindings
  console.log('\n--- Section 5: Scope Differences & Loop Closure Bindings ---');
  const scopes = demonstrateScopeDifferences();
  assert(
    scopes.varLeakedOutsideBlock === true,
    'var declaration leaks outside if/for block into enclosing function scope'
  );
  assert(
    scopes.letConfinedToBlock === true,
    'let declaration is strictly confined to block scope and inaccessible externally'
  );
  assert(
    scopes.varLoopClosure.length === 3 &&
      scopes.varLoopClosure.every((val) => val === 3),
    'Loop using var binds single hoisted variable; all closures observe final value [3, 3, 3]'
  );
  assert(
    scopes.letLoopClosure.length === 3 &&
      scopes.letLoopClosure[0] === 0 &&
      scopes.letLoopClosure[1] === 1 &&
      scopes.letLoopClosure[2] === 2,
    'Loop using let creates independent lexical binding per iteration; closures retain [0, 1, 2]'
  );

  // Section 6: Declaration vs Initialization vs Assignment
  console.log('\n--- Section 6: Declaration vs Initialization vs Assignment ---');
  const declInit = demonstrateDeclarationVsInitialization();
  assert(
    declInit.varStages.declarationAllocated === true,
    'Variable name is registered in scope during context creation phase'
  );
  assert(
    declInit.varStages.initialValue === undefined,
    'Variable initialization allocates memory and sets default undefined'
  );
  assert(
    declInit.varStages.finalValue === 'ED25519_VALIDATED_PROVENANCE',
    'Variable assignment completes evaluation and replaces undefined with concrete value'
  );

  // Section 7: Practical Backend Async Microtask Hoisting
  console.log('\n--- Section 7: Asynchronous Microtask & Event Loop Hoisting ---');
  const asyncHoisting = await demonstrateBackendAsyncHoisting();
  assert(
    asyncHoisting.executionOrder[0] === '1: ASYNC_WORKER_STARTED' &&
      asyncHoisting.executionOrder[1] === '2: SYNCHRONOUS_EXECUTION_COMPLETED' &&
      asyncHoisting.executionOrder[2] === '3: MICROTASK_EVALUATED_MUTATED_BEFORE_TICK',
    'Synchronous body completes before microtask queue runs; microtask observes hoisted mutated value'
  );
  assert(
    asyncHoisting.closureValueAtMicrotask === 'MUTATED_BEFORE_TICK',
    'Async return value reflects hoisted lexical mutation prior to tick completion'
  );

  // Section 8: Master Audit Integrity
  console.log('\n--- Section 8: Master Audit Integration ---');
  const masterAudit = await runFullHoistingAudit();
  assert(
    masterAudit.functionDeclarationHoisted === true &&
      masterAudit.temporalDeadZoneCaughtLet === true &&
      masterAudit.temporalDeadZoneCaughtConst === true &&
      masterAudit.declarationVsInitializationPhases.assigned === true,
    'Master hoisting audit passes comprehensive programmatic verification'
  );

  console.log('\n====================================================================');
  console.log(`  PHASE 5.3.7 HOISTING SUITE COMPLETE: ${passedTests}/${totalTests} ASSERTIONS PASSED`);
  console.log('====================================================================\n');

  return failedTests === 0;
}

if (require.main === module) {
  runHoistingVerificationSuite()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((err) => {
      console.error('Fatal error in Hoisting verification suite:', err);
      process.exit(1);
    });
}
