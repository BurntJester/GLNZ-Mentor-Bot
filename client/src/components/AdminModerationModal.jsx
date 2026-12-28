import { useState, useEffect } from 'react';
import { api } from '../api';

function getNowMs() {
    return Date.now();
}

function formatRelativeTime(isoString, nowMs) {
    if (!isoString) return 'Never';
    const ts = Date.parse(isoString);
    if (Number.isNaN(ts)) return 'Never';
    const diffMs = Math.max(0, nowMs - ts);
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    const months = Math.floor(days / 30);
    return `${months}mo ago`;
}

export default function AdminModerationModal({ onClose }) {
    const [activeTab, setActiveTab] = useState('incidents');
    const [profileSubTab, setProfileSubTab] = useState('global'); // 'global' | 'graduate'
    const [logs, setLogs] = useState([]);
    const [bans, setBans] = useState([]);
    const [usage, setUsage] = useState([]);
    const [myProfiles, setMyProfiles] = useState({ globalProfile: [], mbtiProfile: null, graduateProfile: null });
    const [selectedIncident, setSelectedIncident] = useState(null);
    const [loading, setLoading] = useState(true);
    const [updatingUser, setUpdatingUser] = useState(false);
    const [actionError, setActionError] = useState('');
    const [library, setLibrary] = useState(null);
    const [syncingLibrary, setSyncingLibrary] = useState(false);
    const [confirmForceSync, setConfirmForceSync] = useState(false);
    const [syncFeedback, setSyncFeedback] = useState(null);
    const [nowMs, setNowMs] = useState(() => Date.now());

    const loadData = async () => {
        setLoading(true);
        setActionError('');
        try {
            const [res, libRes] = await Promise.all([
                api.getAdminModeration(),
                api.getAdminLibrary().catch(() => null)
            ]);
            if (res.success) {
                setLogs(res.logs || []);
                setBans(res.bans || []);
                setUsage(res.usage || []);
                setMyProfiles(res.myProfiles || { globalProfile: [], mbtiProfile: null, graduateProfile: null });
                setNowMs(getNowMs());
                setSelectedIncident(prev => prev || (res.logs?.length > 0 ? res.logs[0] : null));
            }
            if (libRes?.success) {
                setLibrary(libRes);
            }
        } catch (err) {
            console.error('Failed to load admin data:', err);
            setActionError(err.message || 'Failed to load admin data.');
        } finally {
            setLoading(false);
        }
    };

    const handleSyncLibrary = async (force = false) => {
        if (syncingLibrary) return;
        if (force && !confirmForceSync) {
            setConfirmForceSync(true);
            return;
        }
        setConfirmForceSync(false);
        setSyncingLibrary(true);
        setSyncFeedback(null);
        try {
            const res = await api.syncAdminLibrary({ force });
            if (res?.overview) {
                setLibrary(res.overview);
            }
            const s = res?.summary || {};
            const secs = typeof s.durationMs === 'number' ? `${(s.durationMs / 1000).toFixed(1)}s` : '';
            const parts = [
                `${s.added ?? 0} added`,
                `${s.updated ?? 0} updated`,
                `${s.moved ?? 0} moved`,
                `${s.deleted ?? 0} deleted`,
                `${s.skipped ?? 0} skipped`
            ];
            if (Array.isArray(s.errors) && s.errors.length > 0) {
                parts.push(`${s.errors.length} error${s.errors.length === 1 ? '' : 's'}`);
            }
            let calNote = '';
            if (s.calendar && typeof s.calendar === 'object') {
                const c = s.calendar;
                calNote = ` | Calendar: ${c.added ?? 0} added, ${c.updated ?? 0} updated, ${c.deleted ?? 0} deleted, ${c.skipped ?? 0} skipped`;
            }
            setSyncFeedback({
                ok: Boolean(res?.ok && (!Array.isArray(s.errors) || s.errors.length === 0)),
                text: `Sync complete${secs ? ` (${secs})` : ''}: ${parts.join(', ')}${calNote}.`
            });
        } catch (err) {
            setSyncFeedback({
                ok: false,
                text: err.message || 'Failed to sync Google Drive library.'
            });
        } finally {
            setSyncingLibrary(false);
        }
    };

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            api.getAdminModeration(),
            api.getAdminLibrary().catch(() => null)
        ])
            .then(([res, libRes]) => {
                if (cancelled) return;
                if (res?.success) {
                    setLogs(res.logs || []);
                    setBans(res.bans || []);
                    setUsage(res.usage || []);
                    setMyProfiles(res.myProfiles || { globalProfile: [], mbtiProfile: null, graduateProfile: null });
                    setNowMs(Date.now());
                    if (res.logs?.length > 0) setSelectedIncident(res.logs[0]);
                }
                if (libRes?.success) setLibrary(libRes);
            })
            .catch(err => {
                if (!cancelled) {
                    console.error('Failed to load admin data:', err);
                    setActionError(err.message || 'Failed to load admin data.');
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        if (!onClose) return undefined;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    const handleSetBanStatus = async (userId, userEmail, status, reason, incidentId) => {
        if (!userId || updatingUser) return;
        setUpdatingUser(true);
        setActionError('');
        try {
            await api.setAdminUserBanStatus({
                targetUserId: userId,
                targetEmail: userEmail,
                status,
                reason,
                incidentId
            });
            await loadData();
        } catch (err) {
            setActionError(err.message || 'Failed to update ban status');
        } finally {
            setUpdatingUser(false);
        }
    };

    const getBanForUser = (uid) => bans.find(b => b.user_id === uid);

    const sevenDaysCutoff = nowMs - 7 * 24 * 60 * 60 * 1000;
    const totalThreadsAll = usage.reduce((sum, u) => sum + (u.totalThreads || 0), 0);
    const activeUsers7d = usage.filter(u => u.lastActiveAt && Date.parse(u.lastActiveAt) >= sevenDaysCutoff).length;
    const total7dTurnsPerDay = Number(
        (usage.reduce((sum, u) => sum + (u.turnsLast7Days || 0), 0) / 7).toFixed(1)
    );
    const total7dWordsPerDay = Math.round(
        usage.reduce((sum, u) => sum + (u.wordsLast7Days || 0), 0) / 7
    );

    const globalCategories = Array.isArray(myProfiles?.globalProfile) ? myProfiles.globalProfile : [];
    const populatedGlobalCount = globalCategories.filter(
        c => (c.summary && c.summary.trim()) || (Array.isArray(c.bullets) && c.bullets.length > 0)
    ).length;

    const mbtiAxes = Array.isArray(myProfiles?.mbtiProfile?.axes) ? myProfiles.mbtiProfile.axes : [];
    const mbtiEstablishedCount = Number(myProfiles?.mbtiProfile?.establishedCount || 0);
    const mbtiTypeHint = typeof myProfiles?.mbtiProfile?.typeHint === 'string' && myProfiles.mbtiProfile.typeHint
        ? myProfiles.mbtiProfile.typeHint
        : '––––';

    const gradProfile = myProfiles?.graduateProfile || {};
    const gradDegrees = Object.values(gradProfile.completed_degrees || {});
    const gradArts = Object.values(gradProfile.completed_arts || {});
    const gradUnits = Object.values(gradProfile.completed_units || {});
    const gradSections = Object.values(gradProfile.completed_sections || {});

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-2 sm:p-4">
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Admin Control Panel"
                className="bg-neutral-900 border border-neutral-800 shadow-2xl rounded-2xl w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden"
            >
                {/* Header */}
                <div className="px-4 sm:px-6 py-4 border-b border-oxblood-700/70 bg-oxblood-900 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                        <span className="px-2.5 py-1 rounded bg-neutral-950/65 border border-rose-400/50 text-rose-200 font-bold text-xs uppercase tracking-wider">
                            Admin Only
                        </span>
                        <h2 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider">
                            Admin Control Panel
                        </h2>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={loadData}
                            disabled={loading}
                            className="px-3 py-1.5 rounded-lg bg-oxblood-950/70 hover:bg-oxblood-800 border border-white/20 text-white text-xs font-bold uppercase cursor-pointer disabled:opacity-50"
                        >
                            {loading ? 'Loading...' : 'Refresh'}
                        </button>
                        <button
                            onClick={onClose}
                            className="px-3 py-1.5 rounded-lg bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-bold uppercase cursor-pointer"
                        >
                            Close
                        </button>
                    </div>
                </div>

                {/* Top Navigation Headings / Tabs */}
                <div className="px-4 sm:px-6 py-2.5 border-b border-neutral-800 bg-neutral-950 flex flex-wrap gap-2">
                    <button
                        onClick={() => setActiveTab('incidents')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 border ${
                            activeTab === 'incidents'
                                ? 'bg-oxblood-900 border-oxblood-500 text-white shadow-sm'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-800'
                        }`}
                    >
                        <span>Incidents &amp; User Bans</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                            activeTab === 'incidents' ? 'bg-white/15 text-white' : 'bg-neutral-800 text-rose-200'
                        }`}>
                            {logs.length}
                        </span>
                    </button>

                    <button
                        onClick={() => setActiveTab('usage')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 border ${
                            activeTab === 'usage'
                                ? 'bg-oxblood-900 border-oxblood-500 text-white shadow-sm'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-800'
                        }`}
                    >
                        <span>Usage Rate</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                            activeTab === 'usage' ? 'bg-white/15 text-white' : 'bg-neutral-800 text-neutral-300'
                        }`}>
                            {usage.length}
                        </span>
                    </button>

                    <button
                        onClick={() => setActiveTab('profiles')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 border ${
                            activeTab === 'profiles'
                                ? 'bg-oxblood-900 border-oxblood-500 text-white shadow-sm'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-800'
                        }`}
                    >
                        <span>My User Profile</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                            activeTab === 'profiles' ? 'bg-white/15 text-white' : 'bg-neutral-800 text-amber-200'
                        }`}>
                            {populatedGlobalCount}/10
                        </span>
                    </button>

                    <button
                        onClick={() => setActiveTab('library')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 border ${
                            activeTab === 'library'
                                ? 'bg-oxblood-900 border-oxblood-500 text-white shadow-sm'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-800'
                        }`}
                    >
                        <span>Knowledge Library</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                            activeTab === 'library' ? 'bg-white/15 text-white' : 'bg-neutral-800 text-emerald-200'
                        }`}>
                            {library?.totalDocuments ?? 0}
                        </span>
                    </button>
                </div>

                {actionError && (
                    <div className="mx-4 sm:mx-6 mt-3 p-3 rounded-xl bg-rose-950/60 border border-rose-500/60 text-rose-100 text-xs flex items-center justify-between gap-2 shrink-0">
                        <span>{actionError}</span>
                        <button
                            type="button"
                            onClick={() => setActionError('')}
                            className="text-rose-200 hover:text-white font-bold cursor-pointer"
                        >
                            ×
                        </button>
                    </div>
                )}

                {/* Body */}
                {activeTab === 'incidents' ? (
                <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
                    {/* Left: Incident List */}
                    <div className="w-full md:w-1/3 max-h-56 md:max-h-none border-b md:border-b-0 md:border-r border-neutral-800 overflow-y-auto bg-neutral-950/60 p-3 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 px-2 py-1">
                            Flagged Incidents ({logs.length})
                        </div>
                        {loading ? (
                            <p className="text-xs text-neutral-500 p-2">Loading incidents...</p>
                        ) : logs.length === 0 ? (
                            <p className="text-xs text-neutral-500 p-2 italic">No moderation incidents recorded.</p>
                        ) : (
                            logs.map(item => {
                                const isSelected = selectedIncident?.id === item.id;
                                const isBan = item.action_taken === 'TEMP_BAN';
                                return (
                                    <button
                                        key={item.id}
                                        onClick={() => setSelectedIncident(item)}
                                        className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                                            isSelected
                                                ? 'bg-oxblood-900/50 border-oxblood-500/70'
                                                : 'bg-neutral-900 border-neutral-800 hover:bg-neutral-800/80'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="font-bold text-xs text-white">
                                                Incident #{item.id}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                isBan
                                                    ? 'bg-rose-500/20 text-rose-200 border border-rose-400/50'
                                                    : 'bg-amber-500/20 text-amber-200 border border-amber-300/50'
                                            }`}>
                                                {item.action_taken}
                                            </span>
                                        </div>
                                        <div className="text-[11px] text-neutral-200 truncate">
                                            {item.user_email || item.user_id}
                                        </div>
                                        <div className="text-[10px] text-neutral-400 truncate mt-0.5">
                                            {item.triggered_category}
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </div>

                    {/* Right: Incident Details & Ban Controls */}
                    <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-neutral-900">
                        {!selectedIncident ? (
                            <div className="h-full flex items-center justify-center text-neutral-500 text-xs italic">
                                Select an incident from the left to inspect its details and manage the user.
                            </div>
                        ) : (
                            <>
                                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-neutral-800">
                                    <div>
                                        <h3 className="text-lg font-bold text-white">
                                            Incident #{selectedIncident.id} — {selectedIncident.triggered_category}
                                        </h3>
                                        <p className="text-xs text-neutral-400 mt-1">
                                            User: <span className="text-white font-semibold">{selectedIncident.user_email || 'No email'}</span> ({selectedIncident.user_id})
                                        </p>
                                        <p className="text-xs text-neutral-500">
                                            Thread ID: {selectedIncident.thread_id || 'N/A'} • Timestamp: {selectedIncident.created_at}
                                        </p>
                                    </div>

                                    {/* Current Ban Status Badge */}
                                    {(() => {
                                        const userBan = getBanForUser(selectedIncident.user_id);
                                        const currentStatus = userBan?.status || 'unbanned';
                                        return (
                                            <div className="flex flex-col items-end gap-2">
                                                <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                                                    currentStatus === 'perm_banned'
                                                        ? 'bg-rose-600/30 text-rose-200 border border-rose-400'
                                                        : currentStatus === 'temp_banned'
                                                        ? 'bg-amber-600/30 text-amber-200 border border-amber-300'
                                                        : 'bg-neutral-800 text-neutral-100 border border-neutral-700'
                                                }`}>
                                                    Current User Status: {currentStatus.replace('_', ' ')}
                                                </span>

                                                <div className="flex gap-2">
                                                    <button
                                                        disabled={updatingUser}
                                                        onClick={() => handleSetBanStatus(
                                                            selectedIncident.user_id,
                                                            selectedIncident.user_email,
                                                            'unbanned',
                                                            'Cleared by Administrator',
                                                            selectedIncident.id
                                                        )}
                                                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-bold uppercase cursor-pointer"
                                                    >
                                                        Unban User
                                                    </button>
                                                    <button
                                                        disabled={updatingUser}
                                                        onClick={() => handleSetBanStatus(
                                                            selectedIncident.user_id,
                                                            selectedIncident.user_email,
                                                            'temp_banned',
                                                            selectedIncident.triggered_category,
                                                            selectedIncident.id
                                                        )}
                                                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold uppercase cursor-pointer"
                                                    >
                                                        Temp-Ban
                                                    </button>
                                                    <button
                                                        disabled={updatingUser}
                                                        onClick={() => handleSetBanStatus(
                                                            selectedIncident.user_id,
                                                            selectedIncident.user_email,
                                                            'perm_banned',
                                                            `Confirmed Violation (${selectedIncident.triggered_category})`,
                                                            selectedIncident.id
                                                        )}
                                                        className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-bold uppercase cursor-pointer"
                                                    >
                                                        Permanent Ban
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })()}
                                </div>

                                <div className="space-y-2">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-rose-300">
                                        Offending User Message
                                    </h4>
                                    <pre className="p-4 rounded-xl bg-neutral-950 border border-rose-500/35 text-xs text-neutral-100 whitespace-pre-wrap font-mono">
                                        {selectedIncident.offending_prompt || '(Empty)'}
                                    </pre>
                                </div>

                                <div className="space-y-2">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                                        Previous Mentor Context
                                    </h4>
                                    <pre className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-neutral-300 whitespace-pre-wrap font-sans">
                                        {selectedIncident.scene_context || '(Opening scene / None)'}
                                    </pre>
                                </div>

                                <div className="space-y-2">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                                        OpenAI Moderation Category Scores
                                    </h4>
                                    <pre className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-oxblood-200 font-mono">
                                        {JSON.stringify(selectedIncident.scores || {}, null, 2)}
                                    </pre>
                                </div>
                            </>
                        )}
                    </div>
                </div>
                ) : activeTab === 'usage' ? (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-neutral-900">
                    {/* Summary Strip */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 sm:p-5 border-b border-neutral-800 bg-neutral-950/50 shrink-0">
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Total Users</div>
                            <div className="text-xl font-black text-white mt-0.5">{usage.length}</div>
                        </div>
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Total Threads Created</div>
                            <div className="text-xl font-black text-white mt-0.5">{totalThreadsAll}</div>
                        </div>
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Active (Last 7 Days)</div>
                            <div className="text-xl font-black text-emerald-300 mt-0.5">{activeUsers7d}</div>
                        </div>
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Site 7-Day Daily Avg</div>
                            <div className="text-sm font-black text-neutral-100 mt-1">
                                <span className="text-white">{total7dTurnsPerDay}</span> turns/day
                                <span className="text-neutral-600 mx-1.5">•</span>
                                <span className="text-amber-300">{total7dWordsPerDay.toLocaleString()}</span> words/day
                            </div>
                        </div>
                    </div>

                    {/* Users Table */}
                    <div className="flex-1 overflow-auto p-4 sm:p-5">
                        {loading ? (
                            <div className="h-full flex items-center justify-center text-xs text-neutral-500">
                                Loading user usage metrics...
                            </div>
                        ) : usage.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-xs text-neutral-500 italic">
                                No users recorded yet.
                            </div>
                        ) : (
                            <div className="border border-neutral-800 rounded-xl overflow-hidden bg-neutral-950/70">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse text-xs">
                                        <thead>
                                            <tr className="border-b border-neutral-800 bg-neutral-950 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                                <th className="py-3 px-4">User</th>
                                                <th className="py-3 px-3">Status</th>
                                                <th className="py-3 px-3 text-right">Threads</th>
                                                <th className="py-3 px-3 text-right">Avg Msgs / Thread</th>
                                                <th className="py-3 px-3 text-right">Avg Words / Thread</th>
                                                <th className="py-3 px-3">Last Used</th>
                                                <th className="py-3 px-3 text-right">7d Turns / Day</th>
                                                <th className="py-3 px-4 text-right">7d Words / Day</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-neutral-800/70">
                                            {usage.map(player => {
                                                const isAdmin = player.status === 'Admin';
                                                return (
                                                    <tr key={player.userId} className="hover:bg-neutral-900/75 transition-colors">
                                                        <td className="py-3 px-4">
                                                            <div className="font-semibold text-white">
                                                                {player.email || player.name || player.userId}
                                                            </div>
                                                            <div className="text-[10px] text-neutral-500 font-mono truncate max-w-[220px]">
                                                                {player.name && player.email ? `${player.name} • ` : ''}{player.userId}
                                                            </div>
                                                        </td>
                                                        <td className="py-3 px-3 whitespace-nowrap">
                                                            <div className="flex flex-wrap items-center gap-1.5">
                                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                                                    isAdmin
                                                                        ? 'bg-oxblood-900 text-white border-oxblood-500'
                                                                        : player.status === 'Member'
                                                                        ? 'bg-amber-950/70 text-amber-200 border-amber-400/50'
                                                                        : player.status === 'Early Supporter'
                                                                        ? 'bg-neutral-800 text-white border-neutral-600'
                                                                        : 'bg-neutral-900 text-neutral-300 border-neutral-700'
                                                                }`}>
                                                                    {player.status}
                                                                </span>
                                                                {player.banStatus && (
                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-950/75 text-rose-200 border border-rose-400/50">
                                                                        {player.banStatus === 'perm_banned' ? 'Perm Ban' : 'Temp Ban'}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="py-3 px-3 text-right font-mono">
                                                            <div className="font-bold text-white">{player.totalThreads}</div>
                                                            {player.totalThreads !== player.activeThreads && (
                                                                <div className="text-[10px] text-neutral-500">
                                                                    {player.activeThreads} active
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="py-3 px-3 text-right font-mono text-neutral-200">
                                                            {player.avgTurnsPerThread}
                                                        </td>
                                                        <td className="py-3 px-3 text-right font-mono text-neutral-200">
                                                            {(player.avgWordsPerThread || 0).toLocaleString()}
                                                        </td>
                                                        <td
                                                            className="py-3 px-3 whitespace-nowrap text-neutral-300"
                                                            title={player.lastActiveAt ? new Date(player.lastActiveAt).toLocaleString() : 'No activity recorded'}
                                                        >
                                                            {formatRelativeTime(player.lastActiveAt, nowMs)}
                                                        </td>
                                                        <td className="py-3 px-3 text-right font-mono">
                                                            <div className="font-bold text-white">{player.rolling7dTurnsPerDay}</div>
                                                            <div className="text-[10px] text-neutral-500">{player.turnsLast7Days} / 7d</div>
                                                        </td>
                                                        <td className="py-3 px-4 text-right font-mono">
                                                            <div className="font-bold text-amber-200">{player.rolling7dWordsPerDay.toLocaleString()}</div>
                                                            <div className="text-[10px] text-neutral-500">{player.wordsLast7Days.toLocaleString()} / 7d</div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
                ) : activeTab === 'library' ? (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-neutral-900">
                    {/* Summary Strip */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 sm:p-5 border-b border-neutral-800 bg-neutral-950/50 shrink-0">
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Drive Connection</div>
                            <div className={`text-sm font-black mt-1 ${library?.configured ? 'text-emerald-300' : 'text-amber-300'}`}>
                                {library?.configured ? 'Connected' : 'Not Configured'}
                            </div>
                            <div className="text-[10px] text-neutral-500 mt-0.5">Auto-syncs daily at midnight NZ time</div>
                        </div>
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Documents</div>
                            <div className="text-xl font-black text-white mt-0.5">{library?.totalDocuments ?? 0}</div>
                            <div className="text-[10px] text-neutral-500 mt-0.5">
                                {library?.calendarEventCount ?? 0} calendar events
                            </div>
                        </div>
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Indexed Chunks</div>
                            <div className="text-xl font-black text-white mt-0.5">{(library?.totalChunks ?? 0).toLocaleString()}</div>
                        </div>
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Last Sync</div>
                            <div className="flex items-center gap-2 mt-1">
                                <span className="text-sm font-bold text-white">
                                    {formatRelativeTime(library?.syncStatus?.lastSyncAt, nowMs)}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border ${
                                    library?.syncStatus?.status === 'ok'
                                        ? 'bg-emerald-950/70 text-emerald-200 border-emerald-400/40'
                                        : library?.syncStatus?.status === 'partial'
                                        ? 'bg-amber-950/70 text-amber-200 border-amber-300/40'
                                        : library?.syncStatus?.status === 'error'
                                        ? 'bg-rose-950/70 text-rose-200 border-rose-400/40'
                                        : 'bg-neutral-900 text-neutral-400 border-neutral-700'
                                }`}>
                                    {library?.syncStatus?.status || 'never'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Action Toolbar */}
                    <div className="px-4 sm:px-5 py-3 border-b border-neutral-800 bg-neutral-950/30 flex flex-wrap items-center justify-between gap-3 shrink-0">
                        <div className="text-xs text-neutral-400">
                            Syncs PDFs, Google Docs &amp; text files from your shared <strong className="text-neutral-200">Mentor Library</strong> Drive folder.
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => handleSyncLibrary(false)}
                                disabled={syncingLibrary || Boolean(library?.syncing) || !library?.configured}
                                className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                {syncingLibrary || library?.syncing ? 'Syncing...' : 'Sync Library Now'}
                            </button>
                            {confirmForceSync && (
                                <button
                                    type="button"
                                    onClick={() => setConfirmForceSync(false)}
                                    disabled={syncingLibrary}
                                    className="px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                            )}
                            <button
                                onClick={() => handleSyncLibrary(true)}
                                disabled={syncingLibrary || Boolean(library?.syncing) || !library?.configured}
                                className={`px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
                                    confirmForceSync
                                        ? 'bg-amber-600 hover:bg-amber-500 border border-amber-300 text-white'
                                        : 'bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white'
                                }`}
                            >
                                {confirmForceSync ? 'Confirm Re-Index All' : 'Force Re-Index All'}
                            </button>
                        </div>
                    </div>

                    {/* Feedback & Errors */}
                    {(syncFeedback || library?.syncStatus?.errorMessage) && (
                        <div className="px-4 sm:px-5 pt-3 space-y-2 shrink-0">
                            {syncFeedback && (
                                <div className={`p-3 rounded-xl border text-xs ${
                                    syncFeedback.ok
                                        ? 'bg-emerald-950/50 border-emerald-400/45 text-emerald-100'
                                        : 'bg-rose-950/55 border-rose-400/45 text-rose-100'
                                }`}>
                                    {syncFeedback.text}
                                </div>
                            )}
                            {library?.syncStatus?.errorMessage && (
                                <div className="p-3 rounded-xl bg-rose-950/45 border border-rose-400/50 text-xs text-rose-200">
                                    <span className="font-bold uppercase tracking-wider mr-1.5">Last Sync Error:</span>
                                    {library.syncStatus.errorMessage}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Documents Table */}
                    <div className="flex-1 overflow-auto p-4 sm:p-5">
                        {loading ? (
                            <div className="h-full flex items-center justify-center text-xs text-neutral-500">
                                Loading knowledge library status...
                            </div>
                        ) : !library?.documents?.length ? (
                            <div className="h-full flex items-center justify-center text-xs text-neutral-500 italic text-center px-4">
                                {library?.configured
                                    ? 'No documents indexed yet. Click "Sync Library Now" to import files from Google Drive.'
                                    : 'Google Drive sync is not configured on this server yet.'}
                            </div>
                        ) : (
                            <div className="border border-neutral-800 rounded-xl overflow-hidden bg-neutral-950/70">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse text-xs">
                                        <thead>
                                            <tr className="border-b border-neutral-800 bg-neutral-950 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                                <th className="py-3 px-4">Document</th>
                                                <th className="py-3 px-3">Category</th>
                                                <th className="py-3 px-3">Min Stage</th>
                                                <th className="py-3 px-3 text-right">Pages / Chunks</th>
                                                <th className="py-3 px-3">Status</th>
                                                <th className="py-3 px-4 text-right">Synced</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-neutral-800/70">
                                            {library.documents.map(doc => (
                                                <tr key={doc.drive_file_id} className="hover:bg-neutral-900/75 transition-colors">
                                                    <td className="py-3 px-4">
                                                        <div className="font-semibold text-white">{doc.name}</div>
                                                        <div className="text-[10px] text-neutral-500 mt-0.5">
                                                            {doc.folder_path || 'Root Folder'}
                                                        </div>
                                                    </td>
                                                    <td className="py-3 px-3 whitespace-nowrap">
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-oxblood-900/80 text-white border border-oxblood-600/70">
                                                            {doc.category}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 px-3 whitespace-nowrap">
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-950/60 text-amber-200 border border-amber-400/35">
                                                            {doc.min_stage}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 px-3 text-right font-mono text-neutral-200 whitespace-nowrap">
                                                        {doc.page_count || 0} pp · {(doc.chunk_count || 0).toLocaleString()} chunks
                                                    </td>
                                                    <td className="py-3 px-3">
                                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                                            doc.status === 'synced'
                                                                ? 'bg-emerald-950/70 text-emerald-200 border-emerald-400/40'
                                                                : 'bg-rose-950/70 text-rose-200 border-rose-400/40'
                                                        }`}>
                                                            {doc.status}
                                                        </span>
                                                        {doc.error_message && (
                                                            <div className="text-[10px] text-rose-300 mt-1 max-w-xs truncate" title={doc.error_message}>
                                                                {doc.error_message}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td
                                                        className="py-3 px-4 text-right whitespace-nowrap text-neutral-400"
                                                        title={doc.synced_at ? new Date(doc.synced_at).toLocaleString() : ''}
                                                    >
                                                        {formatRelativeTime(doc.synced_at, nowMs)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* Masonic Calendar Sources */}
                        {Array.isArray(library?.calendarSources) && library.calendarSources.length > 0 && (
                            <div className="mt-5 space-y-2">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 px-1">
                                    Masonic Calendar Sources ({library.calendarEventCount ?? 0} unique events)
                                </div>
                                <div className="border border-neutral-800 rounded-xl overflow-hidden bg-neutral-950/70">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse text-xs">
                                            <thead>
                                                <tr className="border-b border-neutral-800 bg-neutral-950 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                                    <th className="py-2.5 px-4">Calendar Report</th>
                                                    <th className="py-2.5 px-3">Date Range</th>
                                                    <th className="py-2.5 px-3 text-right">Events</th>
                                                    <th className="py-2.5 px-3">Status</th>
                                                    <th className="py-2.5 px-4 text-right">Synced</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-neutral-800/70">
                                                {library.calendarSources.map(src => (
                                                    <tr key={src.drive_file_id} className="hover:bg-neutral-900/75 transition-colors">
                                                        <td className="py-2.5 px-4">
                                                            <div className="font-semibold text-white">{src.name}</div>
                                                            <div className="text-[10px] text-neutral-500">
                                                                {src.folder_path || 'Masonic Calendar'}
                                                            </div>
                                                        </td>
                                                        <td className="py-2.5 px-3 whitespace-nowrap font-mono text-neutral-300">
                                                            {src.report_start && src.report_end ? `${src.report_start} → ${src.report_end}` : '—'}
                                                        </td>
                                                        <td className="py-2.5 px-3 text-right font-mono text-white">
                                                            {src.event_count ?? 0}
                                                        </td>
                                                        <td className="py-2.5 px-3">
                                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                                                src.status === 'synced'
                                                                    ? 'bg-emerald-950/70 text-emerald-200 border-emerald-400/40'
                                                                    : 'bg-rose-950/70 text-rose-200 border-rose-400/40'
                                                            }`}>
                                                                {src.status}
                                                            </span>
                                                        </td>
                                                        <td
                                                            className="py-2.5 px-4 text-right whitespace-nowrap text-neutral-400"
                                                            title={src.synced_at ? new Date(src.synced_at).toLocaleString() : ''}
                                                        >
                                                            {formatRelativeTime(src.synced_at, nowMs)}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
                ) : (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-neutral-900">
                    <div className="px-4 sm:px-6 py-3 border-b border-neutral-800 bg-neutral-950/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setProfileSubTab('global')}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer border transition-colors ${
                                    profileSubTab === 'global'
                                        ? 'bg-amber-950/60 border-amber-400/50 text-amber-200'
                                        : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                                }`}
                            >
                                <span>Global User Profile</span>
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-neutral-950 text-white">
                                    {populatedGlobalCount}/10
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setProfileSubTab('graduate')}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer border transition-colors ${
                                    profileSubTab === 'graduate'
                                        ? 'bg-emerald-950/60 border-emerald-400/50 text-emerald-200'
                                        : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white'
                                }`}
                            >
                                <span>Graduate Profile</span>
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-neutral-950 text-white">
                                    {gradUnits.length} units
                                </span>
                            </button>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                        {loading ? (
                            <div className="h-full flex items-center justify-center text-xs text-neutral-500">
                                Loading your hidden profile...
                            </div>
                        ) : profileSubTab === 'graduate' ? (
                            <>
                                <div className="p-3.5 rounded-xl bg-neutral-950 border border-emerald-400/30 text-xs text-neutral-300">
                                    <span className="font-bold text-emerald-200 uppercase tracking-wider mr-1.5">Admin Read-Only View:</span>
                                    Your Mastery Course completion records across The Three Degrees and Seven Liberal Arts.
                                </div>
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Completed Degrees</div>
                                        <div className="text-xl font-black text-amber-200 mt-0.5">{gradDegrees.length}</div>
                                    </div>
                                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Completed Arts</div>
                                        <div className="text-xl font-black text-amber-200 mt-0.5">{gradArts.length}</div>
                                    </div>
                                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Completed Units</div>
                                        <div className="text-xl font-black text-white mt-0.5">{gradUnits.length}</div>
                                    </div>
                                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Mastered Sections</div>
                                        <div className="text-xl font-black text-emerald-300 mt-0.5">{gradSections.length}</div>
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-4 space-y-2.5">
                                        <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200">
                                            Completed Degrees &amp; Liberal Arts ({gradDegrees.length + gradArts.length})
                                        </h3>
                                        {gradDegrees.length === 0 && gradArts.length === 0 ? (
                                            <p className="text-xs text-neutral-500 italic">None completed yet.</p>
                                        ) : (
                                            <div className="flex flex-wrap gap-1.5">
                                                {[...gradDegrees, ...gradArts].map(item => (
                                                    <span
                                                        key={item.code}
                                                        title={item.completed_at ? new Date(item.completed_at).toLocaleString() : ''}
                                                        className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-950/60 border border-amber-400/40 text-amber-200"
                                                    >
                                                        {item.code}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-4 space-y-2.5">
                                        <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                                            Completed Units ({gradUnits.length})
                                        </h3>
                                        {gradUnits.length === 0 ? (
                                            <p className="text-xs text-neutral-500 italic">None completed yet.</p>
                                        ) : (
                                            <div className="flex flex-wrap gap-1.5">
                                                {gradUnits.map(unit => (
                                                    <span
                                                        key={unit.code}
                                                        title={unit.note || (unit.completed_at ? new Date(unit.completed_at).toLocaleString() : '')}
                                                        className="px-2.5 py-1 rounded-full text-[10px] font-mono bg-neutral-900 border border-neutral-700 text-neutral-200"
                                                    >
                                                        {unit.code}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-4 space-y-2.5">
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-200">
                                        Mastered Sections ({gradSections.length})
                                    </h3>
                                    {gradSections.length === 0 ? (
                                        <p className="text-xs text-neutral-500 italic">No individual sections recorded yet.</p>
                                    ) : (
                                        <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                                            {gradSections.map(sec => (
                                                <div key={sec.code} className="flex items-start gap-2 text-xs bg-neutral-900/60 border border-neutral-800 rounded-lg px-3 py-2">
                                                    <span className="font-mono text-[10px] font-bold text-emerald-300 shrink-0 mt-0.5">{sec.code}</span>
                                                    <span className="text-neutral-300 leading-snug">{sec.summary || sec.unit_code || 'Mastered'}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="p-3.5 rounded-xl bg-neutral-950 border border-amber-400/30 text-xs text-neutral-300">
                                    <span className="font-bold text-amber-200 uppercase tracking-wider mr-1.5">Admin Read-Only View:</span>
                                    Your cross-thread Global User Profile. Step 1 (Reasoning) receives the full detailed observations and full MBTI profile; Step 2 (Output) receives the concise summaries across every thread and Mastery Course.
                                </div>

                                {/* MBTI Personality Tendencies (4 Sliders) */}
                                <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-4 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200">
                                                    MBTI Personality Tendencies (4 Sliders)
                                                </h3>
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-neutral-900 border border-neutral-700 text-neutral-200">
                                                    {mbtiEstablishedCount}/4 established
                                                </span>
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-oxblood-950/70 border border-oxblood-700/60 text-oxblood-100">
                                                    {mbtiTypeHint}
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-neutral-500 mt-1">
                                                Loaded into all threads &amp; Mastery Courses as descriptive context; updated only from standard Mentor conversations (steps: ±3 / ±6 / ±9; neutral band: -10 to +10).
                                            </p>
                                        </div>
                                    </div>

                                    {mbtiAxes.length === 0 ? (
                                        <p className="text-xs text-neutral-500 italic">No MBTI slider data available yet.</p>
                                    ) : (
                                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                            {mbtiAxes.map(axis => {
                                                const score = Math.max(-100, Math.min(100, Number(axis.score) || 0));
                                                const pct = (score + 100) / 2; // 0% (-100) to 100% (+100)
                                                const fillLeft = Math.min(50, pct);
                                                const fillWidth = Math.abs(pct - 50);
                                                const isNeutral = axis.tier === 0;
                                                const signedScore = score > 0 ? `+${score}` : `${score}`;
                                                const signedDelta = axis.lastDelta > 0 ? `+${axis.lastDelta}` : `${axis.lastDelta}`;
                                                return (
                                                    <div key={axis.id} className="bg-neutral-900/70 border border-neutral-800 rounded-xl p-3 space-y-2">
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <div className="text-xs font-bold text-white">
                                                                {axis.title}
                                                            </div>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                                                    isNeutral
                                                                        ? 'bg-neutral-950 border-neutral-700 text-neutral-400'
                                                                        : 'bg-amber-950/60 border-amber-400/40 text-amber-200'
                                                                }`}>
                                                                    {axis.bandLabel}
                                                                </span>
                                                                <span className="text-[10px] font-mono text-neutral-300">
                                                                    {signedScore}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        <div className="space-y-1">
                                                            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                                                                <span>{axis.leftLabel} (-100)</span>
                                                                <span className="text-[9px] text-neutral-500">Neutral (-10..+10) · {axis.updateCount || 0} upd</span>
                                                                <span>{axis.rightLabel} (+100)</span>
                                                            </div>
                                                            <div className="relative h-2.5 rounded-full bg-neutral-950 border border-neutral-800 overflow-hidden">
                                                                {/* Subtle -10..+10 neutral zone centered at 50% (10% width) */}
                                                                <div
                                                                    className="absolute top-0 bottom-0 bg-neutral-700/30"
                                                                    style={{ left: '45%', width: '10%' }}
                                                                />
                                                                {/* Directional fill from center */}
                                                                {fillWidth > 0 && (
                                                                    <div
                                                                        className={`absolute top-0 bottom-0 ${isNeutral ? 'bg-neutral-400/70' : 'bg-amber-400/80'}`}
                                                                        style={{ left: `${fillLeft}%`, width: `${fillWidth}%` }}
                                                                    />
                                                                )}
                                                                {/* Center zero tick */}
                                                                <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-neutral-500/80" />
                                                                {/* Marker dot */}
                                                                <div
                                                                    className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full border-2 border-neutral-950 shadow ${
                                                                        isNeutral ? 'bg-neutral-200' : 'bg-amber-300'
                                                                    }`}
                                                                    style={{ left: `${pct}%` }}
                                                                />
                                                            </div>
                                                        </div>

                                                        <p className="text-[11px] text-neutral-300 leading-relaxed">
                                                            {axis.fullDescription}
                                                        </p>

                                                        {axis.lastEvidence && (
                                                            <div className="text-[10px] text-neutral-400 bg-neutral-950/70 border border-neutral-800/80 rounded-lg px-2.5 py-1.5 leading-snug">
                                                                <span className="font-bold text-neutral-300 mr-1">
                                                                    Last shift ({signedDelta}{axis.lastStrength ? `, ${axis.lastStrength}` : ''}{axis.lastUpdatedAt ? `, ${formatRelativeTime(axis.lastUpdatedAt, nowMs)}` : ''}):
                                                                </span>
                                                                {axis.lastEvidence}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    {globalCategories.map((cat, idx) => {
                                        const bullets = Array.isArray(cat.bullets) ? cat.bullets : [];
                                        const hasSummary = Boolean(cat.summary && cat.summary.trim());
                                        return (
                                            <div key={cat.id} className="bg-neutral-950 border border-neutral-800 rounded-xl p-4 space-y-3">
                                                <div>
                                                    <div className="flex items-center justify-between gap-2">
                                                        <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200">
                                                            {idx + 1}. {cat.category}
                                                        </h3>
                                                        <span className="text-[10px] font-mono text-neutral-500">
                                                            {bullets.length}/10 bullets
                                                        </span>
                                                    </div>
                                                    <p className="text-[11px] text-neutral-500 mt-1">
                                                        {cat.description}
                                                    </p>
                                                </div>

                                                <div className="p-2.5 rounded-lg bg-neutral-900 border border-oxblood-700/50">
                                                    <div className="text-[10px] font-bold uppercase tracking-wider text-oxblood-200 mb-1">
                                                        Mentor Summary (Injected Across All Threads)
                                                    </div>
                                                    {hasSummary ? (
                                                        <p className="text-xs text-neutral-200 leading-relaxed">
                                                            {cat.summary}
                                                        </p>
                                                    ) : (
                                                        <p className="text-xs text-neutral-500 italic">
                                                            No observations recorded yet.
                                                        </p>
                                                    )}
                                                </div>

                                                <div>
                                                    <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                                                        Detailed Observations ({bullets.length}/10)
                                                    </div>
                                                    {bullets.length > 0 ? (
                                                        <ul className="space-y-1 text-xs text-neutral-300 list-disc pl-4">
                                                            {bullets.map((b, bIdx) => (
                                                                <li key={bIdx} className="leading-relaxed">
                                                                    {b}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    ) : (
                                                        <p className="text-xs text-neutral-500 italic">
                                                            None recorded yet.
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </>
                        )}
                    </div>
                </div>
                )}
            </div>
        </div>
    );
}
