import { useReducer } from 'react';

interface History<T> {
  past: T[];
  present: T;
  future: T[];
  /** Perubahan berurutan dengan kunci sama (mis. mengetik di satu kolom) dihitung sebagai satu langkah. */
  key?: string;
}

type Action<T> = { type: 'commit'; next: T; key?: string } | { type: 'undo' } | { type: 'redo' };

const LIMIT = 100;

export function historyReducer<T>(state: History<T>, action: Action<T>): History<T> {
  const { past, present, future } = state;
  switch (action.type) {
    case 'commit':
      if (action.next === present) return state;
      if (action.key && action.key === state.key) return { ...state, present: action.next, future: [] };
      return { past: [...past, present].slice(-LIMIT), present: action.next, future: [], key: action.key };
    case 'undo':
      return past.length
        ? { past: past.slice(0, -1), present: past[past.length - 1], future: [present, ...future] }
        : state;
    case 'redo':
      return future.length ? { past: [...past, present], present: future[0], future: future.slice(1) } : state;
  }
}

/** Nilai dengan urungkan dan ulangi. */
export function useHistory<T>(initial: T) {
  const [state, dispatch] = useReducer(historyReducer<T>, { past: [], present: initial, future: [] });
  return {
    present: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    commit: (next: T, key?: string) => dispatch({ type: 'commit', next, key }),
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
  };
}
