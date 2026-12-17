'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Avatar } from './avatar';
import {
  avatarCollections,
  meetingAvatarSrc,
  playgroundAvatarCollection,
  type MeetingAvatar,
} from '@/lib/meeting-avatars';

const allCollections = [...avatarCollections, playgroundAvatarCollection];

function CollectionPicker({
  collections,
  index,
  onChange,
  disabled,
}: {
  collections: typeof allCollections;
  index: number;
  onChange: (index: number) => void;
  disabled: boolean;
}) {
  const id = useId(),
    root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false),
    [active, setActive] = useState(index);
  const collection = collections[index];
  useEffect(() => {
    if (!open) return;
    root.current
      ?.querySelector<HTMLElement>('[role="listbox"]')
      ?.scrollIntoView({ block: 'nearest' });
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  useEffect(() => {
    if (open) root.current?.querySelector<HTMLElement>(`[data-option="${active}"]`)?.focus();
  }, [open, active]);
  function choose(next: number) {
    onChange(next);
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <div
      className="avatar-collection-select"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        className="avatar-collection-trigger"
        ref={trigger}
        aria-label="Avatar collection"
        aria-describedby={id + '-current'}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        disabled={disabled}
        onClick={() => {
          setActive(index);
          setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setActive(index);
            setOpen(true);
          }
        }}
      >
        <img src={meetingAvatarSrc(collection.options[0].id)} alt="" width={26} height={26} />
        <span id={id + '-current'}>
          <strong>{collection.label}</strong>
          <small>
            {collection.options.length}
            <span className="sr-only"> avatars</span>
          </small>
        </span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={id}
          className="avatar-collection-menu"
          role="listbox"
          aria-label="Avatar collections"
          onKeyDown={(event) => {
            let next = active;
            if (event.key === 'ArrowDown') next = (active + 1) % collections.length;
            else if (event.key === 'ArrowUp')
              next = (active + collections.length - 1) % collections.length;
            else if (event.key === 'Home') next = 0;
            else if (event.key === 'End') next = collections.length - 1;
            else if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              trigger.current?.focus();
              return;
            } else return;
            event.preventDefault();
            setActive(next);
          }}
        >
          {collections.map((item, option) => (
            <button
              type="button"
              role="option"
              key={item.id}
              data-option={option}
              aria-selected={index === option}
              disabled={disabled}
              tabIndex={active === option ? 0 : -1}
              onFocus={() => setActive(option)}
              onClick={() => choose(option)}
            >
              <img src={meetingAvatarSrc(item.options[0].id)} alt="" width={30} height={30} />
              <span>
                <strong>{item.label}</strong>
                <small>{item.description}</small>
              </span>
              <span className="avatar-collection-count">{item.options.length}</span>
              {index === option && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PrejoinAvatarPicker({
  avatar,
  name,
  playgroundAvatars,
  onChange,
  disabled,
}: {
  avatar?: MeetingAvatar;
  name: string;
  playgroundAvatars: boolean;
  onChange: (avatar: MeetingAvatar | null) => void;
  disabled: boolean;
}) {
  const group = useId();
  const [collectionIndex, setCollectionIndex] = useState<number>();
  const collections = playgroundAvatars ? allCollections : avatarCollections;
  const selectedIndex = collections.findIndex(({ options }) =>
    options.some((option) => option.id === avatar),
  );
  const initialIndex =
    selectedIndex >= 0 ? selectedIndex : playgroundAvatars ? collections.length - 1 : 0;
  const visibleIndex =
    collectionIndex !== undefined && collectionIndex < collections.length
      ? collectionIndex
      : initialIndex;
  const choices = collections[visibleIndex].options;
  const selectedCollection = collections[selectedIndex];
  const initialsLabel = playgroundAvatars ? 'Use your initials' : 'Default avatar';

  return (
    <details className="prejoin-avatar-picker">
      <summary>
        {avatar ? <img src={meetingAvatarSrc(avatar)} alt="" /> : <Avatar name={name} />}
        <span className="avatar-picker-label">
          <span>Avatar</span>
          <small>{avatar ? selectedCollection?.label : 'Optional'}</small>
        </span>
        <ChevronDown className="avatar-picker-chevron" size={16} />
      </summary>
      <fieldset disabled={disabled} aria-label="Meeting avatar">
        <CollectionPicker
          collections={collections}
          index={visibleIndex}
          onChange={setCollectionIndex}
          disabled={disabled}
        />
        <div key={visibleIndex} className="prejoin-avatar-options">
          <label title={initialsLabel}>
            <input
              type="radio"
              name={group}
              checked={!avatar}
              aria-label={initialsLabel}
              onChange={() => onChange(null)}
            />
            <span>
              <Avatar name={name} />
            </span>
          </label>
          {choices.map(({ id, label }) => (
            <label key={id} title={label}>
              <input
                type="radio"
                name={group}
                checked={avatar === id}
                aria-label={label}
                onChange={() => onChange(id)}
              />
              <span>
                <img src={meetingAvatarSrc(id)} alt="" width={48} height={48} loading="lazy" />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </details>
  );
}
