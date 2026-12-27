import { Worker } from 'node:worker_threads';

import { BadRequestException } from '@nestjs/common';

import { ManualFileParserService } from './manual-file-parser.service';

// The compiled worker does not exist under Jest: this one answers with the
// thread it runs in, and what the file's text asks for
jest.mock('@garmin/fitsdk', () => ({}));
const STUB = `
const { parentPort, threadId } = require('node:worker_threads');
parentPort.on('message', ({ format, buffer }) => {
  const text = Buffer.from(buffer).toString();
  if (text === 'hang') while (true);
  if (text === 'crash') throw new Error('boom');
  if (text === 'memory') { const all = []; while (true) all.push(new Array(1e5).fill(all.length)); }
  if (text === 'refuse') return parentPort.postMessage({ ok: false, code: format + '_NO_TIME' });
  parentPort.postMessage({ ok: true, value: { text, threadId } });
});`;

class TestParser extends ManualFileParserService {
  protected override readonly timeoutMs = 1500;
  started = 0;
  protected override createWorker() {
    this.started += 1;
    return new Worker(STUB, {
      eval: true,
      resourceLimits: { maxOldGenerationSizeMb: 32 },
    });
  }
}

describe('ManualFileParserService', () => {
  let parser: TestParser;
  const parse = (text: string) =>
    parser.parse('GPX', Buffer.from(text)) as unknown as Promise<{
      text: string;
      threadId: number;
    }>;

  beforeEach(() => {
    parser = new TestParser();
    jest.spyOn(parser['logger'], 'error').mockImplementation(() => undefined);
  });
  afterEach(() => parser.onModuleDestroy());

  it('answers two imports at once, in turn, from one worker', async () => {
    expect(parser.started).toBe(0);
    const [a, b] = await Promise.all([parse('a'), parse('b')]);
    expect([a.text, b.text]).toEqual(['a', 'b']);
    expect(a.threadId).toBe(b.threadId);
    expect(parser.started).toBe(1);
  });

  it('refuses a file with the code of the worker, and keeps the worker', async () => {
    const refused = parse('refuse');
    await expect(refused).rejects.toBeInstanceOf(BadRequestException);
    await expect(refused).rejects.toThrow('GPX_NO_TIME');
    await parse('next');
    expect(parser.started).toBe(1);
  });

  it.each(['hang', 'memory'])(
    'answers GPX_LIMIT to a file that would %s, then starts again',
    async (text) => {
      const [refused, next] = await Promise.allSettled([
        parse(text),
        parse('next'),
      ]);
      expect(refused).toMatchObject({
        status: 'rejected',
        reason: { message: 'GPX_LIMIT', status: 400 },
      });
      expect(next).toMatchObject({ value: { text: 'next' } });
      expect(parser.started).toBe(2);
    },
  );

  it('fails a crash as a server error, then starts again', async () => {
    const crashed = parse('crash');
    await expect(crashed).rejects.toThrow('boom');
    await expect(crashed).rejects.not.toBeInstanceOf(BadRequestException);
    expect((await parse('next')).text).toBe('next');
  });
});
