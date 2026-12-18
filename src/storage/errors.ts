// Typed storage errors. Screens show them; nothing is reported as saved unless its transaction committed.

export type StorageErrorCode =
  | 'Unavailable' // IndexedDB cannot be opened (blocked, private mode, disabled)
  | 'VersionTooNew' // the data was saved by a newer version of the app
  | 'UpgradeBlocked' // another tab keeps an older connection open
  | 'UpgradeFailed' // a schema upgrade failed; the old data is kept
  | 'QuotaExceeded' // the browser refused the write for lack of space
  | 'WriteFailed' // any other failed write (rolled back)
  | 'InvalidRecord' // a record failed validation before any write
  | 'ConflictingAction' // the action id was already used with a different payload
  | 'ExpiredAction' // a pending action older than the retry period: never replayed
  | 'StaleSession' // the data was replaced or deleted since this session started (restore, delete all)
  | 'StaleEdit' // the record changed in another tab since it was read
  | 'NotFound'
  | 'NotConfirmed' // a destructive operation without explicit confirmation
  | 'StaleRestore' // data changed between the restore preview or safety backup and the replacement
  | 'InvalidBackup'
  | 'BackupTooLarge';

export class StorageError extends Error {
  readonly code: StorageErrorCode;
  readonly details: readonly string[];
  constructor(code: StorageErrorCode, message: string, details: readonly string[] = [], options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'StorageError';
    this.code = code;
    this.details = details;
  }
}

/** Maps a failed IndexedDB or Dexie operation to a StorageError. StorageErrors pass through unchanged. */
export function toStorageError(e: unknown, operation: string): StorageError {
  if (e instanceof StorageError) return e;
  const names = errorNames(e);
  if (names.includes('QuotaExceededError')) {
    return new StorageError('QuotaExceeded', `${operation}: not enough storage space on this device`, [], { cause: e });
  }
  if (names.includes('InvalidStateError') || names.includes('MissingAPIError') || names.includes('OpenFailedError')) {
    return new StorageError('Unavailable', `${operation}: on-device storage is not available`, [], { cause: e });
  }
  return new StorageError('WriteFailed', `${operation} failed: ${e instanceof Error ? e.message : String(e)}`, [], { cause: e });
}

/** Dexie wraps native errors (`inner`) and reports several in one (`failures`); look at all of them. */
function errorNames(e: unknown, depth = 0): string[] {
  if (!e || typeof e !== 'object' || depth > 4) return [];
  const err = e as { name?: unknown; inner?: unknown; cause?: unknown; failures?: unknown };
  const names = typeof err.name === 'string' ? [err.name] : [];
  names.push(...errorNames(err.inner, depth + 1), ...errorNames(err.cause, depth + 1));
  if (Array.isArray(err.failures)) for (const f of err.failures) names.push(...errorNames(f, depth + 1));
  return names;
}
