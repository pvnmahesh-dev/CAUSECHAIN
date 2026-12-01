'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Settings, Plus, Save, ShieldCheck, Link2, Unlink, AlertCircle, Loader2 } from 'lucide-react';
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
  const [, setIsLoadingBilling] = useState(false);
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
      // Check if window.Razorpay is available (test mode integration)
      if (rzpWindow?.Razorpay) {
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
            color: '#161B26',
          },
        };
        const rzp = new rzpWindow.Razorpay(options);
        rzp.open();
      } else {
        // Without window.Razorpay SDK:
        // Production strictly mandates the official Razorpay checkout SDK
        if (process.env.NODE_ENV === 'production') {
          setBillingError('The official Razorpay Checkout SDK is required for live payment processing. Please ensure the payment gateway script is loaded.');
          return;
        }
        // In non-production, check if the backend returned an explicitly selected mock provider order
        if (order.provider === 'MOCK' && order.mockSignature) {
          setCheckoutModalOrder(order);
        } else {
          setBillingError('Razorpay Checkout SDK is not loaded. To verify with real Razorpay sandbox, load the checkout script. Fake signatures to the real provider are strictly prohibited.');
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
    if (process.env.NODE_ENV === 'production' || checkoutModalOrder.provider !== 'MOCK' || !checkoutModalOrder.mockPaymentId || !checkoutModalOrder.mockSignature) {
      setBillingError('Mock payment simulation is strictly prohibited for live or non-mock orders.');
      setCheckoutModalOrder(null);
      return;
    }
    setIsUpgrading(true);
    try {
      // Dispatches verification using the legitimate mock signature generated by the backend MockPaymentProvider
      await verifyBillingPayment({
        orderId: checkoutModalOrder.orderId,
        paymentId: checkoutModalOrder.mockPaymentId,
        signature: checkoutModalOrder.mockSignature,
      });
      setSavedNotice(`Mock verification completed. ${checkoutModalOrder.plan} tier activated under MOCK provider.`);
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
    if (!window.confirm('Cancel auto-renewal? Your subscription will remain active until the end of the current billing cycle.')) {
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
    if (!window.confirm('Are you sure you want to unlink this identity? You will no longer be able to sign in using this provider unless you link it again.')) {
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
      const msg = err instanceof Error ? err.message : 'Cannot unlink your only active authentication method.';
      setIdentityError(msg);
    } finally {
      setUnlinkingId(null);
    }
  };

  const [teamMembers, setTeamMembers] = useState([
    { name: 'Alex Rivera', email: 'alex.rivera@causechain.internal', role: 'Lead Architect', status: 'Active' },
    { name: 'Elena Rostova', email: 'elena.rostova@causechain.internal', role: 'Staff Engineer', status: 'Active' },
    { name: 'Marcus Vance', email: 'marcus.vance@causechain.internal', role: 'Principal Security Officer', status: 'Active' },
    { name: 'Sarah Chen', email: 'sarah.chen@causechain.internal', role: 'AI Platform Lead', status: 'Active' },
    { name: 'David Kim', email: 'david.kim@causechain.internal', role: 'Lead DBA', status: 'Active' },
  ]);

  const handleSave = (section: string) => {
    setSavedNotice(`Preferences for ${section} successfully saved in local state.`);
    setTimeout(() => setSavedNotice(null), 3500);
  };

  return (
    <AppLayout>
      <div className="space-y-5 font-mono">
        <DemoDataBanner message="Workspace preferences and team settings interface. Role-based access control (RBAC) and enterprise SSO activate in Phase 3." />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-[2px] bg-[#131720] border border-[#262F3E]">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-amber-400 flex items-center justify-center shrink-0">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white tracking-tight uppercase">
                  Workspace Governance
                </h1>
                <span className="text-[10px] font-mono font-bold text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded-[2px] bg-amber-950/20">
                  SYSTEM POLICIES
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                Configure decision governance policies, AI Council models, and team review roles.
              </p>
            </div>
          </div>

          <Button
            variant="primary"
            size="sm"
            icon={<Save className="h-3.5 w-3.5" />}
            onClick={() => handleSave('Workspace Settings')}
          >
            SAVE PREFERENCES
          </Button>
        </div>

        {savedNotice && (
          <div className="p-3 rounded-[2px] bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 font-mono text-xs">
            [ SAVED ]: {savedNotice}
          </div>
        )}

        {/* Settings Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-[#262F3E] pb-2 text-xs overflow-x-auto">
          <button
            onClick={() => setActiveTab('team')}
            className={`px-3 py-1.5 rounded-[2px] font-mono uppercase text-xs transition-colors ${
              activeTab === 'team'
                ? 'bg-[#161B26] text-amber-400 border border-amber-500/40 font-bold'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            [ 01 TEAM REVIEWERS ({teamMembers.length}) ]
          </button>
          <button
            onClick={() => setActiveTab('ai')}
            className={`px-3 py-1.5 rounded-[2px] font-mono uppercase text-xs transition-colors ${
              activeTab === 'ai'
                ? 'bg-[#161B26] text-amber-400 border border-amber-500/40 font-bold'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            [ 02 GEMINI INQUEST ENGINE ]
          </button>
          <button
            onClick={() => setActiveTab('notifications')}
            className={`px-3 py-1.5 rounded-[2px] font-mono uppercase text-xs transition-colors ${
              activeTab === 'notifications'
                ? 'bg-[#161B26] text-amber-400 border border-amber-500/40 font-bold'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            [ 03 FORENSIC AUDIT ALERTS ]
          </button>
          <button
            onClick={() => setActiveTab('identities')}
            className={`px-3 py-1.5 rounded-[2px] font-mono uppercase text-xs transition-colors ${
              activeTab === 'identities'
                ? 'bg-[#161B26] text-amber-400 border border-amber-500/40 font-bold'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            [ 04 FEDERATED IDENTITIES ({identities.length}) ]
          </button>
          <button
            onClick={() => setActiveTab('billing')}
            className={`px-3 py-1.5 rounded-[2px] font-mono uppercase text-xs transition-colors ${
              activeTab === 'billing'
                ? 'bg-[#161B26] text-amber-400 border border-amber-500/40 font-bold'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            [ 05 SUBSCRIPTION & BILLING ]
          </button>
        </div>

        {/* TAB: TEAM */}
        {activeTab === 'team' && (
          <div className="rounded-[2px] border border-[#262F3E] bg-[#131720] p-4 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#262F3E]">
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  [ ACTIVE ARCHITECTURAL REVIEWERS ]
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5 font-sans">
                  Members authorized to endorse decisions and sign off on architectural consensus.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() =>
                  setTeamMembers([
                    ...teamMembers,
                    {
                      name: 'Jordan Lee',
                      email: 'jordan.lee@causechain.internal',
                      role: 'Senior Staff SRE',
                      status: 'Invited',
                    },
                  ])
                }
              >
                INVITE REVIEWER
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#262F3E] text-slate-500 font-mono text-[10px] uppercase">
                    <th className="py-2 px-3">[ NAME ]</th>
                    <th className="py-2 px-3">[ EMAIL ADDRESS ]</th>
                    <th className="py-2 px-3">[ ARCHITECTURAL ROLE ]</th>
                    <th className="py-2 px-3">[ STATUS ]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262F3E]/60">
                  {teamMembers.map((member, idx) => (
                    <tr key={idx} className="hover:bg-[#161B26] transition-colors">
                      <td className="py-2.5 px-3 font-semibold text-white font-sans">{member.name}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-400 text-[11px]">{member.email}</td>
                      <td className="py-2.5 px-3">
                        <span className="font-mono text-amber-400 text-[11px]">{member.role}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant={member.status === 'Active' ? 'success' : 'neutral'} size="sm">
                          {member.status === 'Active' ? '[ ACTIVE ]' : '[ INVITED ]'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: AI ENGINE CONFIG */}
        {activeTab === 'ai' && (
          <div className="rounded-[2px] border border-[#262F3E] bg-[#131720] p-4 space-y-4 text-xs font-mono">
            <div className="pb-3 border-b border-[#262F3E]">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                [ GOOGLE GEMINI SDK ENGINE PARAMETERS ]
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5 font-sans">
                Model configurations for Historian, Evidence Analyst, Risk Analyst, and Strategist agents.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1.5 uppercase">
                  [ PRIMARY FOUNDATION MODEL ]
                </label>
                <select
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  className="w-full px-3 py-2 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] text-slate-100 focus:outline-none focus:border-amber-400 font-mono text-xs"
                >
                  <option value="gemini-3.1-flash-lite">Google Gemini 3.1 Flash-Lite (Active Verified Backend Model)</option>
                  <option value="gemini-1.5-pro">Google Gemini 1.5 Pro (2M Context Deep Reasoning)</option>
                  <option value="gemini-1.5-flash">Google Gemini 1.5 Flash (High-Throughput)</option>
                  <option value="gemini-2.0-flash">Google Gemini 2.0 Flash (Next-Gen Preview)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1.5 uppercase">
                  [ SAMPLING TEMPERATURE: {temperature} ]
                </label>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full accent-amber-400"
                />
                <span className="text-[10px] text-slate-500 font-sans block mt-1">
                  Lower values (0.1 - 0.2) ensure deterministic empirical citations and strict JSON schema output.
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] space-y-1">
              <span className="font-mono text-amber-400 text-xs font-bold">
                [ STRUCTURED OUTPUT VALIDATION DIRECTIVE ]
              </span>
              <p className="text-slate-300 leading-relaxed text-[11px] font-sans">
                Enforces strict TypeScript JSON schemas via `@google/genai` SDK. Hallucinated schemas or ungrounded citations automatically fail council execution pipelines.
              </p>
            </div>
          </div>
        )}

        {/* TAB: NOTIFICATIONS */}
        {activeTab === 'notifications' && (
          <div className="rounded-[2px] border border-[#262F3E] bg-[#131720] p-4 space-y-4 text-xs font-mono">
            <div className="pb-3 border-b border-[#262F3E]">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                [ FORENSIC INQUEST ALERT RULES ]
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5 font-sans">
                Automated alerts triggered when empirical benchmarks or post-mortems conflict with decisions.
              </p>
            </div>

            <div className="space-y-2.5">
              {[
                { title: 'Contradiction Alerts', desc: 'Notify immediately when an unverified assumption conflicts with a historical incident RCA.', checked: true },
                { title: 'Evidence Invalidation', desc: 'Alert reviewers when a benchmark is older than 180 days or underlying cluster specs change.', checked: true },
                { title: 'Council Consensus Quorum', desc: 'Ping lead architect when all 4 council agents achieve unanimous endorsement.', checked: false },
              ].map((rule, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 rounded-[2px] bg-[#0D0F14] border border-[#262F3E]"
                >
                  <div className="space-y-0.5 max-w-xl">
                    <p className="font-bold text-slate-200">{rule.title}</p>
                    <p className="text-[11px] text-slate-400 font-sans">{rule.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    defaultChecked={rule.checked}
                    className="h-4 w-4 rounded-[2px] accent-amber-400 bg-slate-900 border-slate-700"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: FEDERATED IDENTITIES */}
        {activeTab === 'identities' && (
          <div className="rounded-[2px] border border-[#262F3E] bg-[#131720] p-4 space-y-4 text-xs font-mono">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#262F3E]">
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  <span>[ EXTERNAL IDENTITY FEDERATION & SSO ]</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5 font-sans">
                  Manage cryptographically linked Google OpenID Connect accounts for terminal authentication.
                </p>
              </div>

              <Button
                variant="outline"
                size="sm"
                icon={isLinking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                onClick={handleLinkGoogle}
                disabled={isLinking}
              >
                {isLinking ? 'CONNECTING...' : 'LINK GOOGLE IDENTITY'}
              </Button>
            </div>

            {identityError && (
              <div className="p-3 rounded-[2px] bg-rose-950/40 border border-rose-900/60 flex items-start gap-2.5 text-rose-300 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-400" />
                <div className="flex-1 font-mono">{identityError}</div>
              </div>
            )}

            {isLoadingIdentities ? (
              <div className="flex items-center justify-center py-8 gap-2 text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                <span>[ RETRIEVING FEDERATED IDENTITIES FROM POSTGRESQL... ]</span>
              </div>
            ) : identities.length === 0 ? (
              <div className="p-6 text-center rounded-[2px] bg-[#0D0F14] border border-[#262F3E] space-y-2">
                <p className="text-slate-300 font-bold uppercase">[ NO LINKED IDENTITIES FOUND ]</p>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto font-sans">
                  You are currently authenticating exclusively via local Argon2id credentials. Linking a Google account enables single-click OpenID Connect sign-in.
                </p>
                <button
                  type="button"
                  onClick={handleLinkGoogle}
                  disabled={isLinking}
                  className="mt-3 px-3 py-1.5 bg-[#161B26] hover:bg-[#1E2535] border border-amber-500/40 text-amber-400 text-xs font-bold rounded-[2px] transition-colors uppercase font-mono"
                >
                  [ CONNECT GOOGLE WORKSPACE ]
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {identities.map((identity) => (
                  <div
                    key={identity.id}
                    className="p-3.5 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-100 flex items-center gap-1.5">
                          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                            <path
                              fill="#EA4335"
                              d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z"
                            />
                            <path
                              fill="#4285F4"
                              d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.8s.2-2.1.4-2.8L1.9 6.3C.7 8.7 0 10.8 0 12s.7 3.3 1.9 5.7l3.7-2.9z"
                            />
                            <path
                              fill="#34A853"
                              d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16c1.8 3.7 5.6 7 10.1 7z"
                            />
                          </svg>
                          <span>GOOGLE OPENID CONNECT</span>
                        </span>
                        <Badge variant={identity.emailVerified ? 'success' : 'neutral'} size="sm">
                          {identity.emailVerified ? '[ VERIFIED ]' : '[ UNVERIFIED ]'}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-slate-400 font-mono">
                        Email: <span className="text-slate-200">{identity.providerEmail}</span>
                      </p>
                      <div className="flex items-center gap-3 text-[10px] text-slate-500 font-mono pt-0.5">
                        <span>Linked: {new Date(identity.createdAt).toLocaleDateString()}</span>
                        <span>•</span>
                        <span>Last Auth: {new Date(identity.lastAuthenticatedAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      icon={unlinkingId === identity.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unlink className="h-3.5 w-3.5" />}
                      onClick={() => handleUnlink(identity.id)}
                      disabled={unlinkingId === identity.id}
                      className="text-rose-400 hover:text-rose-300 border-rose-900/50 hover:border-rose-700 self-start sm:self-auto"
                    >
                      {unlinkingId === identity.id ? 'UNLINKING...' : 'UNLINK IDENTITY'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: BILLING & PLANS (PHASE 5.3.7 - KALVIUM CONCEPT #35) */}
        {activeTab === 'billing' && (
          <div className="space-y-6 text-xs font-mono">
            {billingError && (
              <div className="p-3 rounded-[2px] bg-rose-950/40 border border-rose-800/60 text-rose-300 flex items-center justify-between">
                <span>[ ERROR ]: {billingError}</span>
                <button onClick={() => setBillingError(null)} className="text-slate-400 hover:text-white">✕</button>
              </div>
            )}

            {/* Current Active Plan Dossier */}
            <div className="rounded-[2px] border border-[#262F3E] bg-[#131720] p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#262F3E]">
                <div>
                  <span className="text-[10px] text-amber-500/80 font-bold tracking-widest uppercase">
                    AUTHORITATIVE SUBSCRIPTION DOSSIER
                  </span>
                  <div className="flex items-center gap-3 mt-1">
                    <h2 className="text-base font-bold text-white tracking-wide uppercase">
                      {subscriptionData?.planConfig?.name || 'FREE ARCHAEOLOGIST'}
                    </h2>
                    <Badge
                      variant={
                        subscriptionData?.subscription.status === 'ACTIVE'
                          ? 'success'
                          : subscriptionData?.subscription.status === 'PAST_DUE'
                          ? 'warning'
                          : 'neutral'
                      }
                      size="sm"
                    >
                      [ {subscriptionData?.subscription.status || 'ACTIVE'} ]
                    </Badge>
                    {subscriptionData?.subscription.cancelAtPeriodEnd && (
                      <span className="text-[10px] text-amber-400 border border-amber-500/40 px-1.5 py-0.5 rounded-[2px] bg-amber-950/20">
                        EXPIRES AT PERIOD END
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 font-sans">
                    {subscriptionData?.planConfig?.tagline || 'Baseline archaeological decision excavation and exploration.'}
                  </p>
                </div>

                {subscriptionData?.subscription.plan !== 'FREE' && !subscriptionData?.subscription.cancelAtPeriodEnd && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCancelSubscription}
                    disabled={isCancelling}
                    className="text-slate-400 hover:text-rose-300 border-[#262F3E] hover:border-rose-800"
                  >
                    {isCancelling ? 'SCHEDULING...' : 'CANCEL AUTO-RENEWAL'}
                  </Button>
                )}
              </div>

              {/* Quotas & Entitlements */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="p-3 rounded-[2px] bg-[#0D0F14] border border-[#262F3E]">
                  <span className="text-[10px] text-slate-500 uppercase">AI COUNCIL DELIBERATIONS</span>
                  <p className="text-sm font-bold text-white mt-1">
                    {subscriptionData?.planConfig?.features.find(f => f.name.includes('Council'))?.limit || '5 / day'}
                  </p>
                  <span className="text-[10px] text-slate-500">Rate limited sliding window</span>
                </div>
                <div className="p-3 rounded-[2px] bg-[#0D0F14] border border-[#262F3E]">
                  <span className="text-[10px] text-slate-500 uppercase">DECISION GRAPHS</span>
                  <p className="text-sm font-bold text-white mt-1">
                    {subscriptionData?.planConfig?.features.find(f => f.name.includes('Projects'))?.limit || '3 active'}
                  </p>
                  <span className="text-[10px] text-slate-500">PostgreSQL authoritative storage</span>
                </div>
                <div className="p-3 rounded-[2px] bg-[#0D0F14] border border-[#262F3E]">
                  <span className="text-[10px] text-slate-500 uppercase">CURRENT PERIOD END</span>
                  <p className="text-sm font-bold text-amber-400 mt-1">
                    {subscriptionData?.subscription.currentPeriodEnd
                      ? new Date(subscriptionData.subscription.currentPeriodEnd).toLocaleDateString()
                      : 'PERPETUAL'}
                  </p>
                  <span className="text-[10px] text-slate-500">
                    Provider: {subscriptionData?.subscription.provider || 'INTERNAL'}
                    {subscriptionData?.subscription.provider === 'MOCK' && (
                      <span className="text-amber-400 font-bold ml-1.5">[NON-PROD MOCK]</span>
                    )}
                    {subscriptionData?.subscription.provider === 'RAZORPAY' && (
                      <span className="text-emerald-400 font-bold ml-1.5">[RAZORPAY VERIFIED]</span>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Plan Comparison & Tiers */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  [ AVAILABLE ARCHITECTURAL TIERS ]
                </h3>
                <span className="text-[10px] text-slate-500 uppercase">
                  Server-Authorized Pricing • Razorpay Test Mode
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {billingPlans.map((plan) => {
                  const isCurrent = subscriptionData?.subscription.plan === plan.plan;
                  const formattedPrice = plan.amount === 0 ? 'FREE' : `₹${(plan.amount / 100).toLocaleString('en-IN')}`;

                  return (
                    <div
                      key={plan.plan}
                      className={`p-4 rounded-[2px] border transition-all flex flex-col justify-between ${
                        isCurrent
                          ? 'bg-[#161B26] border-amber-500/50 shadow-sm'
                          : 'bg-[#131720] border-[#262F3E] hover:border-slate-700'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-slate-500 tracking-widest uppercase">
                            TIER: {plan.plan}
                          </span>
                          {isCurrent && (
                            <span className="text-[9px] font-bold text-amber-400 border border-amber-500/40 px-1.5 py-0.5 rounded-[2px] bg-amber-950/20">
                              CURRENT ACTIVE
                            </span>
                          )}
                        </div>

                        <div>
                          <h4 className="text-sm font-bold text-white uppercase">{plan.name}</h4>
                          <p className="text-[11px] text-slate-400 mt-0.5 font-sans min-h-[32px]">{plan.tagline}</p>
                        </div>

                        <div className="py-2 border-y border-[#262F3E]">
                          <div className="flex items-baseline gap-1">
                            <span className="text-xl font-bold text-white tracking-tight">{formattedPrice}</span>
                            {plan.amount > 0 && <span className="text-[10px] text-slate-500 uppercase">/ month</span>}
                          </div>
                        </div>

                        <div className="space-y-1.5 pt-1">
                          <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                            CAPABILITIES:
                          </span>
                          <ul className="space-y-1 text-[11px]">
                            {plan.features.map((feature, idx) => (
                              <li key={idx} className="flex items-center justify-between text-slate-300">
                                <span className="flex items-center gap-1.5">
                                  {feature.included ? (
                                    <span className="text-emerald-400">[+]</span>
                                  ) : (
                                    <span className="text-slate-600">[-]</span>
                                  )}
                                  <span className={feature.included ? '' : 'text-slate-600 line-through'}>
                                    {feature.name}
                                  </span>
                                </span>
                                {feature.limit && (
                                  <span className="text-[10px] text-amber-500/80 font-mono">{feature.limit}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="pt-5">
                        {isCurrent ? (
                          <div className="w-full py-1.5 px-3 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] text-center text-slate-400 text-xs">
                            [ ACTIVE SUBSCRIPTION ]
                          </div>
                        ) : plan.plan === 'FREE' ? (
                          <div className="w-full py-1.5 px-3 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] text-center text-slate-500 text-xs">
                            [ BASELINE TIER ]
                          </div>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            className="w-full"
                            disabled={isUpgrading}
                            onClick={() => handleCheckoutInitiation(plan.plan as 'PRO' | 'TEAM')}
                          >
                            {isUpgrading ? 'INITIATING...' : `UPGRADE TO ${plan.plan}`}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Payment Audit Ledger Table */}
            <div className="rounded-[2px] border border-[#262F3E] bg-[#131720] p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#262F3E]">
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  [ BILLING AUDIT LEDGER & TRANSACTION HISTORY ]
                </h3>
                <span className="text-[10px] text-slate-500 uppercase">
                  PostgreSQL Authoritative Records
                </span>
              </div>

              {(!subscriptionData?.orders || subscriptionData.orders.length === 0) ? (
                <div className="py-6 text-center text-slate-500 text-[11px]">
                  [ NO PREVIOUS BILLING TRANSACTIONS RECORDED ]
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse font-mono">
                    <thead>
                      <tr className="border-b border-[#262F3E] text-slate-500 text-[10px] uppercase">
                        <th className="py-2 px-3">[ ORDER ID ]</th>
                        <th className="py-2 px-3">[ DATE ]</th>
                        <th className="py-2 px-3">[ TIER ]</th>
                        <th className="py-2 px-3">[ AMOUNT ]</th>
                        <th className="py-2 px-3">[ STATUS ]</th>
                        <th className="py-2 px-3">[ TRANSACTION ID ]</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#262F3E]/60 text-[11px]">
                      {subscriptionData.orders.map((order) => {
                        const txn = order.transactions?.[0];
                        return (
                          <tr key={order.id} className="hover:bg-[#161B26] transition-colors">
                            <td className="py-2.5 px-3 text-slate-300 font-bold">{order.orderId}</td>
                            <td className="py-2.5 px-3 text-slate-400">
                              {new Date(order.createdAt).toLocaleDateString()}
                            </td>
                            <td className="py-2.5 px-3 text-amber-400">{order.plan}</td>
                            <td className="py-2.5 px-3 text-white font-bold">
                              ₹{(order.amount / 100).toLocaleString('en-IN')}
                            </td>
                            <td className="py-2.5 px-3">
                              <Badge
                                variant={
                                  order.status === 'PAID'
                                    ? 'success'
                                    : order.status === 'FAILED'
                                    ? 'danger'
                                    : 'neutral'
                                }
                                size="sm"
                              >
                                [ {order.status} ]
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 text-[10px]">
                              {txn?.paymentId || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Test Simulation Modal (Local Development & Verification) */}
            {checkoutModalOrder && (
              <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-[#131720] border border-amber-500/50 rounded-[2px] p-6 max-w-md w-full space-y-4 font-mono text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-[#262F3E]">
                    <span className="text-amber-400 font-bold uppercase tracking-wider">
                      [ EXPLICIT MOCK PROVIDER TEST (NON-PROD ONLY) ]
                    </span>
                    <button
                      onClick={() => setCheckoutModalOrder(null)}
                      className="text-slate-400 hover:text-white"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="space-y-2 text-slate-300 text-[11px]">
                    <p>
                      Order generated server-side with verified authoritative price via MockPaymentProvider:
                    </p>
                    <div className="p-3 bg-[#0D0F14] border border-[#262F3E] rounded-[2px] space-y-1 font-mono text-[10px]">
                      <div>ORDER ID: <span className="text-white font-bold">{checkoutModalOrder.orderId}</span></div>
                      <div>TIER: <span className="text-amber-400 font-bold">{checkoutModalOrder.plan}</span></div>
                      <div>AMOUNT: <span className="text-emerald-400 font-bold">₹{(checkoutModalOrder.amount / 100).toLocaleString('en-IN')} INR</span></div>
                      <div>PROVIDER: <span className="text-amber-400 font-bold">MOCK (NON-PRODUCTION)</span></div>
                    </div>
                    <p className="text-slate-400 text-[10px]">
                      Non-production testing only: Verifies via backend MockPaymentProvider HMAC signature. Mock success activates MOCK tier and is never mistaken for real Razorpay verification.
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#262F3E]">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCheckoutModalOrder(null)}
                    >
                      CANCEL
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleSimulatePaymentSuccess}
                      disabled={isUpgrading}
                    >
                      {isUpgrading ? 'CAPTURING...' : 'CONFIRM TEST PAYMENT'}
                    </Button>
                  </div>
                </div>
              </div>
            )}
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
          <div className="p-8 text-center text-xs font-mono text-slate-400">
            [ LOADING WORKSPACE GOVERNANCE... ]
          </div>
        </AppLayout>
      }
    >
      <SettingsPageContent />
    </Suspense>
  );
}
