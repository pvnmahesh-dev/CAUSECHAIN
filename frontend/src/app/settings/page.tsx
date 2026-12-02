'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Modal } from '@/components/common/Modal';
import {
  Plus,
  Save,
  ShieldCheck,
  Link2,
  Unlink,
  AlertCircle,
  Loader2,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  fetchLinkedIdentities,
  unlinkFederatedIdentity,
  initiateGoogleLink,
  FederatedIdentity,
  fetchBillingPlans,
  fetchUserSubscription,
  createBillingOrder,
  verifyBillingPayment,
  cancelBillingSubscription,
  PlanConfig,
  SubscriptionData,
  CheckoutOrderResponse,
} from '@/services/api';

interface RazorpayPaymentResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayWindow extends Window {
  Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
}

type SettingsTab = 'team' | 'ai' | 'notifications' | 'workspace' | 'identities' | 'billing';
const ALLOWED_TABS: ReadonlySet<SettingsTab> = new Set([
  'team',
  'ai',
  'notifications',
  'workspace',
  'identities',
  'billing',
]);

function SettingsPageContent() {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get('tab') as SettingsTab | null;
  const [activeTab, setActiveTab] = useState<SettingsTab>(
    initialTabParam && ALLOWED_TABS.has(initialTabParam) ? initialTabParam : 'team'
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [geminiModel, setGeminiModel] = useState('gemini-3.1-flash-lite');
  const [temperature, setTemperature] = useState(0.2);

  // Federated identities state
  const [identities, setIdentities] = useState<FederatedIdentity[]>([]);
  const [isLoadingIdentities, setIsLoadingIdentities] = useState(false);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [isLinking, setIsLinking] = useState(false);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);

  // Billing & Subscription state (Phase 5.3.7)
  const [billingPlans, setBillingPlans] = useState<PlanConfig[]>([]);
  const [subscriptionData, setSubscriptionData] = useState<SubscriptionData | null>(null);
  const [isLoadingBilling, setIsLoadingBilling] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [checkoutModalOrder, setCheckoutModalOrder] = useState<CheckoutOrderResponse | null>(null);

  const loadIdentities = useCallback(async () => {
    setIsLoadingIdentities(true);
    setIdentityError(null);
    try {
      const data = await fetchLinkedIdentities();
      setIdentities(data);
    } catch {
      setIdentityError('Failed to load federated identity records.');
    } finally {
      setIsLoadingIdentities(false);
    }
  }, []);

  const loadBilling = useCallback(async () => {
    setIsLoadingBilling(true);
    setBillingError(null);
    try {
      const [plans, sub] = await Promise.all([
        fetchBillingPlans(),
        fetchUserSubscription(),
      ]);
      setBillingPlans(plans);
      setSubscriptionData(sub);
    } catch {
      setBillingError('Failed to load billing configuration and subscription status.');
    } finally {
      setIsLoadingBilling(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'identities') {
      void Promise.resolve().then(() => loadIdentities());
    } else if (activeTab === 'billing') {
      void Promise.resolve().then(() => loadBilling());
    }
  }, [activeTab, loadIdentities, loadBilling]);

  const handleCheckoutInitiation = async (plan: 'PRO' | 'TEAM') => {
    setIsUpgrading(true);
    setBillingError(null);
    try {
      const order = await createBillingOrder(plan);
      const rzpWindow = typeof window !== 'undefined' ? (window as RazorpayWindow) : undefined;
      if (rzpWindow?.Razorpay) {
        const computedSurface =
          typeof window !== 'undefined'
            ? getComputedStyle(document.documentElement).getPropertyValue('--color-paper-3').trim()
            : '';
        const options = {
          key: order.keyId,
          amount: order.amount,
          currency: order.currency,
          name: 'CAUSECHAIN ARCHAEOLOGY',
          description: `Subscription: ${order.plan} Tier`,
          order_id: order.orderId,
          handler: async (response: RazorpayPaymentResponse) => {
            try {
              await verifyBillingPayment({
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
              });
              setSavedNotice(`Payment verified successfully. ${order.plan} subscription activated.`);
              await loadBilling();
            } catch {
              setBillingError('Cryptographic signature verification failed.');
            }
          },
          theme: {
            color: computedSurface || undefined,
          },
        };
        const rzp = new rzpWindow.Razorpay(options);
        rzp.open();
      } else {
        if (process.env.NODE_ENV === 'production') {
          setBillingError(
            'The official Razorpay Checkout SDK is required for live payment processing. Please ensure the payment gateway script is loaded.'
          );
          return;
        }
        if (order.provider === 'MOCK' && order.mockSignature) {
          setCheckoutModalOrder(order);
        } else {
          setBillingError(
            'Razorpay Checkout SDK is not loaded. To verify with real Razorpay sandbox, load the checkout script. Fake signatures to the real provider are strictly prohibited.'
          );
        }
      }
    } catch {
      setBillingError('Failed to initiate checkout order.');
    } finally {
      setIsUpgrading(false);
    }
  };

  const handleSimulatePaymentSuccess = async () => {
    if (!checkoutModalOrder) return;
    if (
      process.env.NODE_ENV === 'production' ||
      checkoutModalOrder.provider !== 'MOCK' ||
      !checkoutModalOrder.mockPaymentId ||
      !checkoutModalOrder.mockSignature
    ) {
      setBillingError('Mock payment simulation is strictly prohibited for live or non-mock orders.');
      setCheckoutModalOrder(null);
      return;
    }
    setIsUpgrading(true);
    try {
      await verifyBillingPayment({
        orderId: checkoutModalOrder.orderId,
        paymentId: checkoutModalOrder.mockPaymentId,
        signature: checkoutModalOrder.mockSignature,
      });
      setSavedNotice(
        `Mock verification completed. ${checkoutModalOrder.plan} tier activated under MOCK provider.`
      );
      setCheckoutModalOrder(null);
      await loadBilling();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Mock verification rejected by server.';
      setBillingError(msg);
    } finally {
      setIsUpgrading(false);
    }
  };

  const handleCancelSubscription = async () => {
    if (
      !window.confirm(
        'Cancel auto-renewal? Your subscription will remain active until the end of the current billing cycle.'
      )
    ) {
      return;
    }
    setIsCancelling(true);
    try {
      await cancelBillingSubscription();
      setSavedNotice('Subscription scheduled for cancellation at period end.');
      await loadBilling();
    } catch {
      setBillingError('Failed to schedule cancellation.');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleLinkGoogle = async () => {
    setIsLinking(true);
    setIdentityError(null);
    try {
      const authUrl = await initiateGoogleLink('/settings?tab=identities');
      if (authUrl) {
        window.location.href = authUrl;
      }
    } catch {
      setIdentityError('Failed to initiate Google account linking flow.');
      setIsLinking(false);
    }
  };

  const handleUnlink = async (id: string) => {
    if (
      !window.confirm(
        'Are you sure you want to unlink this identity? You will no longer be able to sign in using this provider unless you link it again.'
      )
    ) {
      return;
    }

    setUnlinkingId(id);
    setIdentityError(null);
    try {
      await unlinkFederatedIdentity(id);
      setIdentities((prev) => prev.filter((i) => i.id !== id));
      setSavedNotice('Federated identity successfully unlinked.');
      setTimeout(() => setSavedNotice(null), 3500);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Cannot unlink your only active authentication method.';
      setIdentityError(msg);
    } finally {
      setUnlinkingId(null);
    }
  };

  const [teamMembers, setTeamMembers] = useState([
    {
      name: 'Alex Rivera',
      email: 'alex.rivera@causechain.internal',
      role: 'Lead Architect',
      status: 'Active',
    },
    {
      name: 'Elena Rostova',
      email: 'elena.rostova@causechain.internal',
      role: 'Staff Engineer',
      status: 'Active',
    },
    {
      name: 'Marcus Vance',
      email: 'marcus.vance@causechain.internal',
      role: 'Principal Security Officer',
      status: 'Active',
    },
    {
      name: 'Sarah Chen',
      email: 'sarah.chen@causechain.internal',
      role: 'AI Platform Lead',
      status: 'Active',
    },
    {
      name: 'David Kim',
      email: 'david.kim@causechain.internal',
      role: 'Lead DBA',
      status: 'Active',
    },
  ]);

  const handleSave = (section: string) => {
    setSavedNotice(
      `Local session preferences applied for ${section}. Authoritative server sync applies only on Identity and Billing mutations.`
    );
    setTimeout(() => setSavedNotice(null), 4000);
  };

  const tabs: Array<{ id: SettingsTab; label: string; count?: number }> = [
    { id: 'team', label: 'Team reviewers', count: teamMembers.length },
    { id: 'ai', label: 'Gemini inquest engine' },
    { id: 'notifications', label: 'Forensic audit alerts' },
    { id: 'identities', label: 'Federated identities', count: identities.length },
    { id: 'billing', label: 'Subscription & billing' },
  ];

  return (
    <AppLayout>
      <div className="space-y-6 pb-8">
        <DemoDataBanner message="Workspace governance preferences for team policies and engine parameters operate locally; Federated Identities and Subscription Billing connect directly to backend endpoints." />

        {/* Masthead */}
        <header className="arcade-well arcade-crt-grille p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center bg-paper border border-ink px-2 py-0.5 text-[11px] font-mono font-bold text-ink">
                  System policies
                </span>
                <span className="inline-flex items-center bg-paper-3 border border-rule px-2 py-0.5 text-[11px] font-mono text-ink-2 tabular-nums">
                  {teamMembers.length} reviewers
                </span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl text-ink arcade-rgb-split leading-none max-w-none">
                Governance Settings
              </h1>
              <p className="text-sm text-ink-2 max-w-2xl">
                Configure decision governance policies, AI Council models, federated SSO credentials, and workspace subscription plans.
              </p>
            </div>

            <Button
              type="button"
              variant="primary"
              size="md"
              icon={<Save className="h-4 w-4" />}
              onClick={() => handleSave('Workspace Preferences')}
              className="self-start md:self-auto shrink-0"
            >
              Save Preferences
            </Button>
          </div>
        </header>

        {savedNotice && (
          <div
            role="status"
            className="arcade-notice p-3.5 bg-paper-3 border-2 border-accent-2 text-ink flex items-center justify-between gap-3 text-sm"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-accent-2 shrink-0" />
              <span>{savedNotice}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss status notice"
              onClick={() => setSavedNotice(null)}
              className="arcade-motion-icon-btn p-1 text-ink-2 hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Settings Navigation Tabs */}
        <nav aria-label="Settings categories" className="border-b-2 border-rule overflow-x-auto">
          <div role="tablist" className="flex items-center gap-1 min-w-max">
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2.5 text-sm font-bold [transition:color_var(--dur-fast)_var(--ease-arcade),background-color_var(--dur-fast)_var(--ease-arcade),border-color_var(--dur-fast)_var(--ease-arcade),transform_var(--dur-fast)_var(--ease-press)] active:translate-y-px whitespace-nowrap flex items-center gap-2 border-b-2 cursor-pointer ${
                    isSelected
                      ? 'bg-paper-3 text-ink border-accent-2'
                      : 'text-ink-2 hover:text-ink hover:bg-paper-2 border-transparent'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      className={`px-1.5 py-0.5 text-[11px] font-mono border tabular-nums ${
                        isSelected
                          ? 'bg-accent text-accent-ink border-ink font-bold'
                          : 'bg-paper text-ink-2 border-rule'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* TAB: TEAM */}
        {activeTab === 'team' && (
          <section aria-label="Team reviewers" className="arcade-well overflow-hidden">
            <div className="p-4 sm:p-5 bg-paper-3 border-b-2 border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-ink max-w-none">
                  Active architectural reviewers
                </h2>
                <p className="text-xs text-ink-2 mt-1 max-w-none">
                  Members authorized to endorse decisions and sign off on architectural consensus.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() =>
                  setTeamMembers((prev) => [
                    ...prev,
                    {
                      name: 'Jordan Lee',
                      email: 'jordan.lee@causechain.internal',
                      role: 'Senior Staff SRE',
                      status: 'Invited',
                    },
                  ])
                }
                className="self-start sm:self-auto shrink-0"
              >
                Invite Reviewer
              </Button>
            </div>

            <div className="overflow-x-auto bg-paper-2">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b-2 border-rule bg-paper-3 text-ink-2 text-xs font-bold">
                    <th className="py-3 px-4 whitespace-nowrap">Name</th>
                    <th className="py-3 px-4 whitespace-nowrap">Email address</th>
                    <th className="py-3 px-4 whitespace-nowrap">Architectural role</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {teamMembers.map((member, idx) => (
                    <tr key={idx} className="arcade-cursor-row group">
                      <td className="py-3 px-4 font-bold whitespace-nowrap">{member.name}</td>
                      <td className="py-3 px-4 font-mono text-xs opacity-90 whitespace-nowrap">
                        {member.email}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-accent group-hover:text-accent-ink whitespace-nowrap">
                        {member.role}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <Badge
                          variant={member.status === 'Active' ? 'emerald' : 'ochre'}
                          dot={false}
                        >
                          {member.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB: AI ENGINE CONFIG */}
        {activeTab === 'ai' && (
          <section aria-label="Gemini inquest engine parameters" className="arcade-well p-5 sm:p-6 space-y-5">
            <div className="pb-4 border-b-2 border-rule">
              <h2 className="text-base font-bold text-ink max-w-none">
                Google Gemini SDK engine parameters
              </h2>
              <p className="text-xs text-ink-2 mt-1 max-w-none">
                Model configurations for Historian, Evidence Analyst, Risk Analyst, and Strategist agents.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label htmlFor="gemini-model" className="block text-xs font-bold text-ink font-mono">
                  Primary foundation model
                </label>
                <select
                  id="gemini-model"
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  className="arcade-input w-full min-h-[40px] px-3 py-2 text-sm"
                >
                  <option value="gemini-3.1-flash-lite">
                    Google Gemini 3.1 Flash-Lite (Active Verified Backend Model)
                  </option>
                  <option value="gemini-1.5-pro">
                    Google Gemini 1.5 Pro (2M Context Deep Reasoning)
                  </option>
                  <option value="gemini-1.5-flash">
                    Google Gemini 1.5 Flash (High-Throughput)
                  </option>
                  <option value="gemini-2.0-flash">
                    Google Gemini 2.0 Flash (Next-Gen Preview)
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="sampling-temperature" className="block text-xs font-bold text-ink font-mono">
                    Sampling temperature
                  </label>
                  <span className="px-2 py-0.5 bg-paper border border-rule font-mono text-xs font-bold text-accent tabular-nums">
                    {temperature.toFixed(2)}
                  </span>
                </div>
                <input
                  id="sampling-temperature"
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full h-2 accent-[var(--color-accent)] cursor-pointer mt-2"
                />
                <span className="text-xs text-ink-2 block mt-1.5">
                  Lower values (0.10 to 0.20) enforce deterministic empirical citations and strict JSON schema output.
                </span>
              </div>
            </div>

            <div className="p-4 bg-paper-3 border-l-4 border-accent border-y border-r border-rule space-y-1.5">
              <span className="font-mono text-accent text-xs font-bold block">
                Structured output validation directive
              </span>
              <p className="text-ink-2 leading-relaxed text-xs max-w-none">
                Enforces strict TypeScript JSON schemas via @google/genai SDK. Malformed schemas or ungrounded citations automatically fail council execution pipelines.
              </p>
            </div>
          </section>
        )}

        {/* TAB: NOTIFICATIONS */}
        {activeTab === 'notifications' && (
          <section aria-label="Forensic audit alerts" className="arcade-well p-5 sm:p-6 space-y-5">
            <div className="pb-4 border-b-2 border-rule">
              <h2 className="text-base font-bold text-ink max-w-none">
                Forensic inquest alert rules
              </h2>
              <p className="text-xs text-ink-2 mt-1 max-w-none">
                Automated alerts triggered when empirical benchmarks or post-mortems conflict with decisions.
              </p>
            </div>

            <div className="divide-y divide-rule border-2 border-rule bg-paper-3">
              {[
                {
                  id: 'rule-contradiction',
                  title: 'Contradiction alerts',
                  desc: 'Notify immediately when an unverified assumption conflicts with a historical incident RCA.',
                  checked: true,
                },
                {
                  id: 'rule-invalidation',
                  title: 'Evidence invalidation',
                  desc: 'Alert reviewers when a benchmark is older than 180 days or underlying cluster specs change.',
                  checked: true,
                },
                {
                  id: 'rule-consensus',
                  title: 'Council consensus quorum',
                  desc: 'Ping lead architect when all 4 council agents achieve unanimous endorsement.',
                  checked: false,
                },
              ].map((rule) => (
                <label
                  key={rule.id}
                  htmlFor={rule.id}
                  className="flex items-start sm:items-center justify-between gap-4 p-4 cursor-pointer hover:bg-paper-2 transition-colors"
                >
                  <div className="space-y-1">
                    <span className="block text-sm font-bold text-ink">{rule.title}</span>
                    <span className="block text-xs text-ink-2">{rule.desc}</span>
                  </div>
                  <input
                    id={rule.id}
                    type="checkbox"
                    defaultChecked={rule.checked}
                    className="arcade-check h-5 w-5 mt-0.5 sm:mt-0 shrink-0 accent-[var(--color-accent)] cursor-pointer border-2 border-ink"
                  />
                </label>
              ))}
            </div>
          </section>
        )}

        {/* TAB: FEDERATED IDENTITIES */}
        {activeTab === 'identities' && (
          <section aria-label="Federated identities and SSO" className="arcade-well p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b-2 border-rule">
              <div>
                <h2 className="text-base font-bold text-ink flex items-center gap-2 max-w-none">
                  <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
                  <span>External identity federation and SSO</span>
                </h2>
                <p className="text-xs text-ink-2 mt-1 max-w-none">
                  Manage cryptographically linked Google OpenID Connect accounts for terminal authentication.
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={
                  isLinking ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )
                }
                onClick={handleLinkGoogle}
                disabled={isLinking}
                className="self-start sm:self-auto shrink-0"
              >
                {isLinking ? 'Connecting…' : 'Link Google Identity'}
              </Button>
            </div>

            {identityError && (
              <div
                role="alert"
                className="p-3.5 bg-paper-3 border-2 border-crt-r flex items-start gap-2.5 text-crt-r text-xs"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="flex-1">{identityError}</div>
              </div>
            )}

            {isLoadingIdentities ? (
              <div className="flex items-center justify-center py-10 gap-2.5 text-ink-2 text-xs font-mono">
                <Loader2 className="w-4 h-4 animate-spin text-accent" />
                <span>Retrieving federated identities from PostgreSQL…</span>
              </div>
            ) : identities.length === 0 ? (
              <div className="p-6 text-center bg-paper-3 border-2 border-rule space-y-3">
                <p className="text-ink font-bold text-sm">No linked identities found</p>
                <p className="text-xs text-ink-2 max-w-md mx-auto">
                  You are currently authenticating exclusively via local Argon2id credentials. Linking a Google account enables single-click OpenID Connect sign-in.
                </p>
                <div className="pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleLinkGoogle}
                    disabled={isLinking}
                  >
                    Connect Google Workspace
                  </Button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-rule border-2 border-rule bg-paper-3">
                {identities.map((identity) => (
                  <div
                    key={identity.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-bold text-ink text-sm flex items-center gap-2">
                          <span className="inline-flex items-center justify-center w-5 h-5 bg-paper border border-ink font-mono text-xs font-bold text-accent">
                            G
                          </span>
                          <span>Google OpenID Connect</span>
                        </span>
                        <Badge
                          variant={identity.emailVerified ? 'emerald' : 'ochre'}
                          dot={false}
                        >
                          {identity.emailVerified ? 'Verified' : 'Unverified'}
                        </Badge>
                      </div>
                      <p className="text-xs font-mono text-ink-2">
                        Email: <span className="text-ink font-bold">{identity.providerEmail}</span>
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-ink-3 tabular-nums">
                        <span>Linked: {new Date(identity.createdAt).toLocaleDateString()}</span>
                        <span>/</span>
                        <span>Last auth: {new Date(identity.lastAuthenticatedAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      icon={
                        unlinkingId === identity.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Unlink className="h-3.5 w-3.5" />
                        )
                      }
                      onClick={() => handleUnlink(identity.id)}
                      disabled={unlinkingId === identity.id}
                      className="self-start sm:self-auto shrink-0"
                    >
                      {unlinkingId === identity.id ? 'Unlinking...' : 'Unlink Identity'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB: BILLING & PLANS */}
        {activeTab === 'billing' && (
          <div className="space-y-6">
            {billingError && (
              <div
                role="alert"
                className="p-3.5 bg-paper-3 border-2 border-crt-r text-crt-r flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{billingError}</span>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss billing error"
                  onClick={() => setBillingError(null)}
                  className="p-1 text-ink-2 hover:text-ink"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Current Active Plan Dossier */}
            <section aria-label="Active subscription dossier" className="arcade-well overflow-hidden">
              <div className="arcade-crt-grille p-5 bg-paper-3 border-b-2 border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <span className="font-mono text-xs font-bold text-accent">
                    Authoritative subscription dossier
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-xl sm:text-2xl text-ink max-w-none">
                      {subscriptionData?.planConfig?.name || 'Free Archaeologist'}
                    </h2>
                    <Badge
                      variant={
                        subscriptionData?.subscription.status === 'ACTIVE'
                          ? 'emerald'
                          : subscriptionData?.subscription.status === 'PAST_DUE'
                          ? 'ochre'
                          : 'neutral'
                      }
                      dot={false}
                    >
                      {subscriptionData?.subscription.status || 'ACTIVE'}
                    </Badge>
                    {subscriptionData?.subscription.cancelAtPeriodEnd && (
                      <Badge variant="ochre" dot={false}>
                        Expires at period end
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-ink-2 max-w-none">
                    {subscriptionData?.planConfig?.tagline ||
                      'Baseline archaeological decision excavation and exploration.'}
                  </p>
                </div>

                {subscriptionData?.subscription.plan &&
                  subscriptionData.subscription.plan !== 'FREE' &&
                  !subscriptionData?.subscription.cancelAtPeriodEnd && (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={handleCancelSubscription}
                      disabled={isCancelling}
                      className="self-start sm:self-auto shrink-0"
                    >
                      {isCancelling ? 'Scheduling...' : 'Cancel Auto-Renewal'}
                    </Button>
                  )}
              </div>

              {/* Quotas & Entitlements */}
              <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-rule bg-paper-2">
                <div className="p-4 space-y-1">
                  <span className="font-mono text-xs text-ink-2">AI Council deliberations</span>
                  <p className="text-base font-bold text-ink tabular-nums">
                    {subscriptionData?.planConfig?.features.find((f) => f.name.includes('Council'))
                      ?.limit || '5 / day'}
                  </p>
                  <span className="text-xs text-ink-3 block">Rate limited sliding window</span>
                </div>
                <div className="p-4 space-y-1">
                  <span className="font-mono text-xs text-ink-2">Decision graphs</span>
                  <p className="text-base font-bold text-ink tabular-nums">
                    {subscriptionData?.planConfig?.features.find((f) => f.name.includes('Projects'))
                      ?.limit || '3 active'}
                  </p>
                  <span className="text-xs text-ink-3 block">PostgreSQL authoritative storage</span>
                </div>
                <div className="p-4 space-y-1">
                  <span className="font-mono text-xs text-ink-2">Current period end</span>
                  <p className="text-base font-bold text-accent tabular-nums">
                    {subscriptionData?.subscription.currentPeriodEnd
                      ? new Date(subscriptionData.subscription.currentPeriodEnd).toLocaleDateString()
                      : 'Perpetual'}
                  </p>
                  <span className="text-xs text-ink-3 block">
                    Provider: {subscriptionData?.subscription.provider || 'INTERNAL'}
                    {subscriptionData?.subscription.provider === 'MOCK' && (
                      <span className="text-accent font-bold ml-1.5">(Non-prod mock)</span>
                    )}
                    {subscriptionData?.subscription.provider === 'RAZORPAY' && (
                      <span className="text-accent-2 font-bold ml-1.5">(Razorpay verified)</span>
                    )}
                  </span>
                </div>
              </div>
            </section>

            {/* Plan Comparison & Tiers */}
            <section aria-label="Available subscription tiers" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink max-w-none">
                  Available architectural tiers
                </h3>
                <span className="text-xs font-mono text-ink-2">
                  Server-authorized pricing / Razorpay test mode
                </span>
              </div>

              {isLoadingBilling && billingPlans.length === 0 ? (
                <div className="arcade-well p-6 flex items-center justify-center gap-2.5 text-xs font-mono text-ink-2">
                  <Loader2 className="w-4 h-4 animate-spin text-accent" />
                  <span>Loading billing plans from PostgreSQL...</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {billingPlans.map((plan) => {
                    const isCurrent = subscriptionData?.subscription.plan === plan.plan;
                    const formattedPrice =
                      plan.amount === 0 ? 'Free' : `₹${(plan.amount / 100).toLocaleString('en-IN')}`;

                    return (
                      <div
                        key={plan.plan}
                        className={`p-5 flex flex-col justify-between gap-5 ${
                          isCurrent
                            ? 'bg-paper-3 border-2 border-ink border-t-4 border-t-accent shadow-[var(--shadow-card)]'
                            : 'bg-paper-2 border-2 border-rule'
                        }`}
                      >
                        <div className="space-y-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-ink-2">
                              Tier: {plan.plan}
                            </span>
                            {isCurrent && (
                              <Badge variant="ochre" dot={false}>
                                Current active
                              </Badge>
                            )}
                          </div>

                          <div>
                            <h4 className="font-display text-lg text-ink">{plan.name}</h4>
                            <p className="text-xs text-ink-2 mt-1 min-h-[36px] max-w-none">
                              {plan.tagline}
                            </p>
                          </div>

                          <div className="py-3 border-y-2 border-rule flex items-baseline gap-1.5">
                            <span className="text-2xl font-black text-ink tabular-nums">
                              {formattedPrice}
                            </span>
                            {plan.amount > 0 && (
                              <span className="font-mono text-xs text-ink-3">/ month</span>
                            )}
                          </div>

                          <div className="space-y-2">
                            <span className="font-mono text-xs font-bold text-ink-2 block">
                              Capabilities
                            </span>
                            <ul className="space-y-1.5 text-xs">
                              {plan.features.map((feature, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-center justify-between gap-2 text-ink"
                                >
                                  <span className="flex items-center gap-2">
                                    <span
                                      className={`font-mono font-bold ${
                                        feature.included ? 'text-accent-2' : 'text-ink-3'
                                      }`}
                                    >
                                      {feature.included ? '+' : '-'}
                                    </span>
                                    <span className={feature.included ? '' : 'text-ink-3 line-through'}>
                                      {feature.name}
                                    </span>
                                  </span>
                                  {feature.limit && (
                                    <span className="font-mono text-xs text-accent tabular-nums shrink-0">
                                      {feature.limit}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-rule">
                          {isCurrent ? (
                            <div className="w-full py-2 px-3 bg-paper border-2 border-rule text-center font-mono text-xs font-bold text-ink-2">
                              Active subscription
                            </div>
                          ) : plan.plan === 'FREE' ? (
                            <div className="w-full py-2 px-3 bg-paper border-2 border-rule text-center font-mono text-xs text-ink-3">
                              Baseline tier
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              className="w-full"
                              disabled={isUpgrading}
                              onClick={() => handleCheckoutInitiation(plan.plan as 'PRO' | 'TEAM')}
                            >
                              {isUpgrading ? 'Initiating...' : `Upgrade to ${plan.plan}`}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Payment Audit Ledger Table */}
            <section aria-label="Billing audit ledger" className="arcade-well overflow-hidden">
              <div className="p-4 bg-paper-3 border-b-2 border-rule flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink max-w-none">
                  Billing audit ledger and transaction history
                </h3>
                <span className="font-mono text-xs text-ink-2">
                  PostgreSQL authoritative records
                </span>
              </div>

              {!subscriptionData?.orders || subscriptionData.orders.length === 0 ? (
                <div className="py-8 text-center text-ink-2 text-xs font-mono bg-paper-2">
                  No previous billing transactions recorded.
                </div>
              ) : (
                <div className="overflow-x-auto bg-paper-2">
                  <table className="w-full text-left text-xs border-collapse font-mono">
                    <thead>
                      <tr className="border-b-2 border-rule bg-paper-3 text-ink-2">
                        <th className="py-2.5 px-4 whitespace-nowrap">Order ID</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Date</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Tier</th>
                        <th className="py-2.5 px-4 whitespace-nowrap text-right">Amount</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Transaction ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {subscriptionData.orders.map((order) => {
                        const txn = order.transactions?.[0];
                        return (
                          <tr key={order.id} className="arcade-cursor-row group">
                            <td className="py-2.5 px-4 font-bold whitespace-nowrap">
                              {order.orderId}
                            </td>
                            <td className="py-2.5 px-4 opacity-85 whitespace-nowrap tabular-nums">
                              {new Date(order.createdAt).toLocaleDateString()}
                            </td>
                            <td className="py-2.5 px-4 text-accent group-hover:text-accent-ink whitespace-nowrap">
                              {order.plan}
                            </td>
                            <td className="py-2.5 px-4 font-bold whitespace-nowrap text-right tabular-nums">
                              ₹{(order.amount / 100).toLocaleString('en-IN')}
                            </td>
                            <td className="py-2.5 px-4 whitespace-nowrap">
                              <Badge
                                variant={
                                  order.status === 'PAID'
                                    ? 'emerald'
                                    : order.status === 'FAILED'
                                    ? 'crimson'
                                    : 'neutral'
                                }
                                dot={false}
                              >
                                {order.status}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-4 opacity-80 whitespace-nowrap">
                              {txn?.paymentId || '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Test Simulation Modal (Non-Production Only) */}
            <Modal
              isOpen={Boolean(checkoutModalOrder)}
              onClose={() => setCheckoutModalOrder(null)}
              title="Explicit mock provider test (non-prod only)"
            >
              {checkoutModalOrder && (
                <div className="space-y-4 text-xs">
                  <p className="text-ink-2 max-w-none">
                    Order generated server-side with verified authoritative price via MockPaymentProvider:
                  </p>
                  <div className="p-3.5 bg-paper border-2 border-rule space-y-1.5 font-mono">
                    <div>
                      Order ID: <span className="text-ink font-bold">{checkoutModalOrder.orderId}</span>
                    </div>
                    <div>
                      Tier: <span className="text-accent font-bold">{checkoutModalOrder.plan}</span>
                    </div>
                    <div>
                      Amount:{' '}
                      <span className="text-accent-2 font-bold tabular-nums">
                        ₹{(checkoutModalOrder.amount / 100).toLocaleString('en-IN')} INR
                      </span>
                    </div>
                    <div>
                      Provider: <span className="text-accent font-bold">MOCK (non-production)</span>
                    </div>
                  </div>
                  <p className="text-ink-3 text-xs max-w-none">
                    Non-production testing only: Verifies via backend MockPaymentProvider HMAC signature. Mock success activates MOCK tier and is never mistaken for real Razorpay verification.
                  </p>

                  <div className="flex items-center justify-end gap-3 pt-3 border-t-2 border-rule">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCheckoutModalOrder(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={handleSimulatePaymentSuccess}
                      disabled={isUpgrading}
                    >
                      {isUpgrading ? 'Capturing...' : 'Confirm Test Payment'}
                    </Button>
                  </div>
                </div>
              )}
            </Modal>
          </div>
        )}
      </div>
    </AppLayout>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <AppLayout>
          <div className="p-8 text-center text-xs font-mono text-ink-2">
            Loading workspace governance...
          </div>
        </AppLayout>
      }
    >
      <SettingsPageContent />
    </Suspense>
  );
}
