import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { filterFuzzyOptions } from '../utils/fuzzySearch';
import { normalizeDirectoryKey } from '../data/masonicDirectory';

export default function SearchableSelect({
    options = [],
    value = '',
    onChange,
    excludedValues = [],
    placeholder = 'Type to search...',
    emptyMessage = 'No matching entries found',
    ariaLabel = 'Search and select an option'
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [searchText, setSearchText] = useState(value || '');
    const [highlightIndex, setHighlightIndex] = useState(0);
    const containerRef = useRef(null);
    const listRef = useRef(null);

    const availableOptions = useMemo(() => {
        const currentKey = normalizeDirectoryKey(value);
        const excludedKeys = new Set(
            (excludedValues || [])
                .map(v => normalizeDirectoryKey(v))
                .filter(k => k && k !== currentKey)
        );
        return (options || []).filter(opt => !excludedKeys.has(normalizeDirectoryKey(opt)));
    }, [options, excludedValues, value]);

    const filteredOptions = useMemo(() => {
        return filterFuzzyOptions(availableOptions, isOpen ? searchText : '');
    }, [availableOptions, isOpen, searchText]);

    const commitOrRevert = useCallback((rawText) => {
        const trimmed = String(rawText ?? '').trim();
        if (!trimmed) {
            if (value) onChange?.('');
            setSearchText('');
            setIsOpen(false);
            return;
        }
        const key = normalizeDirectoryKey(trimmed);
        const exactMatch = availableOptions.find(opt => normalizeDirectoryKey(opt) === key);
        if (exactMatch) {
            onChange?.(exactMatch);
            setSearchText(exactMatch);
        } else {
            // Strictly revert unlisted text back to the last valid selection
            setSearchText(value || '');
        }
        setIsOpen(false);
    }, [availableOptions, onChange, value]);

    useEffect(() => {
        if (!isOpen) return;
        const handleClickOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                commitOrRevert(searchText);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen, searchText, commitOrRevert]);

    useEffect(() => {
        if (!isOpen || !listRef.current) return;
        const activeEl = listRef.current.querySelector(`[data-option-index="${highlightIndex}"]`);
        if (activeEl && typeof activeEl.scrollIntoView === 'function') {
            activeEl.scrollIntoView({ block: 'nearest' });
        }
    }, [highlightIndex, isOpen]);

    const selectOption = (opt) => {
        onChange?.(opt);
        setSearchText(opt);
        setIsOpen(false);
        setHighlightIndex(0);
    };

    const handleFocus = () => {
        setSearchText(value || '');
        setIsOpen(true);
        setHighlightIndex(0);
    };

    const handleInputChange = (e) => {
        const next = e.target.value;
        setSearchText(next);
        setIsOpen(true);
        setHighlightIndex(0);
        if (!next.trim() && value) {
            onChange?.('');
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!isOpen) {
                setSearchText(value || '');
                setIsOpen(true);
                setHighlightIndex(0);
                return;
            }
            if (filteredOptions.length > 0) {
                setHighlightIndex(prev => (prev + 1) % filteredOptions.length);
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (!isOpen) {
                setSearchText(value || '');
                setIsOpen(true);
                setHighlightIndex(Math.max(0, filteredOptions.length - 1));
                return;
            }
            if (filteredOptions.length > 0) {
                setHighlightIndex(prev => (prev - 1 + filteredOptions.length) % filteredOptions.length);
            }
        } else if (e.key === 'Enter') {
            if (isOpen) {
                e.preventDefault();
                const picked = filteredOptions[highlightIndex];
                if (picked) {
                    selectOption(picked);
                } else {
                    commitOrRevert(searchText);
                }
            }
        } else if (e.key === 'Escape') {
            if (isOpen) {
                e.preventDefault();
                e.stopPropagation();
                setSearchText(value || '');
                setIsOpen(false);
            }
        }
    };

    const handleBlur = () => {
        commitOrRevert(searchText);
    };

    const displayValue = isOpen ? searchText : (value || '');

    return (
        <div ref={containerRef} className="relative flex-1 min-w-0">
            <input
                type="text"
                role="combobox"
                aria-expanded={isOpen}
                aria-autocomplete="list"
                aria-label={ariaLabel}
                autoComplete="off"
                value={displayValue}
                onFocus={handleFocus}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                onBlur={handleBlur}
                placeholder={placeholder}
                className="w-full min-w-0 bg-neutral-900 border border-neutral-700 focus:border-oxblood-500 rounded-xl pl-3.5 pr-14 py-2.5 text-sm text-neutral-100 placeholder-neutral-500 outline-none"
            />

            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                {Boolean(displayValue) && (
                    <button
                        type="button"
                        tabIndex={-1}
                        aria-label="Clear selection"
                        title="Clear"
                        onMouseDown={(e) => {
                            e.preventDefault();
                            onChange?.('');
                            setSearchText('');
                            setHighlightIndex(0);
                            setIsOpen(true);
                        }}
                        className="p-1 text-neutral-400 hover:text-white transition-colors cursor-pointer"
                    >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                )}
                <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Toggle list"
                    onMouseDown={(e) => {
                        e.preventDefault();
                        if (isOpen) {
                            commitOrRevert(searchText);
                        } else {
                            setSearchText(value || '');
                            setIsOpen(true);
                            setHighlightIndex(0);
                        }
                    }}
                    className="p-1 text-neutral-400 hover:text-white transition-colors cursor-pointer"
                >
                    <svg className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                    </svg>
                </button>
            </div>

            {isOpen && (
                <div
                    ref={listRef}
                    role="listbox"
                    className="absolute left-0 right-0 top-full mt-1.5 z-50 max-h-60 overflow-y-auto bg-neutral-900 border border-neutral-700 rounded-xl shadow-2xl py-1"
                >
                    {filteredOptions.length === 0 ? (
                        <div className="px-3.5 py-2.5 text-xs text-neutral-400 italic">
                            {emptyMessage}. Only listed entries can be selected.
                        </div>
                    ) : (
                        filteredOptions.map((opt, idx) => {
                            const isSelected = normalizeDirectoryKey(opt) === normalizeDirectoryKey(value);
                            const isHighlighted = idx === highlightIndex;
                            return (
                                <button
                                    key={opt}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    data-option-index={idx}
                                    onMouseEnter={() => setHighlightIndex(idx)}
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        selectOption(opt);
                                    }}
                                    className={`w-full text-left px-3.5 py-2 text-sm transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                        isHighlighted
                                            ? 'bg-oxblood-900 text-white font-semibold'
                                            : isSelected
                                            ? 'bg-neutral-800 text-amber-300 font-semibold'
                                            : 'text-neutral-200 hover:bg-neutral-800'
                                    }`}
                                >
                                    <span className="truncate">{opt}</span>
                                    {isSelected && (
                                        <span className={`text-[10px] font-bold uppercase shrink-0 ${isHighlighted ? 'text-white' : 'text-amber-300'}`}>✓</span>
                                    )}
                                </button>
                            );
                        })
                    )}
                </div>
            )}
        </div>
    );
}
