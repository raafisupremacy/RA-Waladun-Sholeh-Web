import { useState, useRef, useEffect, useId, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';

export type SelectOption = {
    value: string | number;
    label: string;
    disabled?: boolean;
};

const VIEWPORT_MARGIN = 8;
const TRIGGER_GAP = 6;
const MAX_MENU_HEIGHT = 256;

export default function CustomSelect({
    value,
    onChange,
    options,
    placeholder = 'Pilih opsi',
    className = '',
    buttonClassName = '',
    menuClassName = '',
    disabled = false,
}: {
    value: string | number;
    onChange: (value: any) => void;
    options: SelectOption[];
    placeholder?: string;
    className?: string;
    buttonClassName?: string;
    menuClassName?: string;
    disabled?: boolean;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const containerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const menuId = useId();

    const selectedOption = options.find((opt) => String(opt.value) === String(value));

    const openMenu = () => {
        setActiveIndex(options.findIndex((opt) => String(opt.value) === String(value)));
        setIsOpen(true);
    };

    const choose = (opt?: SelectOption) => {
        if (!opt || opt.disabled) return;
        onChange(opt.value);
        setIsOpen(false);
        triggerRef.current?.focus();
    };

    useEffect(() => {
        if (!isOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            if (!containerRef.current?.contains(target) && !menuRef.current?.contains(target)) {
                setIsOpen(false);
            }
        };
        // Capture first so Escape closes only the menu, not the dialog around it.
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            setIsOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('keydown', handleEscape, true);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('keydown', handleEscape, true);
        };
    }, [isOpen]);

    // The menu is portaled and fixed so no card, dialog, or screen edge can clip it.
    useLayoutEffect(() => {
        if (!isOpen) return;
        const place = () => {
            const menu = menuRef.current;
            const trigger = triggerRef.current?.getBoundingClientRect();
            if (!menu || !trigger) return;
            const viewportWidth = document.documentElement.clientWidth;
            const below = window.innerHeight - trigger.bottom - TRIGGER_GAP - VIEWPORT_MARGIN;
            const above = trigger.top - TRIGGER_GAP - VIEWPORT_MARGIN;
            const wanted = Math.min(menu.scrollHeight + 2, MAX_MENU_HEIGHT);
            const openUp = below < wanted && above > below;
            menu.style.maxHeight = `${Math.max(0, Math.min(MAX_MENU_HEIGHT, openUp ? above : below))}px`;
            menu.style.minWidth = `${trigger.width}px`;
            menu.style.maxWidth = `${Math.min(Math.max(trigger.width, 280), viewportWidth - VIEWPORT_MARGIN * 2)}px`;
            menu.style.top = openUp ? 'auto' : `${trigger.bottom + TRIGGER_GAP}px`;
            menu.style.bottom = openUp ? `${window.innerHeight - trigger.top + TRIGGER_GAP}px` : 'auto';
            const maxLeft = viewportWidth - menu.offsetWidth - VIEWPORT_MARGIN;
            menu.style.left = `${Math.max(VIEWPORT_MARGIN, Math.min(trigger.left, maxLeft))}px`;
        };
        const handleScroll = (e: Event) => {
            if (e.target !== menuRef.current) place();
        };
        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', handleScroll, true);
        return () => {
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, [isOpen, options.length]);

    useEffect(() => {
        if (isOpen) menuRef.current?.children[activeIndex]?.scrollIntoView({ block: 'nearest' });
    }, [isOpen, activeIndex]);

    const moveActive = (start: number, step: 1 | -1) => {
        for (let index = start; index >= 0 && index < options.length; index += step) {
            if (!options[index].disabled) return setActiveIndex(index);
        }
    };

    const handleTriggerKeyDown = (e: React.KeyboardEvent) => {
        if (!isOpen) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                openMenu();
            }
            return;
        }
        if (e.key === 'Tab') return setIsOpen(false);
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(e.key)) return;
        e.preventDefault();
        if (e.key === 'ArrowDown') moveActive(activeIndex + 1, 1);
        else if (e.key === 'ArrowUp') moveActive(activeIndex - 1, -1);
        else if (e.key === 'Home') moveActive(0, 1);
        else if (e.key === 'End') moveActive(options.length - 1, -1);
        else choose(options[activeIndex]);
    };

    const isFullWidth = className.includes('w-full');

    return (
        <div
            ref={containerRef}
            className={`relative ${isFullWidth ? 'block w-full' : 'inline-block'} text-left ${className}`}
        >
            <button
                ref={triggerRef}
                type="button"
                disabled={disabled}
                onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
                onKeyDown={handleTriggerKeyDown}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                aria-controls={isOpen ? menuId : undefined}
                aria-activedescendant={isOpen && activeIndex >= 0 ? `${menuId}-${activeIndex}` : undefined}
                className={`h-10 px-4 rounded-full border border-[var(--separator)] bg-[var(--surface)] text-sm font-medium text-[var(--text-1,var(--ink))] flex items-center justify-between gap-2.5 cursor-pointer shadow-sm hover:border-stone-400 hover:bg-[var(--background)] transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
                    isFullWidth ? 'w-full' : ''
                } ${buttonClassName}`}
            >
                <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
                <ChevronDown
                    size={16}
                    strokeWidth={1.5}
                    className={`text-[var(--text-3,var(--muted))] transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180' : ''}`}
                />
            </button>

            {isOpen && createPortal(
                <div
                    ref={menuRef}
                    id={menuId}
                    aria-label={placeholder}
                    role="listbox"
                    onClick={(event) => event.stopPropagation()}
                    className={`fixed z-[60] w-max bg-[var(--surface,#FFFFFF)] rounded-2xl border border-[var(--separator,var(--border))] shadow-[0_8px_30px_rgba(0,0,0,0.12)] p-1.5 overflow-y-auto overscroll-contain animate-in fade-in duration-150 text-left ${menuClassName}`}
                >
                    {options.map((opt, index) => {
                        const isSelected = String(opt.value) === String(value);
                        const isDisabled = opt.disabled;
                        return (
                            <div
                                key={String(opt.value)}
                                id={`${menuId}-${index}`}
                                role="option"
                                aria-selected={isSelected}
                                aria-disabled={isDisabled}
                                onMouseEnter={() => { if (!isDisabled) setActiveIndex(index); }}
                                onClick={() => choose(opt)}
                                className={`px-3.5 py-2 text-sm rounded-xl flex items-center justify-between gap-3 transition-colors duration-150 select-none ${
                                    isDisabled
                                        ? 'opacity-40 cursor-not-allowed text-stone-400'
                                        : isSelected
                                        ? 'bg-[var(--accent-soft,var(--primary-soft))] text-[var(--accent,var(--primary))] font-semibold cursor-pointer'
                                        : 'text-[var(--text,var(--ink))] cursor-pointer'
                                } ${index === activeIndex && !isSelected ? 'bg-[var(--background)]' : ''} ${index === activeIndex && isSelected ? 'ring-1 ring-inset ring-[var(--accent,var(--primary))]' : ''}`}
                            >
                                <span className="truncate">{opt.label}</span>
                                {isSelected && (
                                    <Check size={14} strokeWidth={1.5} className="shrink-0 text-[var(--accent,var(--primary))]" />
                                )}
                            </div>
                        );
                    })}
                </div>,
                document.body
            )}
        </div>
    );
}
