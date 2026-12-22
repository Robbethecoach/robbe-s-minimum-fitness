/**
 * Reads a run from a watch export (.fit, .gpx, .tcx, or the .zip Garmin gives) on the member's own device.
 * Only distance, time, average heart rate and the start are used; the file itself is never uploaded.
 */
export interface ImportedRun {
  km: number | null;
  seconds: number | null;
  avgHr: number | null;
  start: Date | null;
}

export class RunFileError extends Error {}
const NOT_A_RUN = 'This file is not a run. Pick the export of your run.';
const UNREADABLE = "We can't read this file. Export the run again as GPX, TCX or FIT.";
export const MAX_FILE_BYTES = 30 * 1024 * 1024;

const plausible = (r: ImportedRun): ImportedRun => ({
  km: r.km && r.km > 0 && r.km < 300 ? Math.round(r.km * 100) / 100 : null,
  seconds: r.seconds && r.seconds > 0 && r.seconds <= 172800 ? Math.round(r.seconds) : null,
  avgHr: r.avgHr && r.avgHr >= 40 && r.avgHr <= 230 ? Math.round(r.avgHr) : null,
  start: r.start && !Number.isNaN(r.start.getTime()) ? r.start : null,
});

// ── XML: GPX and TCX ────────────────────────────────────────────────────
/** All elements with this local name, whatever the namespace prefix (gpxtpx:hr, ns3:hr, …). */
const all = (el: Document | Element, name: string) => [...el.getElementsByTagNameNS('*', name)];
const num = (el: Element | undefined): number | null => {
  const n = el?.textContent?.trim() ? Number(el.textContent) : NaN;
  return Number.isFinite(n) ? n : null;
};

const metres = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
};

const parseGpx = (doc: Document): ImportedRun => {
  const type = all(doc, 'type')[0]?.textContent?.toLowerCase() ?? '';
  if (/cycl|bik|ride|swim/.test(type)) throw new RunFileError(NOT_A_RUN);
  let distance = 0;
  let seconds = 0;
  let start: Date | null = null;
  const hrs: number[] = [];
  for (const segment of all(doc, 'trkseg')) {
    let prev: { lat: number; lon: number; t: number | null } | null = null;
    for (const point of all(segment, 'trkpt')) {
      const time = all(point, 'time')[0]?.textContent;
      const p = { lat: Number(point.getAttribute('lat')), lon: Number(point.getAttribute('lon')), t: time ? Date.parse(time) : null };
      if (!start && p.t) start = new Date(p.t);
      const hr = num(all(point, 'hr')[0]);
      if (hr) hrs.push(hr);
      if (prev) {
        const d = metres(prev, p);
        distance += d;
        const dt = p.t != null && prev.t != null ? (p.t - prev.t) / 1000 : 0;
        // A minute or more without moving is a paused watch, not running.
        if (dt > 0 && !(dt >= 60 && d < 30)) seconds += dt;
      }
      prev = p;
    }
  }
  return { km: distance / 1000, seconds, avgHr: hrs.length ? hrs.reduce((a, b) => a + b, 0) / hrs.length : null, start };
};

const parseTcx = (doc: Document): ImportedRun => {
  const activities = all(doc, 'Activity');
  const run = activities.find((a) => a.getAttribute('Sport') === 'Running') ?? activities.find((a) => a.getAttribute('Sport') !== 'Biking');
  if (!run) throw new RunFileError(activities.length ? NOT_A_RUN : UNREADABLE);
  const child = (el: Element, name: string) => [...el.children].find((c) => c.localName === name);
  let distance = 0;
  let seconds = 0;
  let hrSum = 0;
  let hrTime = 0;
  const laps = all(run, 'Lap');
  for (const lap of laps) {
    const t = num(child(lap, 'TotalTimeSeconds')) ?? 0;
    distance += num(child(lap, 'DistanceMeters')) ?? 0;
    seconds += t;
    const hr = num(child(lap, 'AverageHeartRateBpm')?.children[0]);
    if (hr && t) { hrSum += hr * t; hrTime += t; }
  }
  const started = laps[0]?.getAttribute('StartTime') ?? all(run, 'Id')[0]?.textContent;
  return { km: distance / 1000, seconds, avgHr: hrTime ? hrSum / hrTime : null, start: started ? new Date(started) : null };
};

// ── FIT (binary) ────────────────────────────────────────────────────────
const FIT_EPOCH = 631065600; // 1989-12-31, in Unix seconds
const SESSION = 18;
interface FitDef { global: number; little: boolean; fields: { num: number; size: number }[]; size: number }

const parseFit = (buf: ArrayBuffer): ImportedRun => {
  const v = new DataView(buf);
  const sessions: Record<number, number>[] = [];
  const defs = new Map<number, FitDef>();
  let at = v.getUint8(0);
  const end = Math.min(buf.byteLength, at + v.getUint32(4, true));
  while (at < end) {
    const header = v.getUint8(at++);
    const compressed = (header & 0x80) !== 0;
    const local = compressed ? (header >> 5) & 3 : header & 15;
    if (!compressed && header & 0x40) {
      const little = v.getUint8(at + 1) === 0;
      const global = v.getUint16(at + 2, little);
      const count = v.getUint8(at + 4);
      at += 5;
      const fields = Array.from({ length: count }, (_, i) => ({ num: v.getUint8(at + i * 3), size: v.getUint8(at + i * 3 + 1) }));
      at += count * 3;
      let size = fields.reduce((s, f) => s + f.size, 0);
      if (header & 0x20) {
        const dev = v.getUint8(at++);
        for (let i = 0; i < dev; i++) size += v.getUint8(at + i * 3 + 1);
        at += dev * 3;
      }
      defs.set(local, { global, little, fields, size });
      continue;
    }
    const def = defs.get(local);
    if (!def) throw new RunFileError(UNREADABLE);
    if (def.global === SESSION) {
      const s: Record<number, number> = {};
      let p = at;
      for (const f of def.fields) {
        const value = f.size === 1 ? v.getUint8(p) : f.size === 2 ? v.getUint16(p, def.little) : f.size === 4 ? v.getUint32(p, def.little) : null;
        // All bits set = "no value".
        if (value !== null && value !== 2 ** (8 * f.size) - 1) s[f.num] = value;
        p += f.size;
      }
      sessions.push(s);
    }
    at += def.size;
  }
  // Session fields: 2 start, 5 sport (0 generic, 1 running, 11 walking, 17 hiking), 7/8 elapsed/timer time, 9 distance, 16 avg heart rate.
  const run = sessions.find((s) => s[5] === 1) ?? sessions.find((s) => s[5] === undefined || [0, 11, 17].includes(s[5]));
  if (!run) throw new RunFileError(sessions.length ? NOT_A_RUN : UNREADABLE);
  const time = run[8] ?? run[7];
  return {
    km: run[9] !== undefined ? run[9] / 100000 : null,
    seconds: time !== undefined ? time / 1000 : null,
    avgHr: run[16] ?? null,
    start: run[2] !== undefined ? new Date((run[2] + FIT_EPOCH) * 1000) : null,
  };
};

// ── ZIP (Garmin "Export original") ──────────────────────────────────────
const unzip = async (buf: ArrayBuffer): Promise<ArrayBuffer> => {
  const v = new DataView(buf);
  let eocd = buf.byteLength - 22;
  while (eocd >= 0 && v.getUint32(eocd, true) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new RunFileError(UNREADABLE);
  let at = v.getUint32(eocd + 16, true);
  for (let i = v.getUint16(eocd + 10, true); i > 0; i--) {
    const method = v.getUint16(at + 10, true);
    const size = v.getUint32(at + 20, true);
    const full = v.getUint32(at + 24, true);
    const nameLength = v.getUint16(at + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, at + 46, nameLength));
    const local = v.getUint32(at + 42, true);
    if (/\.(fit|gpx|tcx)$/i.test(name) && !name.startsWith('__MACOSX')) {
      if (full > MAX_FILE_BYTES) throw new RunFileError('This file is too big for one run.');
      const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const data = buf.slice(from, from + size);
      if (method === 0) return data;
      if (method !== 8 || typeof DecompressionStream === 'undefined') throw new RunFileError('Unzip the file first, then pick the file inside it.');
      const stream = new Response(data).body!.pipeThrough(new DecompressionStream('deflate-raw'));
      return new Response(stream).arrayBuffer();
    }
    at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  throw new RunFileError(UNREADABLE);
};

/** Recognises the file by its content, not its name: phones often rename exports. */
export const parseRunFile = async (buf: ArrayBuffer): Promise<ImportedRun> => {
  try {
    if (buf.byteLength > MAX_FILE_BYTES) throw new RunFileError('This file is too big for one run.');
    if (buf.byteLength < 14) throw new RunFileError(UNREADABLE);
    const v = new DataView(buf);
    if (v.getUint32(0, true) === 0x04034b50) return await parseRunFile(await unzip(buf));
    let run: ImportedRun;
    if (v.getUint32(8, false) === 0x2e464954) run = parseFit(buf); // ".FIT"
    else {
      const doc = new DOMParser().parseFromString(new TextDecoder().decode(buf).trim(), 'application/xml');
      const root = doc.documentElement?.localName;
      if (root === 'gpx') run = parseGpx(doc);
      else if (root === 'TrainingCenterDatabase') run = parseTcx(doc);
      else throw new RunFileError(UNREADABLE);
    }
    const ok = plausible(run);
    if (!ok.km && !ok.seconds) throw new RunFileError('There is no distance or time in this file.');
    return ok;
  } catch (e) {
    throw e instanceof RunFileError ? e : new RunFileError(UNREADABLE);
  }
};

/** 45:30 or 1:05:00, the way the time field reads it. */
export const clock = (seconds: number) => {
  const s = Math.round(seconds);
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};
