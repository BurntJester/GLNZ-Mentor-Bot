export default function MilestoneModal({
    milestone,
    isOpen,
    isSubmitting,
    error,
    onClose,
    onResolve
}) {
    if (!isOpen || !milestone) return null;

    const isMajor = milestone.tier === 'major';
    const award = milestone.award || {};

    return (
        <div className="fixed inset-0 z-50 bg-oxblood-950/85 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-oxblood-900 border border-amber-300/45 rounded-2xl shadow-2xl w-full max-w-xl flex flex-col overflow-hidden">
                {/* Header */}
                <div className="p-5 border-b border-white/15 bg-oxblood-950/85 flex items-start justify-between gap-3">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                                isMajor
                                    ? 'bg-amber-950/80 text-amber-200 border-amber-300/60'
                                    : 'bg-white/10 text-white border-white/35'
                            }`}>
                                {isMajor ? 'Major Distinction' : 'Study Milestone'}
                            </span>
                            {award.categoryLabel && (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-oxblood-900 text-oxblood-100 border border-white/15">
                                    {award.categoryLabel}
                                </span>
                            )}
                        </div>
                        <h2 className="text-lg font-bold text-white mt-2">
                            Recognition Earned
                        </h2>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        className="px-3 py-1.5 rounded-lg bg-oxblood-900 hover:bg-oxblood-800 border border-white/20 text-oxblood-100 hover:text-white text-xs font-semibold cursor-pointer shrink-0 transition-colors"
                    >
                        Minimize
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 space-y-4">
                    {error && (
                        <div className="bg-rose-950/70 border border-rose-400/60 text-rose-100 text-xs rounded-xl p-3">
                            {error}
                        </div>
                    )}

                    <div className="bg-oxblood-950/85 border border-amber-300/35 rounded-2xl p-5 text-center space-y-3">
                        <div className={`w-14 h-14 mx-auto rounded-full flex items-center justify-center text-2xl border shadow-lg ${
                            isMajor
                                ? 'bg-amber-950/80 border-amber-300/60 text-amber-200'
                                : 'bg-white/10 border-white/35 text-white'
                        }`}>
                            {isMajor ? '★' : '✦'}
                        </div>

                        <h3 className="text-xl font-black text-amber-200 tracking-wide">
                            {award.title || 'Dedicated Student of the Craft'}
                        </h3>

                        {award.description && (
                            <p className="text-sm text-white leading-relaxed">
                                {award.description}
                            </p>
                        )}

                        {award.rationale && (
                            <p className="text-xs text-oxblood-200 italic pt-2 border-t border-white/15 leading-relaxed">
                                {award.rationale}
                            </p>
                        )}
                    </div>

                    <p className="text-[11px] text-oxblood-300 text-center leading-relaxed">
                        Personal mentoring milestones recognise your curiosity and study within this app. They are not official Grand Lodge of New Zealand honours or ranks.
                    </p>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-white/15 bg-oxblood-950/85 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={() => onResolve({ action: 'decline' })}
                        disabled={isSubmitting}
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-oxblood-900 hover:bg-oxblood-800 border border-white/20 text-oxblood-100 hover:text-white text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                    >
                        Decline Award
                    </button>

                    <button
                        type="button"
                        onClick={() => onResolve({ action: 'accept' })}
                        disabled={isSubmitting}
                        className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-white hover:bg-oxblood-100 text-oxblood-900 text-xs font-black uppercase tracking-wider shadow-[0_0_16px_rgba(255,255,255,0.2)] cursor-pointer disabled:opacity-50"
                    >
                        {isSubmitting ? 'Saving...' : 'Accept Award'}
                    </button>
                </div>
            </div>
        </div>
    );
}
