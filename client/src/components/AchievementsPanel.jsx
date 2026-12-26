import { useState, useEffect, useMemo, useRef } from 'react';
import { api } from '../api';
import {
    PASSPORT_META_INFO,
    PASSPORT_SECTIONS,
    PASSPORT_TOTAL_ITEMS,
    computePassportSectionsSummary
} from '../data/masonicPassport';
import {
    LIBERAL_ARTS,
    LIBERAL_ARTS_TOTAL_UNITS,
    getLiberalArtsLessonKey,
    computeLiberalArtsSummary
} from '../data/liberalArtsCourse';
import {
    THREE_DEGREES,
    THREE_DEGREES_TOTAL_UNITS,
    getThreeDegreesLessonKey,
    computeThreeDegreesSummary
} from '../data/threeDegreesCourse';

const STAGE_RANK_MAP = {
    public: 0,
    ea: 1,
    fc: 2,
    mm: 3,
    mark: 4,
    excellent: 5,
    royal_arch: 6
};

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
    coursesEnabled = null,
    onOpenSubscription = null,
    onSummaryChange = null,
    onOpenLessonThread = null,
    onOpenProfile = null
}) {
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [errorRequiresSub, setErrorRequiresSub] = useState(false);
    const [serverCoursesEnabled, setServerCoursesEnabled] = useState(null);
    const [activeTrack, setActiveTrack] = useState('passport'); // 'passport' | 'three_degrees' | 'liberal_arts'

    // Masonic Passport state
    const [progressMap, setProgressMap] = useState({});
    const [achievements, setAchievements] = useState([]);
    const [savingItemKeys, setSavingItemKeys] = useState({});
    const inFlightPassportRef = useRef(0);
    const summariesRef = useRef({
        passportSummary: null,
        liberalArtsSummary: null,
        threeDegreesSummary: null,
        onSummaryChange: null
    });
    const [bannerAchievement, setBannerAchievement] = useState(null);
    const [activeSectionFilter, setActiveSectionFilter] = useState('all');
    const [collapsedSections, setCollapsedSections] = useState({});

    // Seven Liberal Arts course state
    const [laProgressMap, setLaProgressMap] = useState({});
    const [laGraduateProfile, setLaGraduateProfile] = useState(null);
    const [laOpenThreads, setLaOpenThreads] = useState({});
    const [laAchievements, setLaAchievements] = useState([]);
    const [laFilter, setLaFilter] = useState('all'); // 'all' | 'Trivium' | 'Quadrivium' | artKey
    const [laCollapsedArts, setLaCollapsedArts] = useState({});
    const [laExpandedPlans, setLaExpandedPlans] = useState({});
    const [openingLessonKey, setOpeningLessonKey] = useState(null);

    // The Three Degrees course state
    const [tdProgressMap, setTdProgressMap] = useState({});
    const [tdGraduateProfile, setTdGraduateProfile] = useState(null);
    const [tdOpenThreads, setTdOpenThreads] = useState({});
    const [tdAchievements, setTdAchievements] = useState([]);
    const [tdFilter, setTdFilter] = useState('all'); // 'all' | 'ea' | 'fc' | 'mm'
    const [tdCollapsedDegrees, setTdCollapsedDegrees] = useState({});
    const [tdExpandedPlans, setTdExpandedPlans] = useState({});

    const userStageRank = STAGE_RANK_MAP[String(profile?.masonic_stage || 'public').toLowerCase()] ?? 0;
    const hasCourseAccess = coursesEnabled !== null ? Boolean(coursesEnabled) : Boolean(serverCoursesEnabled);

    const { sections: sectionSummaries, summary: passportSummary } = useMemo(
        () => computePassportSectionsSummary(progressMap),
        [progressMap]
    );

    const { arts: liberalArtsCards, summary: liberalArtsSummary } = useMemo(
        () => computeLiberalArtsSummary(laProgressMap, laGraduateProfile),
        [laProgressMap, laGraduateProfile]
    );

    const { degrees: threeDegreesCards, summary: threeDegreesSummary } = useMemo(
        () => computeThreeDegreesSummary(tdProgressMap, tdGraduateProfile),
        [tdProgressMap, tdGraduateProfile]
    );

    const overallSummary = useMemo(() => ({
        earnedAchievements:
            passportSummary.completedSections +
            liberalArtsSummary.completedArts +
            threeDegreesSummary.completedDegrees,
        totalAchievements:
            passportSummary.totalSections +
            liberalArtsSummary.totalArts +
            threeDegreesSummary.totalDegrees
    }), [passportSummary, liberalArtsSummary, threeDegreesSummary]);

    const summaryByKey = useMemo(
        () => Object.fromEntries(sectionSummaries.map(s => [s.key, s])),
        [sectionSummaries]
    );

    const achievementBySectionKey = useMemo(
        () => Object.fromEntries(achievements.map(a => [a.section_key, a])),
        [achievements]
    );

    const laAchievementByArtKey = useMemo(
        () => Object.fromEntries(laAchievements.map(a => [a.section_key, a])),
        [laAchievements]
    );

    const tdAchievementByDegreeKey = useMemo(
        () => Object.fromEntries(tdAchievements.map(a => [a.section_key, a])),
        [tdAchievements]
    );

    useEffect(() => {
        summariesRef.current = {
            passportSummary,
            liberalArtsSummary,
            threeDegreesSummary,
            onSummaryChange
        };
    }, [passportSummary, liberalArtsSummary, threeDegreesSummary, onSummaryChange]);

    const emitSummaries = (nextPassportSummary, nextLaSummary, nextTdSummary) => {
        const { onSummaryChange: cb, passportSummary: curP, liberalArtsSummary: curL, threeDegreesSummary: curT } = summariesRef.current;
        if (!cb) return;
        const pSum = nextPassportSummary || curP;
        const lSum = nextLaSummary || curL;
        const tSum = nextTdSummary || curT;
        cb({
            passportSummary: pSum,
            liberalArtsSummary: lSum,
            threeDegreesSummary: tSum,
            overallSummary: {
                earnedAchievements:
                    (pSum?.completedSections || 0) +
                    (lSum?.completedArts || 0) +
                    (tSum?.completedDegrees || 0),
                totalAchievements:
                    (pSum?.totalSections || 4) +
                    (lSum?.totalArts || 7) +
                    (tSum?.totalDegrees || 3)
            }
        });
    };

    useEffect(() => {
        let cancelled = false;

        api.getAchievements()
            .then(res => {
                if (cancelled) return;
                if (res?.success) {
                    if (typeof res.coursesEnabled === 'boolean') {
                        setServerCoursesEnabled(res.coursesEnabled);
                    }
                    setProgressMap(res.progress || {});
                    setAchievements(Array.isArray(res.achievements) ? res.achievements : []);
                    const la = res.liberalArts || {};
                    setLaProgressMap(la.progress || {});
                    setLaGraduateProfile(la.graduateProfile || null);
                    setLaOpenThreads(la.openThreadsByLessonKey || {});
                    setLaAchievements(Array.isArray(la.achievements) ? la.achievements : []);
                    const td = res.threeDegrees || {};
                    setTdProgressMap(td.progress || {});
                    setTdGraduateProfile(td.graduateProfile || null);
                    setTdOpenThreads(td.openThreadsByLessonKey || {});
                    setTdAchievements(Array.isArray(td.achievements) ? td.achievements : []);
                    const { onSummaryChange: cb, passportSummary: curP, liberalArtsSummary: curL, threeDegreesSummary: curT } = summariesRef.current;
                    if (cb) {
                        const pSum = res.summary || curP;
                        const lSum = la.summary || curL;
                        const tSum = td.summary || curT;
                        cb({
                            passportSummary: pSum,
                            liberalArtsSummary: lSum,
                            threeDegreesSummary: tSum,
                            overallSummary: res.overallSummary || {
                                earnedAchievements:
                                    (pSum?.completedSections || 0) +
                                    (lSum?.completedArts || 0) +
                                    (tSum?.completedDegrees || 0),
                                totalAchievements:
                                    (pSum?.totalSections || 4) +
                                    (lSum?.totalArts || 7) +
                                    (tSum?.totalDegrees || 3)
                            }
                        });
                    }
                }
            })
            .catch(err => {
                if (!cancelled) {
                    setErrorMsg(err.message || 'Failed to load Achievements.');
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => { cancelled = true; };
    }, []);

    const applyItemUpdate = async (itemKey, updates) => {
        const prevEntry = progressMap[itemKey] || {
            item_key: itemKey,
            completed: false,
            completed_date: '',
            notes: ''
        };

        const hasCompleted = Object.prototype.hasOwnProperty.call(updates, 'completed');
        const hasDate = Object.prototype.hasOwnProperty.call(updates, 'completedDate');

        const nextDate = hasDate ? String(updates.completedDate || '') : (prevEntry.completed_date || '');
        let nextCompleted = hasCompleted ? Boolean(updates.completed) : Boolean(prevEntry.completed);
        if (hasDate && nextDate && !hasCompleted) {
            nextCompleted = true;
        }

        setProgressMap(prev => {
            const current = prev[itemKey] || prevEntry;
            return {
                ...prev,
                [itemKey]: {
                    ...current,
                    item_key: itemKey,
                    completed: nextCompleted,
                    completed_date: nextDate
                }
            };
        });
        setErrorMsg('');
        inFlightPassportRef.current += 1;
        setSavingItemKeys(prev => ({ ...prev, [itemKey]: true }));

        try {
            const res = await api.updatePassportItem({
                itemKey,
                ...(hasCompleted ? { completed: nextCompleted } : {}),
                ...(hasDate ? { completedDate: nextDate } : {})
            });
            inFlightPassportRef.current = Math.max(0, inFlightPassportRef.current - 1);
            if (res?.success) {
                if (inFlightPassportRef.current === 0 && res.progress) {
                    setProgressMap(res.progress);
                } else if (res.item) {
                    setProgressMap(prev => ({ ...prev, [itemKey]: res.item }));
                }
                setAchievements(Array.isArray(res.achievements) ? res.achievements : []);
                if (res.summary) {
                    emitSummaries(res.summary, null, null);
                }
                if (res.newlyUnlockedAchievement) {
                    setBannerAchievement(res.newlyUnlockedAchievement);
                }
            }
        } catch (err) {
            inFlightPassportRef.current = Math.max(0, inFlightPassportRef.current - 1);
            setProgressMap(prev => ({ ...prev, [itemKey]: prevEntry }));
            setErrorMsg(err.message || 'Could not update activity. Please try again.');
        } finally {
            setSavingItemKeys(prev => {
                const next = { ...prev };
                delete next[itemKey];
                return next;
            });
        }
    };

    const handleOpenLesson = async (artKey, stageKey) => {
        if (!hasCourseAccess) {
            if (onOpenSubscription) onOpenSubscription();
            return;
        }
        const lessonKey = getLiberalArtsLessonKey(artKey, stageKey);
        if (openingLessonKey) return;
        setOpeningLessonKey(lessonKey);
        setErrorMsg('');
        setErrorRequiresSub(false);
        try {
            const res = await api.openLiberalArtsLesson({ artKey, stageKey });
            if (res?.success && res.thread) {
                setLaOpenThreads(prev => ({ ...prev, [lessonKey]: res.thread.id }));
                if (onOpenLessonThread) {
                    onOpenLessonThread(res.thread);
                }
            }
        } catch (err) {
            setErrorRequiresSub(err?.code === 'SUBSCRIPTION_REQUIRED');
            setErrorMsg(err.message || 'Failed to open lesson conversation.');
        } finally {
            setOpeningLessonKey(null);
        }
    };

    const handleOpenThreeDegreesLesson = async (degreeKey, unitKey) => {
        if (!hasCourseAccess) {
            if (onOpenSubscription) onOpenSubscription();
            return;
        }
        const lessonKey = getThreeDegreesLessonKey(degreeKey, unitKey);
        if (openingLessonKey) return;
        setOpeningLessonKey(`td:${lessonKey}`);
        setErrorMsg('');
        setErrorRequiresSub(false);
        try {
            const res = await api.openThreeDegreesLesson({ degreeKey, unitKey });
            if (res?.success && res.thread) {
                setTdOpenThreads(prev => ({ ...prev, [lessonKey]: res.thread.id }));
                if (onOpenLessonThread) {
                    onOpenLessonThread(res.thread);
                }
            }
        } catch (err) {
            setErrorRequiresSub(err?.code === 'SUBSCRIPTION_REQUIRED');
            setErrorMsg(err.message || 'Failed to open Three Degrees lesson.');
        } finally {
            setOpeningLessonKey(null);
        }
    };

    const handleToggleSectionFilter = (sectionKey) => {
        setActiveSectionFilter(prev => (prev === sectionKey ? 'all' : sectionKey));
        setCollapsedSections(prev => ({ ...prev, [sectionKey]: false }));
    };

    const handleToggleCollapse = (sectionKey) => {
        setCollapsedSections(prev => ({ ...prev, [sectionKey]: !prev[sectionKey] }));
    };

    const handleToggleLaFilter = (value) => {
        setLaFilter(prev => (prev === value ? 'all' : value));
        if (LIBERAL_ARTS.some(a => a.key === value)) {
            setLaCollapsedArts(prev => ({ ...prev, [value]: false }));
        }
    };

    const handleToggleLaCollapse = (artKey) => {
        setLaCollapsedArts(prev => ({ ...prev, [artKey]: !prev[artKey] }));
    };

    const handleToggleTdFilter = (value) => {
        setTdFilter(prev => (prev === value ? 'all' : value));
        if (THREE_DEGREES.some(d => d.key === value)) {
            setTdCollapsedDegrees(prev => ({ ...prev, [value]: false }));
        }
    };

    const handleToggleTdCollapse = (degreeKey) => {
        setTdCollapsedDegrees(prev => ({ ...prev, [degreeKey]: !prev[degreeKey] }));
    };

    const visibleSections = activeSectionFilter === 'all'
        ? PASSPORT_SECTIONS
        : PASSPORT_SECTIONS.filter(sec => sec.key === activeSectionFilter);

    const visibleThreeDegrees = tdFilter === 'all'
        ? threeDegreesCards
        : threeDegreesCards.filter(degree => degree.key === tdFilter);

    const visibleLiberalArts = laFilter === 'all'
        ? liberalArtsCards
        : laFilter === 'Trivium' || laFilter === 'Quadrivium'
        ? liberalArtsCards.filter(art => art.group === laFilter)
        : liberalArtsCards.filter(art => art.key === laFilter);

    const todayIso = getTodayIsoNz();

    if (loading) {
        return (
            <div className="p-8 h-full flex items-center justify-center text-neutral-400 text-xs uppercase tracking-widest">
                Loading Achievements...
            </div>
        );
    }

    return (
        <div className="p-4 md:p-8 h-full overflow-y-auto space-y-6 fade-in">
            {/* Header & Combined Progress */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-lg md:text-2xl font-bold text-white">Achievements</h3>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-oxblood-900 text-amber-200 border border-oxblood-600/80">
                            {overallSummary.earnedAchievements} / {overallSummary.totalAchievements} Achievements
                        </span>
                    </div>
                    <p className="text-xs text-neutral-400">
                        Track your GLNZ Masonic Passport and complete interactive mastery-tutoring courses on The Three Degrees and Seven Liberal Arts.
                    </p>
                </div>

                {/* Track Progress Summary */}
                <div className="bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 min-w-[260px] space-y-2 shrink-0">
                    {activeTrack === 'passport' ? (
                        <>
                            <div className="flex items-center justify-between gap-4 text-xs">
                                <span className="font-bold text-white">
                                    {passportSummary.completedItems} / {passportSummary.totalItems || PASSPORT_TOTAL_ITEMS} Passport Activities
                                </span>
                                <span className="font-mono font-bold text-amber-300">
                                    {passportSummary.percent}%
                                </span>
                            </div>
                            <div className="w-full h-2 bg-neutral-900 rounded-full overflow-hidden border border-neutral-800">
                                <div
                                    className="h-full bg-gradient-to-r from-oxblood-600 to-amber-400 transition-all duration-300"
                                    style={{ width: `${passportSummary.percent}%` }}
                                />
                            </div>
                            <div className="text-[11px] text-neutral-400 flex items-center justify-between gap-2">
                                <span>Sections Complete</span>
                                <span className="font-mono text-neutral-200 font-semibold">
                                    {passportSummary.completedSections} / {passportSummary.totalSections}
                                </span>
                            </div>
                        </>
                    ) : activeTrack === 'three_degrees' ? (
                        <>
                            <div className="flex items-center justify-between gap-4 text-xs">
                                <span className="font-bold text-white">
                                    {threeDegreesSummary.completedUnits} / {threeDegreesSummary.totalUnits || THREE_DEGREES_TOTAL_UNITS} Lessons Complete
                                </span>
                                <span className="font-mono font-bold text-amber-300">
                                    {threeDegreesSummary.percent}%
                                </span>
                            </div>
                            <div className="w-full h-2 bg-neutral-900 rounded-full overflow-hidden border border-neutral-800">
                                <div
                                    className="h-full bg-gradient-to-r from-oxblood-600 to-amber-400 transition-all duration-300"
                                    style={{ width: `${threeDegreesSummary.percent}%` }}
                                />
                            </div>
                            <div className="text-[11px] text-neutral-400 flex items-center justify-between gap-2">
                                <span>Degrees Mastered</span>
                                <span className="font-mono text-neutral-200 font-semibold">
                                    {threeDegreesSummary.completedDegrees} / {threeDegreesSummary.totalDegrees}
                                </span>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="flex items-center justify-between gap-4 text-xs">
                                <span className="font-bold text-white">
                                    {liberalArtsSummary.completedUnits} / {liberalArtsSummary.totalUnits || LIBERAL_ARTS_TOTAL_UNITS} Lessons Complete
                                </span>
                                <span className="font-mono font-bold text-amber-300">
                                    {liberalArtsSummary.percent}%
                                </span>
                            </div>
                            <div className="w-full h-2 bg-neutral-900 rounded-full overflow-hidden border border-neutral-800">
                                <div
                                    className="h-full bg-gradient-to-r from-oxblood-600 to-amber-400 transition-all duration-300"
                                    style={{ width: `${liberalArtsSummary.percent}%` }}
                                />
                            </div>
                            <div className="text-[11px] text-neutral-400 flex items-center justify-between gap-2">
                                <span>Liberal Arts Mastered</span>
                                <span className="font-mono text-neutral-200 font-semibold">
                                    {liberalArtsSummary.completedArts} / {liberalArtsSummary.totalArts}
                                </span>
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* Track Switcher */}
            <div className="inline-flex flex-wrap gap-2 p-1 bg-neutral-950 border border-neutral-800 rounded-xl">
                <button
                    type="button"
                    onClick={() => setActiveTrack('passport')}
                    className={`px-4 py-2 rounded-lg text-xs inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        activeTrack === 'passport'
                            ? 'bg-white text-oxblood-900 font-bold shadow-sm'
                            : 'text-neutral-300 hover:text-white hover:bg-neutral-900 font-semibold'
                    }`}
                >
                    <span>Masonic Passport</span>
                    <span className={`text-[10px] font-mono ${activeTrack === 'passport' ? 'text-oxblood-700' : 'text-amber-300'}`}>
                        {passportSummary.completedItems}/{passportSummary.totalItems || PASSPORT_TOTAL_ITEMS}
                    </span>
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTrack('three_degrees')}
                    className={`px-4 py-2 rounded-lg text-xs inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        activeTrack === 'three_degrees'
                            ? 'bg-white text-oxblood-900 font-bold shadow-sm'
                            : 'text-neutral-300 hover:text-white hover:bg-neutral-900 font-semibold'
                    }`}
                >
                    <span>{!hasCourseAccess ? '🔒 ' : ''}The Three Degrees</span>
                    <span className={`text-[10px] font-mono ${activeTrack === 'three_degrees' ? 'text-oxblood-700' : 'text-amber-300'}`}>
                        {threeDegreesSummary.completedUnits}/{threeDegreesSummary.totalUnits || THREE_DEGREES_TOTAL_UNITS}
                    </span>
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTrack('liberal_arts')}
                    className={`px-4 py-2 rounded-lg text-xs inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        activeTrack === 'liberal_arts'
                            ? 'bg-white text-oxblood-900 font-bold shadow-sm'
                            : 'text-neutral-300 hover:text-white hover:bg-neutral-900 font-semibold'
                    }`}
                >
                    <span>{!hasCourseAccess ? '🔒 ' : ''}Seven Liberal Arts</span>
                    <span className={`text-[10px] font-mono ${activeTrack === 'liberal_arts' ? 'text-oxblood-700' : 'text-amber-300'}`}>
                        {liberalArtsSummary.completedUnits}/{liberalArtsSummary.totalUnits || LIBERAL_ARTS_TOTAL_UNITS}
                    </span>
                </button>
            </div>

            {errorMsg && (
                <div className="bg-rose-950/60 border border-rose-500/60 text-rose-100 rounded-xl p-3 text-xs flex flex-wrap items-center justify-between gap-3">
                    <span>{errorMsg}</span>
                    <div className="flex items-center gap-2 shrink-0">
                        {errorRequiresSub && onOpenSubscription && (
                            <button
                                type="button"
                                onClick={onOpenSubscription}
                                className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 text-[11px] font-bold cursor-pointer transition-colors"
                            >
                                Upgrade
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => { setErrorMsg(''); setErrorRequiresSub(false); }}
                            className="text-rose-200 hover:text-white font-bold cursor-pointer"
                        >
                            ×
                        </button>
                    </div>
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
                                Achievement Unlocked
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

            {activeTrack === 'passport' ? (
                <>
                    {/* Official GLNZ Aim Callout */}
                    <div className="bg-neutral-950/80 border border-neutral-800 border-l-2 border-l-oxblood-600 rounded-xl px-4 py-3 space-y-1">
                        <div className="text-xs font-bold text-white">{PASSPORT_META_INFO.subtitle}</div>
                        <p className="text-xs text-neutral-400 leading-relaxed">
                            <span className="text-amber-300 font-semibold">Aim:</span> {PASSPORT_META_INFO.aim}
                        </p>
                    </div>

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
                            Complete every activity in a section to earn its Achievement.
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
                            const degreeDateValue = section.degreeDateField ? (profile?.[section.degreeDateField] || '') : '';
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

                                    {!isCollapsed && (
                                        <div className="divide-y divide-neutral-800/80">
                                            {section.items.map(item => {
                                                const entry = progressMap[item.key] || {};
                                                const isDone = Boolean(entry.completed);
                                                const dateVal = entry.completed_date || '';
                                                const isSaving = Boolean(savingItemKeys[item.key]);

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
                </>
            ) : activeTrack === 'three_degrees' ? (
                <>
                    {/* The Three Degrees Course Overview */}
                    <div className="bg-neutral-950/80 border border-neutral-800 border-l-2 border-l-oxblood-600 rounded-xl px-4 py-3 space-y-1">
                        <div className="text-xs font-bold text-white">The Three Degrees — Craft Mastery Course</div>
                        <p className="text-xs text-neutral-400 leading-relaxed">
                            Each Craft Degree comprises five dialogue-based tutoring units: <span className="text-neutral-200 font-semibold">1. Context and Ceremony</span>, <span className="text-neutral-200 font-semibold">2. Tools and Regalia</span>, <span className="text-neutral-200 font-semibold">3. Tracing Board and Allegory</span>, <span className="text-neutral-200 font-semibold">4. Charges and Ethics</span>, and <span className="text-neutral-200 font-semibold">5. Lodge Life and Duties</span>. Degrees unlock cumulatively based on your declared Masonic Stage in My Profile, and lessons stay strictly free of esoteric secrets or modes of recognition.
                        </p>
                    </div>

                    {!hasCourseAccess && (
                        <div className="bg-gradient-to-r from-oxblood-950/90 via-neutral-950 to-amber-950/40 border border-amber-400/50 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                                <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                                    🔒 Member Access Required
                                </div>
                                <div className="text-sm font-bold text-white">
                                    Interactive Mastery Courses are part of Member Access
                                </div>
                                <p className="text-xs text-neutral-300 leading-relaxed max-w-2xl">
                                    You can preview every lesson plan below on the Free Tier. Upgrade to Member Access (<strong className="text-amber-200">NZD $5/mo or $50/yr</strong>) to unlock all interactive tutoring lessons across The Three Degrees, Seven Liberal Arts, and every future course we add.
                                </p>
                            </div>
                            {onOpenSubscription && (
                                <button
                                    type="button"
                                    onClick={onOpenSubscription}
                                    className="px-4 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer transition-colors shadow-md"
                                >
                                    Upgrade to Member Access ➔
                                </button>
                            )}
                        </div>
                    )}

                    {/* 3 Degree Summary Cards */}
                    <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {threeDegreesCards.map(degree => {
                                const isSelected = tdFilter === degree.key;
                                const isLocked = userStageRank < degree.minStageRank;
                                const isInProgress = !isLocked && !degree.isComplete && degree.completedCount > 0;
                                const earnedRecord = tdAchievementByDegreeKey[degree.key];
                                const statusText = isLocked
                                    ? `🔒 Requires ${degree.stageBadge}`
                                    : degree.isComplete
                                    ? '★ Achievement Unlocked'
                                    : isInProgress
                                    ? 'In Progress'
                                    : 'Not Started';

                                return (
                                    <button
                                        key={degree.key}
                                        type="button"
                                        onClick={() => handleToggleTdFilter(degree.key)}
                                        className={`text-left rounded-2xl p-4 border transition-all cursor-pointer space-y-2.5 ${
                                            isLocked
                                                ? isSelected
                                                    ? 'bg-neutral-900 border-amber-400/60 shadow-md'
                                                    : 'bg-neutral-950/70 border-neutral-800 hover:border-neutral-700 opacity-85'
                                                : degree.isComplete
                                                ? isSelected
                                                    ? 'bg-amber-950/35 border-amber-300 shadow-md'
                                                    : 'bg-amber-950/20 border-amber-400/55 hover:border-amber-300'
                                                : isSelected
                                                ? 'bg-oxblood-900/45 border-oxblood-500 shadow-md'
                                                : 'bg-neutral-950 border-neutral-800 hover:border-neutral-600'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">
                                                    {degree.subtitle}
                                                </div>
                                                <div className={`text-sm font-bold leading-snug mt-0.5 ${isInProgress ? 'text-yellow-300' : 'text-white'}`}>
                                                    {degree.title}
                                                </div>
                                            </div>
                                            <span className={`text-[10px] font-mono font-bold shrink-0 px-2 py-0.5 rounded-full border ${
                                                isLocked
                                                    ? 'bg-neutral-900 border-amber-400/40 text-amber-300'
                                                    : degree.isComplete
                                                    ? 'bg-amber-950/80 border-amber-400/60 text-amber-200'
                                                    : 'bg-neutral-900 border-neutral-700 text-neutral-300'
                                            }`}>
                                                {isLocked ? degree.stageBadge : `${degree.completedCount}/${degree.totalCount}`}
                                            </span>
                                        </div>

                                        <div className="w-full h-1.5 bg-neutral-900 rounded-full overflow-hidden border border-neutral-800">
                                            <div
                                                className={`h-full transition-all duration-300 ${degree.isComplete ? 'bg-amber-400' : 'bg-oxblood-600'}`}
                                                style={{ width: `${isLocked ? 0 : degree.percent}%` }}
                                            />
                                        </div>

                                        <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                                            <span className={
                                                isLocked
                                                    ? 'text-amber-300/90'
                                                    : degree.isComplete
                                                    ? 'text-amber-300'
                                                    : isInProgress
                                                    ? 'text-yellow-300'
                                                    : 'text-neutral-500'
                                            }>
                                                {statusText}
                                            </span>
                                            {!isLocked && earnedRecord?.earned_at && (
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
                            Complete all 5 units in a Craft Degree to unlock its Achievement.
                        </p>
                    </div>

                    {/* Filter Pills */}
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setTdFilter('all')}
                            className={`px-3 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
                                tdFilter === 'all'
                                    ? 'bg-white text-oxblood-900 border-white font-bold'
                                    : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-600 hover:text-white font-semibold'
                            }`}
                        >
                            All Degrees
                        </button>
                        {threeDegreesCards.map(degree => (
                            <button
                                key={degree.key}
                                type="button"
                                onClick={() => setTdFilter(degree.key)}
                                className={`px-3 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
                                    tdFilter === degree.key
                                        ? 'bg-white text-oxblood-900 border-white font-bold'
                                        : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-600 hover:text-white font-semibold'
                                }`}
                            >
                                {degree.title}
                            </button>
                        ))}
                    </div>

                    {/* Collapsible Degree Unit Cards */}
                    <div className="space-y-4 pb-6">
                        {visibleThreeDegrees.map(degree => {
                            const isLocked = userStageRank < degree.minStageRank;
                            const isCollapsed = Boolean(tdCollapsedDegrees[degree.key]);
                            const earnedRecord = tdAchievementByDegreeKey[degree.key];

                            return (
                                <div
                                    key={degree.key}
                                    className={`rounded-2xl border overflow-hidden transition-colors ${
                                        !isLocked && degree.isComplete
                                            ? 'bg-neutral-950 border-amber-500/45'
                                            : 'bg-neutral-950 border-neutral-800'
                                    }`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => handleToggleTdCollapse(degree.key)}
                                        className={`w-full px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                                            !isLocked && degree.isComplete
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
                                                        {degree.title}
                                                    </h4>
                                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono bg-neutral-950 border border-neutral-800 text-neutral-400">
                                                        {degree.code}
                                                    </span>
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-neutral-950 border border-neutral-700 text-neutral-300">
                                                        {degree.subtitle}
                                                    </span>
                                                    {isLocked && (
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-950/60 border border-amber-400/40 text-amber-200">
                                                            🔒 {degree.stageBadge}
                                                        </span>
                                                    )}
                                                    {!isLocked && degree.isComplete && (
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-950/80 border border-amber-400/60 text-amber-200">
                                                            ★ Achievement Unlocked
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-neutral-400 mt-0.5">
                                                    {degree.shortSummary}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2.5 shrink-0">
                                            {!isLocked && (
                                                <div className="hidden sm:block w-24 h-1.5 bg-neutral-950 rounded-full overflow-hidden border border-neutral-800">
                                                    <div
                                                        className={`h-full transition-all duration-300 ${degree.isComplete ? 'bg-amber-400' : 'bg-oxblood-600'}`}
                                                        style={{ width: `${degree.percent}%` }}
                                                    />
                                                </div>
                                            )}
                                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border ${
                                                isLocked
                                                    ? 'bg-neutral-950 border-amber-400/40 text-amber-300'
                                                    : degree.isComplete
                                                    ? 'bg-amber-950/80 border-amber-400/50 text-amber-200'
                                                    : 'bg-neutral-950 border-neutral-700 text-neutral-200'
                                            }`}>
                                                {isLocked ? `${degree.stageBadge} Required` : `${degree.completedCount} / ${degree.totalCount}`}
                                            </span>
                                        </div>
                                    </button>

                                    {!isCollapsed && (
                                        isLocked ? (
                                            <div className="px-5 py-6 bg-neutral-950/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                                <div className="space-y-1">
                                                    <div className="text-xs font-bold text-amber-200">
                                                        Stage Required: {degree.minStageLabel} ({degree.stageBadge})
                                                    </div>
                                                    <p className="text-xs text-neutral-400 leading-relaxed max-w-xl">
                                                        The {degree.title} ({degree.subtitle}) curriculum and tutoring lessons are kept stage-gated to respect Masonic progression. Once you hold this degree, update your Masonic Stage in My Profile to unlock all five units.
                                                    </p>
                                                </div>
                                                {onOpenProfile && (
                                                    <button
                                                        type="button"
                                                        onClick={onOpenProfile}
                                                        className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-bold shrink-0 cursor-pointer transition-colors shadow-sm"
                                                    >
                                                        Update Masonic Stage in My Profile
                                                    </button>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="divide-y divide-neutral-800/80">
                                                {degree.units.map(unit => {
                                                    const lessonKey = unit.lessonKey;
                                                    const isDone = Boolean(unit.completed);
                                                    const hasOpenThread = Boolean(tdOpenThreads[lessonKey]);
                                                    const isOpening = openingLessonKey === `td:${lessonKey}`;
                                                    const buttonLabel = isOpening
                                                        ? 'Opening...'
                                                        : isDone
                                                        ? 'Review Thread ➔'
                                                        : hasOpenThread
                                                        ? 'Continue Lesson ➔'
                                                        : 'Start Lesson ➔';
                                                    const isPlanExpanded = Boolean(tdExpandedPlans[lessonKey]);

                                                    return (
                                                        <div
                                                            key={lessonKey}
                                                            className={`px-4 sm:px-5 py-3.5 space-y-3 transition-colors ${
                                                                isDone ? 'bg-emerald-950/10' : 'hover:bg-neutral-900/40'
                                                            }`}
                                                        >
                                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                                <div className="flex items-start gap-3 flex-1 min-w-0">
                                                                    <div
                                                                        className={`mt-0.5 w-6 h-6 rounded-full border flex items-center justify-center text-[11px] font-bold shrink-0 ${
                                                                            isDone
                                                                                ? 'bg-oxblood-600 border-oxblood-500 text-white'
                                                                                : 'bg-neutral-900 border-neutral-700 text-neutral-300'
                                                                        }`}
                                                                        title={isDone ? 'Awarded by Mentor upon mastery' : 'Complete lesson with Mentor to earn tick'}
                                                                    >
                                                                        {isDone ? (
                                                                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                                                                            </svg>
                                                                        ) : (
                                                                            unit.unitNumber
                                                                        )}
                                                                    </div>

                                                                    <div className="min-w-0">
                                                                        <div className="flex flex-wrap items-center gap-2">
                                                                            <span className={`text-xs sm:text-sm font-semibold ${isDone ? 'text-white' : 'text-neutral-200'}`}>
                                                                                {unit.unitNumber}. {unit.title}
                                                                            </span>
                                                                            <span className="text-[9px] font-mono text-neutral-500 bg-neutral-900 border border-neutral-800 px-1.5 py-0.5 rounded">
                                                                                {unit.unitCode}
                                                                            </span>
                                                                            {unit.totalSectionCount > 0 && (unit.completedSectionCount > 0 || isDone) && (
                                                                                <span className="text-[10px] font-mono text-amber-300/90">
                                                                                    {unit.completedSectionCount}/{unit.totalSectionCount} sections
                                                                                </span>
                                                                            )}
                                                                            {isDone && unit.completed_at && (
                                                                                <span className="text-[10px] font-mono text-emerald-300">
                                                                                    Completed {new Date(unit.completed_at).toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                        <div className="text-[11px] text-neutral-400 mt-0.5 leading-snug">
                                                                            {unit.shortSummary}
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                <div className="pl-9 sm:pl-0 flex items-center gap-2 shrink-0">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setTdExpandedPlans(prev => ({ ...prev, [lessonKey]: !prev[lessonKey] }))}
                                                                        className="px-2.5 py-2 rounded-xl text-[11px] font-semibold bg-oxblood-900 hover:bg-oxblood-800 border border-oxblood-600/80 hover:border-oxblood-500 text-white cursor-pointer transition-colors"
                                                                    >
                                                                        {isPlanExpanded ? 'Hide Plan' : 'Lesson Plan'}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        disabled={hasCourseAccess && Boolean(openingLessonKey)}
                                                                        onClick={() => handleOpenThreeDegreesLesson(degree.key, unit.key)}
                                                                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                                                            !hasCourseAccess
                                                                                ? 'bg-neutral-900 hover:bg-amber-950/50 border border-amber-400/50 text-amber-200 hover:text-white'
                                                                                : isDone
                                                                                ? 'bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 hover:text-white'
                                                                                : hasOpenThread
                                                                                ? 'bg-oxblood-900 hover:bg-oxblood-800 border border-oxblood-600 text-white'
                                                                                : 'bg-white hover:bg-neutral-200 text-oxblood-900 shadow-sm'
                                                                        }`}
                                                                    >
                                                                        {!hasCourseAccess ? '🔒 Member Access' : buttonLabel}
                                                                    </button>
                                                                </div>
                                                            </div>

                                                            {isPlanExpanded && (
                                                                <div className="ml-9 bg-neutral-900/60 border border-neutral-800 rounded-xl p-3.5 space-y-3">
                                                                    <div className="space-y-1.5">
                                                                        <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                                                            Lesson Plan Sections ({unit.completedSectionCount}/{unit.totalSectionCount})
                                                                        </div>
                                                                        <ul className="space-y-1.5">
                                                                            {(unit.sections || []).map(sec => (
                                                                                <li key={sec.code} className="flex items-start gap-2 text-[11px] leading-snug">
                                                                                    <span className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 text-[9px] font-bold border ${
                                                                                        sec.completed
                                                                                            ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300'
                                                                                            : 'bg-neutral-950 border-neutral-700 text-neutral-500'
                                                                                    }`}>
                                                                                        {sec.completed ? '✓' : sec.sectionNumber}
                                                                                    </span>
                                                                                    <div className="min-w-0">
                                                                                        <span className="font-mono text-[9px] text-neutral-500 mr-1.5">[{sec.code}]</span>
                                                                                        <span className={sec.completed ? 'text-white' : 'text-neutral-300'}>{sec.text}</span>
                                                                                    </div>
                                                                                </li>
                                                                            ))}
                                                                        </ul>
                                                                    </div>
                                                                    {unit.graduateOutcome && (
                                                                        <div className="pt-2.5 border-t border-neutral-800/80 space-y-1">
                                                                            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                                                                                Graduate Outcome
                                                                            </div>
                                                                            <p className="text-[11px] text-neutral-200 leading-relaxed">
                                                                                {unit.graduateOutcome}
                                                                            </p>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}

                                                {degree.isComplete && (
                                                    <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-oxblood-900/50 via-amber-950/35 to-oxblood-900/50 border-t border-amber-400/35 flex flex-wrap items-center justify-between gap-2">
                                                        <div className="flex items-center gap-2.5 text-xs">
                                                            <span className="text-amber-300 text-base">★</span>
                                                            <span className="text-amber-100 font-semibold">
                                                                {degree.achievementTitle} unlocked — all 5 mastery units completed!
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
                                        )
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </>
            ) : (
                <>
                    {/* Seven Liberal Arts Course Overview */}
                    <div className="bg-neutral-950/80 border border-neutral-800 border-l-2 border-l-oxblood-600 rounded-xl px-4 py-3 space-y-1">
                        <div className="text-xs font-bold text-white">Seven Liberal Arts &amp; Sciences — Mastery Course</div>
                        <p className="text-xs text-neutral-400 leading-relaxed">
                            Each Art comprises five dialogue-based tutoring units: <span className="text-neutral-200 font-semibold">1. Origins</span>, <span className="text-neutral-200 font-semibold">2. Principles</span>, <span className="text-neutral-200 font-semibold">3. Practice</span>, <span className="text-neutral-200 font-semibold">4. Allegory</span>, and <span className="text-neutral-200 font-semibold">5. Mastery</span>. Your Mentor awards completion automatically once you master each unit, and every lesson thread stays open for review without counting against your regular conversation limit.
                        </p>
                    </div>

                    {!hasCourseAccess && (
                        <div className="bg-gradient-to-r from-oxblood-950/90 via-neutral-950 to-amber-950/40 border border-amber-400/50 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                                <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                                    🔒 Member Access Required
                                </div>
                                <div className="text-sm font-bold text-white">
                                    Interactive Mastery Courses are part of Member Access
                                </div>
                                <p className="text-xs text-neutral-300 leading-relaxed max-w-2xl">
                                    You can preview every lesson plan below on the Free Tier. Upgrade to Member Access (<strong className="text-amber-200">NZD $5/mo or $50/yr</strong>) to unlock all interactive tutoring lessons across The Three Degrees, Seven Liberal Arts, and every future course we add.
                                </p>
                            </div>
                            {onOpenSubscription && (
                                <button
                                    type="button"
                                    onClick={onOpenSubscription}
                                    className="px-4 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer transition-colors shadow-md"
                                >
                                    Upgrade to Member Access ➔
                                </button>
                            )}
                        </div>
                    )}

                    {/* 7 Liberal Art Summary Cards */}
                    <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            {liberalArtsCards.map(art => {
                                const isSelected = laFilter === art.key;
                                const isInProgress = !art.isComplete && art.completedCount > 0;
                                const earnedRecord = laAchievementByArtKey[art.key];
                                const statusText = art.isComplete
                                    ? '★ Achievement Unlocked'
                                    : isInProgress
                                    ? 'In Progress'
                                    : 'Not Started';

                                return (
                                    <button
                                        key={art.key}
                                        type="button"
                                        onClick={() => handleToggleLaFilter(art.key)}
                                        className={`text-left rounded-2xl p-4 border transition-all cursor-pointer space-y-2.5 ${
                                            art.isComplete
                                                ? isSelected
                                                    ? 'bg-amber-950/35 border-amber-300 shadow-md'
                                                    : 'bg-amber-950/20 border-amber-400/55 hover:border-amber-300'
                                                : isSelected
                                                ? 'bg-oxblood-900/45 border-oxblood-500 shadow-md'
                                                : 'bg-neutral-950 border-neutral-800 hover:border-neutral-600'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">
                                                    {art.group}
                                                </div>
                                                <div className={`text-sm font-bold leading-snug mt-0.5 ${isInProgress ? 'text-yellow-300' : 'text-white'}`}>
                                                    {art.title}
                                                </div>
                                            </div>
                                            <span className={`text-[10px] font-mono font-bold shrink-0 px-2 py-0.5 rounded-full border ${
                                                art.isComplete
                                                    ? 'bg-amber-950/80 border-amber-400/60 text-amber-200'
                                                    : 'bg-neutral-900 border-neutral-700 text-neutral-300'
                                            }`}>
                                                {art.completedCount}/{art.totalCount}
                                            </span>
                                        </div>

                                        <div className="w-full h-1.5 bg-neutral-900 rounded-full overflow-hidden border border-neutral-800">
                                            <div
                                                className={`h-full transition-all duration-300 ${art.isComplete ? 'bg-amber-400' : 'bg-oxblood-600'}`}
                                                style={{ width: `${art.percent}%` }}
                                            />
                                        </div>

                                        <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                                            <span className={art.isComplete ? 'text-amber-300' : isInProgress ? 'text-yellow-300' : 'text-neutral-500'}>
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
                            Complete all 5 units in a Liberal Art to unlock its Achievement.
                        </p>
                    </div>

                    {/* Filter Pills */}
                    <div className="flex flex-wrap items-center gap-2">
                        {['all', 'Trivium', 'Quadrivium'].map(val => (
                            <button
                                key={val}
                                type="button"
                                onClick={() => setLaFilter(val)}
                                className={`px-3 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
                                    laFilter === val
                                        ? 'bg-white text-oxblood-900 border-white font-bold'
                                        : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-600 hover:text-white font-semibold'
                                }`}
                            >
                                {val === 'all' ? 'All Arts' : val}
                            </button>
                        ))}
                        {liberalArtsCards.map(art => (
                            <button
                                key={art.key}
                                type="button"
                                onClick={() => setLaFilter(art.key)}
                                className={`px-3 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
                                    laFilter === art.key
                                        ? 'bg-white text-oxblood-900 border-white font-bold'
                                        : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-600 hover:text-white font-semibold'
                                }`}
                            >
                                {art.title}
                            </button>
                        ))}
                    </div>

                    {/* Collapsible Art Unit Cards */}
                    <div className="space-y-4 pb-6">
                        {visibleLiberalArts.map(art => {
                            const isCollapsed = Boolean(laCollapsedArts[art.key]);
                            const earnedRecord = laAchievementByArtKey[art.key];

                            return (
                                <div
                                    key={art.key}
                                    className={`rounded-2xl border overflow-hidden transition-colors ${
                                        art.isComplete
                                            ? 'bg-neutral-950 border-amber-500/45'
                                            : 'bg-neutral-950 border-neutral-800'
                                    }`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => handleToggleLaCollapse(art.key)}
                                        className={`w-full px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                                            art.isComplete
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
                                                        {art.title}
                                                    </h4>
                                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono bg-neutral-950 border border-neutral-800 text-neutral-400">
                                                        {art.code}
                                                    </span>
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-neutral-950 border border-neutral-700 text-neutral-300">
                                                        {art.group}
                                                    </span>
                                                    {art.isComplete && (
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-950/80 border border-amber-400/60 text-amber-200">
                                                            ★ Achievement Unlocked
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-neutral-400 mt-0.5">
                                                    {art.shortSummary}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2.5 shrink-0">
                                            <div className="hidden sm:block w-24 h-1.5 bg-neutral-950 rounded-full overflow-hidden border border-neutral-800">
                                                <div
                                                    className={`h-full transition-all duration-300 ${art.isComplete ? 'bg-amber-400' : 'bg-oxblood-600'}`}
                                                    style={{ width: `${art.percent}%` }}
                                                />
                                            </div>
                                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border ${
                                                art.isComplete
                                                    ? 'bg-amber-950/80 border-amber-400/50 text-amber-200'
                                                    : 'bg-neutral-950 border-neutral-700 text-neutral-200'
                                            }`}>
                                                {art.completedCount} / {art.totalCount}
                                            </span>
                                        </div>
                                    </button>

                                    {!isCollapsed && (
                                        <div className="divide-y divide-neutral-800/80">
                                            {art.stages.map(stage => {
                                                const lessonKey = stage.lessonKey;
                                                const isDone = Boolean(stage.completed);
                                                const hasOpenThread = Boolean(laOpenThreads[lessonKey]);
                                                const isOpening = openingLessonKey === lessonKey;
                                                const buttonLabel = isOpening
                                                    ? 'Opening...'
                                                    : isDone
                                                    ? 'Review Thread ➔'
                                                    : hasOpenThread
                                                    ? 'Continue Lesson ➔'
                                                    : 'Start Lesson ➔';

                                                const isPlanExpanded = Boolean(laExpandedPlans[lessonKey]);
                                                return (
                                                    <div
                                                        key={lessonKey}
                                                        className={`px-4 sm:px-5 py-3.5 space-y-3 transition-colors ${
                                                            isDone ? 'bg-emerald-950/10' : 'hover:bg-neutral-900/40'
                                                        }`}
                                                    >
                                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                            <div className="flex items-start gap-3 flex-1 min-w-0">
                                                                <div
                                                                    className={`mt-0.5 w-6 h-6 rounded-full border flex items-center justify-center text-[11px] font-bold shrink-0 ${
                                                                        isDone
                                                                            ? 'bg-oxblood-600 border-oxblood-500 text-white'
                                                                            : 'bg-neutral-900 border-neutral-700 text-neutral-300'
                                                                    }`}
                                                                    title={isDone ? 'Awarded by Mentor upon mastery' : 'Complete lesson with Mentor to earn tick'}
                                                                >
                                                                    {isDone ? (
                                                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                                                                        </svg>
                                                                    ) : (
                                                                        stage.stageNumber
                                                                    )}
                                                                </div>

                                                                <div className="min-w-0">
                                                                    <div className="flex flex-wrap items-center gap-2">
                                                                        <span className={`text-xs sm:text-sm font-semibold ${isDone ? 'text-white' : 'text-neutral-200'}`}>
                                                                            {stage.stageNumber}. {stage.title}
                                                                        </span>
                                                                        <span className="text-[9px] font-mono text-neutral-500 bg-neutral-900 border border-neutral-800 px-1.5 py-0.5 rounded">
                                                                            {stage.unitCode}
                                                                        </span>
                                                                        {stage.totalSectionCount > 0 && (stage.completedSectionCount > 0 || isDone) && (
                                                                            <span className="text-[10px] font-mono text-amber-300/90">
                                                                                {stage.completedSectionCount}/{stage.totalSectionCount} sections
                                                                            </span>
                                                                        )}
                                                                        {isDone && stage.completed_at && (
                                                                            <span className="text-[10px] font-mono text-emerald-300">
                                                                                Completed {new Date(stage.completed_at).toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <div className="text-[11px] text-neutral-400 mt-0.5 leading-snug">
                                                                        {stage.shortSummary}
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div className="pl-9 sm:pl-0 flex items-center gap-2 shrink-0">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setLaExpandedPlans(prev => ({ ...prev, [lessonKey]: !prev[lessonKey] }))}
                                                                    className="px-2.5 py-2 rounded-xl text-[11px] font-semibold bg-oxblood-900 hover:bg-oxblood-800 border border-oxblood-600/80 hover:border-oxblood-500 text-white cursor-pointer transition-colors"
                                                                >
                                                                    {isPlanExpanded ? 'Hide Plan' : 'Lesson Plan'}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={hasCourseAccess && Boolean(openingLessonKey)}
                                                                    onClick={() => handleOpenLesson(art.key, stage.key)}
                                                                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                                                        !hasCourseAccess
                                                                            ? 'bg-neutral-900 hover:bg-amber-950/50 border border-amber-400/50 text-amber-200 hover:text-white'
                                                                            : isDone
                                                                            ? 'bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 hover:text-white'
                                                                            : hasOpenThread
                                                                            ? 'bg-oxblood-900 hover:bg-oxblood-800 border border-oxblood-600 text-white'
                                                                            : 'bg-white hover:bg-neutral-200 text-oxblood-900 shadow-sm'
                                                                    }`}
                                                                >
                                                                    {!hasCourseAccess ? '🔒 Member Access' : buttonLabel}
                                                                </button>
                                                            </div>
                                                        </div>

                                                        {isPlanExpanded && (
                                                            <div className="ml-9 bg-neutral-900/60 border border-neutral-800 rounded-xl p-3.5 space-y-3">
                                                                <div className="space-y-1.5">
                                                                    <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                                                        Lesson Plan Sections ({stage.completedSectionCount}/{stage.totalSectionCount})
                                                                    </div>
                                                                    <ul className="space-y-1.5">
                                                                        {(stage.sections || []).map(sec => (
                                                                            <li key={sec.code} className="flex items-start gap-2 text-[11px] leading-snug">
                                                                                <span className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 text-[9px] font-bold border ${
                                                                                    sec.completed
                                                                                        ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300'
                                                                                        : 'bg-neutral-950 border-neutral-700 text-neutral-500'
                                                                                }`}>
                                                                                    {sec.completed ? '✓' : sec.sectionNumber}
                                                                                </span>
                                                                                <div className="min-w-0">
                                                                                    <span className="font-mono text-[9px] text-neutral-500 mr-1.5">[{sec.code}]</span>
                                                                                    <span className={sec.completed ? 'text-white' : 'text-neutral-300'}>{sec.text}</span>
                                                                                </div>
                                                                            </li>
                                                                        ))}
                                                                    </ul>
                                                                </div>
                                                                {stage.graduateOutcome && (
                                                                    <div className="pt-2.5 border-t border-neutral-800/80 space-y-1">
                                                                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                                                                            Graduate Outcome
                                                                        </div>
                                                                        <p className="text-[11px] text-neutral-200 leading-relaxed">
                                                                            {stage.graduateOutcome}
                                                                        </p>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}

                                            {art.isComplete && (
                                                <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-oxblood-900/50 via-amber-950/35 to-oxblood-900/50 border-t border-amber-400/35 flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2.5 text-xs">
                                                        <span className="text-amber-300 text-base">★</span>
                                                        <span className="text-amber-100 font-semibold">
                                                            {art.achievementTitle} unlocked — all 5 mastery units completed!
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
                </>
            )}
        </div>
    );
}
