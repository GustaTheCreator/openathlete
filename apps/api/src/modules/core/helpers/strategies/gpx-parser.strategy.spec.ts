import { GpxParserStrategy } from './gpx-parser.strategy';

const point = (second: number, ele: string, hr: string) =>
  `<trkpt lat="40.${second}" lon="-8.0">${ele}<time>2020-01-02T09:00:0${second}Z</time>` +
  `<extensions>${hr}</extensions></trkpt>`;

describe('GpxParserStrategy sensor gaps', () => {
  it('keeps every series aligned with time when readings are missing', async () => {
    const gpx =
      '<?xml version="1.0"?><gpx version="1.1" creator="test"><trk><trkseg>' +
      point(0, '<ele>100</ele>', '<hr>120</hr>') +
      point(1, '', '') +
      point(2, '<ele>102</ele>', '<hr>122</hr>') +
      '</trkseg></trk></gpx>';
    const { stream } = await new GpxParserStrategy().parse(
      Uint8Array.from(Buffer.from(gpx)).buffer,
    );
    expect(stream.time).toEqual([0, 1, 2]);
    expect(stream.heartrate).toEqual([120, 0, 122]);
    expect(stream.altitude).toHaveLength(3);
    expect(stream.watts).toBeUndefined();
  });
});
