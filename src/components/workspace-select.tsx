'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

type Choice<T> = { value: T; label: string };

export function WorkspaceSelect<T extends string | number>({
  label,
  prefix,
  value,
  choices,
  onChange,
}: {
  label: string;
  prefix?: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = Math.max(0, choices.findIndex((choice) => choice.value === value));

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  function choose(index: number) {
    const choice = choices[index];
    if (choice) onChange(choice.value);
    setOpen(false);
    button.current?.focus();
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    if (key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      const step = key === 'ArrowDown' ? 1 : -1;
      setActive(open ? Math.max(0, Math.min(choices.length - 1, active + step)) : selected);
      setOpen(true);
    } else if (open && (key === 'Home' || key === 'End')) {
      event.preventDefault();
      setActive(key === 'Home' ? 0 : choices.length - 1);
    } else if (open && (key === 'Enter' || key === ' ')) {
      event.preventDefault();
      choose(active);
    } else if (open && key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const match = choices.findIndex(({ label }) => label.toLowerCase().startsWith(key.toLowerCase()));
      if (match !== -1) setActive(match);
    }
  }

  return (
    <div
      className="workspace-select"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={button}
        className="workspace-select-trigger"
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={() => {
          setActive(selected);
          setOpen(!open);
        }}
        onKeyDown={keyDown}
      >
        {prefix && <span className="workspace-select-prefix" aria-hidden="true">{prefix}</span>}
        <span>{choices[selected]?.label}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      <div id={id} className="workspace-select-menu" role="listbox" aria-label={label} hidden={!open}>
        {choices.map((choice, index) => (
          <button
            id={`${id}-${index}`}
            key={choice.value}
            type="button"
            role="option"
            tabIndex={-1}
            aria-selected={index === selected}
            data-active={index === active}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(index)}
          >
            {choice.label}
            {index === selected && <Check size={14} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}
