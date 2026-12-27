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

describe('GpxParserStrategy files', () => {
  const parse = (body: string, start = '<?xml version="1.0"?>') =>
    new GpxParserStrategy().parse(
      Uint8Array.from(
        Buffer.from(`${start}<gpx version="1.1" creator="test">${body}</gpx>`),
      ).buffer,
    );
  const points = point(0, '', '<hr>120</hr>') + point(1, '', '<hr>121</hr>');

  it('reads every segment of the first track only', async () => {
    const { stream } = await parse(
      `<trk><trkseg>${points}</trkseg><trkseg>${point(2, '', '<hr>122</hr>')}</trkseg></trk>` +
        `<trk><trkseg>${points}</trkseg></trk>`,
    );
    expect(stream.time).toEqual([0, 1, 2]);
    expect(stream.heartrate).toEqual([120, 121, 122]);
  });

  it('reads gpxtpx sensors, and none under another prefix', async () => {
    const track = (ns: string) =>
      `<trk><trkseg>${point(0, '', `<${ns}:TrackPointExtension><${ns}:hr>120</${ns}:hr><${ns}:cad>80</${ns}:cad></${ns}:TrackPointExtension>`)}</trkseg></trk>`;
    const { stream } = await parse(track('gpxtpx'));
    expect(stream.heartrate).toEqual([120]);
    expect(stream.cadence).toEqual([80]);
    // Recorded as it is: manual imports read any prefix, providers' do not
    expect((await parse(track('ns3'))).stream.heartrate).toBeUndefined();
  });

  it('gives a point without a time the time before it', async () => {
    const { stream } = await parse(
      `<trk><trkseg>${point(0, '', '')}<trkpt lat="40.5" lon="-8"/>${point(2, '', '')}</trkseg></trk>`,
    );
    expect(stream.time).toEqual([0, 0, 2]);
    expect(stream.latlng).toHaveLength(3);
  });

  it('falls back to a route, and reads nothing from an empty file', async () => {
    const { stream } = await parse(
      '<rte><rtept lat="40" lon="-8"/><rtept lat="40.1" lon="-8"/></rte>',
    );
    expect(stream.latlng).toEqual([
      [40, -8],
      [40.1, -8],
    ]);
    expect(await parse('')).toEqual({ stream: {} });
  });

  it('reads a file with a byte order mark and accented text', async () => {
    const { stream } = await parse(
      `<trk><name>São João</name><trkseg>${points}</trkseg></trk>`,
      '\uFEFF<?xml version="1.0"?>',
    );
    expect(stream.time).toEqual([0, 1]);
  });
});
