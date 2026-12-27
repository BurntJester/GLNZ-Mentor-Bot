import { useState, useEffect } from 'react';
import { UserProfile, UserButton, useUser } from "@clerk/react";
import { api } from '../api';
import SubscriptionPanel from './SubscriptionPanel';
import CalendarPanel from './CalendarPanel';
import AchievementsPanel from './AchievementsPanel';
import SearchableSelect from './SearchableSelect';
import { GLNZ_LODGES, ROYAL_ARCH_CHAPTERS } from '../data/masonicDirectory';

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
    { key: 'fc', label: 'Fellow Craft Mason', rank: 2 },
    { key: 'mm', label: 'Master Mason', rank: 3 },
    { key: 'mark', label: 'Mark Master Mason', rank: 4 },
    { key: 'excellent', label: 'Excellent Master', rank: 5 },
    { key: 'royal_arch', label: 'Royal Arch Mason', rank: 6 }
];

const DEFAULT_PREFERRED_LANGUAGES = [
    'Afrikaans',
    'Arabic',
    'Cantonese',
    'English',
    'French',
    'German',
    'Mandarin',
    'Russian',
    'Spanish',
    'Tagalog'
];

const PRESET_SIDE_ORDERS = [
    'Cryptic Council',
    'Knights Templar & Malta',
    'Rose Croix (A&AR)',
    'Order of the Secret Monitor',
    'Red Cross of Constantine',
    'Allied Masonic Degrees',
    'Royal Ark Mariner',
    'Royal Order of Scotland',
    'SRIA'
];

// Mirrors GRAND_LODGE_ROLES in database.js (GLNZ Book of Constitution Oct 2025, Rule 122 + Installed Master).
const DEFAULT_GRAND_LODGE_ROLES = [
    { key: 'installed_master', label: 'Installed Master', group: 'craft' },
    { key: 'grand_master', label: 'Grand Master', group: 'grand_lodge' },
    { key: 'pro_grand_master', label: 'Pro Grand Master', group: 'grand_lodge' },
    { key: 'deputy_grand_master', label: 'Deputy Grand Master', group: 'grand_lodge' },
    { key: 'divisional_grand_master', label: 'Divisional Grand Master', group: 'grand_lodge' },
    { key: 'senior_grand_warden', label: 'Senior Grand Warden', group: 'grand_lodge' },
    { key: 'junior_grand_warden', label: 'Junior Grand Warden', group: 'grand_lodge' },
    { key: 'grand_almoner', label: 'Grand Almoner', group: 'grand_lodge' },
    { key: 'grand_secretary', label: 'Grand Secretary', group: 'grand_lodge' },
    { key: 'grand_superintendent_of_region', label: 'Grand Superintendent of Region', group: 'grand_lodge' },
    { key: 'grand_chaplain', label: 'Grand Chaplain', group: 'grand_lodge' },
    { key: 'grand_registrar', label: 'Grand Registrar', group: 'grand_lodge' },
    { key: 'grand_treasurer', label: 'Grand Treasurer', group: 'grand_lodge' },
    { key: 'grand_superintendent_of_works', label: 'Grand Superintendent of Works', group: 'grand_lodge' },
    { key: 'grand_superintendent_of_ceremonies', label: 'Grand Superintendent of Ceremonies', group: 'grand_lodge' },
    { key: 'grand_superintendent_of_research_education', label: 'Grand Superintendent of Research & Education', group: 'grand_lodge' },
    { key: 'grand_director_of_ceremonies', label: 'Grand Director of Ceremonies', group: 'grand_lodge' },
    { key: 'divisional_grand_almoner', label: 'Divisional Grand Almoner', group: 'grand_lodge' },
    { key: 'senior_grand_deacon', label: 'Senior Grand Deacon', group: 'grand_lodge' },
    { key: 'junior_grand_deacon', label: 'Junior Grand Deacon', group: 'grand_lodge' },
    { key: 'grand_sword_bearer', label: 'Grand Sword Bearer', group: 'grand_lodge' },
    { key: 'grand_standard_bearer', label: 'Grand Standard Bearer', group: 'grand_lodge' },
    { key: 'grand_organist', label: 'Grand Organist', group: 'grand_lodge' },
    { key: 'grand_inner_guard', label: 'Grand Inner Guard', group: 'grand_lodge' },
    { key: 'grand_steward', label: 'Grand Steward', group: 'grand_lodge' },
    { key: 'grand_tyler', label: 'Grand Tyler', group: 'grand_lodge' }
];

function formatRoleBadge(roleKey, status, otherText, roleList) {
    if (!roleKey) return '';
    if (roleKey === 'installed_master') return 'Installed Master';
    const rawLabel = roleKey === 'other'
        ? String(otherText || '').trim()
        : (roleList.find(r => r.key === roleKey)?.label || '');
    if (!rawLabel) return '';
    if (status === 'past') return /^past\b/i.test(rawLabel) ? rawLabel : `Past ${rawLabel}`;
    if (status === 'present') return /^present\b/i.test(rawLabel) ? rawLabel : `Present ${rawLabel}`;
    return rawLabel;
}

const MAX_AFFILIATE_LODGES = 20;
const MAX_ROYAL_ARCH_CHAPTERS = 20;
const MAX_SIDE_ORDERS = 25;

function extractModelReplyText(rawText) {
    try {
        const parsed = JSON.parse(rawText);
        if (parsed && typeof parsed.reply === 'string') return parsed.reply;
    } catch { /* fallback to raw text */ }
    return rawText;
}

export default function GlobalProfileModal({
    userId,
    onClose,
    onSelectThread,
    onThreadCreated,
    onThreadDeleted,
    onSettingsSaved = null,
    initialTab = 'profile',
    checkoutSuccess = false,
    onDismissCheckoutSuccess = null,
    onRoleSynced = null
}) {
    const { user } = useUser();
    const [threads, setThreads] = useState([]);
    const [userLimits, setUserLimits] = useState(null);
    const [userRole, setUserRole] = useState('free');
    const [selectedTab, setSelectedTab] = useState(
        () => (initialTab === 'awards' ? 'achievements' : (initialTab || 'profile'))
    ); // 'profile', 'calendar', 'style', 'achievements', 'subscription', 'account', or thread ID
    const [isLoading, setIsLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState('');
    const [selectedThreadDetails, setSelectedThreadDetails] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [confirmingDeleteThreadId, setConfirmingDeleteThreadId] = useState(null);
    const [threadErrorMsg, setThreadErrorMsg] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [threadsOpen, setThreadsOpen] = useState(true);
    const [lessonsOpen, setLessonsOpen] = useState(true);
    const [mobileDetailOpen, setMobileDetailOpen] = useState(
        () => Boolean(initialTab && initialTab !== 'profile')
    );

    // Brother Profile state
    const [displayName, setDisplayName] = useState('');
    const [preferredLanguage, setPreferredLanguage] = useState('English');
    const [preferredLanguages, setPreferredLanguages] = useState(DEFAULT_PREFERRED_LANGUAGES);
    const [masonicStage, setMasonicStage] = useState('public');
    const [masonicStages, setMasonicStages] = useState(DEFAULT_MASONIC_STAGES);
    const [initiatedDate, setInitiatedDate] = useState('');
    const [passedDate, setPassedDate] = useState('');
    const [raisedDate, setRaisedDate] = useState('');
    const [advancedDate, setAdvancedDate] = useState('');
    const [acknowledgedDate, setAcknowledgedDate] = useState('');
    const [exaltedDate, setExaltedDate] = useState('');
    const [grandLodgeRole, setGrandLodgeRole] = useState('');
    const [grandLodgeRoleStatus, setGrandLodgeRoleStatus] = useState('');
    const [grandLodgeRoleOther, setGrandLodgeRoleOther] = useState('');
    const [grandLodgeRoles, setGrandLodgeRoles] = useState(DEFAULT_GRAND_LODGE_ROLES);
    const [affiliateLodges, setAffiliateLodges] = useState(['']);
    const [royalArchChapters, setRoyalArchChapters] = useState(['']);
    const [sideOrders, setSideOrders] = useState([]);
    const [customSideOrderDraft, setCustomSideOrderDraft] = useState('');
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileSavedMsg, setProfileSavedMsg] = useState('');
    const [profileErrorMsg, setProfileErrorMsg] = useState('');

    // Central Mentor Style settings
    const [sliders, setSliders] = useState({
        slider_length: 0,
        slider_prose: 0,
        slider_depth: 0,
        slider_tone: 0
    });
    const [savingSliders, setSavingSliders] = useState(false);
    const [sliderSavedMsg, setSliderSavedMsg] = useState('');
    const [sliderErrorMsg, setSliderErrorMsg] = useState('');

    // Overall achievements summary (Masonic Passport + The Three Degrees + Seven Liberal Arts)
    const [overallAchievementsSummary, setOverallAchievementsSummary] = useState({
        earnedAchievements: 0,
        totalAchievements: 14
    });

    const handleSelectTab = (tab) => {
        if (selectedTab === 'subscription' && tab !== 'subscription' && onDismissCheckoutSuccess) {
            onDismissCheckoutSuccess();
        }
        setConfirmingDeleteThreadId(null);
        setThreadErrorMsg('');
        setSelectedTab(tab);
        setMobileDetailOpen(true);
    };

    useEffect(() => {
        if (!mobileDetailOpen && !onClose) return undefined;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                if (mobileDetailOpen) setMobileDetailOpen(false);
                else if (onClose) onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [mobileDetailOpen, onClose]);

    useEffect(() => {
        if (!userId) return undefined;
        let cancelled = false;
        api.getThreads()
            .then((threadsRes) => {
                if (cancelled) return;
                if (threadsRes?.success) {
                    setErrorMessage('');
                    setThreads(threadsRes.threads || []);
                    if (threadsRes.limits) setUserLimits(threadsRes.limits);
                    if (threadsRes.role) setUserRole(threadsRes.role);
                    if (threadsRes.overallAchievementsSummary) setOverallAchievementsSummary(threadsRes.overallAchievementsSummary);
                    if (threadsRes.settings) {
                        setSliders({
                            slider_length: Number(threadsRes.settings.slider_length) || 0,
                            slider_prose: Number(threadsRes.settings.slider_prose) || 0,
                            slider_depth: Number(threadsRes.settings.slider_depth) || 0,
                            slider_tone: Number(threadsRes.settings.slider_tone) || 0
                        });
                        setMasonicStage(threadsRes.settings.masonic_stage || 'public');
                        setInitiatedDate(threadsRes.settings.initiated_date || '');
                        setPassedDate(threadsRes.settings.passed_date || '');
                        setRaisedDate(threadsRes.settings.raised_date || '');
                        setAdvancedDate(threadsRes.settings.advanced_date || '');
                        setAcknowledgedDate(threadsRes.settings.acknowledged_date || '');
                        setExaltedDate(threadsRes.settings.exalted_date || '');
                        const savedName = threadsRes.settings.display_name || '';
                        if (!threadsRes.settings.profile_updated_at && !savedName) {
                            const clerkFallbackName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim()
                                || user?.fullName
                                || '';
                            setDisplayName(clerkFallbackName);
                        } else {
                            setDisplayName(savedName);
                        }
                        setPreferredLanguage(threadsRes.settings.preferred_language || 'English');
                        const loadedLodges = Array.isArray(threadsRes.settings.affiliate_lodges)
                            ? threadsRes.settings.affiliate_lodges
                            : [];
                        setAffiliateLodges(loadedLodges.length > 0 ? loadedLodges : ['']);
                        const loadedChapters = Array.isArray(threadsRes.settings.royal_arch_chapters)
                            ? threadsRes.settings.royal_arch_chapters
                            : [];
                        setRoyalArchChapters(loadedChapters.length > 0 ? loadedChapters : ['']);
                        setSideOrders(Array.isArray(threadsRes.settings.side_orders)
                            ? threadsRes.settings.side_orders
                            : []);
                        setGrandLodgeRole(threadsRes.settings.grand_lodge_role || '');
                        setGrandLodgeRoleStatus(threadsRes.settings.grand_lodge_role_status || '');
                        setGrandLodgeRoleOther(threadsRes.settings.grand_lodge_role_other || '');
                    }
                    if (Array.isArray(threadsRes.masonicStages) && threadsRes.masonicStages.length > 0) {
                        setMasonicStages(threadsRes.masonicStages);
                    }
                    if (Array.isArray(threadsRes.grandLodgeRoles) && threadsRes.grandLodgeRoles.length > 0) {
                        setGrandLodgeRoles(threadsRes.grandLodgeRoles);
                    }
                    if (Array.isArray(threadsRes.preferredLanguages) && threadsRes.preferredLanguages.length > 0) {
                        setPreferredLanguages(threadsRes.preferredLanguages);
                    }
                }
            })
            .catch((err) => {
                if (cancelled) return;
                console.error(err);
                setErrorMessage(err.message || 'Failed to load dashboard data.');
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false);
            });
        return () => { cancelled = true; };
    }, [userId, user?.firstName, user?.lastName, user?.fullName]);

    useEffect(() => {
        if (
            selectedTab === 'profile' ||
            selectedTab === 'calendar' ||
            selectedTab === 'account' ||
            selectedTab === 'style' ||
            selectedTab === 'achievements' ||
            selectedTab === 'subscription'
        ) {
            return undefined;
        }
        let cancelled = false;
        const controller = new AbortController();
        api.loadThread(selectedTab, { signal: controller.signal })
            .then(data => {
                if (cancelled) return;
                if (data?.success) {
                    setThreadErrorMsg('');
                    setSelectedThreadDetails({
                        ...data.thread,
                        history: data.history || []
                    });
                }
            })
            .catch((err) => {
                if (cancelled || err?.name === 'AbortError') return;
                console.error(err);
                setThreadErrorMsg(err.message || 'Failed to load conversation details.');
            });
        return () => {
            cancelled = true;
            controller.abort();
        };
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
        const tid = selectedThreadDetails.id;
        if (confirmingDeleteThreadId !== tid) {
            setConfirmingDeleteThreadId(tid);
            return;
        }

        setIsDeleting(true);
        setThreadErrorMsg('');
        try {
            await api.deleteThread(tid);
            setThreads(prev => prev.filter(t => t.id !== tid));
            setSelectedThreadDetails(null);
            setConfirmingDeleteThreadId(null);
            setSelectedTab('profile');
            setMobileDetailOpen(false);
            if (onThreadDeleted) onThreadDeleted(tid);
        } catch (err) {
            console.error(err);
            setThreadErrorMsg(err.message || 'Failed to delete conversation. Please try again.');
        } finally {
            setIsDeleting(false);
        }
    };

    const handleGrandLodgeRoleChange = (nextRole) => {
        setGrandLodgeRole(nextRole);
        if (!nextRole || nextRole === 'installed_master') {
            setGrandLodgeRoleStatus('');
            setGrandLodgeRoleOther('');
        } else if (nextRole === 'other') {
            setGrandLodgeRoleStatus(prev => (prev === 'present' || prev === 'past' ? prev : 'past'));
        } else {
            setGrandLodgeRoleStatus(prev => (prev === 'present' || prev === 'past' ? prev : 'present'));
            setGrandLodgeRoleOther('');
        }
    };

    const handleLodgeChange = (idx, value) => {
        setAffiliateLodges(prev => prev.map((entry, i) => (i === idx ? value : entry)));
    };

    const handleAddLodge = () => {
        setAffiliateLodges(prev => (prev.length >= MAX_AFFILIATE_LODGES ? prev : [...prev, '']));
    };

    const handleRemoveLodge = (idx) => {
        setAffiliateLodges(prev => {
            const next = prev.filter((_, i) => i !== idx);
            return next.length > 0 ? next : [''];
        });
    };

    const handleChapterChange = (idx, value) => {
        setRoyalArchChapters(prev => prev.map((entry, i) => (i === idx ? value : entry)));
    };

    const handleAddChapter = () => {
        setRoyalArchChapters(prev => (prev.length >= MAX_ROYAL_ARCH_CHAPTERS ? prev : [...prev, '']));
    };

    const handleRemoveChapter = (idx) => {
        setRoyalArchChapters(prev => {
            const next = prev.filter((_, i) => i !== idx);
            return next.length > 0 ? next : [''];
        });
    };

    const handleToggleSideOrder = (label) => {
        const key = label.toLowerCase();
        setSideOrders(prev => {
            if (prev.some(item => item.toLowerCase() === key)) {
                return prev.filter(item => item.toLowerCase() !== key);
            }
            if (prev.length >= MAX_SIDE_ORDERS) return prev;
            return [...prev, label];
        });
    };

    const handleAddCustomSideOrder = () => {
        const cleaned = customSideOrderDraft.replace(/\s+/g, ' ').trim();
        if (!cleaned) return;
        setSideOrders(prev => {
            if (prev.length >= MAX_SIDE_ORDERS) return prev;
            if (prev.some(item => item.toLowerCase() === cleaned.toLowerCase())) return prev;
            return [...prev, cleaned];
        });
        setCustomSideOrderDraft('');
    };

    const handleRemoveSideOrder = (label) => {
        const key = label.toLowerCase();
        setSideOrders(prev => prev.filter(item => item.toLowerCase() !== key));
    };

    const handleSaveProfile = async (e) => {
        if (e?.preventDefault) e.preventDefault();
        if (savingProfile) return;
        setSavingProfile(true);
        setProfileSavedMsg('');
        setProfileErrorMsg('');

        const validLodgeCount = affiliateLodges.filter(l => Boolean(String(l || '').trim())).length;
        const validChapterCount = royalArchChapters.filter(ch => Boolean(String(ch || '').trim())).length;
        const selectedStageObj = masonicStages.find(s => s.key === masonicStage);
        const selectedRank = selectedStageObj?.rank ?? 0;
        if (selectedRank >= 1 && validLodgeCount === 0) {
            setProfileErrorMsg('Please select at least one official Affiliate Lodge before choosing Entered Apprentice or higher.');
            setSavingProfile(false);
            return;
        }
        if (selectedRank >= 4 && validChapterCount === 0) {
            setProfileErrorMsg('Please select at least one official Royal Arch Chapter before choosing Mark Master Mason or higher.');
            setSavingProfile(false);
            return;
        }

        const pendingCustom = customSideOrderDraft.replace(/\s+/g, ' ').trim();
        const nextSideOrders = [...sideOrders];
        if (
            pendingCustom &&
            nextSideOrders.length < MAX_SIDE_ORDERS &&
            !nextSideOrders.some(item => item.toLowerCase() === pendingCustom.toLowerCase())
        ) {
            nextSideOrders.push(pendingCustom);
        }

        try {
            const res = await api.updateProfile({
                display_name: displayName,
                preferred_language: preferredLanguage,
                masonic_stage: masonicStage,
                affiliate_lodges: affiliateLodges,
                royal_arch_chapters: royalArchChapters,
                side_orders: nextSideOrders,
                grand_lodge_role: grandLodgeRole,
                grand_lodge_role_status: (!grandLodgeRole || grandLodgeRole === 'installed_master')
                    ? ''
                    : (grandLodgeRoleStatus || (grandLodgeRole === 'other' ? 'past' : 'present')),
                grand_lodge_role_other: grandLodgeRole === 'other' ? grandLodgeRoleOther : '',
                initiated_date: initiatedDate,
                passed_date: passedDate,
                raised_date: raisedDate,
                advanced_date: advancedDate,
                acknowledged_date: acknowledgedDate,
                exalted_date: exaltedDate
            });
            if (res?.success) {
                const saved = res.profile || res.settings || {};
                setDisplayName(saved.display_name || '');
                setPreferredLanguage(saved.preferred_language || 'English');
                setMasonicStage(saved.masonic_stage || 'public');
                setInitiatedDate(saved.initiated_date || '');
                setPassedDate(saved.passed_date || '');
                setRaisedDate(saved.raised_date || '');
                setAdvancedDate(saved.advanced_date || '');
                setAcknowledgedDate(saved.acknowledged_date || '');
                setExaltedDate(saved.exalted_date || '');
                setGrandLodgeRole(saved.grand_lodge_role || '');
                setGrandLodgeRoleStatus(saved.grand_lodge_role_status || '');
                setGrandLodgeRoleOther(saved.grand_lodge_role_other || '');
                const savedLodges = Array.isArray(saved.affiliate_lodges) ? saved.affiliate_lodges : [];
                setAffiliateLodges(savedLodges.length > 0 ? savedLodges : ['']);
                const savedChapters = Array.isArray(saved.royal_arch_chapters) ? saved.royal_arch_chapters : [];
                setRoyalArchChapters(savedChapters.length > 0 ? savedChapters : ['']);
                setSideOrders(Array.isArray(saved.side_orders) ? saved.side_orders : []);
                if (pendingCustom) setCustomSideOrderDraft('');
                setProfileSavedMsg('Profile saved! Your Mentor will use these details across all threads.');
                if (onSettingsSaved) onSettingsSaved(res.settings || saved);
                setTimeout(() => setProfileSavedMsg(''), 4000);
            }
        } catch (err) {
            setProfileErrorMsg(err.message || 'Failed to save Brother profile.');
        } finally {
            setSavingProfile(false);
        }
    };

    const handleSaveSliders = async () => {
        if (savingSliders) return;
        setSavingSliders(true);
        setSliderSavedMsg('');
        setSliderErrorMsg('');
        try {
            const res = await api.updateSettings(sliders);
            if (res?.success) {
                setSliderSavedMsg('Saved! These preferences now apply across all conversation threads.');
                if (onSettingsSaved) onSettingsSaved(res.settings);
                setTimeout(() => setSliderSavedMsg(''), 4000);
            }
        } catch (err) {
            setSliderErrorMsg(err.message || 'Failed to save Mentor style settings.');
        } finally {
            setSavingSliders(false);
        }
    };

    const handleExportMarkdown = () => {
        if (!selectedThreadDetails) return;
        const title = selectedThreadDetails.title || 'Freemason_Mentor_Notes';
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

    const regularThreads = threads.filter(t => !t.lesson_course);
    const lessonThreads = threads.filter(t => Boolean(t.lesson_course));
    const maxThreads = userLimits?.maxThreads ?? null;
    const isAtThreadLimit = Boolean(typeof maxThreads === 'number' && regularThreads.length >= maxThreads);

    const renderThreadDetails = () => {
        const isCurrentLoaded =
            selectedThreadDetails &&
            Number(selectedThreadDetails.id) === Number(selectedTab);
        if (!isCurrentLoaded) {
            if (threadErrorMsg) {
                return (
                    <div className="p-8 text-center">
                        <div className="inline-block bg-rose-950/60 border border-rose-500/60 text-rose-100 text-xs rounded-xl px-4 py-3">
                            {threadErrorMsg}
                        </div>
                    </div>
                );
            }
            return <div className="p-8 text-neutral-500 italic text-center">Loading conversation details...</div>;
        }
        const isConfirmingDelete = confirmingDeleteThreadId === selectedThreadDetails.id;
        const modelMsgs = (selectedThreadDetails.history || []).filter(m => m.role === 'model');
        const lastReply = modelMsgs.length > 0
            ? extractModelReplyText(modelMsgs[modelMsgs.length - 1].parts?.[0]?.text || '')
            : 'No Mentor response yet.';

        return (
            <div className="p-4 md:p-8 fade-in h-full flex flex-col relative pb-28 min-w-0">
                <div className="border-b border-neutral-800 pb-4 mb-5 shrink-0">
                    <h3 className="text-xl md:text-2xl font-bold text-white">
                        {selectedThreadDetails.title || 'New Conversation'}
                    </h3>
                    <div className="text-xs text-neutral-400 mt-1">
                        {selectedThreadDetails.turn_count || 0} exchanges · Updated {selectedThreadDetails.updated_at || 'recently'}
                    </div>
                </div>

                {threadErrorMsg && (
                    <div className="mb-4 bg-rose-950/60 border border-rose-500/60 text-rose-100 text-xs rounded-xl px-3.5 py-2.5 shrink-0">
                        {threadErrorMsg}
                    </div>
                )}

                <div className="flex-1 overflow-y-auto space-y-5 pr-1">
                    <div>
                        <h4 className="font-bold text-neutral-400 uppercase text-[10px] mb-2">Study Notes Preview</h4>
                        <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 text-xs text-neutral-200 max-h-40 overflow-y-auto whitespace-pre-wrap">
                            {selectedThreadDetails.notes || <span className="text-neutral-500 italic">No study notes saved yet.</span>}
                        </div>
                    </div>

                    <div>
                        <h4 className="font-bold text-neutral-400 uppercase text-[10px] mb-2">Last Mentor Reply</h4>
                        <div className="bg-neutral-950 p-4 rounded-xl border border-neutral-800 border-l-2 border-l-oxblood-600 text-xs text-neutral-200 max-h-56 overflow-y-auto leading-relaxed whitespace-pre-wrap">
                            {lastReply}
                        </div>
                    </div>
                </div>

                <div className="absolute bottom-0 left-0 w-full bg-neutral-950 border-t border-neutral-800 p-4 md:px-8 flex flex-wrap justify-between items-center gap-3 rounded-b-2xl md:rounded-br-2xl shrink-0">
                    <button
                        onClick={() => onSelectThread && onSelectThread(selectedThreadDetails.id)}
                        className="bg-white hover:bg-neutral-200 text-oxblood-900 text-xs md:text-sm font-black py-2.5 px-6 rounded-xl transition-colors cursor-pointer shadow-md"
                    >
                        Resume Conversation ➔
                    </button>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleExportMarkdown}
                            className="text-neutral-300 hover:text-white text-[10px] font-bold uppercase tracking-wider border border-neutral-700 hover:border-neutral-500 bg-neutral-950 hover:bg-neutral-800 px-3.5 py-2 rounded-lg transition-colors cursor-pointer"
                        >
                            Export .MD
                        </button>
                        {isConfirmingDelete && (
                            <button
                                onClick={() => setConfirmingDeleteThreadId(null)}
                                disabled={isDeleting}
                                className="text-neutral-300 hover:text-white text-[10px] font-bold uppercase tracking-wider border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 px-3 py-2 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                                Cancel
                            </button>
                        )}
                        <button
                            onClick={handleDeleteThread}
                            disabled={isDeleting}
                            className={`text-white text-[10px] font-bold uppercase tracking-wider px-3.5 py-2 rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                                isConfirmingDelete ? 'bg-rose-700 hover:bg-rose-600 ring-1 ring-rose-300' : 'bg-rose-600 hover:bg-rose-500'
                            }`}
                        >
                            {isDeleting ? 'Deleting...' : isConfirmingDelete ? 'Confirm Delete' : 'Delete'}
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    const renderProfileTab = () => {
        const activeStageObj = masonicStages.find(s => s.key === masonicStage) || masonicStages[0];
        const validLodgeCount = affiliateLodges.filter(l => Boolean(String(l || '').trim())).length;
        const validChapterCount = royalArchChapters.filter(ch => Boolean(String(ch || '').trim())).length;
        const craftRoles = grandLodgeRoles.filter(r => r.group === 'craft');
        const grandLodgeOfficerRoles = grandLodgeRoles.filter(r => r.group !== 'craft');
        const roleBadgeText = formatRoleBadge(grandLodgeRole, grandLodgeRoleStatus, grandLodgeRoleOther, grandLodgeRoles);
        const presetKeys = new Set(PRESET_SIDE_ORDERS.map(item => item.toLowerCase()));
        const customSideOrders = sideOrders.filter(item => !presetKeys.has(item.toLowerCase()));

        return (
            <form onSubmit={handleSaveProfile} className="p-4 md:p-8 h-full overflow-y-auto space-y-6 fade-in">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h3 className="text-lg md:text-2xl font-bold text-white">My Profile</h3>
                        <p className="text-xs text-neutral-400 mt-1">
                            Share your Masonic details so your Mentor can tailor guidance and reference materials across <strong className="text-neutral-100">every conversation thread</strong>.
                        </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <button
                            type="submit"
                            disabled={savingProfile}
                            className="px-6 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-black uppercase tracking-wider shadow-md cursor-pointer disabled:opacity-50 transition-colors"
                        >
                            {savingProfile ? 'Saving...' : 'Save Profile'}
                        </button>
                        {profileErrorMsg && <span className="text-xs text-rose-300 font-semibold text-right">{profileErrorMsg}</span>}
                        {!profileErrorMsg && profileSavedMsg && <span className="text-xs text-emerald-400 font-semibold text-right">{profileSavedMsg}</span>}
                    </div>
                </div>

                {/* Name & Preferred Language */}
                <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 sm:p-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                        <div className="space-y-2.5 min-w-0">
                            <div>
                                <label htmlFor="profile-display-name" className="text-xs font-bold uppercase tracking-wider text-white block">
                                    Name
                                </label>
                                <p className="text-[11px] text-neutral-500 mt-0.5">
                                    How you would like your Mentor to address you.
                                </p>
                            </div>
                            <input
                                id="profile-display-name"
                                type="text"
                                maxLength={120}
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                placeholder="e.g., Bro. John Smith"
                                className="w-full bg-neutral-900 border border-neutral-700 focus:border-oxblood-500 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 placeholder-neutral-500 outline-none"
                            />
                        </div>

                        <div className="space-y-2.5 min-w-0">
                            <div>
                                <label htmlFor="profile-preferred-language" className="text-xs font-bold uppercase tracking-wider text-white block">
                                    Preferred Language
                                </label>
                                <p className="text-[11px] text-neutral-500 mt-0.5">
                                    Language your Mentor will reply in (app interface stays in English).
                                </p>
                            </div>
                            <select
                                id="profile-preferred-language"
                                value={preferredLanguage}
                                onChange={(e) => setPreferredLanguage(e.target.value)}
                                className="w-full bg-neutral-900 border border-neutral-700 focus:border-oxblood-500 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 outline-none cursor-pointer"
                            >
                                {preferredLanguages.map(lang => (
                                    <option key={lang} value={lang}>
                                        {lang}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                {/* Masonic Stage (moved from Mentor Style) */}
                <div className="bg-neutral-950 border border-amber-500/35 rounded-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <label htmlFor="profile-masonic-stage" className="text-xs font-bold uppercase tracking-wider text-amber-300 block">
                                My Masonic Stage
                            </label>
                            <p className="text-[11px] text-neutral-400 mt-0.5 leading-relaxed">
                                Select your current stage so your Mentor draws from the appropriate GLNZ reference folders (cumulative — higher stages include earlier ones, plus public Constitution &amp; Regulations). Only GLNZ-approved non-secret materials are stored.
                            </p>
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200 bg-amber-950/60 border border-amber-400/40 px-2.5 py-1 rounded-full shrink-0">
                            {activeStageObj?.label || 'Prospective / General'}
                        </span>
                    </div>

                    <select
                        id="profile-masonic-stage"
                        value={masonicStage}
                        onChange={(e) => setMasonicStage(e.target.value)}
                        className="w-full sm:w-auto sm:min-w-[280px] bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 outline-none cursor-pointer"
                    >
                        {masonicStages.map(stage => {
                            const needsLodge = stage.rank >= 1 && validLodgeCount === 0;
                            const needsChapter = stage.rank >= 4 && validChapterCount === 0;
                            const isDisabled = stage.key !== masonicStage && (needsLodge || needsChapter);
                            const suffix = needsLodge && needsChapter
                                ? ' (requires Lodge & Chapter)'
                                : needsLodge
                                ? ' (requires Affiliate Lodge)'
                                : needsChapter
                                ? ' (requires Royal Arch Chapter)'
                                : '';
                            return (
                                <option key={stage.key} value={stage.key} disabled={isDisabled}>
                                    {stage.label}{suffix}
                                </option>
                            );
                        })}
                    </select>
                    <p className="text-[11px] text-neutral-500">
                        Select at least one <strong className="text-neutral-300">Affiliate Lodge</strong> below to unlock Entered Apprentice–Master Mason, and at least one <strong className="text-neutral-300">Royal Arch Chapter</strong> to unlock Mark Master Mason–Royal Arch Mason.
                    </p>

                    <div className="border-t border-neutral-800/80 pt-3.5 space-y-3.5">
                        <div className="space-y-2">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                Craft Lodge Dates
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                    <label htmlFor="profile-initiated-date" className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block">
                                        Initiated
                                    </label>
                                    <input
                                        id="profile-initiated-date"
                                        type="date"
                                        value={initiatedDate}
                                        onChange={(e) => setInitiatedDate(e.target.value)}
                                        className="w-full bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-neutral-100 outline-none [color-scheme:dark]"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label htmlFor="profile-passed-date" className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block">
                                        Passed
                                    </label>
                                    <input
                                        id="profile-passed-date"
                                        type="date"
                                        value={passedDate}
                                        onChange={(e) => setPassedDate(e.target.value)}
                                        className="w-full bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-neutral-100 outline-none [color-scheme:dark]"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label htmlFor="profile-raised-date" className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block">
                                        Raised
                                    </label>
                                    <input
                                        id="profile-raised-date"
                                        type="date"
                                        value={raisedDate}
                                        onChange={(e) => setRaisedDate(e.target.value)}
                                        className="w-full bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-neutral-100 outline-none [color-scheme:dark]"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                Royal Arch Dates
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                    <label htmlFor="profile-advanced-date" className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block">
                                        Advanced
                                    </label>
                                    <input
                                        id="profile-advanced-date"
                                        type="date"
                                        value={advancedDate}
                                        onChange={(e) => setAdvancedDate(e.target.value)}
                                        className="w-full bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-neutral-100 outline-none [color-scheme:dark]"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label htmlFor="profile-acknowledged-date" className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block">
                                        Acknowledged
                                    </label>
                                    <input
                                        id="profile-acknowledged-date"
                                        type="date"
                                        value={acknowledgedDate}
                                        onChange={(e) => setAcknowledgedDate(e.target.value)}
                                        className="w-full bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-neutral-100 outline-none [color-scheme:dark]"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label htmlFor="profile-exalted-date" className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block">
                                        Exalted
                                    </label>
                                    <input
                                        id="profile-exalted-date"
                                        type="date"
                                        value={exaltedDate}
                                        onChange={(e) => setExaltedDate(e.target.value)}
                                        className="w-full bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-neutral-100 outline-none [color-scheme:dark]"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Grand Lodge Officer Role */}
                <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <label htmlFor="profile-grand-lodge-role" className="text-xs font-bold uppercase tracking-wider text-white block">
                                Grand Lodge Officer Role
                            </label>
                            <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">
                                Select any Grand Lodge office (or Installed Master rank) you hold or have held. Choose &ldquo;Other&rdquo; for historical roles no longer in use.
                            </p>
                        </div>
                        {roleBadgeText ? (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200 bg-amber-950/60 border border-amber-400/40 px-2.5 py-1 rounded-full shrink-0">
                                {roleBadgeText}
                            </span>
                        ) : (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-oxblood-900 border border-oxblood-500/80 px-2.5 py-0.5 rounded-full shrink-0">
                                Optional
                            </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <select
                            id="profile-grand-lodge-role"
                            value={grandLodgeRole}
                            onChange={(e) => handleGrandLodgeRoleChange(e.target.value)}
                            className="w-full sm:w-auto sm:min-w-[300px] bg-neutral-900 border border-neutral-700 focus:border-oxblood-500 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 outline-none cursor-pointer"
                        >
                            <option value="">None / Not Applicable</option>
                            <optgroup label="Craft Lodge Chair">
                                {craftRoles.map(role => (
                                    <option key={role.key} value={role.key}>
                                        {role.label}
                                    </option>
                                ))}
                            </optgroup>
                            <optgroup label="Grand Lodge Officers (GLNZ Constitution)">
                                {grandLodgeOfficerRoles.map(role => (
                                    <option key={role.key} value={role.key}>
                                        {role.label}
                                    </option>
                                ))}
                            </optgroup>
                            <optgroup label="Historical / Discontinued">
                                <option value="other">Other (role no longer in use)</option>
                            </optgroup>
                        </select>

                        <div className={`flex items-center gap-3 px-3.5 py-2 rounded-xl border transition-opacity ${
                            grandLodgeRole && grandLodgeRole !== 'installed_master'
                                ? 'bg-neutral-900 border-neutral-700'
                                : 'bg-neutral-900/50 border-neutral-800 opacity-50'
                        }`}>
                            <label className={`inline-flex items-center gap-2 text-xs font-semibold ${grandLodgeRole && grandLodgeRole !== 'installed_master' ? 'text-neutral-100 cursor-pointer' : 'text-neutral-500 cursor-not-allowed'}`}>
                                <input
                                    type="radio"
                                    name="grand-lodge-role-status"
                                    value="present"
                                    disabled={!grandLodgeRole || grandLodgeRole === 'installed_master'}
                                    checked={Boolean(grandLodgeRole && grandLodgeRole !== 'installed_master' && grandLodgeRoleStatus === 'present')}
                                    onChange={() => setGrandLodgeRoleStatus('present')}
                                    className="w-4 h-4 accent-oxblood-600 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <span>Present</span>
                            </label>
                            <label className={`inline-flex items-center gap-2 text-xs font-semibold ${grandLodgeRole && grandLodgeRole !== 'installed_master' ? 'text-neutral-100 cursor-pointer' : 'text-neutral-500 cursor-not-allowed'}`}>
                                <input
                                    type="radio"
                                    name="grand-lodge-role-status"
                                    value="past"
                                    disabled={!grandLodgeRole || grandLodgeRole === 'installed_master'}
                                    checked={Boolean(grandLodgeRole && grandLodgeRole !== 'installed_master' && grandLodgeRoleStatus === 'past')}
                                    onChange={() => setGrandLodgeRoleStatus('past')}
                                    className="w-4 h-4 accent-oxblood-600 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <span>Past</span>
                            </label>
                        </div>
                    </div>

                    {grandLodgeRole === 'other' && (
                        <div className="space-y-1.5 pt-1">
                            <label htmlFor="profile-grand-lodge-role-other" className="text-[11px] font-bold uppercase tracking-wider text-neutral-300 block">
                                Historical / Discontinued Role
                            </label>
                            <input
                                id="profile-grand-lodge-role-other"
                                type="text"
                                maxLength={120}
                                value={grandLodgeRoleOther}
                                onChange={(e) => setGrandLodgeRoleOther(e.target.value)}
                                placeholder="e.g., District Grand Master, Provincial Grand Master, Grand Lecturer, Grand Pursuivant"
                                className="w-full sm:max-w-lg bg-neutral-900 border border-neutral-700 focus:border-oxblood-500 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 placeholder-neutral-500 outline-none"
                            />
                        </div>
                    )}
                </div>

                {/* Affiliate Lodges & Royal Arch Chapters */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Affiliate Lodges */}
                    <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-3 min-w-0">
                        <div>
                            <div className="text-xs font-bold uppercase tracking-wider text-white">Affiliate Lodges</div>
                            <p className="text-[11px] text-neutral-500 mt-0.5">
                                Search and select your Mother Lodge and any other GLNZ Lodges you belong to. Click the <span className="text-neutral-200 font-bold">+</span> icon to add another Lodge.
                            </p>
                        </div>

                        <div className="space-y-2.5">
                            {affiliateLodges.map((lodge, idx) => {
                                const isLast = idx === affiliateLodges.length - 1;
                                const excludedLodges = affiliateLodges.filter((_, i) => i !== idx && Boolean(affiliateLodges[i]));
                                return (
                                    <div key={idx} className="flex items-center gap-2 min-w-0">
                                        <SearchableSelect
                                            options={GLNZ_LODGES}
                                            value={lodge}
                                            onChange={(val) => handleLodgeChange(idx, val)}
                                            excludedValues={excludedLodges}
                                            placeholder={idx === 0 ? 'Search & select your Lodge...' : 'Search & select another Lodge...'}
                                            emptyMessage="No matching GLNZ Lodge found"
                                            ariaLabel={`Affiliate Lodge ${idx + 1}`}
                                        />
                                        {affiliateLodges.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveLodge(idx)}
                                                aria-label={`Remove lodge ${idx + 1}`}
                                                title="Remove Lodge"
                                                className="w-10 h-10 rounded-xl bg-neutral-900 hover:bg-rose-950/70 border border-neutral-700 hover:border-rose-500/60 text-neutral-400 hover:text-rose-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                            >
                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                                                </svg>
                                            </button>
                                        )}
                                        {isLast && affiliateLodges.length < MAX_AFFILIATE_LODGES && (
                                            <button
                                                type="button"
                                                onClick={handleAddLodge}
                                                aria-label="Add another affiliate lodge"
                                                title="Add another Lodge"
                                                className="w-10 h-10 rounded-xl bg-oxblood-900 hover:bg-oxblood-800 border border-oxblood-600/80 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                            >
                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 5v14M5 12h14" />
                                                </svg>
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Royal Arch Chapters */}
                    <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-3 min-w-0">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                                <div className="text-xs font-bold uppercase tracking-wider text-white">Royal Arch Chapters</div>
                                <p className="text-[11px] text-neutral-500 mt-0.5">
                                    Search and select any Royal Arch Chapters you belong to. Click the <span className="text-neutral-200 font-bold">+</span> icon to add another Chapter.
                                </p>
                            </div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-oxblood-900 border border-oxblood-500/80 px-2.5 py-0.5 rounded-full shrink-0">
                                Optional
                            </span>
                        </div>

                        <div className="space-y-2.5">
                            {royalArchChapters.map((chapter, idx) => {
                                const isLast = idx === royalArchChapters.length - 1;
                                const excludedChapters = royalArchChapters.filter((_, i) => i !== idx && Boolean(royalArchChapters[i]));
                                return (
                                    <div key={idx} className="flex items-center gap-2 min-w-0">
                                        <SearchableSelect
                                            options={ROYAL_ARCH_CHAPTERS}
                                            value={chapter}
                                            onChange={(val) => handleChapterChange(idx, val)}
                                            excludedValues={excludedChapters}
                                            placeholder={idx === 0 ? 'Search & select a Chapter...' : 'Search & select another Chapter...'}
                                            emptyMessage="No matching Royal Arch Chapter found"
                                            ariaLabel={`Royal Arch Chapter ${idx + 1}`}
                                        />
                                        {royalArchChapters.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveChapter(idx)}
                                                aria-label={`Remove chapter ${idx + 1}`}
                                                title="Remove Chapter"
                                                className="w-10 h-10 rounded-xl bg-neutral-900 hover:bg-rose-950/70 border border-neutral-700 hover:border-rose-500/60 text-neutral-400 hover:text-rose-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                            >
                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                                                </svg>
                                            </button>
                                        )}
                                        {isLast && royalArchChapters.length < MAX_ROYAL_ARCH_CHAPTERS && (
                                            <button
                                                type="button"
                                                onClick={handleAddChapter}
                                                aria-label="Add another Royal Arch Chapter"
                                                title="Add another Chapter"
                                                className="w-10 h-10 rounded-xl bg-oxblood-900 hover:bg-oxblood-800 border border-oxblood-600/80 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                            >
                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 5v14M5 12h14" />
                                                </svg>
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Side-Orders */}
                <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <div className="text-xs font-bold uppercase tracking-wider text-white">Side-Orders</div>
                            <p className="text-[11px] text-neutral-500 mt-0.5">
                                Select any appendant orders you belong to, or add your own below.
                            </p>
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-oxblood-900 border border-oxblood-500/80 px-2.5 py-0.5 rounded-full shrink-0">
                            Optional
                        </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        {PRESET_SIDE_ORDERS.map(order => {
                            const selected = sideOrders.some(item => item.toLowerCase() === order.toLowerCase());
                            return (
                                <button
                                    key={order}
                                    type="button"
                                    onClick={() => handleToggleSideOrder(order)}
                                    className={`px-3 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
                                        selected
                                            ? 'bg-oxblood-900 border-oxblood-500 text-white font-semibold'
                                            : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-100 hover:border-neutral-600 font-semibold'
                                    }`}
                                >
                                    {selected ? '✓ ' : ''}{order}
                                </button>
                            );
                        })}
                    </div>

                    {customSideOrders.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                            {customSideOrders.map(order => (
                                <span
                                    key={order}
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-oxblood-900/80 border border-oxblood-600/70 text-white"
                                >
                                    {order}
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveSideOrder(order)}
                                        aria-label={`Remove ${order}`}
                                        className="text-oxblood-200 hover:text-white cursor-pointer leading-none"
                                    >
                                        ×
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                        <input
                            type="text"
                            maxLength={120}
                            value={customSideOrderDraft}
                            onChange={(e) => setCustomSideOrderDraft(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddCustomSideOrder();
                                }
                            }}
                            placeholder="Add another side-order..."
                            className="flex-1 sm:max-w-md bg-neutral-900 border border-neutral-700 focus:border-oxblood-500 rounded-xl px-3.5 py-2 text-xs text-neutral-100 placeholder-neutral-500 outline-none"
                        />
                        <button
                            type="button"
                            onClick={handleAddCustomSideOrder}
                            aria-label="Add custom side-order"
                            title="Add side-order"
                            className="w-9 h-9 rounded-xl bg-oxblood-900 hover:bg-oxblood-800 border border-oxblood-600/80 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 5v14M5 12h14" />
                            </svg>
                        </button>
                    </div>
                </div>
            </form>
        );
    };

    const renderStyleTab = () => (
        <div className="p-4 md:p-8 h-full overflow-y-auto space-y-6 fade-in">
            <div>
                <h3 className="text-lg md:text-2xl font-bold text-white">Mentor Options</h3>
                <p className="text-xs text-neutral-400 mt-1">
                    Configure how your Mentor communicates. These preferences are stored centrally and apply across <strong className="text-neutral-100">every conversation thread</strong>.
                </p>
            </div>

            <div className="space-y-4">
                {SLIDER_DEFS.map(def => {
                    const value = Number(sliders[def.key]) || 0;
                    return (
                        <div key={def.key} className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <div>
                                    <div className="text-xs font-bold uppercase tracking-wider text-white">{def.label}</div>
                                    <p className="text-[11px] text-neutral-500 mt-0.5">{def.description}</p>
                                </div>
                                <span className="text-xs font-mono font-bold text-white bg-neutral-900 border border-neutral-800 px-2.5 py-1 rounded-lg">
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
                                className="w-full accent-oxblood-600 cursor-pointer"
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
                    className="px-4 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
                >
                    Reset to Balanced
                </button>

                <div className="flex items-center gap-3">
                    {sliderErrorMsg && <span className="text-xs text-rose-300 font-semibold">{sliderErrorMsg}</span>}
                    {!sliderErrorMsg && sliderSavedMsg && <span className="text-xs text-emerald-400 font-semibold">{sliderSavedMsg}</span>}
                    <button
                        type="button"
                        onClick={handleSaveSliders}
                        disabled={savingSliders}
                        className="px-6 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-oxblood-900 text-xs font-black uppercase tracking-wider shadow-md cursor-pointer disabled:opacity-50 transition-colors"
                    >
                        {savingSliders ? 'Saving...' : 'Save Mentor Options'}
                    </button>
                </div>
            </div>
        </div>
    );

    const mobileDetailTitle = selectedTab === 'profile'
        ? 'Profile'
        : selectedTab === 'calendar'
        ? 'Calendar'
        : selectedTab === 'account'
        ? 'Account'
        : selectedTab === 'style'
        ? 'Mentor Options'
        : selectedTab === 'achievements'
        ? 'Achievements'
        : selectedTab === 'subscription'
        ? 'Membership'
        : 'Conversation';

    return (
        <div className={onClose
            ? "fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4"
            : "h-full w-full flex items-center justify-center bg-neutral-950 p-2 sm:p-6 overflow-hidden"
        }>
            <div
                role={onClose ? 'dialog' : undefined}
                aria-modal={onClose ? 'true' : undefined}
                aria-label={onClose ? 'Dashboard' : undefined}
                className={`bg-neutral-900 border border-neutral-800 shadow-2xl rounded-2xl w-full max-w-7xl ${onClose ? 'h-[92vh] md:h-[85vh]' : 'h-full max-h-full'} flex flex-col overflow-hidden relative fade-in`}
            >
                {onClose && (
                    <button
                        onClick={onClose}
                        aria-label="Close Dashboard"
                        className="absolute top-3 right-3 z-50 bg-oxblood-950/80 hover:bg-white text-oxblood-200 hover:text-oxblood-900 rounded-full p-2 transition-colors cursor-pointer shadow-lg border border-white/20"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                )}

                {/* Top Dashboard Header & Horizontal Navigation */}
                <div className={`bg-oxblood-900 border-b border-oxblood-700/70 px-3.5 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 ${onClose ? 'pr-14' : ''}`}>
                    <h2 className="font-bold text-white tracking-wide uppercase text-sm shrink-0">Dashboard</h2>

                    <nav className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <button
                            type="button"
                            onClick={() => handleSelectTab('profile')}
                            className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs transition-colors inline-flex items-center gap-2 cursor-pointer border ${
                                selectedTab === 'profile'
                                    ? 'bg-white text-oxblood-900 border-white font-bold shadow-sm'
                                    : 'bg-oxblood-950/65 hover:bg-oxblood-800 text-oxblood-100 hover:text-white border-white/15 font-semibold'
                            }`}
                        >
                            <span>Profile</span>
                            <span className={`text-[9px] uppercase font-mono ${selectedTab === 'profile' ? 'text-oxblood-700' : 'text-amber-300'}`}>
                                {masonicStage}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => handleSelectTab('calendar')}
                            className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs transition-colors inline-flex items-center gap-2 cursor-pointer border ${
                                selectedTab === 'calendar'
                                    ? 'bg-white text-oxblood-900 border-white font-bold shadow-sm'
                                    : 'bg-oxblood-950/65 hover:bg-oxblood-800 text-oxblood-100 hover:text-white border-white/15 font-semibold'
                            }`}
                        >
                            <span>Calendar</span>
                            {masonicStage === 'public' && (
                                <span className={`text-[9px] uppercase font-mono ${selectedTab === 'calendar' ? 'text-oxblood-700' : 'text-amber-300'}`}>
                                    EA+
                                </span>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => handleSelectTab('style')}
                            className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs transition-colors inline-flex items-center gap-2 cursor-pointer border ${
                                selectedTab === 'style'
                                    ? 'bg-white text-oxblood-900 border-white font-bold shadow-sm'
                                    : 'bg-oxblood-950/65 hover:bg-oxblood-800 text-oxblood-100 hover:text-white border-white/15 font-semibold'
                            }`}
                        >
                            <span>Mentor Options</span>
                            <span className={`text-[9px] uppercase font-mono ${selectedTab === 'style' ? 'text-oxblood-700' : 'text-oxblood-300'}`}>Global</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => handleSelectTab('achievements')}
                            className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs transition-colors inline-flex items-center gap-2 cursor-pointer border ${
                                selectedTab === 'achievements'
                                    ? 'bg-white text-oxblood-900 border-white font-bold shadow-sm'
                                    : 'bg-oxblood-950/65 hover:bg-oxblood-800 text-oxblood-100 hover:text-white border-white/15 font-semibold'
                            }`}
                        >
                            <span>Achievements</span>
                            <span className={`text-[10px] font-mono ${selectedTab === 'achievements' ? 'text-oxblood-700' : 'text-amber-300'}`}>
                                {overallAchievementsSummary.earnedAchievements}/{overallAchievementsSummary.totalAchievements}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => handleSelectTab('subscription')}
                            className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs transition-colors inline-flex items-center gap-2 cursor-pointer border ${
                                selectedTab === 'subscription'
                                    ? 'bg-white text-oxblood-900 border-white font-bold shadow-sm'
                                    : 'bg-oxblood-950/65 hover:bg-oxblood-800 text-oxblood-100 hover:text-white border-white/15 font-semibold'
                            }`}
                        >
                            <span>Membership</span>
                            <span className={`text-[10px] font-mono uppercase ${selectedTab === 'subscription' ? 'text-oxblood-700' : 'text-emerald-300'}`}>
                                {userRole}
                            </span>
                        </button>
                    </nav>
                </div>

                {/* Body: Conversations Sidebar + Main Content */}
                <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden relative">
                    {/* Sidebar */}
                    <div className="w-full h-full md:h-auto md:w-64 bg-neutral-950 md:border-r border-neutral-800 flex flex-col flex-1 md:flex-none md:shrink-0 overflow-hidden">
                        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                            <button
                                onClick={handleNewConversation}
                                disabled={isAtThreadLimit || isCreating}
                                className={`w-full font-black py-2.5 rounded-lg transition-colors text-xs flex items-center justify-center gap-2 ${
                                    isAtThreadLimit
                                        ? 'bg-neutral-900 text-neutral-500 border border-neutral-800 cursor-not-allowed'
                                        : 'bg-white hover:bg-neutral-200 text-oxblood-900 shadow-sm cursor-pointer'
                                }`}
                            >
                                <span>
                                    {isCreating
                                        ? 'Starting...'
                                        : isAtThreadLimit
                                        ? `${regularThreads.length} / ${maxThreads} Threads (Limit)`
                                        : '+ New Conversation'}
                                </span>
                            </button>

                            {isAtThreadLimit && (
                                <p className="text-[10px] text-neutral-500 text-center pb-1 px-2">
                                    <button
                                        type="button"
                                        onClick={() => handleSelectTab('subscription')}
                                        className="text-neutral-200 hover:text-white underline font-semibold cursor-pointer"
                                    >
                                        Upgrade plan
                                    </button>{' '}
                                    or delete a thread to start another.
                                </p>
                            )}

                            <button
                                type="button"
                                onClick={() => setThreadsOpen(prev => !prev)}
                                className="w-full pt-3 pb-1 px-2 flex items-center justify-between text-[10px] font-bold text-neutral-500 hover:text-neutral-300 uppercase tracking-wider cursor-pointer"
                            >
                                <span>Conversations {maxThreads ? `(${regularThreads.length}/${maxThreads})` : `(${regularThreads.length})`}</span>
                                <svg className={`w-3.5 h-3.5 transition-transform ${threadsOpen ? '' : '-rotate-90'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                                </svg>
                            </button>

                            {threadsOpen && (
                                errorMessage ? (
                                    <div className="px-3 py-2 text-xs text-rose-200 bg-rose-950/50 border border-rose-500/50 rounded-lg">{errorMessage}</div>
                                ) : isLoading ? (
                                    <div className="px-3 text-xs text-neutral-500 italic">Loading threads...</div>
                                ) : regularThreads.length > 0 ? (
                                    regularThreads.map(th => (
                                        <button
                                            key={th.id}
                                            onClick={() => handleSelectTab(th.id)}
                                            className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                                selectedTab === th.id
                                                    ? 'bg-oxblood-900 text-white border border-oxblood-600/80 font-bold'
                                                    : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100 border border-transparent'
                                            }`}
                                        >
                                            <span className="truncate flex-1">{th.title || 'New Conversation'}</span>
                                            <span className={`text-[10px] font-mono shrink-0 ${selectedTab === th.id ? 'text-oxblood-200' : 'text-neutral-600'}`}>{th.turn_count || 0}</span>
                                        </button>
                                    ))
                                ) : (
                                    <div className="px-3 text-xs text-neutral-500 italic">No conversations yet. Click + New Conversation to begin.</div>
                                )
                            )}

                            {lessonThreads.length > 0 && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setLessonsOpen(prev => !prev)}
                                        className="w-full pt-4 pb-1 px-2 flex items-center justify-between text-[10px] font-bold text-amber-300/80 hover:text-amber-200 uppercase tracking-wider cursor-pointer"
                                    >
                                        <span>Course Lessons ({lessonThreads.length})</span>
                                        <svg className={`w-3.5 h-3.5 transition-transform ${lessonsOpen ? '' : '-rotate-90'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                                        </svg>
                                    </button>
                                    {lessonsOpen && lessonThreads.map(th => (
                                        <button
                                            key={th.id}
                                            onClick={() => handleSelectTab(th.id)}
                                            className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                                selectedTab === th.id
                                                    ? 'bg-oxblood-900 text-white border border-oxblood-600/80 font-bold'
                                                    : 'text-amber-100/80 hover:bg-neutral-900 hover:text-white border border-transparent'
                                            }`}
                                        >
                                            <span className="truncate flex-1">{th.title}</span>
                                            <span className={`text-[10px] font-mono shrink-0 ${selectedTab === th.id ? 'text-oxblood-200' : 'text-neutral-600'}`}>{th.turn_count || 0}</span>
                                        </button>
                                    ))}
                                </>
                            )}
                        </div>

                        <div className="p-3 border-t border-neutral-800 bg-neutral-900/60 flex items-center justify-between gap-3">
                            <button
                                onClick={() => handleSelectTab('account')}
                                className={`flex-1 text-left px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer border ${
                                    selectedTab === 'account'
                                        ? 'bg-oxblood-900 text-white border-oxblood-600/80'
                                        : 'text-neutral-300 hover:bg-neutral-900 hover:text-white border-neutral-800'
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
                            ? "absolute inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-3 md:static md:inset-auto md:z-auto md:bg-transparent md:backdrop-blur-none md:p-0 md:flex-1 md:min-w-0 md:min-h-0"
                            : "hidden md:flex md:flex-1 md:min-w-0 md:min-h-0"
                        }
                    >
                        <div
                            onClick={(e) => e.stopPropagation()}
                            className="w-full h-full flex flex-col bg-neutral-900 border border-neutral-800 md:border-0 rounded-2xl md:rounded-none overflow-hidden min-w-0"
                        >
                            <div className="md:hidden flex items-center justify-between px-4 py-3 border-b border-neutral-800 bg-neutral-950 shrink-0">
                                <span className="text-xs font-bold uppercase tracking-wider text-white">{mobileDetailTitle}</span>
                                <button
                                    type="button"
                                    onClick={() => setMobileDetailOpen(false)}
                                    className="px-2.5 py-1 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white text-xs font-semibold cursor-pointer"
                                >
                                    Back
                                </button>
                            </div>

                            <div className="flex-1 min-h-0 overflow-hidden">
                                {selectedTab === 'profile' ? (
                                    renderProfileTab()
                                ) : selectedTab === 'calendar' ? (
                                    <CalendarPanel
                                        masonicStage={masonicStage}
                                        onOpenProfile={() => handleSelectTab('profile')}
                                    />
                                ) : selectedTab === 'account' ? (
                                    <div className="h-full overflow-y-auto p-4 md:p-8 flex justify-center">
                                        <UserProfile routing="hash" />
                                    </div>
                                ) : selectedTab === 'style' ? (
                                    renderStyleTab()
                                ) : selectedTab === 'achievements' ? (
                                    <AchievementsPanel
                                        profile={{
                                            masonic_stage: masonicStage,
                                            initiated_date: initiatedDate,
                                            passed_date: passedDate,
                                            raised_date: raisedDate
                                        }}
                                        coursesEnabled={Boolean(userLimits?.coursesEnabled)}
                                        onOpenSubscription={() => handleSelectTab('subscription')}
                                        onOpenProfile={() => handleSelectTab('profile')}
                                        onSummaryChange={(nextSummaries) => {
                                            if (!nextSummaries) return;
                                            if (nextSummaries.overallSummary) setOverallAchievementsSummary(nextSummaries.overallSummary);
                                        }}
                                        onOpenLessonThread={(thread) => {
                                            if (!thread?.id) return;
                                            setThreads(prev => (prev.some(t => Number(t.id) === Number(thread.id)) ? prev : [thread, ...prev]));
                                            if (onSelectThread) onSelectThread(thread.id);
                                        }}
                                    />
                                ) : selectedTab === 'subscription' ? (
                                    <SubscriptionPanel
                                        checkoutSuccess={checkoutSuccess}
                                        onDismissCheckoutSuccess={onDismissCheckoutSuccess}
                                        onRoleSynced={(newRole, newLimits) => {
                                            if (newRole) setUserRole(newRole);
                                            if (newLimits) setUserLimits(newLimits);
                                            if (onRoleSynced) onRoleSynced(newRole, newLimits);
                                        }}
                                    />
                                ) : (
                                    renderThreadDetails()
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
