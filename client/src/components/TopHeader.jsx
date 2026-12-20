import { useState, useEffect } from "react";
import { UserButton } from "@clerk/react";
import logoFilled from "../assets/logo-filled.png";
import { api } from "../api";

export default function TopHeader({ onOpenDashboard, isAdmin = false, onOpenModeration }) {
    const [serverActive, setServerActive] = useState(true);

    useEffect(() => {
        let cancelled = false;

        const verifyServer = async () => {
            const ok = await api.checkHealth();
            if (!cancelled) setServerActive(ok);
        };

        verifyServer();
        const interval = setInterval(verifyServer, 30000);
        const handleOnline = () => verifyServer();
        const handleOffline = () => setServerActive(false);

        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);
        window.addEventListener("focus", handleOnline);

        return () => {
            cancelled = true;
            clearInterval(interval);
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
            window.removeEventListener("focus", handleOnline);
        };
    }, []);

    return (
        <header className="bg-oxblood-900 border-b border-white/15 px-4 py-3 flex justify-between items-center shrink-0 shadow-lg z-20">
            <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-neutral-950/75 border border-white/20 p-1.5 flex items-center justify-center shadow-md shrink-0">
                    <img src={logoFilled} alt="GLNZ Freemason Mentor" className="w-full h-full object-contain" />
                </div>
                <div className="flex flex-col leading-tight">
                    <h1 className="text-sm font-bold tracking-wider text-white uppercase">
                        GLNZ Freemason Mentor
                    </h1>
                    <span className="text-[10px] text-oxblood-300 hidden sm:block">
                        Independent Study &amp; Mentoring Companion
                    </span>
                </div>
            </div>

            <nav className="hidden md:flex flex-1 justify-end items-center gap-6 text-xs font-bold text-oxblood-200 pr-6">
                <a
                    href="https://stormforge.industries"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white transition-colors"
                >
                    Stormforge Industries
                </a>
                <a
                    href="https://freemasonsnz.org"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white transition-colors"
                >
                    Freemasons NZ
                </a>
            </nav>

            <div className="flex items-center gap-2.5 text-xs font-bold">
                {isAdmin && onOpenModeration && (
                    <button
                        onClick={onOpenModeration}
                        className="bg-oxblood-950/90 hover:bg-rose-700 text-rose-200 hover:text-white px-3 py-1.5 rounded-full border border-rose-400/50 transition-colors cursor-pointer"
                    >
                        Moderation
                    </button>
                )}
                {onOpenDashboard && (
                    <button
                        onClick={onOpenDashboard}
                        className="bg-white/10 hover:bg-white text-white hover:text-oxblood-900 px-3 py-1.5 rounded-full border border-white/25 transition-colors cursor-pointer"
                    >
                        Dashboard
                    </button>
                )}
                <div className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full border shadow-inner transition-colors ${
                    serverActive
                        ? "bg-neutral-950/70 border-white/15"
                        : "bg-rose-950/80 border-rose-400/70"
                }`}>
                    <span className={`w-2 h-2 rounded-full ${
                        serverActive ? "bg-emerald-400 animate-pulse" : "bg-rose-400"
                    }`}></span>
                    <span className={serverActive ? "text-neutral-200" : "text-rose-200"}>
                        {serverActive ? "Active" : "Offline"}
                    </span>
                </div>
                <UserButton />
            </div>
        </header>
    );
}
