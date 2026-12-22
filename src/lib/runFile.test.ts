import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { clock, parseRunFile } from './runFile';

// The .fit files were written with Garmin's own FIT SDK.
const fixture = (name: string) => new Uint8Array(readFileSync(join(__dirname, '__fixtures__', name))).buffer as ArrayBuffer;
const text = (s: string) => new Uint8Array(new TextEncoder().encode(s)).buffer as ArrayBuffer;

/** Points 1 s apart going north; 0.0001° latitude is about 11.12 m. */
const points = (n: number, from: string, lat0: number, hr = 150) =>
  Array.from({ length: n }, (_, i) => `<trkpt lat="${(lat0 + i * 0.00003).toFixed(6)}" lon="3.72"><time>${new Date(Date.parse(from) + i * 1000).toISOString()}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`).join('');
const gpx = (body: string, type = 'running') => text(`<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><metadata><time>2026-12-20T08:00:00Z</time></metadata><trk><type>${type}</type>${body}</trk></gpx>`);
const tcx = (sport: string) => text(`<?xml version="1.0"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="${sport}"><Id>2026-12-20T09:00:00Z</Id>
<Lap StartTime="2026-12-20T09:00:00Z"><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>2000</DistanceMeters><AverageHeartRateBpm><Value>140</Value></AverageHeartRateBpm><Track><Trackpoint><DistanceMeters>1999</DistanceMeters></Trackpoint></Track></Lap>
<Lap StartTime="2026-12-20T09:10:00Z"><TotalTimeSeconds>1200</TotalTimeSeconds><DistanceMeters>4500</DistanceMeters><AverageHeartRateBpm><Value>155</Value></AverageHeartRateBpm></Lap></Activity></Activities></TrainingCenterDatabase>`);

const run = { km: 8.12, seconds: 2730, avgHr: 151, start: new Date('2026-12-20T09:00:00Z') };

describe('parseRunFile', () => {
  it('reads a FIT file, a zipped one, and the run out of a multisport file', async () => {
    expect(await parseRunFile(fixture('run.fit'))).toEqual(run);
    expect(await parseRunFile(fixture('run.zip'))).toEqual(run);
    expect(await parseRunFile(fixture('multi.fit'))).toEqual(run);
  });
  it('adds up TCX laps and weighs the heart rate by time', async () => {
    expect(await parseRunFile(tcx('Running'))).toEqual({ km: 6.5, seconds: 1800, avgHr: 150, start: new Date('2026-12-20T09:00:00Z') });
  });
  it('measures a GPX track and leaves pauses out', async () => {
    const one = points(301, '2026-12-20T09:00:00Z', 51);
    // The watch stood still for 10 minutes, then went on from the same spot.
    const two = points(301, '2026-12-20T09:15:00Z', 51 + 300 * 0.00003);
    const r = await parseRunFile(gpx(`<trkseg>${one}${two}</trkseg>`));
    expect(r.seconds).toBe(600);
    expect(r.km).toBeCloseTo(2.0, 1);
    expect(r.avgHr).toBe(150);
    expect(r.start).toEqual(new Date('2026-12-20T09:00:00Z'));
  });
  it('refuses rides, other files and broken files with a clear message', async () => {
    await expect(parseRunFile(fixture('ride.fit'))).rejects.toThrow('not a run');
    await expect(parseRunFile(tcx('Biking'))).rejects.toThrow('not a run');
    await expect(parseRunFile(gpx('<trkseg></trkseg>', 'cycling'))).rejects.toThrow('not a run');
    await expect(parseRunFile(gpx('<trkseg></trkseg>'))).rejects.toThrow('no distance or time');
    await expect(parseRunFile(text('just some text, no run in here'))).rejects.toThrow("can't read");
    await expect(parseRunFile(fixture('run.fit').slice(0, 200))).rejects.toThrow();
    await expect(parseRunFile(new ArrayBuffer(0))).rejects.toThrow("can't read");
  });
  it('writes the time the way the form reads it', () => {
    expect(clock(2730)).toBe('45:30');
    expect(clock(3900)).toBe('1:05:00');
  });
});
