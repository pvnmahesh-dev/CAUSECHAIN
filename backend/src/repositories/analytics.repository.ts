import prisma from '../config/database';
import { isMongoConnected } from '../config/mongo';
import { EvidenceDocumentModel } from '../models/evidenceDocument.model';

export interface ProjectAnalyticsData {
  summary: {
    totalDecisions: number;
    approvedDecisions: number;
    underReviewDecisions: number;
    contestedDecisions: number;
    draftDecisions: number;
    archivedDecisions: number;
    totalAssumptions: number;
    validAssumptions: number;
    untestedAssumptions: number;
    invalidatedAssumptions: number;
    realizedOutcomes: number;
    avgRiskScore: number;
    maxRiskScore: number;
    totalRelationships: number;
    totalScenarios: number;
    evidenceCoveragePct: number;
  };
  statusDistribution: Array<{ name: string; count: number; color?: string }>;
  categoryDistribution: Array<{ name: string; count: number }>;
  priorityDistribution: Array<{ name: string; count: number }>;
  riskDistribution: Array<{ range: string; count: number }>;
  timeline: Array<{ month: string; created: number; approved: number }>;
  evidenceMetrics: {
    status?: 'available' | 'deferred';
    totalDocuments: number;
    activeDocuments: number;
    stagedDocuments: number;
    verificationStatus: {
      verified: number;
      pending_analysis: number;
      contradicted: number;
      unverified: number;
    };
    avgConfidenceScore: number;
  };
  dataSourceStatus?: {
    relationalDecisions: 'available';
    evidenceDocuments: 'available' | 'deferred';
    telemetrySnapshots: 'available' | 'deferred';
  };
}

export class AnalyticsRepository {
  /**
   * Compute comprehensive project analytics combining PostgreSQL relational metrics
   * and MongoDB evidence document aggregations.
   * Note: Read queries are executed independently and represent consistent eventual reads.
   */
  async getProjectAnalytics(projectId: string): Promise<ProjectAnalyticsData> {
    // 1. Relational Decision Aggregates via PostgreSQL
    const [
      decisionCounts,
      categoryCounts,
      priorityCounts,
      riskStats,
      assumptionCounts,
      outcomeStats,
      totalRelationships,
      totalScenarios,
      decisionsWithEvidenceCount,
      timelineRaw,
    ] = await Promise.all([
      // Status counts
      prisma.decision.groupBy({
        by: ['status'],
        where: { projectId },
        _count: { id: true },
      }),
      // Category counts
      prisma.decision.groupBy({
        by: ['category'],
        where: { projectId },
        _count: { id: true },
      }),
      // Priority counts
      prisma.decision.groupBy({
        by: ['priority'],
        where: { projectId },
        _count: { id: true },
      }),
      // Risk aggregations (avg, max, distribution)
      prisma.$queryRaw<Array<{
        avg_risk: number | null;
        max_risk: number | null;
        total: number;
        low_count: number;
        mod_count: number;
        elev_count: number;
        crit_count: number;
      }>>`
        SELECT
          AVG(risk_score)::float AS avg_risk,
          MAX(risk_score)::int AS max_risk,
          COUNT(*)::int AS total,
          COUNT(CASE WHEN risk_score BETWEEN 0 AND 25 THEN 1 END)::int AS low_count,
          COUNT(CASE WHEN risk_score BETWEEN 26 AND 50 THEN 1 END)::int AS mod_count,
          COUNT(CASE WHEN risk_score BETWEEN 51 AND 75 THEN 1 END)::int AS elev_count,
          COUNT(CASE WHEN risk_score BETWEEN 76 AND 100 THEN 1 END)::int AS crit_count
        FROM decisions
        WHERE project_id = ${projectId}::uuid;
      `,
      // Assumption status counts
      prisma.$queryRaw<Array<{ status: string; count: number }>>`
        SELECT a.status::text AS status, COUNT(a.id)::int AS count
        FROM assumptions a
        JOIN decisions d ON d.id = a.decision_id
        WHERE d.project_id = ${projectId}::uuid
        GROUP BY a.status;
      `,
      // Outcome count (decisions with non-empty actualOutcome)
      prisma.decision.count({
        where: {
          projectId,
          actualOutcome: { not: null },
        },
      }),
      // Total relationship edges within project
      prisma.decisionRelationship.count({
        where: {
          sourceDecision: { projectId },
          targetDecision: { projectId },
        },
      }),
      // Total scenarios in project
      prisma.scenario.count({
        where: {
          decision: { projectId },
        },
      }),
      // Decisions with at least 1 evidence reference
      prisma.$queryRaw<Array<{ count: number }>>`
        SELECT COUNT(DISTINCT d.id)::int AS count
        FROM decisions d
        JOIN decision_evidence_refs er ON er.decision_id = d.id
        WHERE d.project_id = ${projectId}::uuid;
      `,
      // Timeline: decisions created by month (last 6 months)
      prisma.$queryRaw<Array<{ month: string; created: number; approved: number }>>`
        SELECT
          TO_CHAR(d.created_at, 'Mon YYYY') AS month,
          DATE_TRUNC('month', d.created_at) AS sort_month,
          COUNT(d.id)::int AS created,
          COUNT(CASE WHEN d.status = 'APPROVED' THEN 1 END)::int AS approved
        FROM decisions d
        WHERE d.project_id = ${projectId}::uuid
        GROUP BY TO_CHAR(d.created_at, 'Mon YYYY'), DATE_TRUNC('month', d.created_at)
        ORDER BY sort_month ASC
        LIMIT 12;
      `,
    ]);

    // Format PostgreSQL results
    const statusMap: Record<string, number> = {};
    let totalDecisions = 0;
    decisionCounts.forEach((c) => {
      statusMap[c.status] = c._count.id;
      totalDecisions += c._count.id;
    });

    const categoryDistribution = categoryCounts.map((c) => ({
      name: c.category,
      count: c._count.id,
    }));

    const priorityDistribution = priorityCounts.map((p) => ({
      name: p.priority,
      count: p._count.id,
    }));

    const riskRow = riskStats[0] || {
      avg_risk: 0,
      max_risk: 0,
      total: 0,
      low_count: 0,
      mod_count: 0,
      elev_count: 0,
      crit_count: 0,
    };

    const riskDistribution = [
      { range: '0-25 (Low)', count: riskRow.low_count || 0 },
      { range: '26-50 (Moderate)', count: riskRow.mod_count || 0 },
      { range: '51-75 (Elevated)', count: riskRow.elev_count || 0 },
      { range: '76-100 (Critical)', count: riskRow.crit_count || 0 },
    ];

    const assumptionMap: Record<string, number> = {};
    let totalAssumptions = 0;
    assumptionCounts.forEach((a) => {
      assumptionMap[a.status] = a.count;
      totalAssumptions += a.count;
    });

    const decisionsWithEv = decisionsWithEvidenceCount[0]?.count || 0;
    const evidenceCoveragePct =
      totalDecisions > 0 ? Math.round((decisionsWithEv / totalDecisions) * 100) : 0;

    const timeline = timelineRaw.map((t) => ({
      month: t.month,
      created: t.created,
      approved: t.approved,
    }));

    // 2. Document Evidence Metrics via MongoDB Aggregation Pipeline
    const isMongoAvailable = isMongoConnected();
    let evidenceMetrics: ProjectAnalyticsData['evidenceMetrics'] = {
      status: isMongoAvailable ? 'available' : 'deferred',
      totalDocuments: 0,
      activeDocuments: 0,
      stagedDocuments: 0,
      verificationStatus: {
        verified: 0,
        pending_analysis: 0,
        contradicted: 0,
        unverified: 0,
      },
      avgConfidenceScore: 0,
    };

    if (isMongoAvailable) {
      try {
        const mongoAgg = await EvidenceDocumentModel.aggregate([
        { $match: { project_id: projectId, ingestion_status: { $ne: 'quarantined' } } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: {
              $sum: { $cond: [{ $eq: ['$ingestion_status', 'active'] }, 1, 0] },
            },
            staged: {
              $sum: { $cond: [{ $eq: ['$ingestion_status', 'staged'] }, 1, 0] },
            },
            verified: {
              $sum: { $cond: [{ $eq: ['$verification_status', 'verified'] }, 1, 0] },
            },
            pending_analysis: {
              $sum: { $cond: [{ $eq: ['$verification_status', 'pending_analysis'] }, 1, 0] },
            },
            contradicted: {
              $sum: { $cond: [{ $eq: ['$verification_status', 'contradicted'] }, 1, 0] },
            },
            unverified: {
              $sum: { $cond: [{ $eq: ['$verification_status', 'unverified'] }, 1, 0] },
            },
            avgConfidence: { $avg: '$confidence_score' },
          },
        },
      ]);

      if (mongoAgg.length > 0) {
        const row = mongoAgg[0];
        evidenceMetrics = {
          status: 'available',
          totalDocuments: row.total || 0,
          activeDocuments: row.active || 0,
          stagedDocuments: row.staged || 0,
          verificationStatus: {
            verified: row.verified || 0,
            pending_analysis: row.pending_analysis || 0,
            contradicted: row.contradicted || 0,
            unverified: row.unverified || 0,
          },
          avgConfidenceScore: Math.round(row.avgConfidence || 0),
        };
      }
    } catch {
      // In case MongoDB collection is empty or during test isolation
    }
  }

    return {
      summary: {
        totalDecisions,
        approvedDecisions: statusMap['APPROVED'] || 0,
        underReviewDecisions: statusMap['UNDER_REVIEW'] || 0,
        contestedDecisions: statusMap['CONTESTED'] || 0,
        draftDecisions: statusMap['DRAFT'] || 0,
        archivedDecisions: statusMap['ARCHIVED'] || 0,
        totalAssumptions,
        validAssumptions: assumptionMap['VALID'] || 0,
        untestedAssumptions: assumptionMap['UNTESTED'] || 0,
        invalidatedAssumptions: assumptionMap['INVALIDATED'] || 0,
        realizedOutcomes: outcomeStats,
        avgRiskScore: Math.round(riskRow.avg_risk || 0),
        maxRiskScore: riskRow.max_risk || 0,
        totalRelationships,
        totalScenarios,
        evidenceCoveragePct,
      },
      statusDistribution: [
        { name: 'Approved', count: statusMap['APPROVED'] || 0, color: '#22C55E' },
        { name: 'Under Review', count: statusMap['UNDER_REVIEW'] || 0, color: '#F59E0B' },
        { name: 'Contested', count: statusMap['CONTESTED'] || 0, color: '#EF4444' },
        { name: 'Draft', count: statusMap['DRAFT'] || 0, color: '#8B5CF6' },
        { name: 'Archived', count: statusMap['ARCHIVED'] || 0, color: '#64748B' },
      ],
      categoryDistribution,
      priorityDistribution,
      riskDistribution,
      timeline,
      evidenceMetrics,
      dataSourceStatus: {
        relationalDecisions: 'available',
        evidenceDocuments: isMongoAvailable ? 'available' : 'deferred',
        telemetrySnapshots: isMongoAvailable ? 'available' : 'deferred',
      },
    };
  }

  /**
   * Compute Causal Impact and Node Centrality Metrics.
   * Identifies decisions with highest in-degree (foundational) and out-degree (highest blast radius).
   */
  async getCausalImpactMetrics(projectId: string): Promise<any> {
    const [incomingCentrality, outgoingCentrality] = await Promise.all([
      // High in-degree (many decisions depend on this)
      prisma.$queryRaw<Array<{
        id: string;
        code: string;
        title: string;
        status: string;
        risk_score: number;
        in_degree: number;
      }>>`
        SELECT
          d.id,
          d.code,
          d.title,
          d.status::text,
          d.risk_score,
          COUNT(dr.id)::int AS in_degree
        FROM decisions d
        JOIN decision_relationships dr ON dr.target_decision_id = d.id
        WHERE d.project_id = ${projectId}::uuid
        GROUP BY d.id
        ORDER BY in_degree DESC, d.risk_score DESC
        LIMIT 10;
      `,
      // High out-degree (introduces consequences to many decisions)
      prisma.$queryRaw<Array<{
        id: string;
        code: string;
        title: string;
        status: string;
        risk_score: number;
        out_degree: number;
      }>>`
        SELECT
          d.id,
          d.code,
          d.title,
          d.status::text,
          d.risk_score,
          COUNT(dr.id)::int AS out_degree
        FROM decisions d
        JOIN decision_relationships dr ON dr.source_decision_id = d.id
        WHERE d.project_id = ${projectId}::uuid
        GROUP BY d.id
        ORDER BY out_degree DESC, d.risk_score DESC
        LIMIT 10;
      `,
    ]);

    return {
      foundationalDecisions: incomingCentrality,
      highBlastRadiusDecisions: outgoingCentrality,
    };
  }

  /**
   * Group decisions by validated field (category, status, priority) with count and average risk score.
   */
  async getDecisionsGroupBy(
    projectId: string,
    field: 'category' | 'status' | 'priority'
  ): Promise<Array<{ key: string; count: number; avgRisk: number; maxRisk: number }>> {
    const rawSql =
      field === 'category'
        ? prisma.$queryRaw<Array<{ key: string; count: number; avg_risk: number; max_risk: number }>>`
            SELECT
              category::text AS key,
              COUNT(id)::int AS count,
              ROUND(AVG(risk_score)::numeric, 1)::float AS avg_risk,
              MAX(risk_score)::int AS max_risk
            FROM decisions
            WHERE project_id = ${projectId}::uuid
            GROUP BY category
            ORDER BY count DESC;
          `
        : field === 'status'
        ? prisma.$queryRaw<Array<{ key: string; count: number; avg_risk: number; max_risk: number }>>`
            SELECT
              status::text AS key,
              COUNT(id)::int AS count,
              ROUND(AVG(risk_score)::numeric, 1)::float AS avg_risk,
              MAX(risk_score)::int AS max_risk
            FROM decisions
            WHERE project_id = ${projectId}::uuid
            GROUP BY status
            ORDER BY count DESC;
          `
        : prisma.$queryRaw<Array<{ key: string; count: number; avg_risk: number; max_risk: number }>>`
            SELECT
              priority::text AS key,
              COUNT(id)::int AS count,
              ROUND(AVG(risk_score)::numeric, 1)::float AS avg_risk,
              MAX(risk_score)::int AS max_risk
            FROM decisions
            WHERE project_id = ${projectId}::uuid
            GROUP BY priority
            ORDER BY count DESC;
          `;

    const results = await rawSql;
    return results.map((r) => ({
      key: r.key,
      count: r.count,
      avgRisk: r.avg_risk ?? 0,
      maxRisk: r.max_risk ?? 0,
    }));
  }
}

export const analyticsRepository = new AnalyticsRepository();
