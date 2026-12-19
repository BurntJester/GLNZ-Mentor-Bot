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

function QuotaProgressBar({ title, subLabel, windowData, nowMs, barColorClass = 'bg-sky-500' }) {
    if (!windowData) return null;
    const { used, max, remaining, resetAt } = windowData;
    const pct = max > 0 ? Math.min(100, Math.round((remaining / max) * 100)) : 0;
    return (
        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
                <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-300">{title}</div>
                    <div className="text-[10px] text-neutral-500">{subLabel}</div>
                </div>
                <div className="text-right font-mono">
                    <div className={`text-xs font-black ${remaining === 0 ? 'text-amber-400' : 'text-neutral-100'}`}>
                        {remaining} / {max} left
                    </div>
                    <div className="text-[10px] text-neutral-500">
                        {used} used · Resets in <span className="text-amber-400 font-semibold">{formatCountdown(resetAt, nowMs)}</span>
                    </div>
                </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-neutral-900 overflow-hidden border border-neutral-800">
                <div
                    className={`h-full transition-all duration-300 ${remaining === 0 ? 'bg-amber-500' : barColorClass}`}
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
                    <h3 className="text-lg md:text-2xl font-bold text-neutral-100">Membership &amp; Quotas</h3>
                    <p className="text-xs text-neutral-400 mt-1">
                        Hourly message limits reset at the top of every UTC hour (<span className="font-mono text-neutral-300">:00 UTC</span>); weekly limits reset <span className="font-mono text-neutral-300">Monday 00:00 UTC</span>.
                    </p>
                </div>
                <button
                    onClick={handleManualSync}
                    disabled={busySync || loading}
                    className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-xs font-bold text-sky-400 cursor-pointer disabled:opacity-50"
                >
                    {busySync ? 'Syncing...' : 'Refresh Status'}
                </button>
            </div>

            {checkoutSuccess && (
                <div className="p-4 rounded-xl bg-emerald-950/50 border border-emerald-500/50 text-emerald-200 text-xs flex items-center gap-3">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 font-black uppercase text-[10px]">
                        Success
                    </span>
                    <span>Your Polar checkout completed and your Member Access plan is active!</span>
                </div>
            )}

            {errorMsg && (
                <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-700/60 text-red-200 text-xs">
                    {errorMsg}
                </div>
            )}

            {loading && !billing ? (
                <div className="py-16 text-center text-xs text-neutral-500">
                    Loading membership status &amp; quotas...
                </div>
            ) : (
                <>
                    {/* Current Plan Card */}
                    <div className="bg-neutral-950/70 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="space-y-1">
                                <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                                    Current Plan
                                </div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="text-base sm:text-lg font-black text-white">
                                        {limits?.label || role.toUpperCase()}
                                    </span>
                                    {sub?.status && sub.status !== 'none' && (
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                            sub.cancel_at_period_end
                                                ? 'bg-amber-950/60 text-amber-300 border-amber-500/50'
                                                : (sub.status === 'active' || sub.status === 'trialing')
                                                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                                                : 'bg-neutral-900 text-neutral-400 border-neutral-700'
                                        }`}>
                                            {sub.cancel_at_period_end ? 'Cancels at Period End' : sub.status}
                                        </span>
                                    )}
                                </div>
                                {sub?.current_period_end && (sub.status === 'active' || sub.status === 'trialing') && (
                                    <div className="text-[11px] text-neutral-400">
                                        {sub.cancel_at_period_end ? 'Access remains active until' : 'Next renewal'}:{' '}
                                        <span className="text-neutral-200 font-semibold">
                                            {new Date(sub.current_period_end).toLocaleDateString()}
                                        </span>
                                    </div>
                                )}
                            </div>

                            {hasPolarSub && polarConfigured && (
                                <button
                                    onClick={handleOpenPortal}
                                    disabled={busyPortal}
                                    className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-sky-600/50 text-sky-300 text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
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
                                    barColorClass="bg-sky-500"
                                />
                                <QuotaProgressBar
                                    title="Messages — Weekly"
                                    subLabel="Resets Monday 00:00 UTC"
                                    windowData={billing?.rateLimit?.weekly}
                                    nowMs={nowMs}
                                    barColorClass="bg-emerald-500"
                                />
                            </div>
                        ) : (
                            <div className="text-xs text-neutral-400 bg-neutral-900/60 border border-neutral-800 rounded-xl p-3">
                                Your current role has unlimited mentoring message quotas enabled.
                            </div>
                        )}
                    </div>

                    {/* Interval Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                            Available Plans (NZD)
                        </div>
                        <div className="inline-flex items-center p-1 rounded-xl bg-neutral-950 border border-neutral-800 text-xs font-bold">
                            <button
                                onClick={() => setBillingInterval('month')}
                                className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                                    interval === 'month' ? 'bg-sky-600 text-white' : 'text-neutral-400 hover:text-neutral-200'
                                }`}
                            >
                                Monthly
                            </button>
                            <button
                                onClick={() => setBillingInterval('year')}
                                className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                                    interval === 'year' ? 'bg-sky-600 text-white' : 'text-neutral-400 hover:text-neutral-200'
                                }`}
                            >
                                <span>Annual</span>
                                <span className={`text-[10px] px-1.5 py-0.5 rounded font-black uppercase ${
                                    interval === 'year'
                                        ? 'bg-sky-800 text-sky-100'
                                        : 'bg-emerald-950 text-emerald-400 border border-emerald-700/50'
                                }`}>
                                    2 Months Free
                                </span>
                            </button>
                        </div>
                    </div>

                    {!polarConfigured && (
                        <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-700/50 text-amber-200 text-xs">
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
                                            ? 'bg-sky-950/25 border-sky-500/70 shadow-[0_0_20px_rgba(14,165,233,0.12)]'
                                            : isPaid
                                            ? 'bg-neutral-950/85 border-amber-600/40'
                                            : 'bg-neutral-950/60 border-neutral-800'
                                    }`}
                                >
                                    <div className="space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="text-sm font-black uppercase tracking-wider text-neutral-100">
                                                    {plan.label}
                                                </div>
                                                <div className={`text-2xl font-black mt-1 ${isPaid ? 'text-amber-400' : 'text-sky-400'}`}>
                                                    {priceText}
                                                </div>
                                            </div>
                                            {isCurrent && (
                                                <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-500/50 text-sky-300 text-[10px] font-black uppercase">
                                                    Active
                                                </span>
                                            )}
                                        </div>

                                        <p className="text-xs text-neutral-400 leading-relaxed">
                                            {plan.tagline}
                                        </p>

                                        <ul className="space-y-2 text-xs text-neutral-300 pt-3 border-t border-neutral-800/80">
                                            <li className="flex justify-between gap-2">
                                                <span className="text-neutral-500">Study Threads</span>
                                                <span className="font-bold text-neutral-100">{plan.maxThreads} active</span>
                                            </li>
                                            <li className="flex justify-between gap-2">
                                                <span className="text-neutral-500">Hourly Allowance</span>
                                                <span className="font-bold text-sky-300">{plan.maxTurnsPerHour} msgs / hr</span>
                                            </li>
                                            <li className="flex justify-between gap-2">
                                                <span className="text-neutral-500">Weekly Allowance</span>
                                                <span className="font-bold text-emerald-300">{plan.maxTurnsPerWeek} msgs / wk</span>
                                            </li>
                                            <li className="flex justify-between gap-2">
                                                <span className="text-neutral-500">Cross-Thread Memory &amp; Awards</span>
                                                <span className="font-bold text-amber-300">Included</span>
                                            </li>
                                        </ul>
                                    </div>

                                    <div className="pt-5 mt-5 border-t border-neutral-800/60">
                                        {isPaid ? (
                                            <button
                                                onClick={() => handleSubscribe(plan.id)}
                                                disabled={isCurrent || !polarConfigured || !isAvailable || Boolean(busyTier)}
                                                className={`w-full py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                                                    isCurrent
                                                        ? 'bg-neutral-900 border border-sky-700/50 text-sky-400 cursor-default'
                                                        : (!polarConfigured || !isAvailable)
                                                        ? 'bg-neutral-900 border border-neutral-800 text-neutral-500 cursor-not-allowed'
                                                        : 'bg-amber-600 hover:bg-amber-500 text-white shadow-[0_0_14px_rgba(217,119,6,0.28)] cursor-pointer'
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
                                            <div className="w-full py-2.5 px-4 rounded-xl text-center text-xs font-bold uppercase tracking-wider bg-neutral-900/70 border border-neutral-800 text-neutral-400">
                                                {isCurrent ? 'Current Plan' : 'Starter Tier'}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <p className="text-[11px] text-neutral-500 leading-relaxed">
                        This modest fee acts as a sustainability and gatekeeping measure. Payments and GST/VAT are securely handled by <strong className="text-neutral-300">Polar.sh</strong>. If you cancel, your conversation threads, study notes, and earned awards are <strong className="text-neutral-300">never deleted</strong>.
                    </p>
                </>
            )}
        </div>
    );
}
