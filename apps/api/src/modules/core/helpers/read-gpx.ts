import { DOMParser } from 'xmldom-qsa';

export type GpxPoint = {
  latitude: number;
  longitude: number;
  elevation?: number;
  time?: Date;
  /** Sensors, by element name with its prefix */
  extensions?: Record<string, unknown>;
};
/** A track with the points of all its segments, or a route */
export type GpxTrack = { type?: string; points: GpxPoint[] };

const ELEMENT = 1;
const isText = (node: Node) => node.nodeType === 3 || node.nodeType === 4;

/** The child elements by name, in one pass: a point is read this way too */
function childrenByName(parent: Element): Map<string, Element[]> {
  const children = new Map<string, Element[]>();
  for (let node = parent.firstChild; node; node = node.nextSibling) {
    if (node.nodeType !== ELEMENT) continue;
    const same = children.get(node.nodeName);
    if (same) same.push(node as Element);
    else children.set(node.nodeName, [node as Element]);
  }
  return children;
}

const textOf = (elements: Element[] | undefined) =>
  elements?.[0].firstChild?.textContent ?? undefined;

function scalar(text: string): string | number {
  return text === '' || Number.isNaN(Number(text)) ? text : parseFloat(text);
}

/**
 * An element as an object: its attributes under `@name`, its children by
 * name (an array when repeated), and any text beside them under `#text`.
 */
function readFields(element: Element): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (let i = 0; i < element.attributes.length; i++) {
    const { name, value } = element.attributes[i];
    fields[`@${name}`] = scalar(value);
  }
  let text = '';
  for (let node = element.firstChild; node; node = node.nextSibling) {
    if (isText(node)) text += node.nodeValue;
    if (node.nodeType !== ELEMENT) continue;
    const value = readValue(node as Element);
    const existing = fields[node.nodeName];
    if (existing === undefined) fields[node.nodeName] = value;
    else if (Array.isArray(existing)) existing.push(value);
    else fields[node.nodeName] = [existing, value];
  }
  text = text.trim();
  if (text) fields['#text'] = scalar(text);
  return fields;
}

/** An element with only text is that text, or number */
function readValue(element: Element): unknown {
  const fields = readFields(element);
  const keys = Object.keys(fields);
  return keys.length === 1 && keys[0] === '#text' ? fields['#text'] : fields;
}

function readPoint(element: Element): GpxPoint {
  const children = childrenByName(element);
  const elevation = parseFloat(textOf(children.get('ele')) ?? '');
  const time = textOf(children.get('time'));
  const extensions = children.get('extensions')?.[0];
  return {
    latitude: parseFloat(element.getAttribute('lat') ?? ''),
    longitude: parseFloat(element.getAttribute('lon') ?? ''),
    ...(!Number.isNaN(elevation) && { elevation }),
    ...(time !== undefined && { time: new Date(time) }),
    ...(extensions && { extensions: readFields(extensions) }),
  };
}

function readTrack(
  children: Map<string, Element[]>,
  points: Element[],
): GpxTrack {
  const type = textOf(children.get('type'));
  return { ...(type !== undefined && { type }), points: points.map(readPoint) };
}

/** The tracks and routes of a GPX file; throws on XML that cannot be read */
export function readGpx(xml: string): {
  tracks: GpxTrack[];
  routes: GpxTrack[];
} {
  const document = new DOMParser().parseFromString(xml, 'text/xml') as
    Document | undefined;
  if (!document) throw new Error('Empty GPX file');
  // Null when nothing in the file is XML
  const root = document.documentElement as Element | null;
  const children = root ? childrenByName(root) : new Map<string, Element[]>();
  return {
    tracks: (children.get('trk') ?? []).map((track) => {
      const parts = childrenByName(track);
      return readTrack(
        parts,
        (parts.get('trkseg') ?? []).flatMap(
          (segment) => childrenByName(segment).get('trkpt') ?? [],
        ),
      );
    }),
    routes: (children.get('rte') ?? []).map((route) => {
      const parts = childrenByName(route);
      return readTrack(parts, parts.get('rtept') ?? []);
    }),
  };
}
