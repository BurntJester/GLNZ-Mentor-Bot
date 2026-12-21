import { useState, useEffect, useMemo } from 'react';
import { api } from '../api';
import {
    PASSPORT_META_INFO,
    PASSPORT_SECTIONS,
    PASSPORT_TOTAL_ITEMS,
    computePassportSectionsSummary
} from '../data/masonicPassport';

function getTodayIsoNz() {
    try {
        const parts = {};
        const fmt = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Pacific/Auckland',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });
        for (const p of fmt.formatToParts(new Date())) {
            if (p.type !== 'literal') parts[p.type] = p.value;
        }
        return `${parts.year}-${parts.month}-${parts.day}`;
    } catch {
        return new Date().toISOString().slice(0, 10);
    }
}

function formatDisplayDate(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.toLocaleDateString('en-NZ', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
    });
}

export default function AchievementsPanel({
    profile = {},
    onOpenProfile = null,
    onSummaryChange = null
}) {
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');

    // Passport record details (metadata)
    const [metaDraft, setMetaDraft] = useState({
        mentor_name: '',
        initiated_date: '',
        passed_date: '',
        raised_date: ''
    });
    const [savedMeta, setSavedMeta] = useState({
        mentor_name: '',
        initiated_date: '',
        passed_date: '',
        raised_date: ''
    });
    const [savingMeta, setSavingMeta] = useState(false);
    const [metaSavedMsg, setMetaSavedMsg] = useState('');
    const [metaErrorMsg, setMetaErrorMsg] = useState('');

    // Per-item progress & achievements
    const [progressMap, setProgressMap] = useState({});
    const [achievements, setAchievements] = useState([]);
    const [savingItemKey, setSavingItemKey] = useState(null);
    const [bannerAchievement, setBannerAchievement] = useState(null);

    // Filter & collapsible sections
    const [activeSectionFilter, setActiveSectionFilter] = useState('all');
    const [collapsedSections, setCollapsedSections] = useState({});

    const { sections: sectionSummaries, summary } = useMemo(
        () => computePassportSectionsSummary(progressMap),
        [progressMap]
    );

    const summaryByKey = useMemo(
        () => Object.fromEntries(sectionSummaries.map(s => [s.key, s])),
        [sectionSummaries]
    );

    const achievementBySectionKey = useMemo(
        () => Object.fromEntries(achievements.map(a => [a.section_key, a])),
        [achievements]
    );

    const metaDirty = (
        metaDraft.mentor_name !== savedMeta.mentor_name ||
        metaDraft.initiated_date !== savedMeta.initiated_date ||
        metaDraft.passed_date !== savedMeta.passed_date ||
        metaDraft.raised_date !== savedMeta.raised_date
    );

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setErrorMsg('');

        api.getAchievements()
            .then(res => {
                if (cancelled) return;
                if (res?.success) {
                    const loadedMeta = {
                        mentor_name: res.meta?.mentor_name || '',
                        initiated_date: res.meta?.initiated_date || '',
                        passed_date: res.meta?.passed_date || '',
                        raised_date: res.meta?.raised_date || ''
                    };
                    setMetaDraft(loadedMeta);
                    setSavedMeta(loadedMeta);
                    setProgressMap(res.progress || {});
                    setAchievements(Array.isArray(res.achievements) ? res.achievements : []);
                    if (res.summary && onSummaryChange) {
                        onSummaryChange(res.summary);
                    }
                }
            })
            .catch(err => {
                if (!cancelled) {
                    setErrorMsg(err.message || 'Failed to load Achievements and Masonic Passport.');
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => { cancelled = true; };
    }, []);

    const handleSaveMeta = async (e) => {
        if (e?.preventDefault) e.preventDefault();
        if (savingMeta) return;
        setSavingMeta(true);
        setMetaSavedMsg('');
        setMetaErrorMsg('');
        try {
            const res = await api.updatePassportMeta(metaDraft);
            if (res?.success && res.meta) {
                const nextMeta = {
                    mentor_name: res.meta.mentor_name || '',
                    initiated_date: res.meta.initiated_date || '',
                    passed_date: res.meta.passed_date || '',
                    raised_date: res.meta.raised_date || ''
                };
                setMetaDraft(nextMeta);
                setSavedMeta(nextMeta);
                setMetaSavedMsg('Saved');
                setTimeout(() => setMetaSavedMsg(''), 3000);
            }
        } catch (err) {
            setMetaErrorMsg(err.message || 'Failed to save Passport details.');
        } finally {
            setSavingMeta(false);
        }
    };

    const applyItemUpdate = async (itemKey, updates) => {
        const prevEntry = progressMap[itemKey] || {
            item_key: itemKey,
            completed: false,
            completed_date: '',
            notes: ''
        };
        const prevProgress = progressMap;
        const prevSummary = summary;

        const hasCompleted = Object.prototype.hasOwnProperty.call(updates, 'completed');
        const hasDate = Object.prototype.hasOwnProperty.call(updates, 'completedDate');

        const nextDate = hasDate ? String(updates.completedDate || '') : (prevEntry.completed_date || '');
        let nextCompleted = hasCompleted ? Boolean(updates.completed) : Boolean(prevEntry.completed);
        if (hasDate && nextDate && !hasCompleted) {
            nextCompleted = true;
        }

        const optimisticProgress = {
            ...progressMap,
            [itemKey]: {
                ...prevEntry,
                item_key: itemKey,
                completed: nextCompleted,
                completed_date: nextDate
            }
        };

        setProgressMap(optimisticProgress);
        setErrorMsg('');
        setSavingItemKey(itemKey);

        try {
            const res = await api.updatePassportItem({
                itemKey,
                ...(hasCompleted ? { completed: nextCompleted } : {}),
                ...(hasDate ? { completedDate: nextDate } : {})
            });
            if (res?.success) {
                setProgressMap(res.progress || optimisticProgress);
                setAchievements(Array.isArray(res.achievements) ? res.achievements : []);
                if (res.summary && onSummaryChange) {
                    onSummaryChange(res.summary);
                }
                if (res.newlyUnlockedAchievement) {
                    setBannerAchievement(res.newlyUnlockedAchievement);
                }
            }
        } catch (err) {
            setProgressMap(prevProgress);
            if (onSummaryChange) onSummaryChange(prevSummary);
            setErrorMsg(err.message || 'Could not update activity. Please try again.');
        } finally {
            setSavingItemKey(null);
        }
    };

    const handleToggleSectionFilter = (sectionKey) => {
        setActiveSectionFilter(prev => (prev === sectionKey ? 'all' : sectionKey));
        setCollapsedSections(prev => ({ ...prev, [sectionKey]: false }));
    };

    const handleToggleCollapse = (sectionKey) => {
        setCollapsedSections(prev => ({ ...prev, [sectionKey]: !prev[sectionKey] }));
    };

    const visibleSections = activeSectionFilter === 'all'
        ? PASSPORT_SECTIONS
        : PASSPORT_SECTIONS.filter(sec => sec.key === activeSectionFilter);

    const brotherName = String(profile?.display_name || '').trim();
    const primaryLodge = Array.isArray(profile?.affiliate_lodges) && profile.affiliate_lodges.length > 0
        ? profile.affiliate_lodges[0]
        : '';
    const todayIso = getTodayIsoNz();

    if (loading) {
        return (
            <div className="p-8 h-full flex items-center justify-center text-neutral-400 text-xs uppercase tracking-widest">
                Loading Masonic Passport...
            </div>
        );
    }

    return (
        <div className="p-4 md:p-8 h-full overflow-y-auto space-y-6 fade-in">
            {/* Header & Overall Progress */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-lg md:text-2xl font-bold text-white">Achievements</h3>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-oxblood-900 text-amber-200 border border-oxblood-600/80">
                            Official GLNZ Masonic Passport
                        </span>
                    </div>
                    <p className="text-xs text-neutral-400">
                        Track your personal Masonic development. Tick off activities as you complete them and record the date.
                    </p>
                </div>

                <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 min-w-[240px] space-y-2 shrink-0">
                    <div className="flex items-center justify-between gap-4 text-xs">
                        <span className="font-bold text-white">
                            {summary.completedItems} / {summary.totalItems || PASSPORT_TOTAL_ITEMS} Activities
                        </span>
                        <span className="font-mono font-bold text-amber-300">
                            {summary.percent}%
                        </span>
                    </div>
                    <div className="w-full h-2 bg-neutral-900 rounded-full overflow-hidden border border-neutral-800">
                        <div
                            className="h-full bg-gradient-to-r from-oxblood-600 to-amber-400 transition-all duration-300"
                            style={{ width: `${summary.percent}%` }}
                        />
                    </div>
                    <div className="text-[11px] text-neutral-400 flex items-center justify-between gap-2">
                        <span>Sections Complete</span>
                        <span className="font-mono text-neutral-200 font-semibold">
                            {summary.completedSections} / {summary.totalSections}
                        </span>
                    </div>
                </div>
            </div>

            {errorMsg && (
                <div className="bg-rose-950/60 border border-rose-500/60 text-rose-100 rounded-xl p-3 text-xs flex items-center justify-between gap-3">
                    <span>{errorMsg}</span>
                    <button
                        type="button"
                        onClick={() => setErrorMsg('')}
                        className="text-rose-200 hover:text-white font-bold cursor-pointer"
                    >
                        ×
                    </button>
                </div>
            )}

            {bannerAchievement && (
                <div className="bg-amber-950/40 border border-amber-400/60 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 animate-amber-glow">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-amber-950 border border-amber-300/70 text-amber-200 flex items-center justify-center text-lg shrink-0">
                            ★
                        </div>
                        <div className="min-w-0">
                            <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                                Section Achievement Unlocked
                            </div>
                            <div className="text-sm font-bold text-white truncate">
                                {bannerAchievement.title}
                            </div>
                            <div className="text-xs text-amber-100/80">
                                {bannerAchievement.description}
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setBannerAchievement(null)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-950/70 hover:bg-neutral-900 border border-amber-400/40 text-amber-200 text-xs font-bold cursor-pointer"
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {/* Official GLNZ Aim Callout */}
            <div className="bg-neutral-950/80 border border-neutral-800 border-l-2 border-l-oxblood-600 rounded-xl px-4 py-3 space-y-1">
                <div className="text-xs font-bold text-white">{PASSPORT_META_INFO.subtitle}</div>
                <p className="text-xs text-neutral-400 leading-relaxed">
                    <span className="text-amber-300 font-semibold">Aim:</span> {PASSPORT_META_INFO.aim}
                </p>
            </div>

            {/* Passport Record Details */}
            <form
                onSubmit={handleSaveMeta}
                className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4"
            >
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-white">
                            Passport Record Details
                        </div>
                        <p className="text-[11px] text-neutral-500 mt-0.5">
                            Your name and Mother Lodge are linked from My Profile. Record your Mentor and degree dates here.
                        </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                        {metaErrorMsg && <span className="text-xs text-rose-300 font-semibold">{metaErrorMsg}</span>}
                        {!metaErrorMsg && metaSavedMsg && <span className="text-xs text-emerald-400 font-semibold">{metaSavedMsg}</span>}
                        <button
                            type="submit"
                            disabled={savingMeta || !metaDirty}
                            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-colors ${
                                metaDirty
                                    ? 'bg-white hover:bg-neutral-200 text-oxblood-900 cursor-pointer shadow-sm'
                                    : 'bg-neutral-900 border border-neutral-800 text-neutral-500 cursor-not-allowed'
                            }`}
                        >
                            {savingMeta ? 'Saving...' : metaDirty ? 'Save Details' : 'Details Saved'}
                        </button>
                    </div>
                </div>

                {/* Brother & Lodge from Profile */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-neutral-800/80">
                    <div className="bg-neutral-900/70 border border-neutral-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Brother</div>
                            <div className={`text-xs truncate mt-0.5 ${brotherName ? 'text-white font-semibold' : 'text-neutral-500 italic'}`}>
                                {brotherName || 'Not set in Profile'}
                            </div>
                        </div>
                        {onOpenProfile && (
                            <button
                                type="button"
                                onClick={onOpenProfile}
                                className="text-[10px] font-bold uppercase tracking-wider text-amber-300 hover:text-amber-200 underline shrink-0 cursor-pointer"
                            >
                                Edit in Profile
                            </button>
                        )}
                    </div>

                    <div className="bg-neutral-900/70 border border-neutral-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Lodge</div>
                            <div className={`text-xs truncate mt-0.5 ${primaryLodge ? 'text-white font-semibold' : 'text-neutral-500 italic'}`}>
                                {primaryLodge || 'Not set in Profile'}
                            </div>
                        </div>
                        {onOpenProfile && (
                            <button
                                type="button"
                                onClick={onOpenProfile}
                                className="text-[10px] font-bold uppercase tracking-wider text-amber-300 hover:text-amber-200 underline shrink-0 cursor-pointer"
                            >
                                Edit in Profile
                            </button>
                        )}
                    </div>
                </div>

                {/* Editable Mentor & Degree Dates */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1">
                        <label htmlFor="passport-mentor-name" className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                            Mentor
                        </label>
                        <input
                            id="passport-mentor-name"
                            type="text"
                            maxLength={120}
                            value={metaDraft.mentor_name}
                            onChange={(e) => setMetaDraft(prev => ({ ...prev, mentor_name: e.target.value }))}
                            placeholder="Mentor's name"
                            className="w-full bg-neutral-900 border border-neutral-700 focus:border-oxblood-500 rounded-xl px-3 py-2 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                        />
                    </div>

                    <div className="space-y-1">
                        <label htmlFor="passport-initiated-date" className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                            Initiated
                        </label>
                        <input
                            id="passport-initiated-date"
                            type="date"
                            value={metaDraft.initiated_date}
                            onChange={(e) => setMetaDraft(prev => ({ ...prev, initiated_date: e.target.value }))}
                            className="w-full bg-neutral-900 border border-neutral-700 focus:border-oxblood-500 rounded-xl px-3 py-2 text-xs text-neutral-100 outline-none [color-scheme:dark]"
                        />
                    </div>

                    <div className="space-y-1">
                        <label htmlFor="passport-passed-date" className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                            Passed
                        </label>
                        <input
                            id="passport-passed-date"
                            type="date"
                            value={metaDraft.passed_date}
                            onChange={(e) => setMetaDraft(prev => ({ ...prev, passed_date: e.target.value }))}
                            className="w-full bg-neutral-900 border border-neutral-700 focus:border-oxblood-500 rounded-xl px-3 py-2 text-xs text-neutral-100 outline-none [color-scheme:dark]"
                        />
                    </div>

                    <div className="space-y-1">
                        <label htmlFor="passport-raised-date" className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                            Raised
                        </label>
                        <input
                            id="passport-raised-date"
                            type="date"
                            value={metaDraft.raised_date}
                            onChange={(e) => setMetaDraft(prev => ({ ...prev, raised_date: e.target.value }))}
                            className="w-full bg-neutral-900 border border-neutral-700 focus:border-oxblood-500 rounded-xl px-3 py-2 text-xs text-neutral-100 outline-none [color-scheme:dark]"
                        />
                    </div>
                </div>
            </form>

            {/* 4 Section Achievement Summary Cards */}
            <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {sectionSummaries.map(sec => {
                        const isSelected = activeSectionFilter === sec.key;
                        const earnedRecord = achievementBySectionKey[sec.key];
                        const statusText = sec.isComplete
                            ? '★ Achievement Unlocked'
                            : sec.completedCount > 0
                            ? 'In Progress'
                            : 'Not Started';

                        return (
                            <button
                                key={sec.key}
                                type="button"
                                onClick={() => handleToggleSectionFilter(sec.key)}
                                className={`text-left rounded-2xl p-4 border transition-all cursor-pointer space-y-2.5 ${
                                    sec.isComplete
                                        ? isSelected
                                            ? 'bg-amber-950/35 border-amber-300 shadow-md'
                                            : 'bg-amber-950/20 border-amber-400/55 hover:border-amber-300'
                                        : isSelected
                                        ? 'bg-oxblood-900/45 border-oxblood-500 shadow-md'
                                        : 'bg-neutral-950 border-neutral-800 hover:border-neutral-600'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="text-xs font-bold text-white leading-snug">
                                        {sec.title}
                                    </div>
                                    <span className={`text-[10px] font-mono font-bold shrink-0 px-2 py-0.5 rounded-full border ${
                                        sec.isComplete
                                            ? 'bg-amber-950/80 border-amber-400/60 text-amber-200'
                                            : 'bg-neutral-900 border-neutral-700 text-neutral-300'
                                    }`}>
                                        {sec.completedCount}/{sec.totalCount}
                                    </span>
                                </div>

                                <div className="w-full h-1.5 bg-neutral-900 rounded-full overflow-hidden border border-neutral-800">
                                    <div
                                        className={`h-full transition-all duration-300 ${
                                            sec.isComplete ? 'bg-amber-400' : 'bg-oxblood-600'
                                        }`}
                                        style={{ width: `${sec.percent}%` }}
                                    />
                                </div>

                                <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                                    <span className={sec.isComplete ? 'text-amber-300' : sec.completedCount > 0 ? 'text-neutral-300' : 'text-neutral-500'}>
                                        {statusText}
                                    </span>
                                    {earnedRecord?.earned_at && (
                                        <span className="text-amber-200/70 font-mono normal-case">
                                            {new Date(earnedRecord.earned_at).toLocaleDateString('en-NZ', { day: 'numeric', month: 'short' })}
                                        </span>
                                    )}
                                </div>
                            </button>
                        );
                    })}
                </div>
                <p className="text-[11px] text-neutral-500">
                    Complete every activity in a section to earn its Achievement. Expanded Achievement displays and recognition details will be added next.
                </p>
            </div>

            {/* Section Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => setActiveSectionFilter('all')}
                    className={`px-3 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
                        activeSectionFilter === 'all'
                            ? 'bg-white text-oxblood-900 border-white font-bold'
                            : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-600 hover:text-white font-semibold'
                    }`}
                >
                    All Sections
                </button>
                {PASSPORT_SECTIONS.map(sec => (
                    <button
                        key={sec.key}
                        type="button"
                        onClick={() => setActiveSectionFilter(sec.key)}
                        className={`px-3 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
                            activeSectionFilter === sec.key
                                ? 'bg-white text-oxblood-900 border-white font-bold'
                                : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-600 hover:text-white font-semibold'
                        }`}
                    >
                        {sec.title}
                    </button>
                ))}
            </div>

            {/* Collapsible Passport Section Cards */}
            <div className="space-y-4 pb-6">
                {visibleSections.map(section => {
                    const secSummary = summaryByKey[section.key];
                    const isCollapsed = Boolean(collapsedSections[section.key]);
                    const degreeDateValue = section.degreeDateField ? savedMeta[section.degreeDateField] : '';
                    const earnedRecord = achievementBySectionKey[section.key];

                    return (
                        <div
                            key={section.key}
                            className={`rounded-2xl border overflow-hidden transition-colors ${
                                secSummary?.isComplete
                                    ? 'bg-neutral-950 border-amber-500/45'
                                    : 'bg-neutral-950 border-neutral-800'
                            }`}
                        >
                            {/* Section Header */}
                            <button
                                type="button"
                                onClick={() => handleToggleCollapse(section.key)}
                                className={`w-full px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                                    secSummary?.isComplete
                                        ? 'bg-amber-950/20 hover:bg-amber-950/30 border-b border-amber-500/25'
                                        : 'bg-neutral-900/75 hover:bg-neutral-900 border-b border-neutral-800'
                                }`}
                            >
                                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                                    <svg
                                        className={`w-4 h-4 text-neutral-400 transition-transform shrink-0 ${isCollapsed ? '-rotate-90' : ''}`}
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                    >
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                                    </svg>
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h4 className="text-sm sm:text-base font-bold text-white">
                                                {section.title}
                                            </h4>
                                            {section.degreeDateLabel && degreeDateValue && (
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-950 border border-neutral-700 text-neutral-200">
                                                    {section.degreeDateLabel}: {formatDisplayDate(degreeDateValue)}
                                                </span>
                                            )}
                                            {secSummary?.isComplete && (
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-950/80 border border-amber-400/60 text-amber-200">
                                                    ★ Achievement Unlocked
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-neutral-400 mt-0.5">
                                            {section.subtitle}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2.5 shrink-0">
                                    <div className="hidden sm:block w-24 h-1.5 bg-neutral-950 rounded-full overflow-hidden border border-neutral-800">
                                        <div
                                            className={`h-full transition-all duration-300 ${secSummary?.isComplete ? 'bg-amber-400' : 'bg-oxblood-600'}`}
                                            style={{ width: `${secSummary?.percent || 0}%` }}
                                        />
                                    </div>
                                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border ${
                                        secSummary?.isComplete
                                            ? 'bg-amber-950/80 border-amber-400/50 text-amber-200'
                                            : 'bg-neutral-950 border-neutral-700 text-neutral-200'
                                    }`}>
                                        {secSummary?.completedCount || 0} / {section.items.length}
                                    </span>
                                </div>
                            </button>

                            {/* Activity Rows */}
                            {!isCollapsed && (
                                <div className="divide-y divide-neutral-800/80">
                                    {section.items.map(item => {
                                        const entry = progressMap[item.key] || {};
                                        const isDone = Boolean(entry.completed);
                                        const dateVal = entry.completed_date || '';
                                        const isSaving = savingItemKey === item.key;

                                        return (
                                            <div
                                                key={item.key}
                                                className={`px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                                                    isDone ? 'bg-emerald-950/10' : 'hover:bg-neutral-900/40'
                                                }`}
                                            >
                                                <div className="flex items-start gap-3 flex-1 min-w-0">
                                                    <button
                                                        type="button"
                                                        role="checkbox"
                                                        aria-checked={isDone}
                                                        aria-label={`Mark "${item.label}" as ${isDone ? 'incomplete' : 'complete'}`}
                                                        disabled={isSaving}
                                                        onClick={() => applyItemUpdate(item.key, { completed: !isDone })}
                                                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-60 ${
                                                            isDone
                                                                ? 'bg-oxblood-600 border-oxblood-500 text-white'
                                                                : 'bg-neutral-900 border-neutral-600 hover:border-amber-400/70 text-transparent'
                                                        }`}
                                                    >
                                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                                                        </svg>
                                                    </button>

                                                    <div
                                                        onClick={() => !isSaving && applyItemUpdate(item.key, { completed: !isDone })}
                                                        className="min-w-0 cursor-pointer select-none"
                                                    >
                                                        <div className={`text-xs sm:text-sm leading-snug ${isDone ? 'text-white font-medium' : 'text-neutral-200'}`}>
                                                            {item.label}
                                                        </div>
                                                        {item.detail && (
                                                            <div className="text-[11px] text-neutral-400 mt-0.5 leading-snug">
                                                                {item.detail}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Date Controls */}
                                                <div className="flex items-center gap-2 pl-8 sm:pl-0 shrink-0">
                                                    <input
                                                        type="date"
                                                        aria-label={`Completion date for ${item.label}`}
                                                        value={dateVal}
                                                        disabled={isSaving}
                                                        onChange={(e) => applyItemUpdate(item.key, { completedDate: e.target.value })}
                                                        className="bg-neutral-900 border border-neutral-700 focus:border-oxblood-500 rounded-lg px-2.5 py-1.5 text-[11px] text-neutral-100 outline-none [color-scheme:dark] disabled:opacity-60"
                                                    />
                                                    {!dateVal ? (
                                                        <button
                                                            type="button"
                                                            disabled={isSaving}
                                                            onClick={() => applyItemUpdate(item.key, { completed: true, completedDate: todayIso })}
                                                            className="px-2 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-oxblood-500 text-[10px] font-bold uppercase tracking-wider text-neutral-300 hover:text-white cursor-pointer transition-colors disabled:opacity-60"
                                                            title="Stamp today's date (NZ)"
                                                        >
                                                            Today
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            disabled={isSaving}
                                                            onClick={() => applyItemUpdate(item.key, { completedDate: '' })}
                                                            aria-label="Clear completion date"
                                                            title="Clear date"
                                                            className="w-7 h-7 rounded-lg bg-neutral-900 hover:bg-rose-950/70 border border-neutral-700 hover:border-rose-500/60 text-neutral-400 hover:text-rose-200 flex items-center justify-center text-sm leading-none cursor-pointer transition-colors disabled:opacity-60"
                                                        >
                                                            ×
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}

                                    {/* Completion Banner */}
                                    {secSummary?.isComplete && (
                                        <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-oxblood-900/50 via-amber-950/35 to-oxblood-900/50 border-t border-amber-400/35 flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2.5 text-xs">
                                                <span className="text-amber-300 text-base">★</span>
                                                <span className="text-amber-100 font-semibold">
                                                    {section.achievementTitle} unlocked — all {section.items.length} activities completed!
                                                </span>
                                            </div>
                                            {earnedRecord?.earned_at && (
                                                <span className="text-[11px] font-mono text-amber-200/80">
                                                    Earned {new Date(earnedRecord.earned_at).toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
