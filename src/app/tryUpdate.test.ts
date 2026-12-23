import { expect, it } from 'vitest';
import { DATABASE_NAME } from '../storage/index.ts';
import { deletePreviewData, putV1Data, v1Data } from './tryUpdate.ts';

it('never touches the live database, and accepts only V1 backups', async () => {
  await expect(putV1Data(DATABASE_NAME, await v1Data({ kind: 'sample' }), new Date())).rejects.toThrow('Only a preview');
  await expect(deletePreviewData(DATABASE_NAME)).rejects.toThrow('Only a preview');
  for (const text of ['no', '{}', '{"app":"nutrition-app","format":2,"data":{"entries":[]}}']) await expect(v1Data({ kind: 'file', text })).rejects.toThrow('live app');
});
