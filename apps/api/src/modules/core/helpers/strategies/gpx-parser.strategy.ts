import { ActivityStream } from '@openathlete/shared';

import {
  ActivityParseResult,
  ActivityParser,
} from '../activity-parser.interface';
import {
  calculateDistance,
  fillGaps,
  getFromExtensions,
  toNumber,
  toTimestamp,
} from '../activity-parser.utils';
import { readGpx } from '../read-gpx';

export class GpxParserStrategy implements ActivityParser {
  private readonly supportedMimeTypes = [
    'application/gpx+xml',
    'application/xml',
    'text/xml',
    'application/gpx',
  ];

  canHandle(mimetype: string): boolean {
    const normalizedMimeType = mimetype.toLowerCase().trim();
    return this.supportedMimeTypes.some((type) =>
      normalizedMimeType.includes(type),
    );
  }

  async parse(fileBuffer: ArrayBuffer): Promise<ActivityParseResult> {
    const xml = Buffer.from(fileBuffer).toString('utf-8');
    const { tracks, routes } = readGpx(xml);
    const points = (tracks[0] ?? routes[0])?.points ?? [];

    if (!points.length) {
      return { stream: {} };
    }

    const time: number[] = [];
    const latlng: number[][] = [];
    const altitude: (number | null)[] = [];
    const heartrate: (number | null)[] = [];
    const cadence: (number | null)[] = [];
    const watts: (number | null)[] = [];
    const distance: number[] = [];

    const startTimestamp = toTimestamp(points[0]?.time);
    let previousLat: number | null = null;
    let previousLon: number | null = null;
    let cumulativeDistance = 0;

    for (const point of points) {
      const lat = toNumber(point.latitude);
      const lon = toNumber(point.longitude);
      const timestamp = toTimestamp(point.time);

      if (startTimestamp !== null && timestamp !== null) {
        time.push(Math.max(0, (timestamp - startTimestamp) / 1000));
      } else if (time.length) {
        time.push(time[time.length - 1]);
      } else {
        time.push(0);
      }

      if (lat !== null && lon !== null) {
        if (previousLat !== null && previousLon !== null) {
          cumulativeDistance += calculateDistance(
            previousLat,
            previousLon,
            lat,
            lon,
          );
        }

        latlng.push([lat, lon]);
        distance.push(cumulativeDistance);
        previousLat = lat;
        previousLon = lon;
      } else if (distance.length) {
        distance.push(distance[distance.length - 1]);
      }

      const alt = toNumber(point.elevation);
      altitude.push(alt);

      const hr = getFromExtensions(point.extensions, ['gpxtpx:hr', 'hr']);
      heartrate.push(hr);

      const cad = getFromExtensions(point.extensions, [
        'gpxtpx:cad',
        'cad',
        'cadence',
      ]);
      cadence.push(cad);

      const power = getFromExtensions(point.extensions, [
        'power',
        'gpxtpx:power',
      ]);
      watts.push(power);
    }

    const stream: ActivityStream = {};

    if (time.length) {
      stream.time = time;
    }
    if (latlng.length) {
      stream.latlng = latlng;
    }
    // A sample without a reading keeps its place, so every series stays aligned
    // with time. 0 is how the app marks a sensor that did not read.
    const channels = {
      altitude: fillGaps(altitude),
      heartrate: fillGaps(heartrate, 0),
      cadence: fillGaps(cadence, 0),
      watts: fillGaps(watts, 0),
    };
    for (const [key, values] of Object.entries(channels)) {
      if (values) stream[key as keyof typeof channels] = values;
    }
    if (distance.length) {
      stream.distance = distance;
    }

    return { stream };
  }
}
