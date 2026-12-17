import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';

/* =====================================================
   CLUB BADGE
   One consistent way to show a club anywhere on the site:
   its logo AND its name. Falls back to a coloured monogram
   when a club has no logo (or the logo fails to load).
===================================================== */

const MONOGRAM_COLOURS = ['#1c3b81', '#196aa4', '#c97a1c', '#2b5aa8', '#0f766e', '#7c3aed'];

function colourFor(name) {
  let hash = 0;
  for (const ch of String(name || '?')) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return MONOGRAM_COLOURS[hash % MONOGRAM_COLOURS.length];
}

function initials(name) {
  const words = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function logoOf(club) {
  return club?.logo || club?.logoUrl || club?.crest || club?.avatar || '';
}

/** Round logo (or monogram). Use directly for people (photo) or clubs (logo). */
export function Avatar({ src, name, size = 28, alt, className = '' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  const showImage = src && !failed;

  return (
    <span
      className={`cb-avatar ${className}`}
      style={{
        width: size,
        height: size,
        minWidth: size,
        fontSize: Math.max(9, Math.round(size * 0.38)),
        background: showImage ? '#fff' : colourFor(name)
      }}
      aria-hidden={alt === '' ? true : undefined}
    >
      {showImage ? (
        <img src={src} alt={alt ?? ''} loading="lazy" onError={() => setFailed(true)} />
      ) : (
        initials(name)
      )}
    </span>
  );
}

/**
 * <ClubBadge club={{ name, logo }} />
 *   size      logo size in px (default 28)
 *   hideName  logo only (the name is then used as the image's alt text)
 *   reverse   name first, logo last (for right-aligned "away" sides)
 *   stacked   logo above the name
 *   fallback  text when there is no club (for example "Home club")
 */
export default function ClubBadge({
  club,
  size = 28,
  hideName = false,
  reverse = false,
  stacked = false,
  fallback = 'Club',
  className = '',
  nameClassName = '',
  style
}) {
  const name = club?.name || fallback;

  return (
    <span
      className={`cb ${stacked ? 'cb-stacked' : ''} ${reverse ? 'cb-reverse' : ''} ${className}`}
      style={style}
    >
      <Avatar src={logoOf(club)} name={name} size={size} alt={hideName ? `${name} logo` : ''} />
      {!hideName && <span className={`cb-name ${nameClassName}`}>{name}</span>}
    </span>
  );
}

/* =====================================================
   CLUB SELECT
   A drop-down that shows each club with its logo
   (a native <select> cannot show images).
===================================================== */

export function ClubSelect({
  clubs = [],
  value,
  onChange,
  placeholder = 'Select club',
  required = false,
  disabled = false,
  disabledIds = [],
  id,
  ariaLabel
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const rootRef = useRef(null);
  const searchRef = useRef(null);

  const selected = clubs.find(club => String(club._id) === String(value));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clubs.filter(club => !q || `${club.name} ${club.lga || ''}`.toLowerCase().includes(q));
  }, [clubs, query]);

  useEffect(() => {
    if (!open) return undefined;

    const onDown = event => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };

    document.addEventListener('mousedown', onDown);
    searchRef.current?.focus();

    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  useEffect(() => setActive(0), [query, open]);

  function choose(club) {
    if (disabledIds.map(String).includes(String(club._id))) return;
    onChange(String(club._id));
    setOpen(false);
    setQuery('');
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(index => Math.min(index + 1, filtered.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(index => Math.max(index - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (filtered[active]) choose(filtered[active]);
    }
  }

  return (
    <div className="cs" ref={rootRef} onKeyDown={onKeyDown}>
      <button
        type="button"
        id={id}
        className="cs-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen(value => !value)}
      >
        {selected ? <ClubBadge club={selected} size={24} /> : <span className="cs-placeholder">{placeholder}</span>}
        <ChevronDown size={16} />
      </button>

      {/* Lets the browser's own "required" check work for this custom control. */}
      {required && (
        <input
          className="cs-required"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value || ''}
          onChange={() => {}}
        />
      )}

      {open && (
        <div className="cs-menu" role="listbox">
          <div className="cs-search">
            <Search size={14} />
            <input
              ref={searchRef}
              placeholder="Search clubs..."
              value={query}
              onChange={event => setQuery(event.target.value)}
            />
          </div>

          <div className="cs-list">
            {!filtered.length && <div className="cs-empty">No clubs found</div>}

            {filtered.map((club, index) => {
              const disabled = disabledIds.map(String).includes(String(club._id));

              return (
                <button
                  type="button"
                  role="option"
                  aria-selected={String(club._id) === String(value)}
                  key={club._id}
                  disabled={disabled}
                  className={`cs-option ${index === active ? 'active' : ''}`}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(club)}
                >
                  <ClubBadge club={club} size={26} />
                  {club.lga && <small>{club.lga}</small>}
                  {String(club._id) === String(value) && <Check size={14} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
