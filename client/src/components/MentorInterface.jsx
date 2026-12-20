// Primary GLNZ Freemason Mentor interface
// Three-column layout: Left (Threads & Quick Nav), Center (Mentor Chat + 2 Suggested Topics), Right (Study Notes & Awards)

import { useState, useRef, useEffect } from 'react';
import { api } from '../api';
import MilestoneModal from './MilestoneModal';
import logoOutline from '../assets/logo-outline.png';

const STAGE_LABELS = {
    public: 'Prospective / General',
    ea: 'Entered Apprentice',
    fc: 'Fellowcraft Mason',
    mm: 'Master Mason',
    mark: 'Mark Master Mason',
    excellent: 'Excellent Master',
    royal_arch: 'Royal Arch Mason'
};

const GRAND_LODGE_ROLE_LABELS = {
    installed_master: 'Installed Master',
    grand_master: 'Grand Master',
    pro_grand_master: 'Pro Grand Master',
    deputy_grand_master: 'Deputy Grand Master',
    divisional_grand_master: 'Divisional Grand Master',
    senior_grand_warden: 'Senior Grand Warden',
    junior_grand_warden: 'Junior Grand Warden',
    grand_almoner: 'Grand Almoner',
    grand_secretary: 'Grand Secretary',
    grand_superintendent_of_region: 'Grand Superintendent of Region',
    grand_chaplain: 'Grand Chaplain',
    grand_registrar: 'Grand Registrar',
    grand_treasurer: 'Grand Treasurer',
    grand_superintendent_of_works: 'Grand Superintendent of Works',
    grand_superintendent_of_ceremonies: 'Grand Superintendent of Ceremonies',
    grand_superintendent_of_research_education: 'Grand Superintendent of Research & Education',
    grand_director_of_ceremonies: 'Grand Director of Ceremonies',
    divisional_grand_almoner: 'Divisional Grand Almoner',
    senior_grand_deacon: 'Senior Grand Deacon',
    junior_grand_deacon: 'Junior Grand Deacon',
    grand_sword_bearer: 'Grand Sword Bearer',
    grand_standard_bearer: 'Grand Standard Bearer',
    grand_organist: 'Grand Organist',
    grand_inner_guard: 'Grand Inner Guard',
    grand_steward: 'Grand Steward',
    grand_tyler: 'Grand Tyler'
};

function formatGrandLodgeRank(settings) {
    const roleKey = settings?.grand_lodge_role || '';
    if (!roleKey) return '';
    const rawLabel = roleKey === 'other'
        ? String(settings?.grand_lodge_role_other || '').trim()
        : (GRAND_LODGE_ROLE_LABELS[roleKey] || '');
    if (!rawLabel) return '';
    const status = settings?.grand_lodge_role_status || '';
    if (status === 'past') return /^past\b/i.test(rawLabel) ? rawLabel : `Past ${rawLabel}`;
    if (status === 'present') return /^present\b/i.test(rawLabel) ? rawLabel : `Present ${rawLabel}`;
    return rawLabel;
}

function parseModelMessage(rawText) {
    try {
        const parsed = JSON.parse(rawText);
        if (parsed && typeof parsed === 'object' && typeof parsed.reply === 'string') {
            return {
                reply: parsed.reply,
                suggested_topics: Array.isArray(parsed.suggested_topics) ? parsed.suggested_topics.slice(0, 2) : []
            };
        }
    } catch {}
    return { reply: String(rawText || ''), suggested_topics: [] };
}

function renderInlineFormatted(text) {
    const parts = String(text || '').split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={idx} className="font-bold text-white">{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('*') && part.endsWith('*')) {
            return <em key={idx} className="italic text-oxblood-100">{part.slice(1, -1)}</em>;
        }
        if (part.startsWith('`') && part.endsWith('`')) {
            return <code key={idx} className="px-1 py-0.5 rounded bg-oxblood-950 border border-white/15 text-white text-[0.9em] font-mono">{part.slice(1, -1)}</code>;
        }
        return part;
    });
}

function FormattedMessage({ text }) {
    const blocks = String(text || '').split(/\n{2,}/);
    return (
        <div className="space-y-3 leading-relaxed">
            {blocks.map((block, bIdx) => {
                const lines = block.split('\n').filter(l => l.trim() !== '');
                if (lines.length === 0) return null;

                if (lines.every(l => /^\s*[-*•]\s+/.test(l))) {
                    return (
                        <ul key={bIdx} className="list-disc pl-5 space-y-1">
                            {lines.map((l, lIdx) => (
                                <li key={lIdx}>{renderInlineFormatted(l.replace(/^\s*[-*•]\s+/, ''))}</li>
                            ))}
                        </ul>
                    );
                }

                if (lines.length === 1 && /^#{1,3}\s+/.test(lines[0])) {
                    return (
                        <h4 key={bIdx} className="font-bold text-amber-200 text-sm pt-1">
                            {renderInlineFormatted(lines[0].replace(/^#{1,3}\s+/, ''))}
                        </h4>
                    );
                }

                if (lines.length === 1 && lines[0].trim() === '---') {
                    return <hr key={bIdx} className="border-white/15 my-2" />;
                }

                return (
                    <p key={bIdx} className="whitespace-pre-wrap">
                        {lines.map((line, lIdx) => (
                            <span key={lIdx}>
                                {lIdx > 0 && <br />}
                                {renderInlineFormatted(line)}
                            </span>
                        ))}
                    </p>
                );
            })}
        </div>
    );
}

export default function MentorInterface({
    threadId,
    onSelectThread,
    onOpenDashboard,
    onOpenProfile,
    onOpenStyle,
    onOpenAwards,
    onOpenSubscription,
    onAccountBanned,
    externalSettingsNonce = 0
}) {
    const [thread, setThread] = useState(null);
    const [threads, setThreads] = useState([]);
    const [history, setHistory] = useState([]);
    const [suggestedTopics, setSuggestedTopics] = useState([]);
    const [inputText, setInputText] = useState('');
    const [isSending, setIsSending] = useState(false);
    const [statusNote, setStatusNote] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    // Title editing
    const [isEditingTitle, setIsEditingTitle] = useState(false);
    const [titleDraft, setTitleDraft] = useState('');

    // Notes
    const [notesDraft, setNotesDraft] = useState('');
    const [notesDirty, setNotesDirty] = useState(false);
    const [savingNotes, setSavingNotes] = useState(false);
    const [notesSavedMsg, setNotesSavedMsg] = useState('');

    // Central style, awards & quota
    const [settings, setSettings] = useState(null);
    const [awards, setAwards] = useState([]);
    const [pendingMilestone, setPendingMilestone] = useState(null);
    const [isMilestoneOpen, setIsMilestoneOpen] = useState(false);
    const [resolvingMilestone, setResolvingMilestone] = useState(false);
    const [milestoneError, setMilestoneError] = useState('');
    const [rateLimit, setRateLimit] = useState(null);

    // Mobile drawer toggle
    const [mobileSidebar, setMobileSidebar] = useState(null); // null | 'threads' | 'notes'

    const messagesEndRef = useRef(null);

    const loadCurrentThread = async () => {
        if (!threadId) return;
        setErrorMsg('');
        try {
            const res = await api.loadThread(threadId);
            if (res?.success) {
                setThread(res.thread);
                setTitleDraft(res.thread?.title || 'New Conversation');
                setNotesDraft(res.thread?.notes || '');
                setNotesDirty(false);
                setThreads(res.threads || []);
                setSettings(res.settings || null);
                setAwards(res.awards || []);
                setPendingMilestone(res.pendingMilestone || null);
                setRateLimit(res.rateLimit || null);

                const hist = res.history || [];
                setHistory(hist);

                const lastModel = [...hist].reverse().find(m => m.role === 'model');
                if (lastModel) {
                    const parsed = parseModelMessage(lastModel.parts?.[0]?.text || '');
                    setSuggestedTopics(parsed.suggested_topics);
                } else {
                    setSuggestedTopics([
                        'Where should I focus my Masonic study next?',
                        'Explain the symbolism of the First Degree working tools'
                    ]);
                }
            }
        } catch (err) {
            console.error('Failed to load thread:', err);
            setErrorMsg(err.message || 'Failed to load conversation.');
        }
    };

    useEffect(() => {
        loadCurrentThread();
    }, [threadId]);

    useEffect(() => {
        if (externalSettingsNonce > 0) {
            api.getSettings()
                .then(res => { if (res?.success) setSettings(res.settings); })
                .catch(console.error);
        }
    }, [externalSettingsNonce]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [history, isSending]);

    const handleSend = async (overrideText = null) => {
        const text = String(overrideText ?? inputText).trim();
        if (!text || isSending || !threadId) return;

        setInputText('');
        setErrorMsg('');
        setIsSending(true);
        setStatusNote('Thinking...');
        setSuggestedTopics([]);

        const optimisticUser = { role: 'user', parts: [{ text }], timestamp: new Date().toISOString() };
        setHistory(prev => [...prev, optimisticUser]);

        try {
            await api.sendChat(threadId, text, (evt) => {
                if (evt.phase === 'thinking') {
                    setStatusNote('Reflecting...');
                } else if (evt.phase === 'reply') {
                    const modelPayload = JSON.stringify({
                        reply: evt.text,
                        suggested_topics: evt.suggested_topics || []
                    });
                    setHistory(prev => [
                        ...prev,
                        { role: 'model', parts: [{ text: modelPayload }], timestamp: new Date().toISOString() }
                    ]);
                    setSuggestedTopics(Array.isArray(evt.suggested_topics) ? evt.suggested_topics.slice(0, 2) : []);
                    if (evt.rateLimit) setRateLimit(evt.rateLimit);
                    if (evt.thread_title) {
                        setThread(prev => prev ? { ...prev, title: evt.thread_title, turn_count: (prev.turn_count || 0) + 1 } : prev);
                        setTitleDraft(evt.thread_title);
                        setThreads(prev => prev.map(t => t.id === Number(threadId) ? { ...t, title: evt.thread_title, turn_count: (t.turn_count || 0) + 1 } : t));
                    }
                    setStatusNote('');
                } else if (evt.phase === 'preparing_milestone') {
                    setStatusNote('Preparing Study Milestone...');
                } else if (evt.phase === 'milestone_ready' && evt.milestone) {
                    setPendingMilestone(evt.milestone);
                    setIsMilestoneOpen(true);
                    setStatusNote('');
                } else if (evt.phase === 'error') {
                    setErrorMsg(evt.error || 'Mentor encountered an error.');
                    setStatusNote('');
                } else if (evt.phase === 'complete') {
                    setStatusNote('');
                }
            });
        } catch (err) {
            if (err.code === 'MODERATION_BAN' && err.banInfo && onAccountBanned) {
                onAccountBanned(err.banInfo);
                return;
            }
            if (err.rateLimit) setRateLimit(err.rateLimit);
            setErrorMsg(err.message || 'Failed to send message.');
            setHistory(prev => prev.filter(m => m !== optimisticUser));
            setInputText(text);
        } finally {
            setIsSending(false);
            setStatusNote('');
        }
    };

    const handleSaveTitle = async () => {
        const clean = titleDraft.trim();
        if (!clean || !threadId) {
            setIsEditingTitle(false);
            return;
        }
        try {
            await api.renameThread(threadId, clean);
            setThread(prev => prev ? { ...prev, title: clean } : prev);
            setThreads(prev => prev.map(t => t.id === Number(threadId) ? { ...t, title: clean } : t));
        } catch (err) {
            console.error(err);
        } finally {
            setIsEditingTitle(false);
        }
    };

    const handleSaveNotes = async () => {
        if (!threadId || savingNotes) return;
        setSavingNotes(true);
        setNotesSavedMsg('');
        try {
            await api.saveThreadNotes(threadId, notesDraft);
            setNotesDirty(false);
            setNotesSavedMsg('Saved');
            setTimeout(() => setNotesSavedMsg(''), 2500);
        } catch (err) {
            alert(err.message || 'Failed to save notes.');
        } finally {
            setSavingNotes(false);
        }
    };

    const handleNewThread = async () => {
        try {
            const res = await api.createThread('New Conversation');
            if (res?.success && res.thread) {
                setThreads(prev => [res.thread, ...prev]);
                setMobileSidebar(null);
                if (onSelectThread) onSelectThread(res.thread.id);
            }
        } catch (err) {
            setErrorMsg(err.message || 'Could not create new thread.');
        }
    };

    const handleResolveMilestone = async (payload) => {
        if (resolvingMilestone) return;
        setResolvingMilestone(true);
        setMilestoneError('');
        try {
            const res = await api.resolveAward({ ...payload, threadId });
            if (res?.success) {
                setPendingMilestone(null);
                setIsMilestoneOpen(false);
                if (Array.isArray(res.awards)) setAwards(res.awards);
                if (res.log_text) {
                    setHistory(prev => [...prev, { role: 'milestone', parts: [{ text: res.log_text }] }]);
                }
            }
        } catch (err) {
            setMilestoneError(err.message || 'Failed to save award choice.');
        } finally {
            setResolvingMilestone(false);
        }
    };

    const handleExportMd = () => {
        const title = thread?.title || 'GLNZ_Mentor_Notes';
        const safeName = title.replace(/[^a-z0-9]+/gi, '_').slice(0, 60);
        let md = `# ${title}\n\n`;
        if (notesDraft.trim()) md += `## Study Notes\n\n${notesDraft.trim()}\n\n---\n\n`;
        md += `## Transcript\n\n`;
        history.forEach(m => {
            const raw = m.parts?.[0]?.text || '';
            if (m.role === 'user') md += `**You:** ${raw}\n\n`;
            else if (m.role === 'model') md += `**Mentor:**\n${parseModelMessage(raw).reply}\n\n`;
            else if (m.role === 'milestone') md += `> *[Milestone]: ${raw}*\n\n`;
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

    const renderThreadsPanel = () => (
        <div className="flex flex-col h-full bg-oxblood-900 border-r border-white/15">
            <div className="p-3 border-b border-white/15 space-y-2">
                <button
                    onClick={handleNewThread}
                    className="w-full py-2 px-3 rounded-xl bg-white hover:bg-oxblood-100 text-oxblood-900 text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
                >
                    + New Thread
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                    <button
                        onClick={onOpenStyle}
                        className="py-1.5 px-2 rounded-lg bg-oxblood-950/80 hover:bg-oxblood-800 border border-white/15 text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    >
                        Style
                    </button>
                    <button
                        onClick={onOpenAwards}
                        className="py-1.5 px-2 rounded-lg bg-oxblood-950/80 hover:bg-oxblood-800 border border-white/15 text-amber-300 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    >
                        Awards ({awards.length})
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-oxblood-300">
                    Study Threads
                </div>
                {threads.map(th => (
                    <button
                        key={th.id}
                        onClick={() => {
                            setMobileSidebar(null);
                            if (onSelectThread) onSelectThread(th.id);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                            Number(th.id) === Number(threadId)
                                ? 'bg-white/15 text-white border border-white/35 font-bold'
                                : 'text-oxblood-200 hover:bg-oxblood-850 hover:text-white border border-transparent'
                        }`}
                    >
                        <span className="truncate flex-1">{th.title || 'New Conversation'}</span>
                        <span className="text-[10px] font-mono text-oxblood-300 shrink-0">{th.turn_count || 0}</span>
                    </button>
                ))}
            </div>

            <div className="p-3 border-t border-white/15 bg-oxblood-950/60 text-[10px] text-oxblood-300 leading-snug">
                One unified Mentor remembers your profile, style, and study notes across all threads.
            </div>
        </div>
    );

    const renderNotesPanel = () => (
        <div className="flex flex-col h-full bg-oxblood-900 border-l border-white/15 p-3 space-y-4 overflow-y-auto">
            {/* Study Notes */}
            <div className="flex flex-col flex-1 min-h-[220px] space-y-2">
                <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-oxblood-200">Study Notes</span>
                    <div className="flex items-center gap-2">
                        {notesSavedMsg && <span className="text-[10px] text-emerald-300 font-bold">{notesSavedMsg}</span>}
                        <button
                            onClick={handleExportMd}
                            className="text-[10px] font-bold uppercase text-oxblood-200 hover:text-white cursor-pointer"
                            title="Export notes & transcript as Markdown"
                        >
                            .MD
                        </button>
                    </div>
                </div>
                <textarea
                    value={notesDraft}
                    onChange={(e) => { setNotesDraft(e.target.value); setNotesDirty(true); }}
                    placeholder="Jot down study notes, questions for your Lodge Mentor, or reading references..."
                    className="flex-1 w-full bg-oxblood-950/75 border border-white/15 focus:border-white rounded-xl p-3 text-xs text-white placeholder-oxblood-300/50 resize-none outline-none"
                />
                <button
                    onClick={handleSaveNotes}
                    disabled={savingNotes || !notesDirty}
                    className={`w-full py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-colors ${
                        notesDirty
                            ? 'bg-white hover:bg-oxblood-100 text-oxblood-900 cursor-pointer'
                            : 'bg-oxblood-950/70 border border-white/15 text-oxblood-300/70 cursor-not-allowed'
                    }`}
                >
                    {savingNotes ? 'Saving...' : notesDirty ? 'Save Notes' : 'Notes Saved'}
                </button>
            </div>

            {/* Brother Profile Summary */}
            <div className="bg-oxblood-950/75 border border-white/15 rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Brother Profile</span>
                    <button
                        onClick={onOpenProfile || onOpenDashboard}
                        className="text-[10px] font-bold uppercase text-amber-300 hover:text-amber-200 cursor-pointer underline"
                    >
                        Edit
                    </button>
                </div>
                {settings?.display_name && (
                    <div className="text-[10px] text-oxblood-300 truncate">
                        Name: <span className="text-white font-semibold">{settings.display_name}</span>
                    </div>
                )}
                <div className="text-[10px] text-oxblood-300">
                    Stage: <span className="text-amber-200 font-semibold">{STAGE_LABELS[settings?.masonic_stage] || 'Prospective / General'}</span>
                </div>
                {formatGrandLodgeRank(settings) && (
                    <div className="text-[10px] text-oxblood-300 truncate">
                        Rank: <span className="text-white font-semibold">{formatGrandLodgeRank(settings)}</span>
                    </div>
                )}
                {settings?.affiliate_lodges?.length > 0 && (
                    <div className="text-[10px] text-oxblood-300 truncate">
                        Lodge: <span className="text-oxblood-100">{settings.affiliate_lodges[0]}</span>
                        {settings.affiliate_lodges.length > 1 && (
                            <span className="text-oxblood-300 ml-1">+{settings.affiliate_lodges.length - 1} more</span>
                        )}
                    </div>
                )}
                {settings?.royal_arch_chapters?.length > 0 && (
                    <div className="text-[10px] text-oxblood-300 truncate">
                        Chapter: <span className="text-oxblood-100">{settings.royal_arch_chapters[0]}</span>
                        {settings.royal_arch_chapters.length > 1 && (
                            <span className="text-oxblood-300 ml-1">+{settings.royal_arch_chapters.length - 1} more</span>
                        )}
                    </div>
                )}
            </div>

            {/* Central Mentor Style Summary */}
            <div className="bg-oxblood-950/75 border border-white/15 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white">Central Mentor Style</span>
                    <button
                        onClick={onOpenStyle}
                        className="text-[10px] font-bold uppercase text-white hover:text-oxblood-200 cursor-pointer underline"
                    >
                        Edit
                    </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px] text-oxblood-300 font-mono">
                    <div>Length: <span className="text-white">{settings?.slider_length ?? 0}</span></div>
                    <div>Prose: <span className="text-white">{settings?.slider_prose ?? 0}</span></div>
                    <div>Depth: <span className="text-white">{settings?.slider_depth ?? 0}</span></div>
                    <div>Style: <span className="text-white">{settings?.slider_tone ?? 0}</span></div>
                </div>
                <p className="text-[10px] text-oxblood-300">Applies globally across all threads.</p>
            </div>

            {/* Recent Awards */}
            <div className="bg-oxblood-950/75 border border-white/15 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Earned Awards ({awards.length})</span>
                    <button
                        onClick={onOpenAwards}
                        className="text-[10px] font-bold uppercase text-amber-300 hover:text-amber-200 cursor-pointer underline"
                    >
                        View All
                    </button>
                </div>
                {awards.length === 0 ? (
                    <p className="text-[10px] text-oxblood-300 italic">Keep studying to earn your first milestone award.</p>
                ) : (
                    <div className="space-y-1.5">
                        {awards.slice(0, 3).map(a => (
                            <div key={a.id} className="text-[11px] bg-oxblood-900 border border-white/15 rounded-lg px-2.5 py-1.5 flex items-center gap-2">
                                <span className={a.tier === 'major' ? 'text-amber-300' : 'text-white'}>
                                    {a.tier === 'major' ? '★' : '✦'}
                                </span>
                                <span className="truncate text-white font-medium">{a.title}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );

    return (
        <div className="h-full w-full flex overflow-hidden bg-oxblood-950 relative">
            {/* Desktop Left Sidebar */}
            <aside className="hidden lg:block w-64 shrink-0 h-full">
                {renderThreadsPanel()}
            </aside>

            {/* Center Chat Column */}
            <main className="flex-1 flex flex-col min-w-0 h-full">
                {/* Thread Toolbar */}
                <div className="px-4 py-2.5 border-b border-white/15 bg-oxblood-900/95 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                        <button
                            onClick={() => setMobileSidebar(mobileSidebar === 'threads' ? null : 'threads')}
                            className="lg:hidden px-2.5 py-1 rounded-lg bg-oxblood-950 border border-white/15 text-oxblood-100 text-xs font-bold"
                        >
                            Threads
                        </button>

                        {isEditingTitle ? (
                            <form
                                onSubmit={(e) => { e.preventDefault(); handleSaveTitle(); }}
                                className="flex items-center gap-2 flex-1 max-w-md"
                            >
                                <input
                                    autoFocus
                                    value={titleDraft}
                                    onChange={(e) => setTitleDraft(e.target.value)}
                                    onBlur={handleSaveTitle}
                                    className="flex-1 bg-oxblood-950 border border-white rounded-lg px-2.5 py-1 text-xs font-bold text-white outline-none"
                                />
                            </form>
                        ) : (
                            <button
                                onClick={() => setIsEditingTitle(true)}
                                title="Click to rename conversation"
                                className="truncate text-sm font-bold text-white hover:text-oxblood-200 transition-colors cursor-pointer text-left"
                            >
                                {thread?.title || 'New Conversation'}
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {pendingMilestone && (
                            <button
                                onClick={() => setIsMilestoneOpen(true)}
                                className="px-3 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/35 border border-amber-300/60 text-amber-200 text-[10px] font-black uppercase tracking-wider cursor-pointer animate-pulse"
                            >
                                ★ Award Earned!
                            </button>
                        )}

                        {rateLimit?.hourly && (
                            <button
                                onClick={onOpenSubscription}
                                title="Click to view Membership & Quotas"
                                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-oxblood-950 border border-white/15 text-[10px] font-mono text-oxblood-200 hover:border-white/45 cursor-pointer"
                            >
                                <span className={rateLimit.hourly.remaining === 0 ? 'text-amber-300 font-bold' : 'text-white font-bold'}>
                                    {rateLimit.hourly.remaining}/{rateLimit.hourly.max}
                                </span>
                                <span>/hr</span>
                            </button>
                        )}

                        <button
                            onClick={() => setMobileSidebar(mobileSidebar === 'notes' ? null : 'notes')}
                            className="xl:hidden px-2.5 py-1 rounded-lg bg-oxblood-950 border border-white/15 text-oxblood-100 text-xs font-bold"
                        >
                            Notes
                        </button>
                    </div>
                </div>

                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6 space-y-5">
                    {history.length === 0 && !isSending && (
                        <div className="max-w-xl mx-auto text-center py-12 space-y-3">
                            <img
                                src={logoOutline}
                                alt="GLNZ Freemason Mentor"
                                className="w-16 h-16 sm:w-20 sm:h-20 mx-auto object-contain drop-shadow-[0_0_18px_rgba(255,255,255,0.18)] select-none"
                            />
                            <h2 className="text-lg font-bold text-white">Welcome, Brother</h2>
                            <p className="text-xs text-oxblood-200 leading-relaxed">
                                Ask anything about Freemasonry, symbolism, GLNZ history, ritual preparation tips, or Lodge leadership. Your Mentor remembers your journey and style preferences across every thread.
                            </p>
                        </div>
                    )}

                    {history.map((msg, idx) => {
                        const raw = msg.parts?.[0]?.text || '';
                        if (msg.role === 'milestone') {
                            return (
                                <div key={idx} className="max-w-2xl mx-auto bg-oxblood-900 border border-amber-300/45 rounded-xl px-4 py-2.5 text-center text-xs text-amber-200 font-semibold">
                                    ★ {raw}
                                </div>
                            );
                        }
                        if (msg.role === 'user') {
                            return (
                                <div key={idx} className="flex justify-end">
                                    <div className="max-w-[85%] md:max-w-2xl bg-white border border-white text-oxblood-950 rounded-2xl rounded-br-sm px-4 py-3 text-sm font-medium whitespace-pre-wrap shadow-sm">
                                        {raw}
                                    </div>
                                </div>
                            );
                        }
                        const parsed = parseModelMessage(raw);
                        return (
                            <div key={idx} className="flex justify-start">
                                <div className="max-w-[92%] md:max-w-3xl bg-oxblood-900 border border-white/15 text-oxblood-100 rounded-2xl rounded-bl-sm px-5 py-4 text-sm shadow-sm">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                                        Mentor
                                    </div>
                                    <FormattedMessage text={parsed.reply} />
                                </div>
                            </div>
                        );
                    })}

                    {isSending && statusNote && (
                        <div className="flex justify-start">
                            <div className="bg-oxblood-900/90 border border-white/15 rounded-2xl px-4 py-3 text-xs text-oxblood-200 italic flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>
                                {statusNote}
                            </div>
                        </div>
                    )}

                    {errorMsg && (
                        <div className="max-w-2xl mx-auto bg-rose-950/70 border border-rose-400/60 text-rose-100 rounded-xl p-3 text-xs">
                            {errorMsg}
                        </div>
                    )}

                    <div ref={messagesEndRef} />
                </div>

                {/* 2 Suggested Next Topics Buttons */}
                {suggestedTopics.length > 0 && !isSending && (
                    <div className="px-4 md:px-8 pt-2 pb-1 shrink-0">
                        <div className="max-w-3xl mx-auto">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-oxblood-300 mb-1.5">
                                Suggested Next Topics
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {suggestedTopics.slice(0, 2).map((topic, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => handleSend(topic)}
                                        className="text-left px-3.5 py-2.5 rounded-xl bg-oxblood-900 hover:bg-oxblood-800 border border-white/15 hover:border-white/45 text-xs text-oxblood-100 hover:text-white transition-all cursor-pointer"
                                    >
                                        {topic}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* Message Composer */}
                <div className="p-3 md:px-8 md:pb-5 pt-2 shrink-0 bg-oxblood-900/95 border-t border-white/15">
                    <div className="max-w-3xl mx-auto flex items-end gap-2">
                        <textarea
                            rows={2}
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    handleSend();
                                }
                            }}
                            disabled={isSending}
                            placeholder="Ask your Mentor a question... (Enter to send, Shift+Enter for new line)"
                            className="flex-1 bg-oxblood-950 border border-white/20 focus:border-white rounded-xl px-4 py-2.5 text-sm text-white placeholder-oxblood-300/50 resize-none outline-none disabled:opacity-60"
                        />
                        <button
                            type="button"
                            onClick={() => handleSend()}
                            disabled={isSending || !inputText.trim()}
                            className="px-5 py-3 rounded-xl bg-white hover:bg-oxblood-100 text-oxblood-900 text-xs font-black uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                        >
                            {isSending ? '...' : 'Send'}
                        </button>
                    </div>
                    <p className="max-w-3xl mx-auto text-[10px] text-oxblood-300/80 text-center mt-1.5">
                        Independent AI companion — not an official GLNZ ruling. Do not enter private ritual secrets or confidential Lodge information.
                    </p>
                </div>
            </main>

            {/* Desktop Right Sidebar */}
            <aside className="hidden xl:block w-72 shrink-0 h-full">
                {renderNotesPanel()}
            </aside>

            {/* Mobile Drawers */}
            {mobileSidebar && (
                <div
                    onClick={() => setMobileSidebar(null)}
                    className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm flex"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className={`h-full w-72 max-w-[85vw] ${mobileSidebar === 'notes' ? 'ml-auto' : ''}`}
                    >
                        {mobileSidebar === 'threads' ? renderThreadsPanel() : renderNotesPanel()}
                    </div>
                </div>
            )}

            {/* Award / Milestone Modal */}
            <MilestoneModal
                milestone={pendingMilestone}
                isOpen={isMilestoneOpen}
                isSubmitting={resolvingMilestone}
                error={milestoneError}
                onClose={() => setIsMilestoneOpen(false)}
                onResolve={handleResolveMilestone}
            />
        </div>
    );
}
