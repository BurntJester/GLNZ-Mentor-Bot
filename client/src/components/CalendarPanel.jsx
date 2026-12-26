import { useState, useEffect, useMemo, useRef } from 'react';
import { api } from '../api';

const DRESS_TOOLTIPS = {
    L: 'Lounge Suit',
    E: 'Evening Dress',
    'E/L': 'Evening Dress or Lounge Suit',
    C: 'Casual'
};

const ORDER_BADGE_STYLES = {
    'Craft Lodge': 'bg-oxblood-900/85 text-white border-oxblood-600/80',
    'Royal Arch': 'bg-amber-950/75 text-amber-200 border-amber-400/45',
    'Rose Croix': 'bg-rose-950/75 text-rose-200 border-rose-400/45',
    'Knights Templar / Priory': 'bg-neutral-800 text-neutral-100 border-neutral-600',
    Other: 'bg-neutral-900 text-neutral-300 border-neutral-700'
};

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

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

function addDaysIso(isoDate, days) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().slice(0, 10);
}

function formatMonthKeyLabel(monthKey) {
    if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
    const [y, m] = monthKey.split('-').map(Number);
    return `${MONTH_NAMES[(m || 1) - 1]} ${y}`;
}

function formatShortDateBadge(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return { dow: '', day: '', mon: '' };
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getUTCDay()];
    const mon = MONTH_NAMES[m - 1].slice(0, 3);
    return { dow, day: String(d).padStart(2, '0'), mon };
}

function shiftMonthKey(monthKey, delta) {
    const [y, m] = monthKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function escapeIcsText(str) {
    return String(str || '')
        .replace(/\\/g, '\\\\')
        .replace(/\r?\n/g, '\\n')
        .replace(/,/g, '\\,')
        .replace(/;/g, '\\;');
}

function parseTimeTo24h(timeStr) {
    const m = /(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(String(timeStr || ''));
    if (!m) return null;
    let hh = Number(m[1]) % 12;
    const mm = Number(m[2]);
    if (m[3].toUpperCase() === 'PM') hh += 12;
    return { hh, mm };
}

function downloadEventIcs(ev) {
    const compactDate = String(ev.event_date || '').replace(/-/g, '');
    if (!/^\d{8}$/.test(compactDate)) return;

    const time = parseTimeTo24h(ev.visitors_time);
    const pad2 = (n) => String(n).padStart(2, '0');
    let dtStartLine;
    let dtEndLine;

    if (time) {
        const startH = pad2(time.hh);
        const startM = pad2(time.mm);
        dtStartLine = `DTSTART;TZID=Pacific/Auckland:${compactDate}T${startH}${startM}00`;

        const totalMins = time.hh * 60 + time.mm + 120;
        const endDateIso = addDaysIso(ev.event_date, Math.floor(totalMins / 1440));
        const endCompact = endDateIso.replace(/-/g, '');
        const endH = pad2(Math.floor((totalMins % 1440) / 60));
        const endM = pad2(totalMins % 60);
        dtEndLine = `DTEND;TZID=Pacific/Auckland:${endCompact}T${endH}${endM}00`;
    } else {
        const nextDayCompact = addDaysIso(ev.event_date, 1).replace(/-/g, '');
        dtStartLine = `DTSTART;VALUE=DATE:${compactDate}`;
        dtEndLine = `DTEND;VALUE=DATE:${nextDayCompact}`;
    }

    const location = [ev.venue_name || (ev.venue_code ? `At: ${ev.venue_code}` : ''), ev.region].filter(Boolean).join(', ');
    const descParts = [];
    if (ev.working) descParts.push(ev.working);
    if (ev.order_type) descParts.push(`Order: ${ev.order_type}`);
    if (ev.dress_code) {
        const tip = DRESS_TOOLTIPS[ev.dress_code];
        descParts.push(`Dress: ${ev.dress_code}${tip ? ` (${tip})` : ''}`);
    }
    if (ev.cost) descParts.push(`Cost: $${ev.cost}`);
    descParts.push('Source: GLNZ National Workings Report (confirm final details & RSVP with Secretary).');

    const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const safeSlug = String(ev.lodge_name || 'masonic_meeting').replace(/[^a-z0-9]+/gi, '_').slice(0, 40);
    const uid = `${ev.event_date}-${safeSlug}-${ev.id || 'ev'}@glnz-mentor`;

    const ics = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Stormforge Industries//GLNZ Masonic Advisor//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${dtStamp}`,
        dtStartLine,
        dtEndLine,
        `SUMMARY:${escapeIcsText(ev.lodge_name)}`,
        `LOCATION:${escapeIcsText(location)}`,
        `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
        'END:VEVENT',
        'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ev.event_date}_${safeSlug}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function normalizeMatchToken(str) {
    return String(str || '')
        .toLowerCase()
        .replace(/\b(?:the|lodge|chapter|no\.?|number|rac|royal|arch|st\.?)\b/g, ' ')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function matchUserProfileLodges(allFacetLodges = [], affiliateLodges = [], royalArchChapters = []) {
    const profileEntries = [...(affiliateLodges || []), ...(royalArchChapters || [])]
        .map(s => String(s || '').trim())
        .filter(Boolean);
    if (profileEntries.length === 0) return [];

    const matched = new Set();
    for (const rawEntry of profileEntries) {
        const entryLower = rawEntry.toLowerCase();
        const numMatch = /\b(\d{1,4})\b/.exec(entryLower);
        const entryNorm = normalizeMatchToken(rawEntry);
        const entryWords = entryNorm.split(/\s+/).filter(w => w.length >= 4 && !/^\d+$/.test(w));

        for (const calLodge of allFacetLodges) {
            const calLower = calLodge.toLowerCase();
            if (calLower === entryLower || calLower.includes(entryLower) || entryLower.includes(calLower)) {
                matched.add(calLodge);
                continue;
            }
            const calNorm = normalizeMatchToken(calLodge);
            if (numMatch && new RegExp(`\\b${numMatch[1]}\\b`).test(calLower) && entryWords.some(w => calNorm.includes(w))) {
                matched.add(calLodge);
            }
        }
    }
    return Array.from(matched).sort((a, b) => a.localeCompare(b));
}

function EventCard({ ev }) {
    const badge = formatShortDateBadge(ev.event_date);
    const dressTip = DRESS_TOOLTIPS[ev.dress_code]
        || `Masonica dress code "${ev.dress_code}" — confirm with Lodge Secretary if unsure`;
    const orderStyle = ORDER_BADGE_STYLES[ev.order_type] || ORDER_BADGE_STYLES.Other;
    const displayVenue = ev.venue_name || ev.venue_code || '';
    const hasExpandedVenue = Boolean(ev.venue_code && ev.venue_name && ev.venue_name !== ev.venue_code);

    return (
        <div className="bg-neutral-950 border border-neutral-800 hover:border-oxblood-700/70 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row gap-3 sm:gap-4 transition-colors">
            {/* Date Badge */}
            <div className="flex sm:flex-col items-center sm:justify-center gap-2 sm:gap-0.5 sm:w-16 shrink-0 bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-1.5 sm:py-2 text-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">{badge.dow}</span>
                <span className="text-lg font-black text-white leading-none">{badge.day}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">{badge.mon}</span>
            </div>

            {/* Details */}
            <div className="flex-1 min-w-0 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-bold text-white leading-snug">{ev.lodge_name}</h4>
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${orderStyle}`}>
                                {ev.order_type}
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-400 mt-1">
                            <span className="text-neutral-200 font-semibold">{ev.visitors_time || 'Time TBA'}</span>
                            <span>{ev.region}</span>
                            {displayVenue && (
                                <span
                                    className="text-neutral-300"
                                    title={hasExpandedVenue ? `GLNZ Code: ${ev.venue_code}` : undefined}
                                >
                                    <span className="text-neutral-500">Location:</span>{' '}
                                    <span className="text-white font-medium">{displayVenue}</span>
                                </span>
                            )}
                            {ev.dress_code && (
                                <span className="relative inline-flex group">
                                    <span
                                        tabIndex={0}
                                        className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 hover:border-amber-400/60 focus:border-amber-400/60 text-[10px] font-mono text-neutral-200 cursor-help underline decoration-dotted decoration-neutral-500 outline-none"
                                    >
                                        Dress: {ev.dress_code}
                                    </span>
                                    <span
                                        role="tooltip"
                                        className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-neutral-950 border border-neutral-700 text-[11px] font-sans font-normal text-neutral-100 whitespace-nowrap shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-opacity duration-100 pointer-events-none z-30"
                                    >
                                        {dressTip}
                                    </span>
                                </span>
                            )}
                            {ev.cost && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-950/50 border border-emerald-500/30 text-[10px] font-mono text-emerald-200">
                                    ${ev.cost}
                                </span>
                            )}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => downloadEventIcs(ev)}
                        className="px-2.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-oxblood-500 text-[10px] font-bold uppercase tracking-wider text-neutral-200 hover:text-white cursor-pointer shrink-0 transition-colors"
                        title="Download .ics calendar invite"
                    >
                        + .ics
                    </button>
                </div>

                {ev.working && (
                    <p className="text-xs text-neutral-300 leading-relaxed whitespace-pre-wrap">
                        {ev.working}
                    </p>
                )}
            </div>
        </div>
    );
}

export default function CalendarPanel({ masonicStage = 'public', onOpenProfile = null }) {
    const [loadedForStage, setLoadedForStage] = useState(null);
    const [errorMsg, setErrorMsg] = useState('');
    const [locked, setLocked] = useState(false);
    const [lockMessage, setLockMessage] = useState('');
    const [allEvents, setAllEvents] = useState([]);
    const [facets, setFacets] = useState({ lodges: [], regions: [], orderTypes: [], dateRange: { minDate: null, maxDate: null } });
    const [sources, setSources] = useState([]);
    const [affiliateLodges, setAffiliateLodges] = useState([]);
    const [royalArchChapters, setRoyalArchChapters] = useState([]);

    // Filters & View State
    const [viewMode, setViewMode] = useState('agenda'); // 'agenda' | 'grid'
    const [search, setSearch] = useState('');
    const [selectedLodges, setSelectedLodges] = useState([]);
    const [lodgePickerQuery, setLodgePickerQuery] = useState('');
    const [lodgePickerOpen, setLodgePickerOpen] = useState(false);
    const [selectedRegion, setSelectedRegion] = useState('');
    const [selectedOrder, setSelectedOrder] = useState('');
    const [datePreset, setDatePreset] = useState('all'); // 'all' | '30' | '90'
    const [selectedMonth, setSelectedMonth] = useState('');
    const [includePast, setIncludePast] = useState(false);

    // Month Grid State
    const [manualGridMonth, setManualGridMonth] = useState('');
    const [selectedGridDay, setSelectedGridDay] = useState('');

    const todayNz = useMemo(() => getTodayIsoNz(), []);
    const didAutoApplyMyLodges = useRef(false);
    const loading = loadedForStage !== masonicStage;

    useEffect(() => {
        didAutoApplyMyLodges.current = false;
        let cancelled = false;
        api.getCalendar()
            .then(res => {
                if (cancelled) return;
                setErrorMsg('');
                if (res?.locked) {
                    setLocked(true);
                    setLockMessage(res.message || 'The Masonic Calendar is available to Entered Apprentices and above.');
                    setAllEvents([]);
                    setFacets({ lodges: [], regions: [], orderTypes: [], dateRange: { minDate: null, maxDate: null } });
                    setSources([]);
                    setAffiliateLodges([]);
                    setRoyalArchChapters([]);
                } else {
                    const nextFacets = res?.facets || { lodges: [], regions: [], orderTypes: [], dateRange: { minDate: null, maxDate: null } };
                    const nextAffiliates = Array.isArray(res?.affiliateLodges) ? res.affiliateLodges : [];
                    const nextChapters = Array.isArray(res?.royalArchChapters) ? res.royalArchChapters : [];
                    setLocked(false);
                    setLockMessage('');
                    setAllEvents(Array.isArray(res?.events) ? res.events : []);
                    setFacets(nextFacets);
                    setSources(Array.isArray(res?.sources) ? res.sources : []);
                    setAffiliateLodges(nextAffiliates);
                    setRoyalArchChapters(nextChapters);
                    if (!didAutoApplyMyLodges.current) {
                        didAutoApplyMyLodges.current = true;
                        const matched = matchUserProfileLodges(nextFacets.lodges, nextAffiliates, nextChapters);
                        if (matched.length > 0) {
                            setSelectedLodges(matched);
                            setManualGridMonth('');
                            setSelectedGridDay('');
                        }
                    }
                }
            })
            .catch(err => {
                if (!cancelled) setErrorMsg(err.message || 'Failed to load Masonic Calendar.');
            })
            .finally(() => {
                if (!cancelled) setLoadedForStage(masonicStage);
            });
        return () => { cancelled = true; };
    }, [masonicStage]);

    const availableMonths = useMemo(() => {
        const set = new Set();
        for (const ev of allEvents) {
            if (ev.event_date && ev.event_date.length >= 7) {
                set.add(ev.event_date.slice(0, 7));
            }
        }
        return Array.from(set).sort();
    }, [allEvents]);

    const matchedMyLodges = useMemo(
        () => matchUserProfileLodges(facets.lodges, affiliateLodges, royalArchChapters),
        [facets.lodges, affiliateLodges, royalArchChapters]
    );

    const myLodgesActive = useMemo(() => {
        if (matchedMyLodges.length === 0) return false;
        return matchedMyLodges.every(l => selectedLodges.includes(l)) && selectedLodges.length === matchedMyLodges.length;
    }, [matchedMyLodges, selectedLodges]);

    const filteredEvents = useMemo(() => {
        const q = search.trim().toLowerCase();
        const lodgeSet = new Set(selectedLodges.map(l => l.toLowerCase()));
        let fromDate = '';
        let toDate = '';

        if (!includePast && !selectedMonth) {
            fromDate = todayNz;
        }
        if (selectedMonth) {
            fromDate = `${selectedMonth}-01`;
            toDate = `${selectedMonth}-31`;
        } else if (datePreset === '30' || datePreset === '90') {
            const base = todayNz;
            fromDate = base;
            toDate = addDaysIso(base, Number(datePreset));
        }

        return allEvents.filter(ev => {
            if (fromDate && ev.event_date < fromDate) return false;
            if (toDate && ev.event_date > toDate) return false;
            if (selectedRegion && ev.region !== selectedRegion) return false;
            if (selectedOrder && ev.order_type !== selectedOrder) return false;
            if (lodgeSet.size > 0 && !lodgeSet.has(String(ev.lodge_name || '').toLowerCase())) return false;
            if (q) {
                const hay = `${ev.lodge_name} ${ev.region} ${ev.working} ${ev.venue_name || ''} ${ev.venue_code || ''} ${ev.order_type} ${ev.event_date} ${ev.day_label}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [allEvents, search, selectedLodges, selectedRegion, selectedOrder, datePreset, selectedMonth, includePast, todayNz]);

    const activeGridMonth = selectedMonth
        || manualGridMonth
        || (filteredEvents[0]?.event_date?.slice(0, 7) || '')
        || availableMonths[0]
        || todayNz.slice(0, 7);

    const resetGridPosition = () => {
        setManualGridMonth('');
        setSelectedGridDay('');
    };

    const groupedByMonth = useMemo(() => {
        const groups = [];
        const byMonth = new Map();
        for (const ev of filteredEvents) {
            const mk = ev.event_date.slice(0, 7);
            if (!byMonth.has(mk)) {
                const entry = { monthKey: mk, label: formatMonthKeyLabel(mk), events: [] };
                byMonth.set(mk, entry);
                groups.push(entry);
            }
            byMonth.get(mk).events.push(ev);
        }
        return groups;
    }, [filteredEvents]);

    const gridData = useMemo(() => {
        const activeMonth = activeGridMonth;
        const [y, m] = activeMonth.split('-').map(Number);
        const firstDay = new Date(Date.UTC(y, m - 1, 1));
        const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
        // Convert JS Sun=0..Sat=6 to Mon=0..Sun=6
        const leadingBlanks = (firstDay.getUTCDay() + 6) % 7;

        const eventsByDay = new Map();
        for (const ev of filteredEvents) {
            if (ev.event_date.startsWith(activeMonth)) {
                if (!eventsByDay.has(ev.event_date)) eventsByDay.set(ev.event_date, []);
                eventsByDay.get(ev.event_date).push(ev);
            }
        }

        const cells = [];
        for (let i = 0; i < leadingBlanks; i++) cells.push({ empty: true, key: `blank-${i}` });
        for (let d = 1; d <= daysInMonth; d++) {
            const iso = `${activeMonth}-${String(d).padStart(2, '0')}`;
            cells.push({
                empty: false,
                key: iso,
                iso,
                dayNum: d,
                events: eventsByDay.get(iso) || []
            });
        }
        return { activeMonth, cells, eventsByDay };
    }, [activeGridMonth, filteredEvents]);

    const pickerSuggestions = useMemo(() => {
        const q = lodgePickerQuery.trim().toLowerCase();
        return facets.lodges
            .filter(l => !selectedLodges.includes(l))
            .filter(l => !q || l.toLowerCase().includes(q))
            .slice(0, 25);
    }, [facets.lodges, selectedLodges, lodgePickerQuery]);

    const toggleLodge = (lodgeName) => {
        setSelectedLodges(prev =>
            prev.includes(lodgeName) ? prev.filter(l => l !== lodgeName) : [...prev, lodgeName]
        );
        resetGridPosition();
    };

    const handleClearFilters = () => {
        setSearch('');
        setSelectedLodges([]);
        setLodgePickerQuery('');
        setSelectedRegion('');
        setSelectedOrder('');
        setDatePreset('all');
        setSelectedMonth('');
        setIncludePast(false);
        resetGridPosition();
    };

    const hasActiveFilters = Boolean(
        search.trim() ||
        selectedLodges.length > 0 ||
        selectedRegion ||
        selectedOrder ||
        datePreset !== 'all' ||
        selectedMonth ||
        includePast
    );

    const latestSource = sources[0] || null;

    if (loading) {
        return (
            <div className="h-full flex items-center justify-center p-8 text-xs text-neutral-400">
                Loading Masonic Calendar...
            </div>
        );
    }

    if (errorMsg) {
        return (
            <div className="h-full flex items-center justify-center p-8">
                <div className="max-w-md w-full bg-rose-950/45 border border-rose-500/50 rounded-2xl p-5 text-center text-xs text-rose-200">
                    {errorMsg}
                </div>
            </div>
        );
    }

    if (locked) {
        return (
            <div className="h-full flex items-center justify-center p-6 fade-in">
                <div className="max-w-lg w-full bg-neutral-950 border border-amber-500/35 rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-xl">
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-oxblood-900 border border-amber-400/40 flex items-center justify-center text-amber-300 text-2xl">
                        &#128274;
                    </div>
                    <h3 className="text-lg font-bold text-white">Masonic Calendar — Entered Apprentice &amp; Above</h3>
                    <p className="text-xs text-neutral-300 leading-relaxed">
                        {lockMessage || 'The Masonic Calendar includes Lodge working schedules and Secretary RSVP details and is available to Entered Apprentices and above.'}
                    </p>
                    <p className="text-[11px] text-neutral-500 leading-relaxed">
                        If you are an Entered Apprentice or higher, update your Masonic Stage in <strong className="text-neutral-300">My Profile</strong> to unlock the full searchable NZ calendar and calendar-aware Mentor replies.
                    </p>
                    {onOpenProfile && (
                        <button
                            type="button"
                            onClick={onOpenProfile}
                            className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-colors"
                        >
                            Update My Masonic Stage
                        </button>
                    )}
                </div>
            </div>
        );
    }

    const selectedDayEvents = selectedGridDay ? (gridData.eventsByDay.get(selectedGridDay) || []) : [];

    return (
        <div className="h-full flex flex-col min-h-0 overflow-hidden bg-neutral-900 fade-in">
            {/* Header & View Toggle */}
            <div className="px-4 md:px-6 py-4 border-b border-neutral-800 bg-neutral-950/55 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div>
                    <h3 className="text-lg md:text-xl font-bold text-white">Masonic Calendar</h3>
                    <p className="text-[11px] text-neutral-400 mt-0.5">
                        Showing <strong className="text-white">{filteredEvents.length}</strong> of {allEvents.length} meetings
                        {latestSource?.report_start && latestSource?.report_end && (
                            <span> · {latestSource.report_start} to {latestSource.report_end}</span>
                        )}
                        {latestSource?.report_produced && (
                            <span className="text-neutral-500"> · Report dated {latestSource.report_produced.slice(0, 10)}</span>
                        )}
                    </p>
                </div>

                <div className="inline-flex p-1 rounded-xl bg-neutral-950 border border-neutral-800">
                    <button
                        type="button"
                        onClick={() => setViewMode('agenda')}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                            viewMode === 'agenda'
                                ? 'bg-oxblood-900 text-white border border-oxblood-600/80'
                                : 'text-neutral-400 hover:text-white border border-transparent'
                        }`}
                    >
                        Agenda List
                    </button>
                    <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                            viewMode === 'grid'
                                ? 'bg-oxblood-900 text-white border border-oxblood-600/80'
                                : 'text-neutral-400 hover:text-white border border-transparent'
                        }`}
                    >
                        Month Grid
                    </button>
                </div>
            </div>

            {/* Missing Lodge Notice */}
            <div className="px-4 md:px-6 py-2 border-b border-neutral-800 bg-oxblood-950/45 text-[11px] text-neutral-300 shrink-0">
                If you don&apos;t see your Lodge&apos;s upcoming meetings, please contact your Secretary to upload the details to the GLNZ National Workings reports.
            </div>

            {/* Filters Bar */}
            <div className="px-4 md:px-6 py-3 border-b border-neutral-800 bg-neutral-950/35 space-y-2.5 shrink-0">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                    {/* Search */}
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); resetGridPosition(); }}
                        placeholder="Search Lodge, Chapter, working, venue, or RSVP..."
                        className="md:col-span-5 bg-neutral-950 border border-neutral-800 focus:border-oxblood-500 rounded-xl px-3.5 py-2 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                    />

                    {/* Multi-Lodge Picker */}
                    <div className="md:col-span-4 relative">
                        <input
                            type="text"
                            value={lodgePickerQuery}
                            onFocus={() => setLodgePickerOpen(true)}
                            onBlur={() => setTimeout(() => setLodgePickerOpen(false), 160)}
                            onChange={(e) => {
                                setLodgePickerQuery(e.target.value);
                                setLodgePickerOpen(true);
                            }}
                            placeholder={selectedLodges.length > 0 ? 'Add another Lodge / Chapter...' : 'Filter by Lodge / Chapter(s)...'}
                            className="w-full bg-neutral-950 border border-neutral-800 focus:border-oxblood-500 rounded-xl px-3.5 py-2 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                        />
                        {lodgePickerOpen && pickerSuggestions.length > 0 && (
                            <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-56 overflow-y-auto bg-neutral-950 border border-neutral-700 rounded-xl shadow-2xl p-1">
                                {pickerSuggestions.map(lodge => (
                                    <button
                                        key={lodge}
                                        type="button"
                                        onMouseDown={(e) => {
                                            e.preventDefault();
                                            toggleLodge(lodge);
                                            setLodgePickerQuery('');
                                        }}
                                        className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-neutral-200 hover:bg-oxblood-900 hover:text-white transition-colors cursor-pointer"
                                    >
                                        + {lodge}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Region Select */}
                    <select
                        value={selectedRegion}
                        onChange={(e) => { setSelectedRegion(e.target.value); resetGridPosition(); }}
                        className="md:col-span-3 bg-neutral-950 border border-neutral-800 focus:border-oxblood-500 rounded-xl px-3 py-2 text-xs text-neutral-100 outline-none cursor-pointer"
                    >
                        <option value="">All Regions</option>
                        {facets.regions.map(r => (
                            <option key={r} value={r}>{r}</option>
                        ))}
                    </select>
                </div>

                {/* Selected Lodge Chips */}
                {(selectedLodges.length > 0 || matchedMyLodges.length > 0) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                        {matchedMyLodges.length > 0 && (
                            <button
                                type="button"
                                onClick={() => { setSelectedLodges(myLodgesActive ? [] : matchedMyLodges); resetGridPosition(); }}
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                                    myLodgesActive
                                        ? 'bg-amber-950 text-amber-200 border-amber-400/60'
                                        : 'bg-neutral-950 text-amber-300 border-amber-500/40 hover:bg-amber-950/50'
                                }`}
                            >
                                ★ My Lodges ({matchedMyLodges.length})
                            </button>
                        )}
                        {selectedLodges.length > 0 && (
                            <button
                                type="button"
                                onClick={() => { setSelectedLodges([]); resetGridPosition(); }}
                                className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border border-neutral-700 bg-neutral-950 text-neutral-300 hover:text-white hover:border-neutral-500 cursor-pointer transition-colors"
                            >
                                Show All Lodges
                            </button>
                        )}
                        {selectedLodges.map(lodge => (
                            <button
                                key={lodge}
                                type="button"
                                onClick={() => toggleLodge(lodge)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-oxblood-900 text-white border border-oxblood-600/80 hover:bg-oxblood-800 cursor-pointer"
                            >
                                <span className="truncate max-w-[200px]">{lodge}</span>
                                <span className="text-oxblood-200">×</span>
                            </button>
                        ))}
                    </div>
                )}

                {/* Order Pills + Date Presets + Month Select */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => { setSelectedOrder(''); resetGridPosition(); }}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                                !selectedOrder
                                    ? 'bg-white text-oxblood-900 border-white'
                                    : 'bg-neutral-950 text-neutral-400 border-neutral-800 hover:text-white'
                            }`}
                        >
                            All Orders
                        </button>
                        {facets.orderTypes.map(order => (
                            <button
                                key={order}
                                type="button"
                                onClick={() => { setSelectedOrder(selectedOrder === order ? '' : order); resetGridPosition(); }}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                                    selectedOrder === order
                                        ? 'bg-white text-oxblood-900 border-white'
                                        : 'bg-neutral-950 text-neutral-400 border-neutral-800 hover:text-white'
                                }`}
                            >
                                {order}
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-lg border border-neutral-800 bg-neutral-950 overflow-hidden">
                            {[
                                { id: 'all', label: 'All' },
                                { id: '30', label: '30d' },
                                { id: '90', label: '90d' }
                            ].map(preset => (
                                <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() => { setDatePreset(preset.id); setSelectedMonth(''); resetGridPosition(); }}
                                    className={`px-2.5 py-1 text-[10px] font-bold uppercase cursor-pointer transition-colors ${
                                        !selectedMonth && datePreset === preset.id
                                            ? 'bg-oxblood-900 text-white'
                                            : 'text-neutral-400 hover:text-white'
                                    }`}
                                >
                                    {preset.label}
                                </button>
                            ))}
                        </div>

                        <select
                            value={selectedMonth}
                            onChange={(e) => {
                                setSelectedMonth(e.target.value);
                                if (e.target.value) setDatePreset('all');
                                resetGridPosition();
                            }}
                            className="bg-neutral-950 border border-neutral-800 focus:border-oxblood-500 rounded-lg px-2.5 py-1 text-[11px] text-neutral-200 outline-none cursor-pointer"
                        >
                            <option value="">All Months</option>
                            {availableMonths.map(mk => (
                                <option key={mk} value={mk}>{formatMonthKeyLabel(mk)}</option>
                            ))}
                        </select>

                        <label className="inline-flex items-center gap-1.5 text-[11px] text-neutral-400 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={includePast}
                                onChange={(e) => { setIncludePast(e.target.checked); resetGridPosition(); }}
                                className="accent-oxblood-600 cursor-pointer"
                            />
                            <span>Past</span>
                        </label>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={handleClearFilters}
                                className="text-[10px] font-bold uppercase tracking-wider text-amber-300 hover:text-amber-200 underline cursor-pointer"
                            >
                                Clear
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
                {allEvents.length === 0 ? (
                    <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-8 text-center space-y-2">
                        <p className="text-sm font-semibold text-neutral-200">No calendar events synced yet</p>
                        <p className="text-xs text-neutral-500">
                            Once an Administrator syncs the GLNZ National Workings PDF from the Masonic Calendar folder in Google Drive, upcoming meetings will appear here.
                        </p>
                    </div>
                ) : filteredEvents.length === 0 && viewMode === 'agenda' ? (
                    <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-8 text-center space-y-3">
                        <p className="text-sm font-semibold text-neutral-200">No meetings match your filters</p>
                        <button
                            type="button"
                            onClick={handleClearFilters}
                            className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-black uppercase tracking-wider cursor-pointer"
                        >
                            Reset Filters
                        </button>
                    </div>
                ) : viewMode === 'agenda' ? (
                    groupedByMonth.map(group => (
                        <section key={group.monthKey} className="space-y-3">
                            <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                                <h4 className="text-xs font-black uppercase tracking-widest text-amber-300">
                                    {group.label}
                                </h4>
                                <span className="text-[10px] font-mono text-neutral-500">
                                    {group.events.length} meeting{group.events.length === 1 ? '' : 's'}
                                </span>
                            </div>
                            <div className="space-y-2.5">
                                {group.events.map(ev => (
                                    <EventCard key={ev.id || `${ev.event_date}-${ev.lodge_name}-${ev.visitors_time}`} ev={ev} />
                                ))}
                            </div>
                        </section>
                    ))
                ) : (
                    <div className="space-y-4">
                        {/* Grid Month Controls */}
                        <div className="flex items-center justify-between bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-2.5">
                            <button
                                type="button"
                                onClick={() => { setManualGridMonth(shiftMonthKey(gridData.activeMonth, -1)); setSelectedGridDay(''); }}
                                className="px-3 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-neutral-200 cursor-pointer"
                            >
                                &larr; Prev
                            </button>
                            <div className="text-sm font-black uppercase tracking-wider text-white">
                                {formatMonthKeyLabel(gridData.activeMonth)}
                            </div>
                            <button
                                type="button"
                                onClick={() => { setManualGridMonth(shiftMonthKey(gridData.activeMonth, 1)); setSelectedGridDay(''); }}
                                className="px-3 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-neutral-200 cursor-pointer"
                            >
                                Next &rarr;
                            </button>
                        </div>

                        {/* Weekday Headers + Month Cells */}
                        <div className="overflow-x-auto">
                            <div className="min-w-[640px] border border-neutral-800 rounded-xl overflow-hidden bg-neutral-950">
                                <div className="grid grid-cols-7 border-b border-neutral-800 bg-neutral-900/80">
                                    {WEEKDAY_LABELS.map(wd => (
                                        <div key={wd} className="py-2 text-center text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                            {wd}
                                        </div>
                                    ))}
                                </div>
                                <div className="grid grid-cols-7">
                                    {gridData.cells.map(cell => {
                                        if (cell.empty) {
                                            return <div key={cell.key} className="min-h-[84px] border-b border-r border-neutral-800/70 bg-neutral-950/50" />;
                                        }
                                        const isSelected = selectedGridDay === cell.iso;
                                        const isToday = cell.iso === todayNz;
                                        const hasEvents = cell.events.length > 0;
                                        return (
                                            <button
                                                key={cell.key}
                                                type="button"
                                                onClick={() => setSelectedGridDay(isSelected ? '' : cell.iso)}
                                                className={`min-h-[84px] p-1.5 border-b border-r border-neutral-800/70 text-left align-top flex flex-col gap-1 transition-colors cursor-pointer ${
                                                    isSelected
                                                        ? 'bg-oxblood-900/75 ring-1 ring-inset ring-amber-400/70'
                                                        : hasEvents
                                                        ? 'bg-neutral-900/45 hover:bg-neutral-900'
                                                        : 'bg-neutral-950 hover:bg-neutral-900/40'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between w-full">
                                                    <span className={`text-[11px] font-bold ${
                                                        isToday
                                                            ? 'px-1.5 py-0.5 rounded bg-amber-500 text-neutral-950'
                                                            : hasEvents ? 'text-white' : 'text-neutral-500'
                                                    }`}>
                                                        {cell.dayNum}
                                                    </span>
                                                    {hasEvents && (
                                                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-oxblood-900 text-oxblood-100 border border-oxblood-600/70">
                                                            {cell.events.length}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="space-y-0.5 w-full">
                                                    {cell.events.slice(0, 2).map(ev => (
                                                        <div
                                                            key={ev.id || `${ev.event_date}-${ev.lodge_name}`}
                                                            className="text-[9px] leading-tight truncate px-1 py-0.5 rounded bg-neutral-950/90 border border-neutral-800 text-neutral-200"
                                                        >
                                                            {ev.lodge_name}
                                                        </div>
                                                    ))}
                                                    {cell.events.length > 2 && (
                                                        <div className="text-[9px] text-amber-300 font-semibold px-1">
                                                            +{cell.events.length - 2} more
                                                        </div>
                                                    )}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Selected Day Events */}
                        {selectedGridDay && (
                            <div className="space-y-2.5 pt-2">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-black uppercase tracking-wider text-amber-300">
                                        Meetings on {selectedGridDay}
                                    </h4>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedGridDay('')}
                                        className="text-[10px] font-bold uppercase text-neutral-400 hover:text-white cursor-pointer"
                                    >
                                        Close
                                    </button>
                                </div>
                                {selectedDayEvents.length === 0 ? (
                                    <p className="text-xs text-neutral-500 italic">No matching meetings scheduled on this date.</p>
                                ) : (
                                    selectedDayEvents.map(ev => (
                                        <EventCard key={ev.id || `${ev.event_date}-${ev.lodge_name}-${ev.visitors_time}`} ev={ev} />
                                    ))
                                )}
                            </div>
                        )}
                    </div>
                )}

                <p className="text-[11px] text-neutral-500 text-center pt-2 leading-relaxed">
                    Calendar data is imported from GLNZ National Workings reports updated by Lodge &amp; Chapter Secretaries. Please confirm final details and RSVPs directly with the relevant Secretary.
                </p>
            </div>
        </div>
    );
}
