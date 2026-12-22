// Shown once, before data saved by V1 is upgraded (no Figma frame; built from the message screen). The
// data is still exactly as V1 saved it. The backup is offered, not forced: the person may update without it.
import { useState } from 'react';
import { Button, Card, DataNote } from '../../components/index.ts';
import type { WaitingUpgrade } from '../../app/AppData.tsx';
import { countsText, megabytes } from '../../app/backupText.ts';
import { longDateWithYear } from '../../app/dates.ts';
import { MessageScreen } from '../../app/Layout.tsx';
import { saveBackupFile } from '../../storage/index.ts';
import shared from '../screens.module.css';

type Saved = { kind: 'none' } | { kind: 'saved'; at: Date } | { kind: 'download-started' } | { kind: 'failed'; message: string };

const UNAVAILABLE = {
  'too-large': 'Your data is too large for a backup file that can be restored. The update still keeps everything on this device.',
  'future-dates': 'A backup can’t be made because some entries are dated later than today, perhaps because this device’s clock was wrong when you logged them. The update still keeps everything on this device.',
};

export function UpgradeScreen({ upgrade, save = saveBackupFile, now = () => new Date() }: { upgrade: WaitingUpgrade; save?: typeof saveBackupFile; now?: () => Date }) {
  const { check, changed, update } = upgrade;
  const { backup, dateRange } = check;
  const [saved, setSaved] = useState<Saved>({ kind: 'none' });
  const [busy, setBusy] = useState(false);
  const canSave = 'text' in backup;

  const saveBackup = async () => {
    if (!canSave) return;
    setBusy(true);
    const outcome = await save(backup.text, backup.fileName);
    if (outcome.status === 'saved') setSaved({ kind: 'saved', at: now() });
    else if (outcome.status === 'download-started') setSaved({ kind: 'download-started' });
    else if (outcome.status === 'failed') setSaved({ kind: 'failed', message: outcome.message });
    setBusy(false);
  };
  const start = async () => {
    setBusy(true);
    await update(saved.kind === 'saved' ? saved.at : null);
    // Still here only when the data changed in another tab: a backup saved before is out of date.
    setSaved({ kind: 'none' });
    setBusy(false);
  };
  const done = saved.kind === 'saved' || saved.kind === 'download-started';

  return (
    <MessageScreen title="Update your saved data">
      <p className={shared.cardMeta}>This version saves more nutrients with each food, so it needs to update the data on this device. Your entries, amounts and totals stay the same.</p>
      <Card padding="panel" gap={4} aria-label="Data on this device">
        <p className={shared.cardTitle}>{countsText(check.counts)}</p>
        {dateRange && (
          <p className={shared.cardMeta}>
            {longDateWithYear(dateRange.from)} to {longDateWithYear(dateRange.to)}
          </p>
        )}
      </Card>
      <DataNote tone="info">We checked a copy first: every entry updates without changes. Save a backup as well, in case you ever need it.</DataNote>
      {/* One live region, so each result is announced. */}
      <div role="status" className={shared.stackTight}>
        {changed && <DataNote tone="warning">Your data changed in another tab. Close the app’s other tabs, then save a new backup.</DataNote>}
        {!canSave && <DataNote tone="warning">{UNAVAILABLE[backup.unavailable]}</DataNote>}
        {saved.kind === 'saved' && <DataNote tone="success">Backup saved: {canSave ? backup.fileName : ''}</DataNote>}
        {saved.kind === 'download-started' && <DataNote tone="info">Download started: {canSave ? backup.fileName : ''}. Check that it finished before you update.</DataNote>}
        {saved.kind === 'failed' && <DataNote tone="warning">The backup was not saved: {saved.message} Your data is unchanged.</DataNote>}
      </div>
      {done || !canSave ? (
        <Button styleVariant="primary" label="Update now" busy={busy} onClick={() => void start()} />
      ) : (
        <>
          <Button styleVariant="primary" label={`Save backup (${megabytes(canSave ? backup.bytes : 0)})`} busy={busy} onClick={() => void saveBackup()} />
          <Button styleVariant="tertiary" label="Update without a backup" disabled={busy} onClick={() => void start()} />
        </>
      )}
      {done && <Button styleVariant="tertiary" label="Save backup again" disabled={busy} onClick={() => void saveBackup()} />}
    </MessageScreen>
  );
}
