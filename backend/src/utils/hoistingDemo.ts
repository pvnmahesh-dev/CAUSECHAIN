/**
 * CAUSECHAIN — JavaScript Hoisting Educational & Technical Demonstration Module
 *
 * Kalvium Concept #17: JS Hoisting
 *
 * Detailed technical breakdown of JavaScript execution context phases:
 * 1. Creation Phase (Lexical Environment compilation, Memory Allocation):
 *    - Function Declarations are hoisted in their entirety (name and body).
 *    - 'var' variable declarations are hoisted and initialized to 'undefined'.
 *    - 'let' and 'const' declarations are hoisted but remain UNINITIALIZED in the
 *      Temporal Dead Zone (TDZ).
 * 2. Execution Phase:
 *    - Code is evaluated sequentially line-by-line.
 *    - Values are assigned to variables at their point of assignment.
 *    - Referencing TDZ variables before lexical declaration throws ReferenceError.
 */

export interface HoistingDemoResults {
  functionDeclarationHoisted: boolean;
  functionDeclarationResult: string;
  varHoistedValueBeforeInit: unknown;
  varValueAfterInit: string;
  temporalDeadZoneCaughtLet: boolean;
  temporalDeadZoneErrorTypeLet: string;
  temporalDeadZoneCaughtConst: boolean;
  temporalDeadZoneErrorTypeConst: string;
  functionExpressionTypeError: boolean;
  arrowFunctionTdzError: boolean;
  scopeDifferenceVarLeaked: boolean;
  scopeDifferenceLetConfined: boolean;
  closureVarLoopResult: number[];
  closureLetLoopResult: number[];
  declarationVsInitializationPhases: {
    declared: boolean;
    initialized: boolean;
    assigned: boolean;
  };
  asyncMicrotaskHoistingBehavior: string[];
}

/**
 * 1. Function Declaration Hoisting:
 * A traditional function declaration can be invoked before its physical
 * line of definition because the JS engine compiles the entire function into
 * memory during the context creation phase.
 */
export function demonstrateFunctionHoisting(): { hoisted: boolean; output: string } {
  // Invoked prior to declaration in physical code order
  const output = hoistedGreeting();

  function hoistedGreeting(): string {
    return 'CAUSECHAIN: Forensic Decision Intelligence initialized';
  }

  return {
    hoisted: typeof hoistedGreeting === 'function',
    output,
  };
}

/**
 * 2. 'var' Declaration Hoisting:
 * Variables declared with 'var' are hoisted to the top of their function/module scope,
 * but are initialized to 'undefined'. The assigned value is only set when execution
 * reaches the assignment expression.
 */
export function demonstrateVarHoisting(): {
  beforeAssignment: unknown;
  afterAssignment: string;
} {
  // At this line, 'archivedArtifact' exists in memory but is 'undefined'
  // @ts-expect-error TS2454: Variable 'archivedArtifact' is used before being assigned (demonstrating var hoisting)
  var before = archivedArtifact;

  // eslint-disable-next-line no-var
  var archivedArtifact = 'EVIDENCE_BLOB_SHA256_VERIFIED';

  var after = archivedArtifact;

  return {
    beforeAssignment: before,
    afterAssignment: after,
  };
}

/**
 * 3. 'let' and 'const' Temporal Dead Zone (TDZ):
 * 'let' and 'const' are hoisted during the creation phase, but unlike 'var',
 * they are NOT initialized. The period between entering the scope and the actual
 * declaration is the Temporal Dead Zone. Accessing them inside the TDZ throws a ReferenceError.
 */
export function demonstrateTemporalDeadZone(): {
  letTdzError: { caught: boolean; errorName: string };
  constTdzError: { caught: boolean; errorName: string };
} {
  let letTdzCaught = false;
  let letErrorName = '';

  try {
    // Evaluated via dynamic function evaluation to avoid TypeScript compile-time block
    // while executing native V8 JavaScript engine behavior
    const testFn = new Function(`
      console.log(tdzVar);
      let tdzVar = 'PROVENANCE_HASH';
    `);
    testFn();
  } catch (err: any) {
    letTdzCaught = err instanceof ReferenceError;
    letErrorName = err?.name || '';
  }

  let constTdzCaught = false;
  let constErrorName = '';

  try {
    const testFn = new Function(`
      console.log(tdzConst);
      const tdzConst = 'IMMUTABLE_GENESIS_RECORD';
    `);
    testFn();
  } catch (err: any) {
    constTdzCaught = err instanceof ReferenceError;
    constErrorName = err?.name || '';
  }

  return {
    letTdzError: { caught: letTdzCaught, errorName: letErrorName },
    constTdzError: { caught: constTdzCaught, errorName: constErrorName },
  };
}

/**
 * 4. Function Expression vs Arrow Function Hoisting:
 * - When a function expression is assigned to a 'var', the variable is hoisted as 'undefined'.
 *   Calling it before assignment raises a TypeError ('... is not a function').
 * - When assigned to 'const' or 'let', calling it before assignment raises ReferenceError (TDZ).
 */
export function demonstrateFunctionExpressions(): {
  varExpressionTypeError: boolean;
  constArrowReferenceError: boolean;
} {
  let varTypeError = false;
  try {
    const testFn = new Function(`
      evaluator();
      var evaluator = function() { return 'AUDIT_COMPLETE'; };
    `);
    testFn();
  } catch (err: any) {
    varTypeError = err instanceof TypeError;
  }

  let constRefError = false;
  try {
    const testFn = new Function(`
      classifier();
      const classifier = () => 'DECISION_APPROVED';
    `);
    testFn();
  } catch (err: any) {
    constRefError = err instanceof ReferenceError;
  }

  return {
    varExpressionTypeError: varTypeError,
    constArrowReferenceError: constRefError,
  };
}

/**
 * 5. Scope Differences (Function Scope vs Block Scope):
 * - 'var' is function-scoped: declarations inside an 'if' or 'for' block bleed into the outer function.
 * - 'let' and 'const' are block-scoped: declarations are strictly confined to the '{ ... }' block.
 * - In loops: 'var' shares a single binding across iterations (closure captures final value),
 *   while 'let' creates a new lexical binding for each loop iteration.
 */
export function demonstrateScopeDifferences(): {
  varLeakedOutsideBlock: boolean;
  letConfinedToBlock: boolean;
  varLoopClosure: number[];
  letLoopClosure: number[];
} {
  // 5a. Block scope boundary
  let varLeaked = false;
  if (true) {
    // eslint-disable-next-line no-var
    var leakedDecisionRole = 'SUPERVISOR';
  }
  // var is accessible outside the if block
  varLeaked = leakedDecisionRole === 'SUPERVISOR';

  let letConfined = false;
  try {
    const testFn = new Function(`
      if (true) {
        let internalKey = 'SECRET_GCM_KEY';
      }
      return internalKey;
    `);
    testFn();
  } catch (err: any) {
    letConfined = err instanceof ReferenceError;
  }

  // 5b. Loop iteration closure semantics
  const varCallbacks: Array<() => number> = [];
  for (var i = 0; i < 3; i++) {
    varCallbacks.push(() => i);
  }
  // All callbacks reference the single shared hoisted 'i' which is now 3
  const varLoopClosure = varCallbacks.map((fn) => fn());

  const letCallbacks: Array<() => number> = [];
  for (let j = 0; j < 3; j++) {
    letCallbacks.push(() => j);
  }
  // Each iteration has its own immutable lexical binding
  const letLoopClosure = letCallbacks.map((fn) => fn());

  return {
    varLeakedOutsideBlock: varLeaked,
    letConfinedToBlock: letConfined,
    varLoopClosure,
    letLoopClosure,
  };
}

/**
 * 6. Declaration versus Initialization Breakdown:
 * Variable lifecycle in JavaScript consists of 3 distinct operations:
 * 1. Declaration: Registering the variable name in lexical scope.
 * 2. Initialization: Allocating memory and binding to an initial value (e.g. 'undefined' for var).
 * 3. Assignment: Evaluating an expression and binding the resulting value.
 */
export function demonstrateDeclarationVsInitialization(): {
  varStages: { declarationAllocated: boolean; initialValue: unknown; finalValue: string };
} {
  // Demonstration of phases
  // Phase 1 (Creation): 'artifactSignature' is declared in scope and initialized to 'undefined'.
  // Phase 2 (Execution): First read yields 'undefined'; then assignment binds the string.
  // @ts-expect-error TS2454: Variable 'artifactSignature' is used before being assigned (demonstrating var declaration hoisting)
  const phase1Val = artifactSignature;

  // eslint-disable-next-line no-var
  var artifactSignature = 'ED25519_VALIDATED_PROVENANCE';

  const phase2Val = artifactSignature;

  return {
    varStages: {
      declarationAllocated: true,
      initialValue: phase1Val,
      finalValue: phase2Val,
    },
  };
}

/**
 * 7. Practical Backend Async / Microtask Hoisting Behavior:
 * Demonstrates how hoisted declarations interact with the Node.js event loop microtask queue
 * (Promise.resolve().then) vs synchronous lexical evaluation.
 */
export async function demonstrateBackendAsyncHoisting(): Promise<{
  executionOrder: string[];
  closureValueAtMicrotask: string;
}> {
  const executionOrder: string[] = [];

  // Async function declared below is hoisted to function scope
  const promise = asyncWorker();

  async function asyncWorker(): Promise<string> {
    executionOrder.push('1: ASYNC_WORKER_STARTED');

    // Microtask scheduled
    Promise.resolve().then(() => {
      executionOrder.push(`3: MICROTASK_EVALUATED_${scopedState}`);
    });

    executionOrder.push('2: SYNCHRONOUS_EXECUTION_COMPLETED');

    // 'var' is hoisted and mutated here before microtask executes
    // eslint-disable-next-line no-var
    var scopedState = 'MUTATED_BEFORE_TICK';

    return scopedState;
  }

  const finalVal = await promise;

  // Wait one tick to guarantee microtask completes
  await new Promise((resolve) => setImmediate(resolve));

  return {
    executionOrder,
    closureValueAtMicrotask: finalVal,
  };
}

/**
 * Master runner combining all hoisting demonstrations into an auditable report.
 */
export async function runFullHoistingAudit(): Promise<HoistingDemoResults> {
  const fnHoisting = demonstrateFunctionHoisting();
  const varHoisting = demonstrateVarHoisting();
  const tdz = demonstrateTemporalDeadZone();
  const fnExpr = demonstrateFunctionExpressions();
  const scopes = demonstrateScopeDifferences();
  const declInit = demonstrateDeclarationVsInitialization();
  const asyncHoisting = await demonstrateBackendAsyncHoisting();

  return {
    functionDeclarationHoisted: fnHoisting.hoisted,
    functionDeclarationResult: fnHoisting.output,
    varHoistedValueBeforeInit: varHoisting.beforeAssignment,
    varValueAfterInit: varHoisting.afterAssignment,
    temporalDeadZoneCaughtLet: tdz.letTdzError.caught,
    temporalDeadZoneErrorTypeLet: tdz.letTdzError.errorName,
    temporalDeadZoneCaughtConst: tdz.constTdzError.caught,
    temporalDeadZoneErrorTypeConst: tdz.constTdzError.errorName,
    functionExpressionTypeError: fnExpr.varExpressionTypeError,
    arrowFunctionTdzError: fnExpr.constArrowReferenceError,
    scopeDifferenceVarLeaked: scopes.varLeakedOutsideBlock,
    scopeDifferenceLetConfined: scopes.letConfinedToBlock,
    closureVarLoopResult: scopes.varLoopClosure,
    closureLetLoopResult: scopes.letLoopClosure,
    declarationVsInitializationPhases: {
      declared: declInit.varStages.declarationAllocated,
      initialized: declInit.varStages.initialValue === undefined,
      assigned: typeof declInit.varStages.finalValue === 'string',
    },
    asyncMicrotaskHoistingBehavior: asyncHoisting.executionOrder,
  };
}
