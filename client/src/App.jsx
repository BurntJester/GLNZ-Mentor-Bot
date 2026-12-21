import { useState, useEffect } from 'react';
import { Show, SignIn, SignUp, useAuth, useUser, useClerk } from "@clerk/react";
import TopHeader from './components/TopHeader';
import GlobalProfileModal from './components/GlobalProfileModal';
import MentorInterface from './components/MentorInterface';
import TermsModal from './components/TermsModal';
import AdminModerationModal from './components/AdminModerationModal';
import MilestoneModal from './components/MilestoneModal';
import logoOutline from './assets/logo-outline.png';
import logoFilled from './assets/logo-filled.png';
import { api } from './api';

export default function App() {
    const [activeThreadId, setActiveThreadId] = useState(null);
    const [isDashboardOpen, setIsDashboardOpen] = useState(false);
    const [dashboardTab, setDashboardTab] = useState('profile');
    const [isModerationModalOpen, setIsModerationModalOpen] = useState(false);
    const [settingsNonce, setSettingsNonce] = useState(0);

    const [tosAccepted, setTosAccepted] = useState(false);
    const [tosLoading, setTosLoading] = useState(true);
    const [tosMeta, setTosMeta] = useState({ version: '1.0', previouslyAcceptedVersion: null, needsReacceptance: false });
    const [banInfo, setBanInfo] = useState(null);
    const [serverRole, setServerRole] = useState(null);
    const [checkoutSuccess, setCheckoutSuccess] = useState(false);

    // Optional pending award modal triggered directly from Dashboard
    const [dashboardPendingAward, setDashboardPendingAward] = useState(null);
    const [resolvingDashAward, setResolvingDashAward] = useState(false);
    const [dashAwardError, setDashAwardError] = useState('');

    const [authMode, setAuthMode] = useState(() => {
        if (typeof window === 'undefined') return 'sign-in';
        const mode = new URLSearchParams(window.location.search).get('mode');
        return mode === 'sign-up' ? 'sign-up' : 'sign-in';
    });

    const { userId, getToken } = useAuth();
    const { user } = useUser();
    const { signOut } = useClerk();

    const appBase = typeof window !== 'undefined' && /^\/mentor(\/|$)/i.test(window.location.pathname) ? '/mentor/' : '/';
    const isAdmin = (serverRole || user?.publicMetadata?.role || '').toLowerCase() === 'admin';

    useEffect(() => {
        api.setTokenGetter(getToken);
    }, [getToken]);

    useEffect(() => {
        let cancelled = false;
        if (!userId) {
            setTosAccepted(false);
            setTosMeta({ version: '1.0', previouslyAcceptedVersion: null, needsReacceptance: false });
            setBanInfo(null);
            setTosLoading(false);
            return;
        }
        setTosLoading(true);
        api.getTermsStatus()
            .then(async (data) => {
                if (cancelled) return;
                setTosAccepted(Boolean(data?.accepted));
                setTosMeta({
                    version: data?.version || '1.0',
                    previouslyAcceptedVersion: data?.previouslyAcceptedVersion || null,
                    needsReacceptance: Boolean(data?.needsReacceptance)
                });
                setBanInfo(data?.banInfo || null);
                if (data?.role) setServerRole(data.role);

                if (typeof window !== 'undefined') {
                    const params = new URLSearchParams(window.location.search);
                    if (params.get('checkout') === 'success') {
                        try {
                            const syncRes = await api.syncBillingStatus();
                            if (!cancelled && syncRes?.role) setServerRole(syncRes.role);
                        } catch (syncErr) {
                            console.error('Failed to sync Polar checkout:', syncErr);
                        }
                        if (!cancelled) {
                            setCheckoutSuccess(true);
                            setDashboardTab('subscription');
                            setIsDashboardOpen(true);
                            params.delete('checkout');
                            params.delete('checkout_id');
                            const nextSearch = params.toString();
                            const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash || ''}`;
                            window.history.replaceState({}, '', cleanUrl);
                        }
                    }
                }

                if (!cancelled) setTosLoading(false);
            })
            .catch(err => {
                console.error('Failed to check Terms status:', err);
                if (!cancelled) {
                    setTosAccepted(false);
                    setTosLoading(false);
                }
            });
        return () => { cancelled = true; };
    }, [userId]);

    const handleSelectThread = (tid) => {
        setActiveThreadId(tid);
        setIsDashboardOpen(false);
    };

    const handleSwitchAuthMode = (mode) => {
        const nextMode = mode === 'sign-up' ? 'sign-up' : 'sign-in';
        setAuthMode(nextMode);
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            params.delete('mode');
            const nextSearch = params.toString();
            const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
            window.history.replaceState({}, '', cleanUrl);
        }
    };

    const openDashboard = (tab = 'profile') => {
        setDashboardTab(tab);
        setIsDashboardOpen(true);
    };

    const handleResolveDashAward = async (payload) => {
        if (resolvingDashAward) return;
        setResolvingDashAward(true);
        setDashAwardError('');
        try {
            const res = await api.resolveAward({ ...payload, threadId: activeThreadId });
            if (res?.success) {
                setDashboardPendingAward(null);
            }
        } catch (err) {
            setDashAwardError(err.message || 'Failed to resolve award.');
        } finally {
            setResolvingDashAward(false);
        }
    };

    return (
        <div className="h-full w-full flex bg-neutral-950 text-neutral-100 font-sans selection:bg-oxblood-700 selection:text-white overflow-hidden relative">
            <Show when="signed-out">
                <div className="flex-1 h-full w-full overflow-y-auto bg-oxblood-900 bg-[radial-gradient(ellipse_at_top,_rgba(128,24,34,0.42)_0%,_rgba(64,7,12,1)_58%,_rgba(38,4,7,1)_100%)] flex p-4 sm:p-6 lg:p-12">
                    <div className="m-auto w-full max-w-5xl flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-6 lg:gap-12">
                        <div className="flex flex-col items-center justify-center text-center lg:flex-1">
                            <img
                                src={logoOutline}
                                alt="Masonic Advisor"
                                className="w-36 h-36 sm:w-44 sm:h-44 lg:w-64 lg:h-64 object-contain drop-shadow-[0_0_28px_rgba(255,255,255,0.2)] mb-4 lg:mb-6 select-none"
                            />
                            <h1 className="text-2xl lg:text-5xl font-black text-white tracking-[0.14em] uppercase">
                                Masonic Advisor
                            </h1>
                            <div className="w-16 h-px bg-white/30 mt-4"></div>
                            <p className="text-xs lg:text-sm text-oxblood-200 max-w-sm mt-3 leading-relaxed">
                                An independent AI mentoring and study companion for members of the Grand Lodge of New Zealand.
                            </p>
                        </div>

                        <div className="flex flex-col items-center justify-center lg:flex-1 lg:items-end gap-4 w-full max-w-md mx-auto lg:mx-0">
                            <div className="inline-flex w-full max-w-[380px] p-1 rounded-xl bg-neutral-950/60 border border-white/15 shadow-inner">
                                <button
                                    type="button"
                                    onClick={() => handleSwitchAuthMode('sign-in')}
                                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                                        authMode === 'sign-in'
                                            ? 'bg-white text-oxblood-900 shadow-md'
                                            : 'text-oxblood-200 hover:text-white'
                                    }`}
                                >
                                    Sign In
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleSwitchAuthMode('sign-up')}
                                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                                        authMode === 'sign-up'
                                            ? 'bg-white text-oxblood-900 shadow-md'
                                            : 'text-oxblood-200 hover:text-white'
                                    }`}
                                >
                                    Create Account
                                </button>
                            </div>

                            {authMode === 'sign-in' ? (
                                <SignIn
                                    key="clerk-sign-in"
                                    routing="hash"
                                    withSignUp={true}
                                    signUpUrl={`${appBase}?mode=sign-up`}
                                    fallbackRedirectUrl={appBase}
                                    forceRedirectUrl={appBase}
                                    signUpFallbackRedirectUrl={appBase}
                                    signUpForceRedirectUrl={appBase}
                                />
                            ) : (
                                <SignUp
                                    key="clerk-sign-up"
                                    routing="hash"
                                    signInUrl={`${appBase}?mode=sign-in`}
                                    fallbackRedirectUrl={appBase}
                                    forceRedirectUrl={appBase}
                                    signInFallbackRedirectUrl={appBase}
                                    signInForceRedirectUrl={appBase}
                                />
                            )}

                            <div className="flex items-center justify-center gap-4 text-[11px] text-oxblood-300 pt-1">
                                <a href={`${appBase}privacy`} target="_blank" rel="noopener noreferrer" className="hover:text-white underline transition-colors">
                                    Privacy Policy
                                </a>
                                <span>•</span>
                                <a href={`${appBase}terms`} target="_blank" rel="noopener noreferrer" className="hover:text-white underline transition-colors">
                                    Terms of Service
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </Show>

            <Show when="signed-in">
                {tosLoading ? (
                    <div className="flex-1 flex flex-col items-center justify-center bg-neutral-950 text-neutral-300 text-xs uppercase tracking-widest gap-3">
                        <div className="w-11 h-11 rounded-xl bg-oxblood-900 border border-oxblood-600/70 p-2 flex items-center justify-center shadow-lg animate-pulse">
                            <img src={logoFilled} alt="GLNZ Freemason Mentor" className="w-full h-full object-contain" />
                        </div>
                        <span>Verifying Account Status...</span>
                    </div>
                ) : banInfo ? (
                    <div className="flex-1 flex flex-col items-center justify-center bg-neutral-950 p-6 text-center">
                        <div className="max-w-lg w-full bg-neutral-900 border border-rose-500/50 rounded-2xl p-6 shadow-2xl space-y-4">
                            <div className="w-12 h-12 mx-auto rounded-xl bg-rose-900/50 border border-rose-400/50 flex items-center justify-center text-rose-200 font-black text-xl">
                                !
                            </div>
                            <h2 className="text-lg font-bold text-rose-200 uppercase tracking-wider">
                                Account {banInfo.status === 'perm_banned' ? 'Permanently Terminated' : 'Temporarily Suspended'}
                            </h2>
                            <p className="text-xs text-neutral-200 leading-relaxed">
                                Your account access has been restricted due to a message flagged under our Terms &amp; Conditions of Use.
                            </p>
                            <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-left space-y-1">
                                <div><span className="text-neutral-400">Reason:</span> <span className="text-rose-200 font-semibold">{banInfo.reason || 'Policy violation'}</span></div>
                                <div><span className="text-neutral-400">Incident Reference ID:</span> <span className="text-white font-mono font-bold">#{banInfo.incident_id || 'N/A'}</span></div>
                            </div>
                            <p className="text-xs text-neutral-400 leading-relaxed">
                                If you believe a mistake has been made, please email{' '}
                                <a href={`mailto:info@stormforge.industries?subject=GLNZ Mentor Appeal - Incident %23${banInfo.incident_id || ''}`} className="text-white underline hover:text-oxblood-200 font-semibold">
                                    info@stormforge.industries
                                </a>{' '}
                                with your Incident Reference ID.
                            </p>
                            <button
                                onClick={() => signOut({ redirectUrl: appBase })}
                                className="px-5 py-2 rounded-xl bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
                            >
                                Sign Out
                            </button>
                        </div>
                    </div>
                ) : !tosAccepted ? (
                    <TermsModal
                        version={tosMeta.version}
                        previouslyAcceptedVersion={tosMeta.previouslyAcceptedVersion}
                        isUpdate={tosMeta.needsReacceptance}
                        onAccepted={() => {
                            setTosAccepted(true);
                            setTosMeta(prev => ({
                                ...prev,
                                needsReacceptance: false,
                                previouslyAcceptedVersion: prev.version
                            }));
                        }}
                    />
                ) : (
                    <>
                        <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative bg-neutral-950">
                            <TopHeader
                                onOpenDashboard={() => openDashboard('profile')}
                                isAdmin={isAdmin}
                                onOpenModeration={() => setIsModerationModalOpen(true)}
                            />
                            <div className="flex-1 flex overflow-hidden relative">
                                <div className="absolute inset-0 z-0">
                                    {activeThreadId ? (
                                        <MentorInterface
                                            threadId={activeThreadId}
                                            onSelectThread={handleSelectThread}
                                            onOpenDashboard={() => openDashboard('profile')}
                                            onOpenProfile={() => openDashboard('profile')}
                                            onOpenCalendar={() => openDashboard('calendar')}
                                            onOpenStyle={() => openDashboard('style')}
                                            onOpenAwards={() => openDashboard('awards')}
                                            onOpenSubscription={() => openDashboard('subscription')}
                                            onAccountBanned={(info) => setBanInfo(info)}
                                            externalSettingsNonce={settingsNonce}
                                        />
                                    ) : (
                                        <GlobalProfileModal
                                            key={`home-${dashboardTab}-${checkoutSuccess ? 'paid' : 'std'}`}
                                            userId={userId}
                                            initialTab={dashboardTab}
                                            checkoutSuccess={checkoutSuccess}
                                            onRoleSynced={(newRole) => { if (newRole) setServerRole(newRole); }}
                                            onSelectThread={handleSelectThread}
                                            onThreadCreated={handleSelectThread}
                                            onThreadDeleted={(tid) => {
                                                if (Number(tid) === Number(activeThreadId)) setActiveThreadId(null);
                                            }}
                                            onSettingsSaved={() => setSettingsNonce(n => n + 1)}
                                            onOpenPendingAward={(award) => setDashboardPendingAward(award)}
                                        />
                                    )}
                                </div>
                            </div>
                        </div>

                        {isDashboardOpen && activeThreadId && (
                            <GlobalProfileModal
                                key={`modal-${dashboardTab}-${activeThreadId}-${checkoutSuccess ? 'paid' : 'std'}`}
                                userId={userId}
                                initialTab={dashboardTab}
                                checkoutSuccess={checkoutSuccess}
                                onRoleSynced={(newRole) => { if (newRole) setServerRole(newRole); }}
                                onClose={() => setIsDashboardOpen(false)}
                                onSelectThread={handleSelectThread}
                                onThreadCreated={handleSelectThread}
                                onThreadDeleted={(tid) => {
                                    if (Number(tid) === Number(activeThreadId)) {
                                        setActiveThreadId(null);
                                        setIsDashboardOpen(false);
                                    }
                                }}
                                onSettingsSaved={() => setSettingsNonce(n => n + 1)}
                                onOpenPendingAward={(award) => {
                                    setIsDashboardOpen(false);
                                    setDashboardPendingAward(award);
                                }}
                            />
                        )}

                        {isModerationModalOpen && isAdmin && (
                            <AdminModerationModal onClose={() => setIsModerationModalOpen(false)} />
                        )}

                        <MilestoneModal
                            milestone={dashboardPendingAward}
                            isOpen={Boolean(dashboardPendingAward)}
                            isSubmitting={resolvingDashAward}
                            error={dashAwardError}
                            onClose={() => setDashboardPendingAward(null)}
                            onResolve={handleResolveDashAward}
                        />
                    </>
                )}
            </Show>
        </div>
    );
}
