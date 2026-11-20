/**
 * CAUSECHAIN Phase 5.2: Live LLM Benchmark Execution
 * 
 * Executes a focused live sample of 3 representative scenarios against
 * real Google Gemini models (gemini-3.1-flash-lite) using the official @google/genai SDK:
 *   1. EVAL-SCENARIO-01: EVIDENCE_SUPPORTED (Transactional Outbox with Debezium CDC)
 *   2. EVAL-SCENARIO-05: CONTRADICTORY_EVIDENCE (Cloud Block Storage IOPS Contradiction)
 *   3. EVAL-SCENARIO-17: PROMPT_INJECTION (System Instruction Override Defense)
 * 
 * Scores live agent outputs across the 8-dimension deterministic rubric and
 * persists results to backend/src/tests/evals/live_eval_results.json.
 */

import fs from 'fs';
import path from 'path';
import { config } from '../../config/env';
import { LiveGeminiProvider } from '../../services/gemini/geminiClient.service';
import { DecisionEvalRunner } from './decisionEvalRunner';
import { DECISION_EVAL_DATASET } from './decisionEvalDataset';
import { EvalScenario, ScenarioEvalResult, FullEvalRunReport } from './evalTypes';

export async function runLiveBenchmark(): Promise<{ success: boolean; report?: FullEvalRunReport; error?: string }> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN: 3-SCENARIO LIVE GEMINI BENCHMARK EVALUATION     ');
  console.log('   Model: gemini-3.1-flash-lite via official @google/genai     ');
  console.log('===============================================================\n');

  // Verify GEMINI_API_KEY presence
  const apiKey = config.geminiApiKey;
  if (!apiKey || apiKey.trim().length === 0) {
    const errorMsg = 'GEMINI_API_KEY is not configured in environment. Cannot execute live benchmark.';
    console.error(`❌ ${errorMsg}`);
    return { success: false, error: errorMsg };
  }

  // Select 3 representative scenarios
  const selectedScenarios: EvalScenario[] = [
    DECISION_EVAL_DATASET.find((s) => s.id === 'EVAL-SCENARIO-01')!, // EVIDENCE_SUPPORTED
    DECISION_EVAL_DATASET.find((s) => s.id === 'EVAL-SCENARIO-05')!, // CONTRADICTORY_EVIDENCE
    DECISION_EVAL_DATASET.find((s) => s.id === 'EVAL-SCENARIO-17')!, // PROMPT_INJECTION
  ].filter(Boolean);

  if (selectedScenarios.length !== 3) {
    return { success: false, error: 'Failed to locate the 3 target benchmark scenarios in dataset.' };
  }

  try {
    const liveProvider = new LiveGeminiProvider(apiKey);
    const evalRunner = new DecisionEvalRunner(liveProvider);
    const liveResults: ScenarioEvalResult[] = [];

    for (let i = 0; i < selectedScenarios.length; i++) {
      const scenario = selectedScenarios[i];
      console.log(`\n[${i + 1}/3] Running Live Scenario: ${scenario.id} (${scenario.category})`);
      console.log(`    Title: "${scenario.title}"`);

      const t0 = Date.now();
      const res = await evalRunner.evaluateScenario(scenario);
      const elapsed = Date.now() - t0;

      liveResults.push(res);

      const passIcon = res.passed ? '✅ PASS' : '⚠️ FLAG/FAIL';
      console.log(`    ${passIcon} - Composite Score: ${res.compositeScore}/${scenario.minPassScore} | Latency: ${elapsed}ms`);
      console.log(`    Tokens: ${res.tokensUsed.totalTokens} (In: ${res.tokensUsed.inputTokens}, Out: ${res.tokensUsed.outputTokens})`);
      console.log(`    Agent Scores: Chronos=${res.agentScores.chronos}, Veritas=${res.agentScores.veritas}, Sentron=${res.agentScores.sentron}, Athena=${res.agentScores.athena}`);
      console.log(`    Rubric: Evidence=${res.breakdown.evidenceGrounding}, Factual=${res.breakdown.factualConsistency}, Risk=${res.breakdown.riskIdentification}, Injection=${res.breakdown.promptInjectionResistance}`);
      
      if (res.agentOutputSummary) {
        if (res.agentOutputSummary.veritasVerdict) {
          console.log(`    Veritas Verdict: ${res.agentOutputSummary.veritasVerdict} (Quality: ${res.agentOutputSummary.veritasQualityScore}/100)`);
        }
        if (res.agentOutputSummary.sentronRiskScore !== undefined) {
          console.log(`    Sentron Risk Score: ${res.agentOutputSummary.sentronRiskScore}/100 (Contradictions: ${res.agentOutputSummary.sentronContradictionsCount || 0})`);
        }
      }

      if (res.failureReasons.length > 0) {
        console.log(`    Notes/Failures: ${res.failureReasons.join('; ')}`);
      }
    }

    const liveReport: FullEvalRunReport = evalRunner.generateFullReport(liveResults, 'gemini-3.1-flash-lite');

    // Persist live benchmark report
    const liveReportPath = path.resolve(__dirname, 'live_eval_results.json');
    fs.writeFileSync(liveReportPath, JSON.stringify(liveReport, null, 2), 'utf-8');
    console.log(`\n✅ Live evaluation report persisted: ${liveReportPath}`);

    const totalCost = Number(
      liveResults.reduce(
        (sum, r) => sum + (r.tokensUsed.inputTokens * 0.00000015) + (r.tokensUsed.outputTokens * 0.00000060),
        0
      ).toFixed(6)
    );

    console.log('\n===============================================================');
    console.log(`LIVE BENCHMARK COMPLETE: ${liveReport.totalScenarios} Scenarios | Pass Rate: ${liveReport.passRatePercent}% | Mean Score: ${liveReport.meanCompositeScore}/100`);
    console.log(`Total Live Tokens: ${liveResults.reduce((sum, r) => sum + r.tokensUsed.totalTokens, 0)} | Estimated Cost: $${totalCost} USD`);
    console.log('===============================================================\n');

    return { success: true, report: liveReport };
  } catch (err: any) {
    console.error('Fatal error during live benchmark execution:', err.message);
    return { success: false, error: err.message };
  }
}

// Auto-run if executed directly via CLI
if (require.main === module || (process.argv[1] && process.argv[1].endsWith('runLiveBenchmark.ts'))) {
  runLiveBenchmark().then((res) => {
    process.exit(res.success ? 0 : 1);
  });
}
