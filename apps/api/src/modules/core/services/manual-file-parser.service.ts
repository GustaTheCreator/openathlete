import { join } from 'node:path';
import { Worker } from 'node:worker_threads';

import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleDestroy,
} from '@nestjs/common';

import { SPORT_TYPE } from '@openathlete/shared';

import {
  FileFormat,
  ParseAnswer,
  ParseRequest,
  PreparedActivity,
} from '../helpers/prepare-manual-file';

/**
 * Parses manual files in a worker thread, so a large one does not keep the
 * API from answering anyone else. One worker, started by the first import and
 * reused; imports wait their turn.
 * shortcut: a slow file delays the ones behind it by up to 30 s each, add
 * workers if that happens in practice.
 */
@Injectable()
export class ManualFileParserService implements OnModuleDestroy {
  private readonly logger = new Logger(ManualFileParserService.name);
  protected readonly timeoutMs: number = 30_000;
  private worker: Worker | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  parse(
    format: FileFormat,
    buffer: Buffer,
    sport?: SPORT_TYPE,
  ): Promise<PreparedActivity> {
    const result = this.queue.then(() => this.run({ format, buffer, sport }));
    this.queue = result.catch(() => undefined);
    return result;
  }

  async onModuleDestroy() {
    await this.worker?.terminate();
  }

  protected createWorker(): Worker {
    return new Worker(join(__dirname, '../helpers/manual-file.worker.js'), {
      // The largest file allowed needs between 384 and 512 MB. Without a
      // bound, a hostile one could take the API down with it.
      resourceLimits: { maxOldGenerationSizeMb: 512 },
    });
  }

  private start(): Worker {
    const worker = this.createWorker();
    // An idle worker must not keep a stopping process alive
    worker.unref();
    // Always listened to: an unhandled error event would end the API
    worker.on('error', (error) =>
      this.logger.error(`File parser stopped: ${error.message}`),
    );
    worker.on('exit', () => {
      if (this.worker === worker) this.worker = null;
    });
    return worker;
  }

  private run(request: ParseRequest): Promise<PreparedActivity> {
    const worker = (this.worker ??= this.start());
    return new Promise((resolve, reject) => {
      const settle = (finish: () => void) => {
        clearTimeout(timer);
        worker.off('message', onMessage);
        worker.off('error', onError);
        worker.off('exit', onExit);
        finish();
      };
      const drop = (error: Error) =>
        settle(() => {
          if (this.worker === worker) this.worker = null;
          void worker.terminate();
          reject(error);
        });
      const tooLarge = () => new BadRequestException(`${request.format}_LIMIT`);
      const onMessage = (answer: ParseAnswer) =>
        settle(() =>
          answer.ok
            ? resolve(answer.value)
            : reject(new BadRequestException(answer.code)),
        );
      const onError = (error: Error & { code?: string }) =>
        drop(error.code === 'ERR_WORKER_OUT_OF_MEMORY' ? tooLarge() : error);
      const onExit = () => drop(new Error('The file parser stopped'));
      const timer = setTimeout(() => drop(tooLarge()), this.timeoutMs);
      worker.on('message', onMessage);
      worker.on('error', onError);
      worker.on('exit', onExit);
      worker.postMessage(request);
    });
  }
}
