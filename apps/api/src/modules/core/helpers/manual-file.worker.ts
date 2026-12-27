import { parentPort } from 'node:worker_threads';

import {
  ParseAnswer,
  ParseRequest,
  prepareManualFile,
} from './prepare-manual-file';

// Runs in the thread started by ManualFileParserService
parentPort?.on('message', async ({ format, buffer, sport }: ParseRequest) => {
  let answer: ParseAnswer;
  try {
    const value = await prepareManualFile(format, Buffer.from(buffer), sport);
    answer = { ok: true, value };
  } catch (error) {
    answer = { ok: false, code: (error as Error).message };
  }
  parentPort?.postMessage(answer);
});
