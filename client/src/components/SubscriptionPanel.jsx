import { useState, useEffect } from 'react';
import { api } from '../api';

function formatCountdown(targetMs, nowMs) {
    if (!targetMs) return '—';
    const diffMs = Math.max(0, targetMs - nowMs);
    const totalSeconds = Math.ceil(diffMs / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function isSafeBillingRedirectUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
        const parsed = new URL(rawUrl.trim());
        if (parsed.protocol !== 'https:') return false;
        if (parsed.username || parsed.password) return false;
        const host = parsed.hostname.toLowerCase();
        return host === 'polar.sh' || host.endsWith('.polar.sh');
    } catch {
        return false;
    }
}

function QuotaProgressBar({ title, subLabel, windowData, nowMs, barColorClass = 'bg-white' }) {
    if (!windowData) return null;
    const { used, max, remaining, resetAt } = windowData;
    const pct = max > 0 ? Math.min(100, Math.round((remaining / max) * 100)) : 0;
    return (
        <div className="bg-oxblood-950 border border-white/15 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
                <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-white">{title}</div>
                    <div className="text-[10px] text-oxblood-300">{subLabel}</div>
                </div>
                <div className="text-right font-mono">
                    <div className={`text-xs font-black ${remaining === 0 ? 'text-amber-300' : 'text-white'}`}>
                        {remaining} / {max} left
                    </div>
                    <div className="text-[10px] text-oxblood-300">
                        {used} used · Resets in <span className="text-amber-300 font-semibold">{formatCountdown(resetAt, nowMs)}</span>
                    </div>
                </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-oxblood-900 overflow-hidden border border-white/10">
                <div
                    className={`h-full transition-all duration-300 ${remaining === 0 ? 'bg-amber-400' : barColorClass}`}
                    style={{ width: `${pct}%` }}
                />
            </div>
        </div>
    );
}

export default function SubscriptionPanel({ checkoutSuccess = false, onRoleSynced = null }) {
    const [billing, setBilling] = useState(null);
    const [loading, setLoading] = useState(true);
    const [interval, setBillingInterval] = useState('month');
    const [busyTier, setBusyTier] = useState('');
    const [busyPortal, setBusyPortal] = useState(false);
    const [busySync, setBusySync] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [nowMs, setNowMs] = useState(() => Date.now());

    const loadBilling = async () => {
        setLoading(true);
        setErrorMsg('');
        try {
            const res = await api.getBillingStatus();
            if (res.success) {
                setBilling(res);
                if (onRoleSynced && res.role) {
                    onRoleSynced(res.role, res.limits);
                }
            }
        } catch (err) {
            console.error('Failed to load billing status:', err);
            setErrorMsg(err.message || 'Failed to load billing status.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadBilling();
    }, [checkoutSuccess]);

    useEffect(() => {
        const timer = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    const handleSubscribe = async (tierId) => {
        if (busyTier) return;
        setBusyTier(tierId);
        setErrorMsg('');
        try {
            const res = await api.createBillingCheckout({ tier: tierId, interval });
            if (isSafeBillingRedirectUrl(res?.url)) {
                window.location.href = res.url;
            } else {
                throw new Error(res?.url ? 'Received an untrusted billing redirect URL.' : 'Checkout URL was not returned.');
            }
        } catch (err) {
            setErrorMsg(err.message || 'Failed to start checkout.');
            setBusyTier('');
        }
    };

    const handleOpenPortal = async () => {
        if (busyPortal) return;
        setBusyPortal(true);
        setErrorMsg('');
        try {
            const res = await api.createBillingPortal();
            if (isSafeBillingRedirectUrl(res?.url)) {
                window.location.href = res.url;
            } else {
                throw new Error(res?.url ? 'Received an untrusted billing redirect URL.' : 'Customer portal URL was not returned.');
            }
        } catch (err) {
            setErrorMsg(err.message || 'Failed to open customer billing portal.');
            setBusyPortal(false);
        }
    };

    const handleManualSync = async () => {
        if (busySync) return;
        setBusySync(true);
        setErrorMsg('');
        try {
            const res = await api.syncBillingStatus();
            if (res?.success) {
                if (onRoleSynced && res.role) {
                    onRoleSynced(res.role, res.limits);
                }
                await loadBilling();
            }
        } catch (err) {
            setErrorMsg(err.message || 'Failed to refresh subscription status.');
        } finally {
            setBusySync(false);
        }
    };

    const role = (billing?.role || 'free').toLowerCase();
    const limits = billing?.limits;
    const sub = billing?.subscription;
    const plans = Array.isArray(billing?.plans) ? billing.plans : [];
    const polarConfigured = Boolean(billing?.polarConfigured);
    const hasPolarSub = Boolean(
        sub &&
        (sub.polar_customer_id || sub.polar_subscription_id || ['active', 'trialing', 'canceled'].includes(sub.status))
    );

    return (
        <div className="p-4 md:p-8 h-full overflow-y-auto space-y-6 fade-in">
            <div className="flex flex-wrap items-start justify-between gap-4 pr-8">
                <div>
                    <h3 className="text-lg md:text-2xl font-bold text-white">Membership &amp; Quotas</h3>
                    <p className="text-xs text-oxblood-200 mt-1">
                        Hourly message limits reset at the top of every UTC hour (<span className="font-mono text-white">:00 UTC</span>); weekly limits reset <span className="font-mono text-white">Monday 00:00 UTC</span>.
                    </p>
                </div>
                <button
                    onClick={handleManualSync}
                    disabled={busySync || loading}
                    className="px-3 py-1.5 rounded-lg bg-oxblood-950 hover:bg-oxblood-800 border border-white/20 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                    {busySync ? 'Syncing...' : 'Refresh Status'}
                </button>
            </div>

            {checkoutSuccess && (
                <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-400/50 text-emerald-100 text-xs flex items-center gap-3">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 font-black uppercase text-[10px]">
                        Success
                    </span>
                    <span>Your Polar checkout completed and your Member Access plan is active!</span>
                </div>
            )}

            {errorMsg && (
                <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-400/60 text-rose-100 text-xs">
                    {errorMsg}
                </div>
            )}

            {loading && !billing ? (
                <div className="py-16 text-center text-xs text-oxblood-300">
                    Loading membership status &amp; quotas...
                </div>
            ) : (
                <>
                    {/* Current Plan Card */}
                    <div className="bg-oxblood-950/75 border border-white/15 rounded-2xl p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="space-y-1">
                                <div className="text-[10px] font-bold uppercase tracking-widest text-oxblood-300">
                                    Current Plan
                                </div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="text-base sm:text-lg font-black text-white">
                                        {limits?.label || role.toUpperCase()}
                                    </span>
                                    {sub?.status && sub.status !== 'none' && (
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                            sub.cancel_at_period_end
                                                ? 'bg-amber-950/70 text-amber-200 border-amber-400/50'
                                                : (sub.status === 'active' || sub.status === 'trialing')
                                                ? 'bg-emerald-950/70 text-emerald-200 border-emerald-400/40'
                                                : 'bg-oxblood-900 text-oxblood-200 border-white/20'
                                        }`}>
                                            {sub.cancel_at_period_end ? 'Cancels at Period End' : sub.status}
                                        </span>
                                    )}
                                </div>
                                {sub?.current_period_end && (sub.status === 'active' || sub.status === 'trialing') && (
                                    <div className="text-[11px] text-oxblood-200">
                                        {sub.cancel_at_period_end ? 'Access remains active until' : 'Next renewal'}:{' '}
                                        <span className="text-white font-semibold">
                                            {new Date(sub.current_period_end).toLocaleDateString()}
                                        </span>
                                    </div>
                                )}
                            </div>

                            {hasPolarSub && polarConfigured && (
                                <button
                                    onClick={handleOpenPortal}
                                    disabled={busyPortal}
                                    className="px-4 py-2 rounded-xl bg-oxblood-900 hover:bg-white border border-white/30 text-white hover:text-oxblood-900 text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50 transition-colors"
                                >
                                    {busyPortal ? 'Opening Portal...' : 'Manage Subscription'}
                                </button>
                            )}
                        </div>

                        {(billing?.rateLimit?.hourly || billing?.rateLimit?.weekly) ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                                <QuotaProgressBar
                                    title="Messages — Hourly"
                                    subLabel="Resets at top of UTC hour (:00)"
                                    windowData={billing?.rateLimit?.hourly}
                                    nowMs={nowMs}
                                    barColorClass="bg-white"
                                />
                                <QuotaProgressBar
                                    title="Messages — Weekly"
                                    subLabel="Resets Monday 00:00 UTC"
                                    windowData={billing?.rateLimit?.weekly}
                                    nowMs={nowMs}
                                    barColorClass="bg-amber-300"
                                />
                            </div>
                        ) : (
                            <div className="text-xs text-oxblood-200 bg-oxblood-900/70 border border-white/15 rounded-xl p-3">
                                Your current role has unlimited mentoring message quotas enabled.
                            </div>
                        )}
                    </div>

                    {/* Interval Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs font-bold uppercase tracking-wider text-white">
                            Available Plans (NZD)
                        </div>
                        <div className="inline-flex items-center p-1 rounded-xl bg-oxblood-950 border border-white/15 text-xs font-bold">
                            <button
                                onClick={() => setBillingInterval('month')}
                                className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                                    interval === 'month' ? 'bg-white text-oxblood-900' : 'text-oxblood-200 hover:text-white'
                                }`}
                            >
                                Monthly
                            </button>
                            <button
                                onClick={() => setBillingInterval('year')}
                                className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                                    interval === 'year' ? 'bg-white text-oxblood-900' : 'text-oxblood-200 hover:text-white'
                                }`}
                            >
                                <span>Annual</span>
                                <span className={`text-[10px] px-1.5 py-0.5 rounded font-black uppercase ${
                                    interval === 'year'
                                        ? 'bg-oxblood-900 text-white'
                                        : 'bg-emerald-950 text-emerald-300 border border-emerald-400/40'
                                }`}>
                                    2 Months Free
                                </span>
                            </button>
                        </div>
                    </div>

                    {!polarConfigured && (
                        <div className="p-3.5 rounded-xl bg-amber-950/45 border border-amber-400/45 text-amber-100 text-xs">
                            Polar checkout keys (<span className="font-mono">POLAR_ACCESS_TOKEN</span> &amp; <span className="font-mono">POLAR_PRODUCT_MEMBER_MONTHLY/ANNUAL</span>) are not configured in <span className="font-mono">.env</span> yet. Free &amp; Member quotas are ready and checkout will activate once keys are set.
                        </div>
                    )}

                    {/* 2-Card Tier Comparison */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {plans.map(plan => {
                            const isCurrent = role === plan.id;
                            const isPaid = plan.id === 'member';
                            const isAvailable = interval === 'year' ? plan.annualAvailable : plan.monthlyAvailable;
                            const priceText = !isPaid
                                ? 'NZD $0'
                                : interval === 'year'
                                    ? `NZD $${plan.annualNzd} / yr`
                                    : `NZD $${plan.monthlyNzd} / mo`;

                            return (
                                <div
                                    key={plan.id}
                                    className={`rounded-2xl border p-5 flex flex-col justify-between transition-all ${
                                        isCurrent
                                            ? 'bg-oxblood-850/90 border-white/55 shadow-[0_0_24px_rgba(255,255,255,0.08)]'
                                            : isPaid
                                            ? 'bg-oxblood-950/85 border-amber-300/40'
                                            : 'bg-oxblood-950/70 border-white/15'
                                    }`}
                                >
                                    <div className="space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="text-sm font-black uppercase tracking-wider text-white">
                                                    {plan.label}
                                                </div>
                                                <div className={`text-2xl font-black mt-1 ${isPaid ? 'text-amber-300' : 'text-white'}`}>
                                                    {priceText}
                                                </div>
                                            </div>
                                            {isCurrent && (
                                                <span className="px-2.5 py-0.5 rounded-full bg-white text-oxblood-900 border border-white text-[10px] font-black uppercase">
                                                    Active
                                                </span>
                                            )}
                                        </div>

                                        <p className="text-xs text-oxblood-200 leading-relaxed">
                                            {plan.tagline}
                                        </p>

                                        <ul className="space-y-2 text-xs text-oxblood-100 pt-3 border-t border-white/15">
                                            <li className="flex justify-between gap-2">
                                                <span className="text-oxblood-300">Study Threads</span>
                                                <span className="font-bold text-white">{plan.maxThreads} active</span>
                                            </li>
                                            <li className="flex justify-between gap-2">
                                                <span className="text-oxblood-300">Hourly Allowance</span>
                                                <span className="font-bold text-white">{plan.maxTurnsPerHour} msgs / hr</span>
                                            </li>
                                            <li className="flex justify-between gap-2">
                                                <span className="text-oxblood-300">Weekly Allowance</span>
                                                <span className="font-bold text-emerald-300">{plan.maxTurnsPerWeek} msgs / wk</span>
                                            </li>
                                            <li className="flex justify-between gap-2">
                                                <span className="text-oxblood-300">Cross-Thread Memory &amp; Awards</span>
                                                <span className="font-bold text-amber-300">Included</span>
                                            </li>
                                        </ul>
                                    </div>

                                    <div className="pt-5 mt-5 border-t border-white/15">
                                        {isPaid ? (
                                            <button
                                                onClick={() => handleSubscribe(plan.id)}
                                                disabled={isCurrent || !polarConfigured || !isAvailable || Boolean(busyTier)}
                                                className={`w-full py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                                                    isCurrent
                                                        ? 'bg-oxblood-900 border border-white/30 text-white cursor-default'
                                                        : (!polarConfigured || !isAvailable)
                                                        ? 'bg-oxblood-900 border border-white/15 text-oxblood-300/60 cursor-not-allowed'
                                                        : 'bg-white hover:bg-oxblood-100 text-oxblood-900 shadow-[0_0_16px_rgba(255,255,255,0.18)] cursor-pointer'
                                                }`}
                                            >
                                                {busyTier === plan.id
                                                    ? 'Redirecting...'
                                                    : isCurrent
                                                    ? 'Current Plan'
                                                    : (!polarConfigured || !isAvailable)
                                                    ? 'Checkout Setup Pending'
                                                    : 'Upgrade to Member Access'}
                                            </button>
                                        ) : (
                                            <div className="w-full py-2.5 px-4 rounded-xl text-center text-xs font-bold uppercase tracking-wider bg-oxblood-900/75 border border-white/15 text-oxblood-200">
                                                {isCurrent ? 'Current Plan' : 'Starter Tier'}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <p className="text-[11px] text-oxblood-300 leading-relaxed">
                        This modest fee acts as a sustainability and gatekeeping measure. Payments and GST/VAT are securely handled by <strong className="text-white">Polar.sh</strong>. If you cancel, your conversation threads, study notes, and earned awards are <strong className="text-white">never deleted</strong>.
                    </p>
                </>
            )}
        </div>
    );
}
