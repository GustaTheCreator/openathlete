import { BadRequestException } from '@nestjs/common';

import { SPORT_TYPE } from '@openathlete/shared';

import { prepareManualFit } from './manual-fit-import';
import { prepareManualGpx } from './manual-gpx-import';
import { prepareManualTcx } from './manual-tcx-import';
import { FitParserStrategy } from './strategies/fit-parser.strategy';

export type FileFormat = 'FIT' | 'GPX' | 'TCX';
export type PreparedActivity =
  | ReturnType<typeof prepareManualFit>
  | ReturnType<typeof prepareManualGpx>
  | ReturnType<typeof prepareManualTcx>;

/** What crosses to the worker thread and back: an exception loses its class */
export type ParseRequest = {
  format: FileFormat;
  buffer: Uint8Array;
  sport?: SPORT_TYPE;
};
export type ParseAnswer =
  { ok: true; value: PreparedActivity } | { ok: false; code: string };

/** Validates and prepares a manual file; refuses it with its error code */
export async function prepareManualFile(
  format: FileFormat,
  buffer: Buffer,
  sport?: SPORT_TYPE,
): Promise<PreparedActivity> {
  try {
    if (format === 'GPX') return prepareManualGpx(buffer, sport);
    if (format === 'TCX') return prepareManualTcx(buffer, sport);
    return prepareManualFit(
      await new FitParserStrategy().parse(Uint8Array.from(buffer).buffer),
    );
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException(`${format}_INVALID`);
  }
}
