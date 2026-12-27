// Primary GLNZ Freemason Mentor interface
// Three-column layout: Left (Threads & Quick Nav), Center (Mentor Chat + 2 Suggested Topics), Right (Study Notes & Achievements)

import { useState, useRef, useEffect } from 'react';
import { api } from '../api';
import logoOutline from '../assets/logo-outline.png';

const STAGE_LABELS = {
    public: 'Prospective / General',
    ea: 'Entered Apprentice',
    fc: 'Fellow Craft Mason',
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
    if (roleKey === 'installed_master') return 'Installed Master';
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
    } catch { /* fallback to raw text */ }
    return { reply: String(rawText || ''), suggested_topics: [] };
}

function renderInlineFormatted(text) {
    const parts = String(text || '').split(/(\[[^\]\n]+\]\([^)\s]+\)|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
    return parts.map((part, idx) => {
        const linkMatch = /^\[([^\]\n]+)\]\(([^)\s]+)\)$/.exec(part);
        if (linkMatch) {
            const [, label, rawUrl] = linkMatch;
            if (/^https?:\/\//i.test(rawUrl)) {
                return (
                    <a
                        key={idx}
                        href={rawUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-amber-300 hover:text-amber-200 underline break-words"
                    >
                        {label}
                    </a>
                );
            }
            return label;
        }
        if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={idx} className="font-bold text-white">{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('*') && part.endsWith('*')) {
            return <em key={idx} className="italic text-neutral-200">{part.slice(1, -1)}</em>;
        }
        if (part.startsWith('`') && part.endsWith('`')) {
            return <code key={idx} className="px-1 py-0.5 rounded bg-neutral-950 border border-neutral-800 text-oxblood-200 text-[0.9em] font-mono">{part.slice(1, -1)}</code>;
        }
        return part;
    });
}

function parseTableCells(line) {
    return line
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map(cell => cell.trim());
}

function isTableSeparatorLine(line) {
    const trimmed = line.trim();
    if (!trimmed.includes('|')) return false;
    const cells = parseTableCells(trimmed);
    return cells.length > 0 && cells.every(c => /^:?-{3,}:?$/.test(c));
}

function FormattedMessage({ text }) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed) {
            i += 1;
            continue;
        }

        // Fenced code block
        if (/^```/.test(trimmed)) {
            const codeLines = [];
            i += 1;
            while (i < lines.length && !/^```/.test(lines[i].trim())) {
                codeLines.push(lines[i]);
                i += 1;
            }
            if (i < lines.length) i += 1;
            blocks.push({ type: 'code', content: codeLines.join('\n') });
            continue;
        }

        // Horizontal rule
        if (/^([-*_]){3,}$/.test(trimmed)) {
            blocks.push({ type: 'hr' });
            i += 1;
            continue;
        }

        // Heading
        if (/^#{1,3}\s+/.test(trimmed)) {
            blocks.push({ type: 'heading', text: trimmed.replace(/^#{1,3}\s+/, '') });
            i += 1;
            continue;
        }

        // Blockquote
        if (/^>\s?/.test(trimmed)) {
            const quoteLines = [];
            while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
                quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
                i += 1;
            }
            blocks.push({ type: 'blockquote', lines: quoteLines });
            continue;
        }

        // Markdown pipe table
        if (
            trimmed.includes('|') &&
            i + 1 < lines.length &&
            isTableSeparatorLine(lines[i + 1])
        ) {
            const headerCells = parseTableCells(trimmed);
            const rows = [];
            i += 2;
            while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
                rows.push(parseTableCells(lines[i]));
                i += 1;
            }
            blocks.push({ type: 'table', headers: headerCells, rows });
            continue;
        }

        // Unordered list
        if (/^\s*[-*•]\s+/.test(line)) {
            const items = [];
            while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
                items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
                i += 1;
            }
            blocks.push({ type: 'ul', items });
            continue;
        }

        // Ordered list
        if (/^\s*\d+[.)]\s+/.test(line)) {
            const items = [];
            while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
                items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
                i += 1;
            }
            blocks.push({ type: 'ol', items });
            continue;
        }

        // Paragraph (stops cleanly before any block syntax)
        const paraLines = [];
        while (i < lines.length) {
            const cur = lines[i];
            const curTrim = cur.trim();
            if (!curTrim) break;
            if (
                paraLines.length > 0 && (
                    /^```/.test(curTrim) ||
                    /^([-*_]){3,}$/.test(curTrim) ||
                    /^#{1,3}\s+/.test(curTrim) ||
                    /^>\s?/.test(curTrim) ||
                    /^\s*[-*•]\s+/.test(cur) ||
                    /^\s*\d+[.)]\s+/.test(cur) ||
                    (curTrim.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
                )
            ) {
                break;
            }
            paraLines.push(cur);
            i += 1;
        }
        blocks.push({ type: 'p', lines: paraLines });
    }

    return (
        <div className="space-y-3 leading-relaxed">
            {blocks.map((block, bIdx) => {
                if (block.type === 'code') {
                    return (
                        <pre key={bIdx} className="overflow-x-auto rounded-xl bg-neutral-950 border border-neutral-800 p-3 text-xs text-neutral-100 font-mono whitespace-pre">
                            <code>{block.content}</code>
                        </pre>
                    );
                }
                if (block.type === 'hr') {
                    return <hr key={bIdx} className="border-neutral-800 my-2" />;
                }
                if (block.type === 'heading') {
                    return (
                        <h4 key={bIdx} className="font-bold text-amber-200 text-sm pt-1">
                            {renderInlineFormatted(block.text)}
                        </h4>
                    );
                }
                if (block.type === 'blockquote') {
                    return (
                        <blockquote key={bIdx} className="border-l-2 border-oxblood-500 pl-3.5 py-0.5 text-neutral-300 italic space-y-1">
                            {block.lines.map((l, lIdx) => (
                                <p key={lIdx}>{renderInlineFormatted(l)}</p>
                            ))}
                        </blockquote>
                    );
                }
                if (block.type === 'table') {
                    return (
                        <div key={bIdx} className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950/70">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="border-b border-neutral-800 bg-neutral-950 text-[11px] font-bold text-amber-200">
                                        {block.headers.map((h, hIdx) => (
                                            <th key={hIdx} className="px-3 py-2">{renderInlineFormatted(h)}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-neutral-800/70">
                                    {block.rows.map((row, rIdx) => (
                                        <tr key={rIdx}>
                                            {block.headers.map((_, cIdx) => (
                                                <td key={cIdx} className="px-3 py-2 text-neutral-200 align-top">
                                                    {renderInlineFormatted(row[cIdx] ?? '')}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    );
                }
                if (block.type === 'ul') {
                    return (
                        <ul key={bIdx} className="list-disc pl-5 space-y-1">
                            {block.items.map((item, lIdx) => (
                                <li key={lIdx}>{renderInlineFormatted(item)}</li>
                            ))}
                        </ul>
                    );
                }
                if (block.type === 'ol') {
                    return (
                        <ol key={bIdx} className="list-decimal pl-5 space-y-1">
                            {block.items.map((item, lIdx) => (
                                <li key={lIdx}>{renderInlineFormatted(item)}</li>
                            ))}
                        </ol>
                    );
                }
                return (
                    <p key={bIdx} className="whitespace-pre-wrap">
                        {block.lines.map((line, lIdx) => (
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
    onOpenCalendar,
    onOpenStyle,
    onOpenAchievements,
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
    const [streamingText, setStreamingText] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    // Title editing
    const [isEditingTitle, setIsEditingTitle] = useState(false);
    const [titleDraft, setTitleDraft] = useState('');

    // Notes
    const [notesDraft, setNotesDraft] = useState('');
    const [notesDirty, setNotesDirty] = useState(false);
    const [savingNotes, setSavingNotes] = useState(false);
    const [notesSavedMsg, setNotesSavedMsg] = useState('');
    const [notesErrorMsg, setNotesErrorMsg] = useState('');

    // Central style, achievements & quota
    const [settings, setSettings] = useState(null);
    const [lessonInfo, setLessonInfo] = useState(null);
    const [lessonsOpen, setLessonsOpen] = useState(true);
    const [passportSummary, setPassportSummary] = useState({
        completedItems: 0,
        totalItems: 35,
        completedSections: 0,
        totalSections: 4,
        percent: 0
    });
    const [liberalArtsSummary, setLiberalArtsSummary] = useState({
        completedUnits: 0,
        totalUnits: 35,
        completedArts: 0,
        totalArts: 7,
        percent: 0
    });
    const [threeDegreesSummary, setThreeDegreesSummary] = useState({
        completedUnits: 0,
        totalUnits: 15,
        completedDegrees: 0,
        totalDegrees: 3,
        percent: 0
    });
    const [overallAchievementsSummary, setOverallAchievementsSummary] = useState({
        earnedAchievements: 0,
        totalAchievements: 14
    });
    const [rateLimit, setRateLimit] = useState(null);
    const [coursesEnabled, setCoursesEnabled] = useState(true);

    // Mobile drawer toggle
    const [mobileSidebar, setMobileSidebar] = useState(null); // null | 'threads' | 'notes'

    const messagesEndRef = useRef(null);
    const messagesContainerRef = useRef(null);
    const chatAbortRef = useRef(null);

    useEffect(() => {
        if (!threadId) return undefined;
        let cancelled = false;
        const controller = new AbortController();

        if (chatAbortRef.current) {
            chatAbortRef.current.abort();
            chatAbortRef.current = null;
        }

        api.loadThread(threadId, { signal: controller.signal })
            .then((res) => {
                if (cancelled) return;
                if (res?.success) {
                    setErrorMsg('');
                    setNotesErrorMsg('');
                    setIsSending(false);
                    setStatusNote('');
                    setStreamingText('');
                    setThread(res.thread);
                    setTitleDraft(res.thread?.title || 'New Conversation');
                    setNotesDraft(res.thread?.notes || '');
                    setNotesDirty(false);
                    setThreads(res.threads || []);
                    setSettings(res.settings || null);
                    setLessonInfo(res.lessonInfo || null);
                    if (res.passportSummary) setPassportSummary(res.passportSummary);
                    if (res.liberalArtsSummary) setLiberalArtsSummary(res.liberalArtsSummary);
                    if (res.threeDegreesSummary) setThreeDegreesSummary(res.threeDegreesSummary);
                    if (res.overallAchievementsSummary) setOverallAchievementsSummary(res.overallAchievementsSummary);
                    setRateLimit(res.rateLimit || null);
                    if (typeof res.limits?.coursesEnabled === 'boolean') {
                        setCoursesEnabled(res.limits.coursesEnabled);
                    }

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
            })
            .catch((err) => {
                if (cancelled || err?.name === 'AbortError') return;
                console.error('Failed to load thread:', err);
                setErrorMsg(err.message || 'Failed to load conversation.');
            });

        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [threadId]);

    useEffect(() => {
        return () => {
            if (chatAbortRef.current) {
                chatAbortRef.current.abort();
                chatAbortRef.current = null;
            }
        };
    }, []);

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

    useEffect(() => {
        if (!streamingText) return;
        const el = messagesContainerRef.current;
        if (!el) return;
        const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
        if (distanceFromBottom < 160) {
            el.scrollTop = el.scrollHeight;
        }
    }, [streamingText]);

    const isCourseLocked = Boolean(lessonInfo && !coursesEnabled);

    const handleSend = async (overrideText = null) => {
        const text = String(overrideText ?? inputText).trim();
        if (!text || isSending || !threadId || isCourseLocked) return;

        setInputText('');
        setErrorMsg('');
        setIsSending(true);
        setStatusNote('The mentor is reading...');
        setStreamingText('');
        setSuggestedTopics([]);

        const optimisticUser = { role: 'user', parts: [{ text }], timestamp: new Date().toISOString() };
        setHistory(prev => [...prev, optimisticUser]);

        const controller = new AbortController();
        chatAbortRef.current = controller;

        try {
            await api.sendChat(threadId, text, (evt) => {
                if (controller.signal.aborted) return;
                if (evt.phase === 'retrieving') {
                    setStatusNote('The mentor is checking his notes...');
                } else if (evt.phase === 'thinking') {
                    setStatusNote('The mentor is thinking...');
                } else if (evt.phase === 'writing') {
                    setStatusNote('The mentor is writing...');
                } else if (evt.phase === 'delta') {
                    if (evt.text) {
                        setStatusNote('');
                        setStreamingText(prev => prev + evt.text);
                    }
                } else if (evt.phase === 'reply') {
                    setStreamingText('');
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
                } else if (evt.phase === 'lesson_progress') {
                    setLessonInfo(prev => prev ? {
                        ...prev,
                        completedSectionCodes: evt.completedSectionCodes || prev.completedSectionCodes,
                        completedSectionCount: typeof evt.completedSectionCount === 'number' ? evt.completedSectionCount : prev.completedSectionCount,
                        totalSectionCount: typeof evt.totalSectionCount === 'number' ? evt.totalSectionCount : prev.totalSectionCount
                    } : prev);
                } else if (evt.phase === 'lesson_completed') {
                    setLessonInfo(prev => prev ? {
                        ...prev,
                        completed: true,
                        completedAt: new Date().toISOString(),
                        completedSectionCodes: evt.completedSectionCodes || prev.completedSectionCodes,
                        completedSectionCount: typeof evt.completedSectionCount === 'number' ? evt.completedSectionCount : prev.completedSectionCount,
                        totalSectionCount: typeof evt.totalSectionCount === 'number' ? evt.totalSectionCount : prev.totalSectionCount
                    } : prev);
                    if (evt.liberalArtsSummary) setLiberalArtsSummary(evt.liberalArtsSummary);
                    if (evt.threeDegreesSummary) setThreeDegreesSummary(evt.threeDegreesSummary);
                    if (evt.overallAchievementsSummary) setOverallAchievementsSummary(evt.overallAchievementsSummary);
                    if (evt.milestoneText) {
                        setHistory(prev => [...prev, { role: 'milestone', parts: [{ text: evt.milestoneText }] }]);
                    }
                } else if (evt.phase === 'error') {
                    setStreamingText('');
                    if (evt.rolledBack) {
                        setHistory(prev => prev.filter(m => m !== optimisticUser));
                        setInputText(text);
                    }
                    setErrorMsg(evt.error || 'Mentor encountered an error.');
                    setStatusNote('');
                } else if (evt.phase === 'complete') {
                    setStatusNote('');
                }
            }, { signal: controller.signal });
        } catch (err) {
            if (err?.name === 'AbortError' || controller.signal.aborted) return;
            if (err.code === 'MODERATION_BAN' && err.banInfo && onAccountBanned) {
                onAccountBanned(err.banInfo);
                return;
            }
            if (err.rateLimit) setRateLimit(err.rateLimit);
            setStreamingText('');
            setErrorMsg(err.message || 'Failed to send message.');
            setHistory(prev => prev.filter(m => m !== optimisticUser));
            setInputText(text);
        } finally {
            if (chatAbortRef.current === controller) {
                chatAbortRef.current = null;
            }
            if (!controller.signal.aborted) {
                setStreamingText('');
                setIsSending(false);
                setStatusNote('');
            }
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
        setNotesErrorMsg('');
        try {
            await api.saveThreadNotes(threadId, notesDraft);
            setNotesDirty(false);
            setNotesSavedMsg('Saved');
            setTimeout(() => setNotesSavedMsg(''), 2500);
        } catch (err) {
            setNotesErrorMsg(err.message || 'Failed to save notes.');
        } finally {
            setSavingNotes(false);
        }
    };

    const selectThreadSafely = async (nextTid) => {
        if (Number(nextTid) === Number(threadId)) {
            setMobileSidebar(null);
            return;
        }
        if (notesDirty && threadId) {
            try {
                await api.saveThreadNotes(threadId, notesDraft);
                setNotesDirty(false);
                setNotesErrorMsg('');
            } catch (err) {
                setNotesErrorMsg(err.message || 'Failed to save study notes before switching threads.');
                return;
            }
        }
        setMobileSidebar(null);
        if (onSelectThread) onSelectThread(nextTid);
    };

    const handleNewThread = async () => {
        if (notesDirty && threadId) {
            try {
                await api.saveThreadNotes(threadId, notesDraft);
                setNotesDirty(false);
                setNotesErrorMsg('');
            } catch (err) {
                setNotesErrorMsg(err.message || 'Failed to save study notes before starting a new thread.');
                return;
            }
        }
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

    const handleExportMd = () => {
        const title = thread?.title || 'Freemason_Mentor_Notes';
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

    const regularThreads = threads.filter(t => !t.lesson_course);
    const lessonThreads = threads.filter(t => Boolean(t.lesson_course));

    const renderThreadsPanel = () => (
        <div className="flex flex-col h-full bg-neutral-950 border-r border-neutral-800">
            <div className="p-3 border-b border-neutral-800 space-y-2">
                <button
                    onClick={handleNewThread}
                    className="w-full py-2 px-3 rounded-xl bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
                >
                    + New Thread
                </button>
                <div className="flex items-center gap-1.5">
                    <button
                        onClick={onOpenStyle}
                        className="flex-auto whitespace-nowrap py-1.5 px-3 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 hover:text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    >
                        Style
                    </button>
                    <button
                        onClick={onOpenAchievements}
                        className="flex-auto whitespace-nowrap py-1.5 px-3 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-amber-300 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    >
                        Achievements
                    </button>
                </div>
                {onOpenCalendar && (
                    <button
                        onClick={onOpenCalendar}
                        className="w-full py-1.5 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-oxblood-600/70 text-neutral-200 hover:text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                    >
                        Masonic Calendar
                    </button>
                )}
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Study Threads
                </div>
                {regularThreads.map(th => (
                    <button
                        key={th.id}
                        onClick={() => selectThreadSafely(th.id)}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                            Number(th.id) === Number(threadId)
                                ? 'bg-oxblood-900 text-white border border-oxblood-600/80 font-bold'
                                : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100 border border-transparent'
                        }`}
                    >
                        <span className="truncate flex-1">{th.title || 'New Conversation'}</span>
                        <span className={`text-[10px] font-mono shrink-0 ${Number(th.id) === Number(threadId) ? 'text-oxblood-200' : 'text-neutral-600'}`}>{th.turn_count || 0}</span>
                    </button>
                ))}

                {lessonThreads.length > 0 && (
                    <>
                        <button
                            type="button"
                            onClick={() => setLessonsOpen(prev => !prev)}
                            className="w-full pt-3 pb-1 px-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-amber-300/80 hover:text-amber-200 cursor-pointer"
                        >
                            <span>Course Lessons ({lessonThreads.length})</span>
                            <svg className={`w-3.5 h-3.5 transition-transform ${lessonsOpen ? '' : '-rotate-90'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                            </svg>
                        </button>
                        {lessonsOpen && lessonThreads.map(th => (
                            <button
                                key={th.id}
                                onClick={() => selectThreadSafely(th.id)}
                                className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                    Number(th.id) === Number(threadId)
                                        ? 'bg-oxblood-900 text-white border border-oxblood-600/80 font-bold'
                                        : 'text-amber-100/80 hover:bg-neutral-900 hover:text-white border border-transparent'
                                }`}
                            >
                                <span className="truncate flex-1">{th.title}</span>
                                <span className={`text-[10px] font-mono shrink-0 ${Number(th.id) === Number(threadId) ? 'text-oxblood-200' : 'text-neutral-600'}`}>{th.turn_count || 0}</span>
                            </button>
                        ))}
                    </>
                )}
            </div>
        </div>
    );

    const renderNotesPanel = () => (
        <div className="flex flex-col h-full bg-neutral-950 border-l border-neutral-800 p-3 space-y-4 overflow-y-auto">
            {/* Study Notes */}
            <div className="flex flex-col flex-1 min-h-[220px] space-y-2">
                <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Study Notes</span>
                    <div className="flex items-center gap-2">
                        {notesSavedMsg && <span className="text-[10px] text-emerald-400 font-bold">{notesSavedMsg}</span>}
                        <button
                            onClick={handleExportMd}
                            className="text-[10px] font-bold uppercase text-neutral-400 hover:text-white cursor-pointer"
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
                    className="flex-1 w-full bg-neutral-900 border border-neutral-800 focus:border-oxblood-500 rounded-xl p-3 text-xs text-neutral-100 placeholder-neutral-500 resize-none outline-none"
                />
                <button
                    onClick={handleSaveNotes}
                    disabled={savingNotes || !notesDirty}
                    className={`w-full py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-colors ${
                        notesDirty
                            ? 'bg-white hover:bg-neutral-200 text-oxblood-900 cursor-pointer'
                            : 'bg-neutral-900 border border-neutral-800 text-neutral-500 cursor-not-allowed'
                    }`}
                >
                    {savingNotes ? 'Saving...' : notesDirty ? 'Save Notes' : 'Notes Saved'}
                </button>
                {notesErrorMsg && (
                    <p className="text-[11px] text-rose-300 leading-snug">{notesErrorMsg}</p>
                )}
            </div>

            {/* Brother Profile Summary */}
            <div className="bg-oxblood-900 border border-oxblood-700/70 rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Brother Profile</span>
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
            <div className="bg-oxblood-900 border border-oxblood-700/70 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white">Central Mentor Style</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px] text-oxblood-200 font-mono">
                    <div>Length: <span className="text-white">{settings?.slider_length ?? 0}</span></div>
                    <div>Prose: <span className="text-white">{settings?.slider_prose ?? 0}</span></div>
                    <div>Depth: <span className="text-white">{settings?.slider_depth ?? 0}</span></div>
                    <div>Style: <span className="text-white">{settings?.slider_tone ?? 0}</span></div>
                </div>
                <p className="text-[10px] text-oxblood-300">Applies globally across all threads.</p>
            </div>

            {/* Masonic Passport / Achievements Summary */}
            <div className="bg-oxblood-900 border border-oxblood-700/70 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Achievements</span>
                    <span className="text-[10px] font-mono text-amber-200 font-bold">
                        {overallAchievementsSummary.earnedAchievements}/{overallAchievementsSummary.totalAchievements}
                    </span>
                </div>
                <div className="space-y-1">
                    <div className="text-[10px] text-oxblood-100 flex items-center justify-between font-mono">
                        <span>Passport</span>
                        <span className="text-amber-300 font-bold">{passportSummary.completedItems}/{passportSummary.totalItems}</span>
                    </div>
                    <div className="w-full h-1.5 bg-oxblood-950 rounded-full overflow-hidden border border-white/15">
                        <div
                            className="h-full bg-gradient-to-r from-white/90 to-amber-300 transition-all duration-300"
                            style={{ width: `${passportSummary.percent}%` }}
                        />
                    </div>
                </div>
                <div className="space-y-1">
                    <div className="text-[10px] text-oxblood-100 flex items-center justify-between font-mono">
                        <span>{!coursesEnabled ? '🔒 ' : ''}Three Degrees</span>
                        <span className="text-amber-300 font-bold">{threeDegreesSummary.completedUnits}/{threeDegreesSummary.totalUnits}</span>
                    </div>
                    <div className="w-full h-1.5 bg-oxblood-950 rounded-full overflow-hidden border border-white/15">
                        <div
                            className="h-full bg-gradient-to-r from-white/90 to-amber-300 transition-all duration-300"
                            style={{ width: `${threeDegreesSummary.percent}%` }}
                        />
                    </div>
                </div>
                <div className="space-y-1">
                    <div className="text-[10px] text-oxblood-100 flex items-center justify-between font-mono">
                        <span>{!coursesEnabled ? '🔒 ' : ''}Liberal Arts</span>
                        <span className="text-amber-300 font-bold">{liberalArtsSummary.completedUnits}/{liberalArtsSummary.totalUnits}</span>
                    </div>
                    <div className="w-full h-1.5 bg-oxblood-950 rounded-full overflow-hidden border border-white/15">
                        <div
                            className="h-full bg-gradient-to-r from-white/90 to-amber-300 transition-all duration-300"
                            style={{ width: `${liberalArtsSummary.percent}%` }}
                        />
                    </div>
                </div>
            </div>
        </div>
    );

    return (
        <div className="h-full w-full flex overflow-hidden bg-neutral-950 relative">
            {/* Desktop Left Sidebar */}
            <aside className="hidden lg:block w-64 shrink-0 h-full">
                {renderThreadsPanel()}
            </aside>

            {/* Center Chat Column */}
            <main className="flex-1 flex flex-col min-w-0 h-full bg-neutral-950">
                {/* Thread Toolbar */}
                <div className="px-4 py-2.5 border-b border-neutral-800 bg-neutral-900 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                        <button
                            onClick={() => setMobileSidebar(mobileSidebar === 'threads' ? null : 'threads')}
                            className="lg:hidden px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-neutral-200 text-xs font-bold"
                        >
                            Threads
                        </button>

                        {lessonInfo ? (
                            <span className="truncate text-sm font-bold text-white text-left">
                                {thread?.title || `${lessonInfo.artTitle} · ${lessonInfo.stageNumber}. ${lessonInfo.stageTitle}`}
                            </span>
                        ) : isEditingTitle ? (
                            <form
                                onSubmit={(e) => { e.preventDefault(); handleSaveTitle(); }}
                                className="flex items-center gap-2 flex-1 max-w-md"
                            >
                                <input
                                    autoFocus
                                    value={titleDraft}
                                    onChange={(e) => setTitleDraft(e.target.value)}
                                    onBlur={handleSaveTitle}
                                    className="flex-1 bg-neutral-950 border border-oxblood-500 rounded-lg px-2.5 py-1 text-xs font-bold text-white outline-none"
                                />
                            </form>
                        ) : (
                            <button
                                onClick={() => setIsEditingTitle(true)}
                                title="Click to rename conversation"
                                className="truncate text-sm font-bold text-white hover:text-oxblood-300 transition-colors cursor-pointer text-left"
                            >
                                {thread?.title || 'New Conversation'}
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {rateLimit?.hourly && (
                            <button
                                onClick={onOpenSubscription}
                                title="Click to view Membership & Quotas"
                                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutral-950 border border-neutral-800 text-[10px] font-mono text-neutral-300 hover:border-oxblood-600 cursor-pointer"
                            >
                                <span className={rateLimit.hourly.remaining === 0 ? 'text-amber-300 font-bold' : 'text-white font-bold'}>
                                    {rateLimit.hourly.remaining}/{rateLimit.hourly.max}
                                </span>
                                <span>/hr</span>
                            </button>
                        )}

                        <button
                            onClick={() => setMobileSidebar(mobileSidebar === 'notes' ? null : 'notes')}
                            className="xl:hidden px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-neutral-200 text-xs font-bold"
                        >
                            Notes
                        </button>
                    </div>
                </div>

                {/* Compact Course Lesson Banner */}
                {lessonInfo && (
                    <div className="px-4 py-2 border-b border-oxblood-700/60 bg-oxblood-950/75 flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <div className="text-[11px] text-oxblood-100 flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                            <span className="font-bold text-amber-300 uppercase tracking-wider text-[10px]">
                                {lessonInfo.courseTitle || (lessonInfo.course === 'three_degrees' ? 'The Three Degrees' : 'Seven Liberal Arts')}
                            </span>
                            <span className="text-neutral-500">·</span>
                            <span className="font-semibold text-white">
                                {lessonInfo.artTitle} — Unit {lessonInfo.stageNumber}: {lessonInfo.stageTitle}
                            </span>
                            {lessonInfo.unitCode && (
                                <span className="text-[9px] font-mono text-oxblood-200 bg-neutral-950/60 border border-white/10 px-1.5 py-0.5 rounded">
                                    {lessonInfo.unitCode}
                                </span>
                            )}
                            {lessonInfo.totalSectionCount > 0 && (
                                <span className="text-[10px] font-mono text-amber-200/90">
                                    {lessonInfo.completedSectionCount || 0}/{lessonInfo.totalSectionCount} sections
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                                lessonInfo.completed
                                    ? 'bg-emerald-950/70 border-emerald-400/50 text-emerald-200'
                                    : 'bg-neutral-950/70 border-amber-400/40 text-amber-200'
                            }`}>
                                {lessonInfo.completed ? '✓ Completed' : 'In Progress'}
                            </span>
                            <button
                                type="button"
                                onClick={onOpenAchievements}
                                className="text-[10px] font-bold uppercase tracking-wider text-amber-300 hover:text-amber-200 underline cursor-pointer"
                            >
                                Achievements
                            </button>
                        </div>
                    </div>
                )}

                {/* Messages Area */}
                <div ref={messagesContainerRef} className="flex-1 overflow-y-auto px-4 md:px-8 py-6 space-y-5 bg-neutral-950">
                    {history.length === 0 && !isSending && (
                        <div className="max-w-xl mx-auto text-center py-12 space-y-3">
                            <img
                                src={logoOutline}
                                alt="Freemason Mentor"
                                className="w-16 h-16 sm:w-20 sm:h-20 mx-auto object-contain drop-shadow-[0_0_18px_rgba(255,255,255,0.16)] select-none"
                            />
                            <h2 className="text-lg font-bold text-white">Welcome, Brother</h2>
                            <p className="text-xs text-neutral-400 leading-relaxed">
                                Ask anything about Freemasonry, symbolism, GLNZ history, ritual preparation tips, or Lodge leadership. Your Mentor remembers your journey and style preferences across every thread.
                            </p>
                        </div>
                    )}

                    {history.map((msg, idx) => {
                        const raw = msg.parts?.[0]?.text || '';
                        if (msg.role === 'milestone') {
                            return (
                                <div key={idx} className="max-w-2xl mx-auto bg-oxblood-900/50 border border-amber-300/45 rounded-xl px-4 py-2.5 text-center text-xs text-amber-200 font-semibold">
                                    ★ {raw}
                                </div>
                            );
                        }
                        if (msg.role === 'user') {
                            return (
                                <div key={idx} className="flex justify-end">
                                    <div className="max-w-[85%] md:max-w-2xl bg-oxblood-900 border border-oxblood-600/75 text-white rounded-2xl rounded-br-sm px-4 py-3 text-sm whitespace-pre-wrap shadow-sm">
                                        {raw}
                                    </div>
                                </div>
                            );
                        }
                        const parsed = parseModelMessage(raw);
                        return (
                            <div key={idx} className="flex justify-start">
                                <div className="max-w-[92%] md:max-w-3xl bg-neutral-900 border border-neutral-800 border-l-2 border-l-oxblood-600 text-neutral-200 rounded-2xl rounded-bl-sm px-5 py-4 text-sm shadow-sm">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                                        Mentor
                                    </div>
                                    <FormattedMessage text={parsed.reply} />
                                </div>
                            </div>
                        );
                    })}

                    {streamingText && (
                        <div className="flex justify-start">
                            <div className="max-w-[92%] md:max-w-3xl bg-neutral-900 border border-neutral-800 border-l-2 border-l-oxblood-600 text-neutral-200 rounded-2xl rounded-bl-sm px-5 py-4 text-sm shadow-sm">
                                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-2">
                                    <span>Mentor</span>
                                    <span className="w-1.5 h-1.5 rounded-full bg-oxblood-500 animate-pulse"></span>
                                </div>
                                <FormattedMessage text={streamingText} />
                            </div>
                        </div>
                    )}

                    {isSending && !streamingText && statusNote && (
                        <div className="flex justify-start">
                            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl px-4 py-3 text-xs text-neutral-300 italic flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-oxblood-500 animate-pulse"></span>
                                {statusNote}
                            </div>
                        </div>
                    )}

                    {errorMsg && (
                        <div className="max-w-2xl mx-auto bg-rose-950/60 border border-rose-500/60 text-rose-100 rounded-xl p-3 text-xs">
                            {errorMsg}
                        </div>
                    )}

                    <div ref={messagesEndRef} />
                </div>

                {/* 2 Suggested Next Topics Buttons */}
                {!isCourseLocked && suggestedTopics.length > 0 && !isSending && (
                    <div className="px-4 md:px-8 pt-2 pb-1 shrink-0 bg-neutral-950">
                        <div className="max-w-3xl mx-auto">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1.5">
                                Suggested Next Topics
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {suggestedTopics.slice(0, 2).map((topic, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => handleSend(topic)}
                                        className="text-left px-3.5 py-2.5 rounded-xl bg-oxblood-900 hover:bg-oxblood-800 border border-oxblood-600/75 hover:border-oxblood-500 text-xs text-oxblood-100 hover:text-white shadow-sm transition-all cursor-pointer"
                                    >
                                        {topic}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* Message Composer */}
                <div className="p-3 md:px-8 md:pb-5 pt-2 shrink-0 bg-neutral-950 border-t border-neutral-800">
                    {isCourseLocked && (
                        <div className="max-w-3xl mx-auto mb-2.5 px-4 py-2.5 rounded-xl bg-amber-950/35 border border-amber-400/50 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-amber-100">
                                🔒 Interactive Mastery Courses require <strong>Member Access</strong> (NZD $5/mo or $50/yr). Your past transcript and progress are preserved.
                            </span>
                            {onOpenSubscription && (
                                <button
                                    type="button"
                                    onClick={onOpenSubscription}
                                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-neutral-200 text-oxblood-900 text-[11px] font-black uppercase tracking-wider cursor-pointer transition-colors"
                                >
                                    Upgrade to Member Access
                                </button>
                            )}
                        </div>
                    )}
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
                            disabled={isSending || isCourseLocked}
                            placeholder={isCourseLocked ? 'Upgrade to Member Access to continue this course lesson.' : 'Type your message here.'}
                            className="flex-1 bg-neutral-900 border border-neutral-800 focus:border-oxblood-500 rounded-xl px-4 py-2.5 text-sm text-neutral-100 placeholder-neutral-500 resize-none outline-none disabled:opacity-60"
                        />
                        <button
                            type="button"
                            onClick={() => handleSend()}
                            disabled={isSending || isCourseLocked || !inputText.trim()}
                            className="px-5 py-3 rounded-xl bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-black uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                        >
                            {isSending ? '...' : 'Send'}
                        </button>
                    </div>
                    <p className="max-w-3xl mx-auto text-[10px] text-neutral-500 text-center mt-1.5">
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
                    className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className={`h-full w-72 max-w-[85vw] ${mobileSidebar === 'notes' ? 'ml-auto' : ''}`}
                    >
                        {mobileSidebar === 'threads' ? renderThreadsPanel() : renderNotesPanel()}
                    </div>
                </div>
            )}

        </div>
    );
}
