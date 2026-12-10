import { useEffect, useId, useMemo, useState } from 'react';
import { findColleges, loadCollegeDirectory } from '../utils/collegeDirectory.js';

export function CollegePicker() {
  const listId = useId();
  const statusId = useId();
  const [value, setValue] = useState('');
  const [directory, setDirectory] = useState(null);
  const [status, setStatus] = useState('idle');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const canSearch = value.trim().length >= 2;
  const options = useMemo(() => directory && open ? findColleges(directory, value) : [], [directory, open, value]);
  const expanded = open && options.length > 0;
  const activeOption = expanded && options[activeIndex] ? `${listId}-${activeIndex}` : undefined;

  useEffect(() => {
    if (activeOption) document.getElementById(activeOption)?.scrollIntoView({ block: 'nearest' });
  }, [activeOption]);

  function showSuggestions(nextValue) {
    setOpen(true);
    if (nextValue.trim().length < 2 || directory || status === 'loading') return;

    setStatus('loading');
    loadCollegeDirectory().then((loadedDirectory) => {
      setDirectory(loadedDirectory);
      setStatus('ready');
    }, () => setStatus('error'));
  }

  function closeSuggestions() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function selectCollege(college) {
    setValue(college.name);
    closeSuggestions();
  }

  function handleKeyDown(event) {
    if (event.nativeEvent.isComposing) return;

    if (event.key === 'Escape' && open) {
      event.preventDefault();
      closeSuggestions();
    } else if (event.key === 'Enter' && expanded) {
      event.preventDefault();
      selectCollege(options[activeIndex] ?? options[0]);
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && canSearch) {
      event.preventDefault();
      showSuggestions(value);
      if (options.length) {
        const nextIndex = event.key === 'ArrowDown' ? activeIndex + 1 : activeIndex - 1;
        setActiveIndex(nextIndex < 0 ? options.length - 1 : nextIndex % options.length);
      } else {
        setActiveIndex(0);
      }
    }
  }

  let message = '';
  if (open && canSearch) {
    if (status === 'loading') message = 'Loading college suggestions…';
    if (status === 'error') message = 'Suggestions are unavailable. You can enter your college name.';
    if (status === 'ready' && !expanded) message = 'No matches. You can enter your college name.';
  }

  return (
    <div className="auth-field college-picker">
      <label htmlFor="college">College</label>
      <input id="college" name="college" role="combobox" autoComplete="off" maxLength={250}
        value={value} placeholder="Search by college or location" aria-autocomplete="list"
        aria-expanded={expanded} aria-controls={expanded ? listId : undefined}
        aria-activedescendant={activeOption} aria-describedby={statusId}
        onChange={(event) => {
          setValue(event.target.value);
          setActiveIndex(-1);
          showSuggestions(event.target.value);
        }}
        onFocus={() => showSuggestions(value)} onBlur={closeSuggestions} onKeyDown={handleKeyDown} />
      <p id={statusId} role="status" className={message ? 'college-picker-message' : 'sr-only'}>
        {message || (expanded ? `${options.length} suggestions available. Use the arrow keys to browse.` : '')}
      </p>
      {expanded && (
        <ul id={listId} className="college-picker-options" role="listbox" aria-label="College suggestions">
          {options.map((college, index) => (
            <li key={college.code} id={`${listId}-${index}`} role="option" aria-selected={activeIndex === index}
              onMouseDown={(event) => event.preventDefault()} onClick={() => selectCollege(college)}>
              <span>{college.name}</span>
              <small>{[college.location, college.code].filter(Boolean).join(' · ')}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
