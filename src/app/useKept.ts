// Small view choices kept while this tab is open (which meal cards are open, for example), so coming
// back to a screen shows it as it was left. Never stored with the person's data.
import { useCallback, useState } from 'react';

const PREFIX = 'nutrition-app:view:';

function read<T>(name: string, otherwise: T): T {
  try {
    const raw = window.sessionStorage.getItem(PREFIX + name);
    return raw === null ? otherwise : (JSON.parse(raw) as T);
  } catch {
    return otherwise;
  }
}

/** Like useState, remembered under `name` in this tab. Another name starts from what is kept under that name. */
export function useKept<T>(name: string, initial: T): [T, (value: T) => void] {
  const [state, setState] = useState(() => ({ name, value: read(name, initial) }));
  const value = state.name === name ? state.value : read(name, initial);
  const set = useCallback(
    (next: T) => {
      setState({ name, value: next });
      try {
        window.sessionStorage.setItem(PREFIX + name, JSON.stringify(next));
      } catch {
        // The choice still holds until the screen is left.
      }
    },
    [name],
  );
  return [value, set];
}
