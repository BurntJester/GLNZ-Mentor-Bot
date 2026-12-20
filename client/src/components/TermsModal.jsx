import { useState } from 'react';
import { useClerk } from '@clerk/react';
import { api } from '../api';
import logoFilled from '../assets/logo-filled.png';

export default function TermsModal({ onAccepted, version = '1.0', previouslyAcceptedVersion = null, isUpdate = false }) {
    const [agreedCheckbox, setAgreedCheckbox] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const { signOut } = useClerk();

    const handleAccept = async () => {
        if (!agreedCheckbox || submitting) return;
        setSubmitting(true);
        setErrorMsg('');
        try {
            const res = await api.acceptTerms();
            if (res.accepted) {
                onAccepted();
            } else {
                setErrorMsg('Could not record your agreement. Please try again.');
            }
        } catch (err) {
            setErrorMsg(err.message || 'Failed to accept Terms & Conditions.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDecline = async () => {
        const appBase = typeof window !== 'undefined' && /^\/mentor(\/|$)/i.test(window.location.pathname) ? '/mentor/' : '/';
        await signOut({ redirectUrl: appBase });
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-neutral-950/95 backdrop-blur-md p-4">
            <div className="bg-neutral-900 border border-neutral-800 shadow-[0_0_50px_rgba(0,0,0,0.85)] rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
                <div className="px-6 py-5 border-b border-neutral-800 bg-neutral-950/60 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-neutral-950 border border-neutral-800 p-1.5 flex items-center justify-center shrink-0">
                            <img src={logoFilled} alt="GLNZ Freemason Mentor" className="w-full h-full object-contain" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-neutral-100 tracking-wide uppercase">
                                Terms &amp; Conditions of Use
                            </h2>
                            <p className="text-xs text-neutral-400">
                                GLNZ Freemason Mentor — Stormforge Industries (Version {version})
                            </p>
                        </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest bg-amber-500/15 text-amber-400 border border-amber-500/30">
                        {isUpdate ? 'Updated Terms' : 'Action Required'}
                    </span>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm text-neutral-300 leading-relaxed">
                    {isUpdate && (
                        <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/50 text-amber-100 space-y-1.5">
                            <div className="font-bold text-xs uppercase tracking-wider text-amber-400">
                                Terms Updated{previouslyAcceptedVersion ? ` (v${previouslyAcceptedVersion} → v${version})` : ` (v${version})`}
                            </div>
                            <p className="text-xs leading-relaxed text-amber-100/90">
                                Please review and re-accept the updated agreement below to continue using GLNZ Freemason Mentor.
                            </p>
                        </div>
                    )}

                    <div className="p-4 rounded-xl bg-red-950/40 border border-red-500/40 text-red-200 space-y-2">
                        <div className="font-bold text-xs uppercase tracking-wider text-red-400">
                            Zero-Tolerance Policy: Prohibited Use, Google ToS &amp; Law
                        </div>
                        <p className="text-xs leading-relaxed text-red-100">
                            <strong>No prompt or message may be submitted that violates Google&apos;s Terms of Service, Google&apos;s Generative AI Prohibited Use Policy, New Zealand Law, or United States Law.</strong>
                        </p>
                        <p className="text-xs leading-relaxed text-red-200/90">
                            Violations will result in account suspension or termination, and relevant records may be preserved and reported to appropriate authorities where required by law.
                        </p>
                    </div>

                    <div className="space-y-4 text-xs text-neutral-300">
                        <section className="space-y-1.5">
                            <h3 className="font-bold text-neutral-100 uppercase tracking-wider text-xs">
                                1. Educational AI Companion Disclaimer
                            </h3>
                            <p>
                                The GLNZ Freemason Mentor is an <strong>independent AI-powered study and mentoring companion</strong> operated by Stormforge Industries. It is <strong>not</strong> an official publication or ruling body of the Grand Lodge of New Zealand (GLNZ). Always verify matters of Masonic law, ritual, protocol, or constitutional interpretation with your Worshipful Master, Lodge Secretary, District Grand Master, or official GLNZ sources.
                            </p>
                        </section>

                        <section className="space-y-1.5">
                            <h3 className="font-bold text-neutral-100 uppercase tracking-wider text-xs">
                                2. Masonic Obligations &amp; Confidentiality
                            </h3>
                            <p>
                                Please <strong>do not enter private modes of recognition, ritual secrets bound by obligation, confidential Lodge business, or private personal information about other Brethren</strong> into this service.
                            </p>
                        </section>

                        <section className="space-y-1.5">
                            <h3 className="font-bold text-neutral-100 uppercase tracking-wider text-xs">
                                3. Automated Moderation &amp; Data Handling
                            </h3>
                            <p>
                                Messages are processed via Google&apos;s Gemini API and pre-screened via OpenAI&apos;s Moderation API to ensure safe, lawful operation. By continuing, you consent to automated screening and acknowledge that flagged messages may be blocked and logged for compliance review. Study threads, style settings, awards, and your internal mentoring profile persist across threads to provide continuous mentoring.
                            </p>
                        </section>

                        <section className="space-y-1.5">
                            <h3 className="font-bold text-neutral-100 uppercase tracking-wider text-xs">
                                4. Plans, Quotas &amp; Availability
                            </h3>
                            <p>
                                GLNZ Freemason Mentor offers a Free Tier and a paid Member Access plan (NZD $5/month or NZD $50/year) processed by Polar.sh. The service is provided &ldquo;AS IS&rdquo; and &ldquo;AS AVAILABLE&rdquo; with applicable thread limits and hourly/weekly message quotas.
                            </p>
                        </section>
                    </div>
                </div>

                <div className="px-6 py-4 border-t border-neutral-800 bg-neutral-950/90 space-y-4">
                    <label className="flex items-start gap-3 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={agreedCheckbox}
                            onChange={(e) => setAgreedCheckbox(e.target.checked)}
                            className="mt-0.5 w-4 h-4 rounded border-neutral-600 bg-neutral-800 text-sky-500 focus:ring-sky-500 cursor-pointer"
                        />
                        <span className="text-xs text-neutral-200 leading-snug">
                            I confirm that <strong>I am at least 18 years of age</strong>, have read and agree to the <strong>Terms &amp; Conditions</strong>, and understand that this is an independent AI mentoring tool and not an official GLNZ ruling body.
                        </span>
                    </label>

                    {errorMsg && <p className="text-xs text-red-400 font-medium">{errorMsg}</p>}

                    <div className="flex items-center justify-between gap-3 pt-1">
                        <button
                            type="button"
                            onClick={handleDecline}
                            className="px-4 py-2.5 rounded-xl border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                        >
                            Decline &amp; Sign Out
                        </button>

                        <button
                            type="button"
                            disabled={!agreedCheckbox || submitting}
                            onClick={handleAccept}
                            className={`px-6 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all ${
                                agreedCheckbox && !submitting
                                    ? 'bg-sky-600 hover:bg-sky-500 text-white shadow-[0_0_20px_rgba(2,132,199,0.35)] cursor-pointer'
                                    : 'bg-neutral-800 text-neutral-500 border border-neutral-700 cursor-not-allowed'
                            }`}
                        >
                            {submitting ? 'Recording Agreement...' : isUpdate ? 'Accept Updated Terms & Continue' : 'I Agree & Continue'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
