import { useState, useEffect } from 'react';
import { api } from '../api';

function formatRelativeTime(isoString) {
    if (!isoString) return 'Never';
    const ts = Date.parse(isoString);
    if (Number.isNaN(ts)) return 'Never';
    const diffMs = Math.max(0, Date.now() - ts);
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
    const [logs, setLogs] = useState([]);
    const [bans, setBans] = useState([]);
    const [usage, setUsage] = useState([]);
    const [myProfiles, setMyProfiles] = useState({ globalProfile: [] });
    const [selectedIncident, setSelectedIncident] = useState(null);
    const [loading, setLoading] = useState(true);
    const [updatingUser, setUpdatingUser] = useState(false);
    const [library, setLibrary] = useState(null);
    const [syncingLibrary, setSyncingLibrary] = useState(false);
    const [syncFeedback, setSyncFeedback] = useState(null);

    const loadData = async () => {
        setLoading(true);
        try {
            const [res, libRes] = await Promise.all([
                api.getAdminModeration(),
                api.getAdminLibrary().catch(() => null)
            ]);
            if (res.success) {
                setLogs(res.logs || []);
                setBans(res.bans || []);
                setUsage(res.usage || []);
                setMyProfiles(res.myProfiles || { globalProfile: [] });
                if (!selectedIncident && res.logs?.length > 0) {
                    setSelectedIncident(res.logs[0]);
                }
            }
            if (libRes?.success) {
                setLibrary(libRes);
            }
        } catch (err) {
            console.error('Failed to load admin data:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleSyncLibrary = async (force = false) => {
        if (syncingLibrary) return;
        if (force) {
            const ok = window.confirm('Force re-index will re-download and re-embed every document in Google Drive. Continue?');
            if (!ok) return;
        }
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
            setSyncFeedback({
                ok: Boolean(res?.ok && (!Array.isArray(s.errors) || s.errors.length === 0)),
                text: `Sync complete${secs ? ` (${secs})` : ''}: ${parts.join(', ')}.`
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
        loadData();
    }, []);

    const handleSetBanStatus = async (userId, userEmail, status, reason, incidentId) => {
        if (!userId || updatingUser) return;
        setUpdatingUser(true);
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
            alert(err.message || 'Failed to update ban status');
        } finally {
            setUpdatingUser(false);
        }
    };

    const getBanForUser = (uid) => bans.find(b => b.user_id === uid);

    const sevenDaysCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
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

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-2 sm:p-4">
            <div className="bg-neutral-900 border border-neutral-800 shadow-2xl rounded-2xl w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-4 sm:px-6 py-4 border-b border-neutral-800 bg-neutral-950 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                        <span className="px-2.5 py-1 rounded bg-red-600/20 border border-red-500/40 text-red-400 font-bold text-xs uppercase tracking-wider">
                            Admin Only
                        </span>
                        <h2 className="text-sm sm:text-base font-bold text-neutral-100 uppercase tracking-wider">
                            Admin Control Panel
                        </h2>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={loadData}
                            disabled={loading}
                            className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-300 text-xs font-bold uppercase cursor-pointer disabled:opacity-50"
                        >
                            {loading ? 'Loading...' : 'Refresh'}
                        </button>
                        <button
                            onClick={onClose}
                            className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold uppercase cursor-pointer"
                        >
                            Close
                        </button>
                    </div>
                </div>

                {/* Top Navigation Headings / Tabs */}
                <div className="px-4 sm:px-6 py-2.5 border-b border-neutral-800 bg-neutral-950/70 flex flex-wrap gap-2">
                    <button
                        onClick={() => setActiveTab('incidents')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 border ${
                            activeTab === 'incidents'
                                ? 'bg-red-950/60 border-red-500/60 text-white shadow-sm'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/70'
                        }`}
                    >
                        <span>Incidents &amp; User Bans</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                            activeTab === 'incidents' ? 'bg-red-500/30 text-red-200' : 'bg-neutral-800 text-neutral-400'
                        }`}>
                            {logs.length}
                        </span>
                    </button>

                    <button
                        onClick={() => setActiveTab('usage')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 border ${
                            activeTab === 'usage'
                                ? 'bg-cyan-950/60 border-cyan-500/60 text-white shadow-sm'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/70'
                        }`}
                    >
                        <span>Usage Rate</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                            activeTab === 'usage' ? 'bg-cyan-500/30 text-cyan-200' : 'bg-neutral-800 text-neutral-400'
                        }`}>
                            {usage.length}
                        </span>
                    </button>

                    <button
                        onClick={() => setActiveTab('profiles')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 border ${
                            activeTab === 'profiles'
                                ? 'bg-amber-950/60 border-amber-500/60 text-white shadow-sm'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/70'
                        }`}
                    >
                        <span>My User Profile</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                            activeTab === 'profiles' ? 'bg-amber-500/30 text-amber-200' : 'bg-neutral-800 text-neutral-400'
                        }`}>
                            {populatedGlobalCount}/10
                        </span>
                    </button>

                    <button
                        onClick={() => setActiveTab('library')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-2 border ${
                            activeTab === 'library'
                                ? 'bg-emerald-950/60 border-emerald-500/60 text-white shadow-sm'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/70'
                        }`}
                    >
                        <span>Knowledge Library</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                            activeTab === 'library' ? 'bg-emerald-500/30 text-emerald-200' : 'bg-neutral-800 text-neutral-400'
                        }`}>
                            {library?.totalDocuments ?? 0}
                        </span>
                    </button>
                </div>

                {/* Body */}
                {activeTab === 'incidents' ? (
                <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
                    {/* Left: Incident List */}
                    <div className="w-full md:w-1/3 max-h-56 md:max-h-none border-b md:border-b-0 md:border-r border-neutral-800 overflow-y-auto bg-neutral-950/50 p-3 space-y-2">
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
                                                ? 'bg-neutral-800 border-cyan-500/60'
                                                : 'bg-neutral-900/70 border-neutral-800 hover:bg-neutral-800/60'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="font-bold text-xs text-white">
                                                Incident #{item.id}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                isBan
                                                    ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                                                    : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                                            }`}>
                                                {item.action_taken}
                                            </span>
                                        </div>
                                        <div className="text-[11px] text-neutral-300 truncate">
                                            {item.user_email || item.user_id}
                                        </div>
                                        <div className="text-[10px] text-neutral-500 truncate mt-0.5">
                                            {item.triggered_category}
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </div>

                    {/* Right: Incident Details & Ban Controls */}
                    <div className="flex-1 overflow-y-auto p-6 space-y-5">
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
                                            User: <span className="text-neutral-200 font-semibold">{selectedIncident.user_email || 'No email'}</span> ({selectedIncident.user_id})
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
                                                        ? 'bg-red-600/30 text-red-300 border border-red-500'
                                                        : currentStatus === 'temp_banned'
                                                        ? 'bg-amber-600/30 text-amber-300 border border-amber-500'
                                                        : 'bg-cyan-600/20 text-cyan-300 border border-cyan-500/40'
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
                                                        className="px-3 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-bold uppercase cursor-pointer"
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
                                                        className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-600 text-white text-xs font-bold uppercase cursor-pointer"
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
                                                        className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-600 text-white text-xs font-bold uppercase cursor-pointer"
                                                    >
                                                        Permanent Ban
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })()}
                                </div>

                                <div className="space-y-2">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-red-400">
                                        Offending User Message
                                    </h4>
                                    <pre className="p-4 rounded-xl bg-neutral-950 border border-red-500/30 text-xs text-neutral-200 whitespace-pre-wrap font-mono">
                                        {selectedIncident.offending_prompt || '(Empty)'}
                                    </pre>
                                </div>

                                <div className="space-y-2">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                                        Previous Mentor Context
                                    </h4>
                                    <pre className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-neutral-400 whitespace-pre-wrap font-sans">
                                        {selectedIncident.scene_context || '(Opening scene / None)'}
                                    </pre>
                                </div>

                                <div className="space-y-2">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                                        OpenAI Moderation Category Scores
                                    </h4>
                                    <pre className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-cyan-300 font-mono">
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
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 sm:p-5 border-b border-neutral-800 bg-neutral-950/40 shrink-0">
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Total Users</div>
                            <div className="text-xl font-black text-white mt-0.5">{usage.length}</div>
                        </div>
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Total Threads Created</div>
                            <div className="text-xl font-black text-cyan-400 mt-0.5">{totalThreadsAll}</div>
                        </div>
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Active (Last 7 Days)</div>
                            <div className="text-xl font-black text-emerald-400 mt-0.5">{activeUsers7d}</div>
                        </div>
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Site 7-Day Daily Avg</div>
                            <div className="text-sm font-black text-neutral-100 mt-1">
                                <span className="text-cyan-400">{total7dTurnsPerDay}</span> turns/day
                                <span className="text-neutral-600 mx-1.5">•</span>
                                <span className="text-amber-400">{total7dWordsPerDay.toLocaleString()}</span> words/day
                            </div>
                        </div>
                    </div>

                    {/* Players Table */}
                    <div className="flex-1 overflow-auto p-4 sm:p-5">
                        {loading ? (
                            <div className="h-full flex items-center justify-center text-xs text-neutral-500">
                                Loading player usage metrics...
                            </div>
                        ) : usage.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-xs text-neutral-500 italic">
                                No players recorded yet.
                            </div>
                        ) : (
                            <div className="border border-neutral-800 rounded-xl overflow-hidden bg-neutral-950/60">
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
                                                const isWife = player.status === 'Wife';
                                                const isAlpha = player.status === 'Alpha';
                                                const isTier3 = player.status === 'Tier 3';
                                                const isTier2 = player.status === 'Tier 2';
                                                const isTier1 = player.status === 'Tier 1';
                                                return (
                                                    <tr key={player.userId} className="hover:bg-neutral-900/70 transition-colors">
                                                        <td className="py-3 px-4">
                                                            <div className="font-semibold text-neutral-100">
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
                                                                        ? 'bg-purple-950/60 text-purple-300 border-purple-500/50'
                                                                        : player.status === 'Member'
                                                                        ? 'bg-amber-950/60 text-amber-300 border-amber-500/50'
                                                                        : player.status === 'Early Supporter'
                                                                        ? 'bg-cyan-950/60 text-cyan-300 border-cyan-500/40'
                                                                        : 'bg-neutral-800 text-neutral-300 border-neutral-700'
                                                                }`}>
                                                                    {player.status}
                                                                </span>
                                                                {player.banStatus && (
                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-red-950/70 text-red-300 border border-red-500/50">
                                                                        {player.banStatus === 'perm_banned' ? 'Perm Ban' : 'Temp Ban'}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="py-3 px-3 text-right font-mono">
                                                            <div className="font-bold text-neutral-100">{player.totalThreads}</div>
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
                                                            title={player.lastActiveAt ? new Date(player.lastActiveAt).toLocaleString() : 'No campaign activity recorded'}
                                                        >
                                                            {formatRelativeTime(player.lastActiveAt)}
                                                        </td>
                                                        <td className="py-3 px-3 text-right font-mono">
                                                            <div className="font-bold text-cyan-300">{player.rolling7dTurnsPerDay}</div>
                                                            <div className="text-[10px] text-neutral-500">{player.turnsLast7Days} / 7d</div>
                                                        </td>
                                                        <td className="py-3 px-4 text-right font-mono">
                                                            <div className="font-bold text-amber-300">{player.rolling7dWordsPerDay.toLocaleString()}</div>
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
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 sm:p-5 border-b border-neutral-800 bg-neutral-950/40 shrink-0">
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Drive Connection</div>
                            <div className={`text-sm font-black mt-1 ${library?.configured ? 'text-emerald-400' : 'text-amber-400'}`}>
                                {library?.configured ? 'Connected' : 'Not Configured'}
                            </div>
                            <div className="text-[10px] text-neutral-500 mt-0.5">Auto-syncs daily at midnight NZ time</div>
                        </div>
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Documents</div>
                            <div className="text-xl font-black text-white mt-0.5">{library?.totalDocuments ?? 0}</div>
                        </div>
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Indexed Chunks</div>
                            <div className="text-xl font-black text-cyan-400 mt-0.5">{(library?.totalChunks ?? 0).toLocaleString()}</div>
                        </div>
                        <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Last Sync</div>
                            <div className="flex items-center gap-2 mt-1">
                                <span className="text-sm font-bold text-neutral-100">
                                    {formatRelativeTime(library?.syncStatus?.lastSyncAt)}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border ${
                                    library?.syncStatus?.status === 'ok'
                                        ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                                        : library?.syncStatus?.status === 'partial'
                                        ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                                        : library?.syncStatus?.status === 'error'
                                        ? 'bg-red-950/60 text-red-300 border-red-500/40'
                                        : 'bg-neutral-800 text-neutral-400 border-neutral-700'
                                }`}>
                                    {library?.syncStatus?.status || 'never'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Action Toolbar */}
                    <div className="px-4 sm:px-5 py-3 border-b border-neutral-800 bg-neutral-950/25 flex flex-wrap items-center justify-between gap-3 shrink-0">
                        <div className="text-xs text-neutral-400">
                            Syncs PDFs, Google Docs &amp; text files from your shared <strong className="text-neutral-200">GLNZ Mentor Library</strong> Drive folder.
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => handleSyncLibrary(false)}
                                disabled={syncingLibrary || Boolean(library?.syncing) || !library?.configured}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                {syncingLibrary || library?.syncing ? 'Syncing...' : 'Sync Library Now'}
                            </button>
                            <button
                                onClick={() => handleSyncLibrary(true)}
                                disabled={syncingLibrary || Boolean(library?.syncing) || !library?.configured}
                                className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                Force Re-Index All
                            </button>
                        </div>
                    </div>

                    {/* Feedback & Errors */}
                    {(syncFeedback || library?.syncStatus?.errorMessage) && (
                        <div className="px-4 sm:px-5 pt-3 space-y-2 shrink-0">
                            {syncFeedback && (
                                <div className={`p-3 rounded-xl border text-xs ${
                                    syncFeedback.ok
                                        ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                                        : 'bg-red-950/40 border-red-500/40 text-red-200'
                                }`}>
                                    {syncFeedback.text}
                                </div>
                            )}
                            {library?.syncStatus?.errorMessage && (
                                <div className="p-3 rounded-xl bg-red-950/35 border border-red-700/50 text-xs text-red-300">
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
                            <div className="border border-neutral-800 rounded-xl overflow-hidden bg-neutral-950/60">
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
                                                <tr key={doc.drive_file_id} className="hover:bg-neutral-900/70 transition-colors">
                                                    <td className="py-3 px-4">
                                                        <div className="font-semibold text-neutral-100">{doc.name}</div>
                                                        <div className="text-[10px] text-neutral-500 mt-0.5">
                                                            {doc.folder_path || 'Root Folder'}
                                                        </div>
                                                    </td>
                                                    <td className="py-3 px-3 whitespace-nowrap">
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-sky-950/50 text-sky-300 border border-sky-500/35">
                                                            {doc.category}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 px-3 whitespace-nowrap">
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-950/50 text-amber-300 border border-amber-500/35">
                                                            {doc.min_stage}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 px-3 text-right font-mono text-neutral-200 whitespace-nowrap">
                                                        {doc.page_count || 0} pp · {(doc.chunk_count || 0).toLocaleString()} chunks
                                                    </td>
                                                    <td className="py-3 px-3">
                                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                                            doc.status === 'synced'
                                                                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                                                                : 'bg-red-950/60 text-red-300 border-red-500/40'
                                                        }`}>
                                                            {doc.status}
                                                        </span>
                                                        {doc.error_message && (
                                                            <div className="text-[10px] text-red-400 mt-1 max-w-xs truncate" title={doc.error_message}>
                                                                {doc.error_message}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td
                                                        className="py-3 px-4 text-right whitespace-nowrap text-neutral-400"
                                                        title={doc.synced_at ? new Date(doc.synced_at).toLocaleString() : ''}
                                                    >
                                                        {formatRelativeTime(doc.synced_at)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
                ) : (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-neutral-900">
                    <div className="px-4 sm:px-6 py-3 border-b border-neutral-800 bg-neutral-950/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-amber-950/60 border border-amber-500/60 text-amber-200 flex items-center gap-2">
                                <span>Global User Profile</span>
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-neutral-800 text-neutral-300">
                                    {populatedGlobalCount}/10
                                </span>
                            </span>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                        {loading ? (
                            <div className="h-full flex items-center justify-center text-xs text-neutral-500">
                                Loading your hidden profile...
                            </div>
                        ) : (
                            <>
                                <div className="p-3.5 rounded-xl bg-neutral-950 border border-amber-500/25 text-xs text-neutral-300">
                                    <span className="font-bold text-amber-300 uppercase tracking-wider mr-1.5">Admin Read-Only View:</span>
                                    Your cross-thread Global User Profile. The 1-line <strong className="text-neutral-100">Mentor Summary</strong> per category is injected into Mentor prompts across every thread; the up to 10 <strong className="text-neutral-100">Detailed Observations</strong> are used by the background profiler.
                                </div>

                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    {globalCategories.map((cat, idx) => {
                                        const bullets = Array.isArray(cat.bullets) ? cat.bullets : [];
                                        const hasSummary = Boolean(cat.summary && cat.summary.trim());
                                        return (
                                            <div key={cat.id} className="bg-neutral-950/80 border border-neutral-800 rounded-xl p-4 space-y-3">
                                                <div>
                                                    <div className="flex items-center justify-between gap-2">
                                                        <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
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

                                                <div className="p-2.5 rounded-lg bg-neutral-900 border border-sky-500/20">
                                                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400 mb-1">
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
