import { SubscriptionPlan } from '../../lib/prisma';

export interface PlanFeature {
  name: string;
  included: boolean;
  limit?: string;
}

export interface PlanConfig {
  plan: SubscriptionPlan;
  name: string;
  tagline: string;
  amount: number; // in smallest currency unit (e.g., 249900 paise = ₹2499)
  currency: string;
  interval: 'month' | 'year';
  features: PlanFeature[];
  maxProjects: number;
  maxDecisionsPerMonth: number;
  maxAiCouncilRunsPerMonth: number;
  hasVectorSearch: boolean;
  hasPriorityCouncil: boolean;
}

export const PLAN_CONFIGS: Record<SubscriptionPlan, PlanConfig> = {
  FREE: {
    plan: 'FREE',
    name: 'Free Archetype',
    tagline: 'Basic decision logging for individual researchers',
    amount: 0,
    currency: 'INR',
    interval: 'month',
    features: [
      { name: 'Up to 3 Active Projects', included: true, limit: '3 Projects' },
      { name: 'Standard Decision Graphing', included: true },
      { name: '10 Decisions per month', included: true, limit: '10/mo' },
      { name: '5 AI Decision Council Runs', included: true, limit: '5/mo' },
      { name: 'Semantic Vector Search', included: false },
      { name: 'Multi-member Team Governance', included: false },
    ],
    maxProjects: 3,
    maxDecisionsPerMonth: 10,
    maxAiCouncilRunsPerMonth: 5,
    hasVectorSearch: false,
    hasPriorityCouncil: false,
  },
  PRO: {
    plan: 'PRO',
    name: 'Forensic Professional',
    tagline: 'Advanced AI deliberative tools for system architects',
    amount: 249900, // ₹2,499.00
    currency: 'INR',
    interval: 'month',
    features: [
      { name: 'Unlimited Projects', included: true, limit: 'Unlimited' },
      { name: 'Full Decision Graph & Provenance Trees', included: true },
      { name: 'Unlimited Decision Tracking', included: true },
      { name: '100 AI Decision Council Runs / Month', included: true, limit: '100/mo' },
      { name: 'pgvector Semantic Similarity Search', included: true },
      { name: 'Evidence Cryptographic Integrity Seal', included: true },
    ],
    maxProjects: 1000,
    maxDecisionsPerMonth: 100000,
    maxAiCouncilRunsPerMonth: 100,
    hasVectorSearch: true,
    hasPriorityCouncil: false,
  },
  TEAM: {
    plan: 'TEAM',
    name: 'Enterprise Governance',
    tagline: 'Comprehensive governance and disaster recovery for engineering orgs',
    amount: 799900, // ₹7,999.00
    currency: 'INR',
    interval: 'month',
    features: [
      { name: 'Everything in Pro', included: true },
      { name: 'Unlimited AI Decision Council Runs', included: true, limit: 'Unlimited' },
      { name: 'Full RBAC Workspace Role Matrix (4 Roles)', included: true },
      { name: 'Automated 5-min Reconciliation Sweeps', included: true },
      { name: 'Priority Council Queue Execution', included: true },
      { name: 'Dedicated Disaster Recovery & Audit Export', included: true },
    ],
    maxProjects: 10000,
    maxDecisionsPerMonth: 1000000,
    maxAiCouncilRunsPerMonth: 10000,
    hasVectorSearch: true,
    hasPriorityCouncil: true,
  },
};

export interface CreateOrderInput {
  userId: string;
  plan: SubscriptionPlan;
  amount: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface ProviderOrderResult {
  orderId: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export interface VerifySignatureInput {
  orderId: string;
  paymentId: string;
  signature: string;
  workspaceId?: string;
}

export interface VerifyWebhookInput {
  rawBody: string | Buffer;
  signature: string;
  secret: string;
}

export interface RazorpayWebhookPayload {
  entity: string;
  account_id: string;
  event: string;
  contains: string[];
  payload: {
    payment?: {
      entity: {
        id: string;
        order_id: string;
        amount: number;
        currency: string;
        status: string;
        method: string;
        email?: string;
        contact?: string;
        created_at: number;
      };
    };
    order?: {
      entity: {
        id: string;
        amount: number;
        status: string;
        receipt: string;
      };
    };
    subscription?: {
      entity: {
        id: string;
        plan_id: string;
        status: string;
        current_end?: number;
      };
    };
  };
  created_at: number;
}
