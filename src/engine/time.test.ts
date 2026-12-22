import { describe, expect, it } from 'vitest';
import {
  addLocalDays, epochMinutesToIso, formatHHMM, formatTime12h, formatTimeRange12h, getDeviceTimeZone,
  isLocalDate, isUtcIso, isoToEpochMinutes, localDateOf, localDateTimeToEpochMinutes, localDayLengthMinutes,
  localDayOfWeek, nowUtcIso, parseHHMM, toLocalParts,
} from './time';

describe('UTC ISO-8601, epoch-minute, and local-day time helpers (NFR-05)', () => {
  it('round-trips UTC ISO-8601 timestamps through epoch minutes and formats nowUtcIso', () => {
    const iso = '2026-12-21T03:00:00.000Z';
    expect(epochMinutesToIso(isoToEpochMinutes(iso))).toBe(iso);
    expect(isUtcIso('2026-12-21T03:00:00Z')).toBe(true);
    expect(nowUtcIso(new Date(0))).toBe('1970-01-01T00:00:00.000Z');
  });

  it.each([
    '2026-03-08T02:30:00',
    '2026-12-21T11:00:00+08:00',
    '2026-02-30T00:00:00Z',
  ])('rejects non-UTC or invalid ISO timestamp %s', (badIso) => {
    expect(isUtcIso(badIso)).toBe(false);
    expect(() => isoToEpochMinutes(badIso)).toThrow(RangeError);
  });

  it('parses and formats strict HH:MM values and rejects invalid inputs', () => {
    expect(parseHHMM('23:59')).toBe(1439);
    expect(formatHHMM(90)).toBe('01:30');
    for (const bad of ['24:00', '7:00', '12:60']) {
      expect(() => parseHHMM(bad)).toThrow(RangeError);
    }
    expect(() => formatHHMM(-1)).toThrow(RangeError);
    expect(() => formatHHMM(1440)).toThrow(RangeError);
    expect(() => epochMinutesToIso(1.5)).toThrow(RangeError);
  });

  it('formats HH:MM times and ranges into 12-hour AM/PM strings', () => {
    expect(formatTime12h('00:00')).toBe('12:00 AM');
    expect(formatTime12h('00:30')).toBe('12:30 AM');
    expect(formatTime12h('07:05')).toBe('7:05 AM');
    expect(formatTime12h('12:00')).toBe('12:00 PM');
    expect(formatTime12h('12:45')).toBe('12:45 PM');
    expect(formatTime12h('14:00')).toBe('2:00 PM');
    expect(formatTime12h('23:30')).toBe('11:30 PM');
    expect(formatTime12h('23:59')).toBe('11:59 PM');
    expect(formatTime12h('invalid')).toBe('invalid');
    expect(formatTimeRange12h('14:00', '15:30')).toBe('2:00 PM–3:30 PM');
    expect(formatTimeRange12h('10:00', '12:00', ' – ')).toBe('10:00 AM – 12:00 PM');
  });

  it('computes calendar day shifts and 0=Mon..6=Sun day_of_week', () => {
    expect(addLocalDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addLocalDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(isLocalDate('2026-02-28')).toBe(true);
    expect(isLocalDate('2026-02-29')).toBe(false);
    expect(localDayOfWeek('2026-12-21')).toBe(0);
    expect(localDayOfWeek('2026-12-27')).toBe(6);
  });

  it.each([
    ['America/New_York', '2026-03-08', '01:30', '2026-03-08T06:30:00.000Z'],
    ['America/New_York', '2026-03-08', '02:30', '2026-03-08T07:30:00.000Z'],
    ['America/New_York', '2026-03-08', '03:00', '2026-03-08T07:00:00.000Z'],
    ['America/New_York', '2026-11-01', '00:00', '2026-11-01T04:00:00.000Z'],
    ['America/New_York', '2026-11-01', '01:30', '2026-11-01T05:30:00.000Z'],
    ['America/New_York', '2026-11-01', '03:00', '2026-11-01T08:00:00.000Z'],
    ['Europe/London', '2026-03-29', '01:30', '2026-03-29T01:30:00.000Z'],
    ['Europe/London', '2026-10-25', '01:30', '2026-10-25T00:30:00.000Z'],
  ])('resolves %s %s %s to %s across DST boundaries', (tz, date, hhmm, expectedIso) => {
    expect(epochMinutesToIso(localDateTimeToEpochMinutes(date, hhmm, tz))).toBe(expectedIso);
  });

  it.each([
    ['America/New_York', '2026-03-08', 1380],
    ['America/New_York', '2026-11-01', 1500],
    ['Europe/London', '2026-03-29', 1380],
    ['Europe/London', '2026-10-25', 1500],
    ['Asia/Manila', '2026-12-21', 1440],
  ])('measures local day length in %s on %s as %i minutes', (tz, date, expected) => {
    expect(localDayLengthMinutes(date, tz)).toBe(expected);
  });

  it('converts UTC timestamps to local display parts across fall-back and date boundaries', () => {
    expect(toLocalParts('2026-11-01T05:30:00.000Z', 'America/New_York')).toEqual({
      date: '2026-11-01', time: '01:30', offsetMinutes: -240,
    });
    expect(toLocalParts('2026-11-01T06:30:00.000Z', 'America/New_York')).toEqual({
      date: '2026-11-01', time: '01:30', offsetMinutes: -300,
    });
    expect(toLocalParts('2026-12-21T16:30:00.000Z', 'Asia/Manila')).toEqual({
      date: '2026-12-22', time: '00:30', offsetMinutes: 480,
    });
    expect(localDateOf('2026-12-21T16:30:00.000Z', 'Asia/Manila')).toBe('2026-12-22');
  });

  it('keeps the rolling 72-hour window absolute across spring-forward', () => {
    const startMin = localDateTimeToEpochMinutes('2026-03-07', '18:00', 'America/New_York');
    expect(toLocalParts(epochMinutesToIso(startMin + 4320), 'America/New_York')).toEqual({
      date: '2026-03-10', time: '19:00', offsetMinutes: -240,
    });
  });

  it('returns device timezone and throws on invalid IANA zones', () => {
    expect(getDeviceTimeZone().length).toBeGreaterThan(0);
    expect(() => toLocalParts('2026-12-21T03:00:00.000Z', 'Mars/Olympus')).toThrow(RangeError);
  });
});
