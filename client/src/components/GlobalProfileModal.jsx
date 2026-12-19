import { useState, useEffect } from 'react';
import { UserProfile, UserButton } from "@clerk/react";
import { api } from '../api';
import SubscriptionPanel from './SubscriptionPanel';

const SLIDER_DEFS = [
    {
        key: 'slider_length',
        label: 'Response Length',
        leftLabel: 'Concise',
        rightLabel: 'Detailed',
        description: 'Controls whether replies are brief takeaways or expansive explanations.'
    },
    {
        key: 'slider_prose',
        label: 'Voice & Prose',
        leftLabel: 'Plain & Modern',
        rightLabel: 'Traditional & Reflective',
        description: 'Shifts between crisp contemporary English and dignified Craft cadence.'
    },
    {
        key: 'slider_depth',
        label: 'Study Depth',
        leftLabel: 'Practical & Intro',
        rightLabel: 'Deep & Philosophical',
        description: 'Balances everyday Lodge takeaways with symbolic and historical inquiry.'
    },
    {
        key: 'slider_tone',
        label: 'Guidance Style',
        leftLabel: 'Warm & Encouraging',
        rightLabel: 'Direct & Socratic',
        description: 'Adjusts between supportive explanations and probing Socratic questions.'
    }
];

const DEFAULT_MASONIC_STAGES = [
    { key: 'public', label: 'Prospective / General', rank: 0 },
    { key: 'ea', label: 'Entered Apprentice', rank: 1 },
    { key: 'fc', label: 'Fellowcraft Mason', rank: 2 },
    { key: 'mm', label: 'Master Mason', rank: 3 },
    { key: 'mark', label: 'Mark Master Mason', rank: 4 },
    { key: 'excellent', label: 'Excellent Master', rank: 5 },
    { key: 'royal_arch', label: 'Royal Arch Mason', rank: 6 }
];

function extractModelReplyText(rawText) {
    try {
        const parsed = JSON.parse(rawText);
        if (parsed && typeof parsed.reply === 'string') return parsed.reply;
    } catch {}
    return rawText;
}

export default function GlobalProfileModal({
    userId,
    onClose,
    onSelectThread,
    onThreadCreated,
    onThreadDeleted,
    onSettingsSaved = null,
    onOpenPendingAward = null,
    initialTab = 'account',
    checkoutSuccess = false,
    onRoleSynced = null
}) {
    const [threads, setThreads] = useState([]);
    const [userLimits, setUserLimits] = useState(null);
    const [userRole, setUserRole] = useState('free');
    const [selectedTab, setSelectedTab] = useState(initialTab || 'account'); // 'account', 'style', 'awards', 'subscription', or thread ID
    const [isLoading, setIsLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState('');
    const [selectedThreadDetails, setSelectedThreadDetails] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isCreating, setIsCreating] = useState(false);
    const [threadsOpen, setThreadsOpen] = useState(true);
    const [mobileDetailOpen, setMobileDetailOpen] = useState(
        () => Boolean(initialTab && initialTab !== 'account')
    );

    // Central Mentor Style settings
    const [sliders, setSliders] = useState({
        slider_length: 0,
        slider_prose: 0,
        slider_depth: 0,
        slider_tone: 0
    });
    const [masonicStage, setMasonicStage] = useState('public');
    const [masonicStages, setMasonicStages] = useState(DEFAULT_MASONIC_STAGES);
    const [savingSliders, setSavingSliders] = useState(false);
    const [sliderSavedMsg, setSliderSavedMsg] = useState('');

    // Awards state
    const [awards, setAwards] = useState([]);
    const [pendingMilestone, setPendingMilestone] = useState(null);
    const [eligibility, setEligibility] = useState(null);

    const handleSelectTab = (tab) => {
        setSelectedTab(tab);
        setMobileDetailOpen(true);
    };

    useEffect(() => {
        if (!mobileDetailOpen) return undefined;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') setMobileDetailOpen(false);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [mobileDetailOpen]);

    const loadDashboard = async () => {
        if (!userId) return;
        setIsLoading(true);
        setErrorMessage('');
        try {
            const [threadsRes, awardsRes] = await Promise.all([
                api.getThreads(),
                api.getAwards()
            ]);
            if (threadsRes?.success) {
                setThreads(threadsRes.threads || []);
                if (threadsRes.limits) setUserLimits(threadsRes.limits);
                if (threadsRes.role) setUserRole(threadsRes.role);
                if (threadsRes.settings) {
                    setSliders({
                        slider_length: Number(threadsRes.settings.slider_length) || 0,
                        slider_prose: Number(threadsRes.settings.slider_prose) || 0,
                        slider_depth: Number(threadsRes.settings.slider_depth) || 0,
                        slider_tone: Number(threadsRes.settings.slider_tone) || 0
                    });
                    setMasonicStage(threadsRes.settings.masonic_stage || 'public');
                }
                if (Array.isArray(threadsRes.masonicStages) && threadsRes.masonicStages.length > 0) {
                    setMasonicStages(threadsRes.masonicStages);
                }
            }
            if (awardsRes?.success) {
                setAwards(awardsRes.awards || []);
                setPendingMilestone(awardsRes.pendingMilestone || null);
                setEligibility(awardsRes.eligibility || null);
            }
        } catch (err) {
            console.error(err);
            setErrorMessage(err.message || 'Failed to load dashboard data.');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadDashboard();
    }, [userId]);

    useEffect(() => {
        if (
            selectedTab !== 'account' &&
            selectedTab !== 'style' &&
            selectedTab !== 'awards' &&
            selectedTab !== 'subscription'
        ) {
            setSelectedThreadDetails(null);
            api.loadThread(selectedTab)
                .then(data => {
                    if (data?.success) {
                        setSelectedThreadDetails({
                            ...data.thread,
                            history: data.history || []
                        });
                    }
                })
                .catch(console.error);
        }
    }, [selectedTab]);

    const handleNewConversation = async () => {
        if (isCreating) return;
        setIsCreating(true);
        setErrorMessage('');
        try {
            const res = await api.createThread('New Conversation');
            if (res?.success && res.thread) {
                setThreads(prev => [res.thread, ...prev]);
                if (onThreadCreated) onThreadCreated(res.thread.id);
                else if (onSelectThread) onSelectThread(res.thread.id);
            }
        } catch (err) {
            setErrorMessage(err.message || 'Could not start a new conversation.');
        } finally {
            setIsCreating(false);
        }
    };

    const handleDeleteThread = async () => {
        if (!selectedThreadDetails || isDeleting) return;
        const title = selectedThreadDetails.title || `Conversation #${selectedThreadDetails.id}`;
        const confirmed = window.confirm(`Delete "${title}"? This removes the thread from your list. This cannot be undone.`);
        if (!confirmed) return;

        const tid = selectedThreadDetails.id;
        setIsDeleting(true);
        try {
            await api.deleteThread(tid);
            setThreads(prev => prev.filter(t => t.id !== tid));
            setSelectedThreadDetails(null);
            setSelectedTab('account');
            setMobileDetailOpen(false);
            if (onThreadDeleted) onThreadDeleted(tid);
        } catch (err) {
            console.error(err);
            alert('Failed to delete conversation. Please try again.');
        } finally {
            setIsDeleting(false);
        }
    };

    const handleSaveSliders = async () => {
        if (savingSliders) return;
        setSavingSliders(true);
        setSliderSavedMsg('');
        try {
            const res = await api.updateSettings({ ...sliders, masonic_stage: masonicStage });
            if (res?.success) {
                if (res.settings?.masonic_stage) {
                    setMasonicStage(res.settings.masonic_stage);
                }
                setSliderSavedMsg('Saved! These preferences now apply across all conversation threads.');
                if (onSettingsSaved) onSettingsSaved(res.settings);
                setTimeout(() => setSliderSavedMsg(''), 4000);
            }
        } catch (err) {
            alert(err.message || 'Failed to save Mentor style settings.');
        } finally {
            setSavingSliders(false);
        }
    };

    const handleExportMarkdown = () => {
        if (!selectedThreadDetails) return;
        const title = selectedThreadDetails.title || 'GLNZ_Mentor_Notes';
        const safeName = title.replace(/[^a-z0-9]+/gi, '_').slice(0, 60);
        let md = `# ${title}\n\n`;
        md += `**Exchanges:** ${selectedThreadDetails.turn_count || 0}\n`;
        md += `**Exported:** ${new Date().toLocaleString()}\n\n---\n\n`;

        if (selectedThreadDetails.notes) {
            md += `## Study Notes\n\n${selectedThreadDetails.notes}\n\n---\n\n`;
        }

        md += `## Conversation Transcript\n\n`;
        (selectedThreadDetails.history || []).forEach(msg => {
            const raw = msg.parts?.[0]?.text || '';
            if (msg.role === 'user') {
                md += `**You:** ${raw}\n\n`;
            } else if (msg.role === 'model') {
                md += `**Mentor:**\n${extractModelReplyText(raw)}\n\n`;
            } else if (msg.role === 'milestone') {
                md += `> *[Milestone]: ${raw}*\n\n`;
            }
        });

        const blob = new Blob([md], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeName}.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const maxThreads = userLimits?.maxThreads ?? null;
    const isAtThreadLimit = Boolean(typeof maxThreads === 'number' && threads.length >= maxThreads);

    const renderThreadDetails = () => {
        if (!selectedThreadDetails) {
            return <div className="p-8 text-neutral-500 italic text-center">Loading conversation details...</div>;
        }
        const modelMsgs = (selectedThreadDetails.history || []).filter(m => m.role === 'model');
        const lastReply = modelMsgs.length > 0
            ? extractModelReplyText(modelMsgs[modelMsgs.length - 1].parts?.[0]?.text || '')
            : 'No Mentor response yet.';

        return (
            <div className="p-4 md:p-8 fade-in h-full flex flex-col relative pb-28 min-w-0">
                <div className={`border-b border-neutral-800 pb-4 mb-5 shrink-0 ${onClose ? 'md:pr-10' : ''}`}>
                    <h3 className="text-xl md:text-2xl font-bold text-sky-400">
                        {selectedThreadDetails.title || 'New Conversation'}
                    </h3>
                    <div className="text-xs text-neutral-500 mt-1">
                        {selectedThreadDetails.turn_count || 0} exchanges · Updated {selectedThreadDetails.updated_at || 'recently'}
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-5 pr-1">
                    <div>
                        <h4 className="font-bold text-neutral-500 uppercase text-[10px] mb-2">Study Notes Preview</h4>
                        <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 text-xs text-neutral-300 max-h-40 overflow-y-auto whitespace-pre-wrap">
                            {selectedThreadDetails.notes || <span className="text-neutral-600 italic">No study notes saved yet.</span>}
                        </div>
                    </div>

                    <div>
                        <h4 className="font-bold text-neutral-500 uppercase text-[10px] mb-2">Last Mentor Reply</h4>
                        <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 text-xs text-neutral-300 max-h-56 overflow-y-auto leading-relaxed whitespace-pre-wrap">
                            {lastReply}
                        </div>
                    </div>
                </div>

                <div className="absolute bottom-0 left-0 w-full bg-neutral-900 border-t border-neutral-800 p-4 md:px-8 flex flex-wrap justify-between items-center gap-3 rounded-b-2xl md:rounded-br-2xl shrink-0">
                    <button
                        onClick={() => onSelectThread && onSelectThread(selectedThreadDetails.id)}
                        className="bg-sky-600 hover:bg-sky-500 text-white text-xs md:text-sm font-bold py-2.5 px-6 rounded-xl transition-colors cursor-pointer shadow-[0_0_15px_rgba(2,132,199,0.3)]"
                    >
                        Resume Conversation ➔
                    </button>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleExportMarkdown}
                            className="text-neutral-300 hover:text-sky-400 text-[10px] font-bold uppercase tracking-wider border border-neutral-800 hover:border-sky-800/60 bg-neutral-950 px-3.5 py-2 rounded-lg transition-colors cursor-pointer"
                        >
                            Export .MD
                        </button>
                        <button
                            onClick={handleDeleteThread}
                            disabled={isDeleting}
                            className="bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold uppercase tracking-wider px-3.5 py-2 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                        >
                            {isDeleting ? 'Deleting...' : 'Delete'}
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    const renderStyleTab = () => {
        const activeStageObj = masonicStages.find(s => s.key === masonicStage) || masonicStages[0];
        return (
        <div className="p-4 md:p-8 h-full overflow-y-auto space-y-6 fade-in">
            <div className={onClose ? 'md:pr-10' : ''}>
                <h3 className="text-lg md:text-2xl font-bold text-neutral-100">Central Mentor Style &amp; Stage</h3>
                <p className="text-xs text-neutral-400 mt-1">
                    Configure your Masonic stage and how your Mentor communicates. These preferences are stored centrally and apply across <strong className="text-neutral-200">every conversation thread</strong>.
                </p>
            </div>

            <div className="bg-neutral-950 border border-amber-500/35 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-amber-400">My Masonic Stage</div>
                        <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">
                            Select your current stage so your Mentor draws from the appropriate GLNZ reference folders (cumulative — higher stages include earlier ones, plus public Constitution &amp; Regulations). Only GLNZ-approved non-secret materials are stored.
                        </p>
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 bg-amber-950/60 border border-amber-500/40 px-2.5 py-1 rounded-full shrink-0">
                        {activeStageObj?.label || 'Prospective / General'}
                    </span>
                </div>

                <select
                    value={masonicStage}
                    onChange={(e) => setMasonicStage(e.target.value)}
                    className="w-full sm:w-auto sm:min-w-[280px] bg-neutral-900 border border-neutral-700 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 outline-none cursor-pointer"
                >
                    {masonicStages.map(stage => (
                        <option key={stage.key} value={stage.key}>
                            {stage.label}
                        </option>
                    ))}
                </select>
            </div>

            <div className="space-y-4">
                {SLIDER_DEFS.map(def => {
                    const value = Number(sliders[def.key]) || 0;
                    return (
                        <div key={def.key} className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <div>
                                    <div className="text-xs font-bold uppercase tracking-wider text-sky-400">{def.label}</div>
                                    <p className="text-[11px] text-neutral-500 mt-0.5">{def.description}</p>
                                </div>
                                <span className="text-xs font-mono font-bold text-neutral-300 bg-neutral-900 border border-neutral-800 px-2.5 py-1 rounded-lg">
                                    {value > 0 ? `+${value}` : value}
                                </span>
                            </div>

                            <input
                                type="range"
                                min={-100}
                                max={100}
                                step={5}
                                value={value}
                                onChange={(e) => setSliders(prev => ({ ...prev, [def.key]: Number(e.target.value) }))}
                                className="w-full accent-sky-500 cursor-pointer"
                            />

                            <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                <span>{def.leftLabel}</span>
                                <span className="text-neutral-600">Balanced (0)</span>
                                <span>{def.rightLabel}</span>
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                    type="button"
                    onClick={() => setSliders({ slider_length: 0, slider_prose: 0, slider_depth: 0, slider_tone: 0 })}
                    className="px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-neutral-200 text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                    Reset to Balanced
                </button>

                <div className="flex items-center gap-3">
                    {sliderSavedMsg && <span className="text-xs text-emerald-400 font-semibold">{sliderSavedMsg}</span>}
                    <button
                        type="button"
                        onClick={handleSaveSliders}
                        disabled={savingSliders}
                        className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black uppercase tracking-wider shadow-[0_0_15px_rgba(2,132,199,0.28)] cursor-pointer disabled:opacity-50"
                    >
                        {savingSliders ? 'Saving...' : 'Save Style & Stage'}
                    </button>
                </div>
            </div>
        </div>
        );
    };

    const renderAwardsTab = () => (
        <div className="p-4 md:p-8 h-full overflow-y-auto space-y-6 fade-in">
            <div className={`flex flex-wrap items-start justify-between gap-3 ${onClose ? 'md:pr-10' : ''}`}>
                <div>
                    <h3 className="text-lg md:text-2xl font-bold text-amber-300">Study Awards &amp; Milestones</h3>
                    <p className="text-xs text-neutral-400 mt-1">
                        Recognition earned across all of your study threads ({eligibility?.totalTurns ?? 0} total mentoring exchanges recorded).
                    </p>
                </div>
            </div>

            {pendingMilestone && (
                <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/60 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <div className="text-[10px] font-black uppercase tracking-wider text-amber-400">
                            Award Waiting
                        </div>
                        <div className="text-sm font-bold text-neutral-100 mt-0.5">
                            {pendingMilestone.award?.title || 'New Study Milestone'}
                        </div>
                    </div>
                    {onOpenPendingAward && (
                        <button
                            onClick={() => onOpenPendingAward(pendingMilestone)}
                            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                        >
                            Review &amp; Claim
                        </button>
                    )}
                </div>
            )}

            {awards.length === 0 ? (
                <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-8 text-center space-y-2">
                    <div className="text-3xl text-neutral-700">✦</div>
                    <p className="text-sm font-semibold text-neutral-300">No awards earned yet</p>
                    <p className="text-xs text-neutral-500">
                        Continue studying and reflecting with your Mentor. Study Milestones unlock starting around 10 exchanges across your threads.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {awards.map(award => {
                        const isMajor = award.tier === 'major';
                        return (
                            <div
                                key={award.id}
                                className={`rounded-2xl border p-4 space-y-2 ${
                                    isMajor
                                        ? 'bg-amber-950/20 border-amber-500/45'
                                        : 'bg-neutral-950 border-neutral-800'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                                        isMajor
                                            ? 'bg-amber-950 text-amber-300 border-amber-500/50'
                                            : 'bg-sky-950 text-sky-300 border-sky-500/40'
                                    }`}>
                                        {isMajor ? '★ Major Distinction' : '✦ Study Milestone'}
                                    </span>
                                    <span className="text-[10px] text-neutral-500">
                                        {award.awarded_at ? new Date(award.awarded_at).toLocaleDateString() : ''}
                                    </span>
                                </div>
                                <div className="text-sm font-bold text-neutral-100">{award.title}</div>
                                <div className="text-[11px] text-neutral-400 leading-relaxed">{award.description}</div>
                            </div>
                        );
                    })}
                </div>
            )}

            <p className="text-[11px] text-neutral-500 leading-relaxed">
                Note: These mentoring milestones are personal encouragement badges within the app and are not official Grand Lodge of New Zealand honours or ranks.
            </p>
        </div>
    );

    const mobileDetailTitle = selectedTab === 'account'
        ? 'Account'
        : selectedTab === 'style'
        ? 'Mentor Style'
        : selectedTab === 'awards'
        ? 'Awards'
        : selectedTab === 'subscription'
        ? 'Membership'
        : 'Conversation';

    return (
        <div className={onClose
            ? "fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4"
            : "h-full w-full flex items-center justify-center bg-neutral-950 p-2 sm:p-6 overflow-hidden"
        }>
            <div className={`bg-neutral-900 border border-neutral-800 shadow-2xl rounded-2xl w-full max-w-7xl ${onClose ? 'h-[92vh] md:h-[85vh]' : 'h-full max-h-full'} flex flex-col md:flex-row overflow-hidden relative fade-in`}>
                {onClose && (
                    <button
                        onClick={onClose}
                        aria-label="Close Dashboard"
                        className="absolute top-3 right-3 z-50 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white rounded-full p-2 transition-colors cursor-pointer shadow-lg border border-neutral-700"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                )}

                {/* Sidebar */}
                <div className="w-full h-full md:h-auto md:w-64 bg-neutral-950 md:border-r border-neutral-800 flex flex-col flex-1 md:flex-none md:shrink-0 overflow-hidden">
                    <div className={`p-3.5 md:p-4 border-b border-neutral-800 bg-neutral-900/50 flex items-center justify-between ${onClose ? 'pr-14 md:pr-4' : ''}`}>
                        <h2 className="font-bold text-sky-400 tracking-wide uppercase text-sm">Dashboard</h2>
                    </div>

                    <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                        <button
                            onClick={handleNewConversation}
                            disabled={isAtThreadLimit || isCreating}
                            className={`w-full font-bold py-2.5 rounded-lg transition-colors text-xs flex items-center justify-center gap-2 ${
                                isAtThreadLimit
                                    ? 'bg-neutral-800 text-neutral-500 border border-neutral-700 cursor-not-allowed'
                                    : 'bg-sky-600 hover:bg-sky-500 text-white shadow-[0_0_10px_rgba(2,132,199,0.2)] cursor-pointer'
                            }`}
                        >
                            <span>
                                {isCreating
                                    ? 'Starting...'
                                    : isAtThreadLimit
                                    ? `${threads.length} / ${maxThreads} Threads (Limit)`
                                    : '+ New Conversation'}
                            </span>
                        </button>

                        {isAtThreadLimit && (
                            <p className="text-[10px] text-neutral-500 text-center pb-1 px-2">
                                <button
                                    type="button"
                                    onClick={() => handleSelectTab('subscription')}
                                    className="text-sky-400 hover:text-sky-300 underline font-semibold cursor-pointer"
                                >
                                    Upgrade plan
                                </button>{' '}
                                or delete a thread to start another.
                            </p>
                        )}

                        <button
                            onClick={() => handleSelectTab('style')}
                            className={`w-full text-left px-3.5 py-2.5 rounded-lg text-xs md:text-sm transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                selectedTab === 'style'
                                    ? 'bg-sky-950/60 text-sky-300 border border-sky-700/60 font-bold'
                                    : 'bg-neutral-900/60 text-sky-400/90 hover:bg-neutral-900 border border-neutral-800 font-semibold'
                            }`}
                        >
                            <span>Mentor Style</span>
                            <span className="text-[9px] uppercase font-mono text-neutral-500">Global</span>
                        </button>

                        <button
                            onClick={() => handleSelectTab('awards')}
                            className={`w-full text-left px-3.5 py-2.5 rounded-lg text-xs md:text-sm transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                selectedTab === 'awards'
                                    ? 'bg-amber-950/60 text-amber-300 border border-amber-700/60 font-bold'
                                    : 'bg-neutral-900/60 text-amber-400/90 hover:bg-neutral-900 border border-neutral-800 font-semibold'
                            }`}
                        >
                            <span>Awards</span>
                            <span className="text-[10px] font-mono text-amber-400/90">
                                {pendingMilestone ? '● ' : ''}{awards.length}
                            </span>
                        </button>

                        <button
                            onClick={() => handleSelectTab('subscription')}
                            className={`w-full text-left px-3.5 py-2.5 rounded-lg text-xs md:text-sm transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                selectedTab === 'subscription'
                                    ? 'bg-emerald-950/50 text-emerald-300 border border-emerald-700/60 font-bold'
                                    : 'bg-neutral-900/60 text-emerald-400/90 hover:bg-neutral-900 border border-neutral-800 font-semibold'
                            }`}
                        >
                            <span>Membership</span>
                            <span className="text-[10px] font-mono uppercase text-emerald-400/80">
                                {userRole}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setThreadsOpen(prev => !prev)}
                            className="w-full pt-3 pb-1 px-2 flex items-center justify-between text-[10px] font-bold text-neutral-500 hover:text-neutral-300 uppercase tracking-wider cursor-pointer"
                        >
                            <span>Conversations {maxThreads ? `(${threads.length}/${maxThreads})` : `(${threads.length})`}</span>
                            <svg className={`w-3.5 h-3.5 transition-transform ${threadsOpen ? '' : '-rotate-90'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                            </svg>
                        </button>

                        {threadsOpen && (
                            errorMessage ? (
                                <div className="px-3 py-2 text-xs text-red-400 bg-red-950/30 border border-red-900/50 rounded-lg">{errorMessage}</div>
                            ) : isLoading ? (
                                <div className="px-3 text-xs text-neutral-500 italic">Loading threads...</div>
                            ) : threads.length > 0 ? (
                                threads.map(th => (
                                    <button
                                        key={th.id}
                                        onClick={() => handleSelectTab(th.id)}
                                        className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                            selectedTab === th.id
                                                ? 'bg-sky-900/30 text-sky-300 border border-sky-800/50 font-bold'
                                                : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 border border-transparent'
                                        }`}
                                    >
                                        <span className="truncate flex-1">{th.title || 'New Conversation'}</span>
                                        <span className="text-[10px] text-neutral-600 font-mono shrink-0">{th.turn_count || 0}</span>
                                    </button>
                                ))
                            ) : (
                                <div className="px-3 text-xs text-neutral-500 italic">No conversations yet. Click + New Conversation to begin.</div>
                            )
                        )}
                    </div>

                    <div className="p-3 border-t border-neutral-800 bg-neutral-900/50 flex items-center justify-between gap-3">
                        <button
                            onClick={() => handleSelectTab('account')}
                            className={`flex-1 text-left px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer ${
                                selectedTab === 'account'
                                    ? 'bg-sky-900/30 text-sky-300 border border-sky-800/50'
                                    : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200 border border-neutral-800'
                            }`}
                        >
                            <span>Account</span>
                        </button>
                        <UserButton />
                    </div>
                </div>

                {/* Main Content Area */}
                <div
                    onClick={() => { if (mobileDetailOpen) setMobileDetailOpen(false); }}
                    className={mobileDetailOpen
                        ? "absolute inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-3 md:static md:inset-auto md:z-auto md:bg-transparent md:backdrop-blur-none md:p-0 md:flex-1 md:min-w-0 md:min-h-0"
                        : "hidden md:flex md:flex-1 md:min-w-0 md:min-h-0"
                    }
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full h-full flex flex-col bg-neutral-900 border border-neutral-700 md:border-0 rounded-2xl md:rounded-none overflow-hidden min-w-0"
                    >
                        <div className="md:hidden flex items-center justify-between px-4 py-3 border-b border-neutral-800 bg-neutral-950/90 shrink-0">
                            <span className="text-xs font-bold uppercase tracking-wider text-sky-400">{mobileDetailTitle}</span>
                            <button
                                type="button"
                                onClick={() => setMobileDetailOpen(false)}
                                className="px-2.5 py-1 rounded-lg bg-neutral-800 text-neutral-300 text-xs font-semibold"
                            >
                                Back
                            </button>
                        </div>

                        <div className="flex-1 min-h-0 overflow-hidden">
                            {selectedTab === 'account' ? (
                                <div className="h-full overflow-y-auto p-4 md:p-8 flex justify-center">
                                    <UserProfile routing="hash" />
                                </div>
                            ) : selectedTab === 'style' ? (
                                renderStyleTab()
                            ) : selectedTab === 'awards' ? (
                                renderAwardsTab()
                            ) : selectedTab === 'subscription' ? (
                                <SubscriptionPanel checkoutSuccess={checkoutSuccess} onRoleSynced={onRoleSynced} />
                            ) : (
                                renderThreadDetails()
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
