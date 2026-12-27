import { PrayerName, PrayerSchedule, WeatherCondition, WeatherInfo } from './types';

// Dinoyo, Lowokwaru, Kota Malang coordinates
export const DINOYO_COORDS = {
  lat: -7.93765,
  lon: 112.60615,
};

export const PRAYER_ORDER: PrayerName[] = ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya'];

// Accurate typical Kemenag RI fallback schedule for Malang / Dinoyo (WIB)
export const FALLBACK_PRAYER_SCHEDULE: PrayerSchedule = {
  Subuh: '04:05',
  Dzuhur: '11:36',
  Ashar: '14:58',
  Maghrib: '17:47',
  Isya: '18:59',
};

const PRAYER_CACHE_KEY = 'warga_dinoyo_adzan_cache_v1';
const WEATHER_CACHE_KEY = 'warga_dinoyo_weather_cache_v1';

export interface DinoyoNow {
  minutes: number;
  hours: number;
  mins: number;
  seconds: number;
  dateKey: string;
  timeText: string;
}

/**
 * Returns the exact current local time in Dinoyo, Kota Malang (Asia/Jakarta, WIB / UTC+7),
 * regardless of the player's browser/device timezone.
 */
export function getDinoyoNow(nowMs: number = Date.now()): DinoyoNow {
  const date = new Date(nowMs);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const year = get('year');
  const month = get('month');
  const day = get('day');
  let hours = get('hour');
  if (hours === 24) hours = 0;
  const mins = get('minute');
  const seconds = get('second');
  const minutes = hours * 60 + mins;
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const timeText = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  return { minutes, hours, mins, seconds, dateKey, timeText };
}

export function parseHHMM(timeStr: string): number {
  const match = String(timeStr || '').match(/(\d{1,2}):(\d{2})/);
  if (!match) return -1;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  return h * 60 + m;
}

export function getNextAdzan(
  minutes: number,
  schedule: PrayerSchedule
): { name: PrayerName; timeStr: string; minutesUntil: number } {
  for (const name of PRAYER_ORDER) {
    const pm = parseHHMM(schedule[name]);
    if (pm > minutes) {
      return { name, timeStr: schedule[name], minutesUntil: pm - minutes };
    }
  }
  const subuhM = parseHHMM(schedule.Subuh);
  return {
    name: 'Subuh',
    timeStr: schedule.Subuh,
    minutesUntil: Math.max(0, 24 * 60 - minutes + (subuhM >= 0 ? subuhM : 245)),
  };
}

export function getMatchingAdzan(minutes: number, schedule: PrayerSchedule): PrayerName | null {
  for (const name of PRAYER_ORDER) {
    const pm = parseHHMM(schedule[name]);
    if (pm >= 0 && pm === minutes) return name;
  }
  return null;
}

function cleanTiming(raw: unknown, fallback: string): string {
  const s = String(raw ?? '').trim();
  const match = s.match(/(\d{1,2}):(\d{2})/);
  if (!match) return fallback;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export async function fetchDinoyoPrayerSchedule(): Promise<PrayerSchedule> {
  const { dateKey } = getDinoyoNow();
  try {
    const rawCache = localStorage.getItem(PRAYER_CACHE_KEY);
    if (rawCache) {
      const parsed = JSON.parse(rawCache) as { dateKey?: string; schedule?: PrayerSchedule };
      if (parsed.dateKey === dateKey && parsed.schedule?.Subuh && parsed.schedule?.Maghrib) {
        return parsed.schedule;
      }
    }
  } catch {
    // ignore storage errors
  }

  try {
    const url = `https://api.aladhan.com/v1/timings?latitude=${DINOYO_COORDS.lat}&longitude=${DINOYO_COORDS.lon}&method=20`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error('adzan fetch failed');
    const json = (await res.json()) as { data?: { timings?: Record<string, string> } };
    const t = json?.data?.timings;
    if (!t) throw new Error('missing timings');
    const schedule: PrayerSchedule = {
      Subuh: cleanTiming(t.Fajr, FALLBACK_PRAYER_SCHEDULE.Subuh),
      Dzuhur: cleanTiming(t.Dhuhr, FALLBACK_PRAYER_SCHEDULE.Dzuhur),
      Ashar: cleanTiming(t.Asr, FALLBACK_PRAYER_SCHEDULE.Ashar),
      Maghrib: cleanTiming(t.Maghrib, FALLBACK_PRAYER_SCHEDULE.Maghrib),
      Isya: cleanTiming(t.Isha, FALLBACK_PRAYER_SCHEDULE.Isya),
    };
    try {
      localStorage.setItem(PRAYER_CACHE_KEY, JSON.stringify({ dateKey, schedule }));
    } catch {
      // ignore
    }
    return schedule;
  } catch {
    return FALLBACK_PRAYER_SCHEDULE;
  }
}

export function classifyWmoWeather(
  code: number,
  rainMm: number,
  precipitationMm: number,
  cloudCover: number
): { condition: WeatherCondition; label: string } {
  const isStorm = code === 95 || code === 96 || code === 99;
  const isHeavyRain = code === 65 || code === 67 || code === 82 || rainMm >= 2.5 || precipitationMm >= 3.0;
  const isRain =
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    rainMm > 0.05 ||
    precipitationMm > 0.1;

  if (isStorm) return { condition: 'deras', label: 'Hujan Petir' };
  if (isHeavyRain) return { condition: 'deras', label: 'Hujan Deras' };
  if (code >= 51 && code <= 57 && rainMm < 0.8) return { condition: 'hujan', label: 'Gerimis' };
  if (isRain) return { condition: 'hujan', label: 'Hujan' };
  if (code === 45 || code === 48) return { condition: 'mendung', label: 'Berkabut' };
  if (code === 3 || cloudCover >= 75) return { condition: 'mendung', label: 'Mendung' };
  if (code === 2 || cloudCover >= 45) return { condition: 'mendung', label: 'Berawan' };
  if (code === 1) return { condition: 'cerah', label: 'Cerah Berawan' };
  return { condition: 'cerah', label: 'Cerah' };
}

export const FALLBACK_WEATHER: WeatherInfo = {
  condition: 'cerah',
  label: 'Cerah Berawan',
  tempC: 27,
  humidity: 72,
  cloudCover: 35,
  rainMm: 0,
  windKmh: 8,
  weatherCode: 1,
  updatedAt: 0,
  live: false,
};

export async function fetchDinoyoWeather(): Promise<WeatherInfo> {
  try {
    const rawCache = localStorage.getItem(WEATHER_CACHE_KEY);
    if (rawCache) {
      const cached = JSON.parse(rawCache) as WeatherInfo;
      if (cached && typeof cached.updatedAt === 'number' && Date.now() - cached.updatedAt < 5 * 60 * 1000) {
        return cached;
      }
    }
  } catch {
    // ignore
  }

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${DINOYO_COORDS.lat}&longitude=${DINOYO_COORDS.lon}` +
      `&current=temperature_2m,relative_humidity_2m,weather_code,precipitation,rain,cloud_cover,wind_speed_10m` +
      `&timezone=Asia%2FJakarta`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error('weather fetch failed');
    const json = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        weather_code?: number;
        precipitation?: number;
        rain?: number;
        cloud_cover?: number;
        wind_speed_10m?: number;
      };
    };
    const cur = json?.current;
    if (!cur) throw new Error('missing current weather');

    const weatherCode = Number(cur.weather_code ?? 0);
    const rainMm = Number(cur.rain ?? 0);
    const precipitationMm = Number(cur.precipitation ?? 0);
    const cloudCover = Number(cur.cloud_cover ?? 0);
    const { condition, label } = classifyWmoWeather(weatherCode, rainMm, precipitationMm, cloudCover);

    const info: WeatherInfo = {
      condition,
      label,
      tempC: Math.round(Number(cur.temperature_2m ?? 27)),
      humidity: Math.round(Number(cur.relative_humidity_2m ?? 72)),
      cloudCover: Math.round(cloudCover),
      rainMm,
      windKmh: Math.round(Number(cur.wind_speed_10m ?? 6)),
      weatherCode,
      updatedAt: Date.now(),
      live: true,
    };

    try {
      localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(info));
    } catch {
      // ignore
    }
    return info;
  } catch {
    return { ...FALLBACK_WEATHER, updatedAt: Date.now() };
  }
}
