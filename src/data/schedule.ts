/**
 * Supabase-ready mock data types and defaults for /dashboard/schedule.
 * Field names use snake_case to mirror future Postgres tables cleanly.
 * All records below are Sample data (local state only, no backend connected).
 */

export interface ElderScheduleProfileRow {
  id: string;
  full_name: string;
  phone_raw: string;
  preferred_language: string;
}

export interface MedicineScheduleRow {
  id: string;
  elder_id: string;
  medicine_name: string;
  call_times: string[]; // 24-hour "HH:MM" strings, e.g. ["08:00", "20:00"]
  note: string;
}

export interface ScheduleSnapshot {
  is_sample_data: boolean;
  elder: ElderScheduleProfileRow;
  medicines: MedicineScheduleRow[];
}

export const INITIAL_SCHEDULE_SNAPSHOT: ScheduleSnapshot = {
  is_sample_data: true,
  elder: {
    id: 'elder_001',
    full_name: 'Kamala Devi (Amma)',
    phone_raw: '+91 98765 43210',
    preferred_language: 'Hindi',
  },
  medicines: [
    {
      id: 'sched_001',
      elder_id: 'elder_001',
      medicine_name: 'Amlodipine 5 mg',
      call_times: ['08:00'],
      note: 'After breakfast',
    },
    {
      id: 'sched_002',
      elder_id: 'elder_001',
      medicine_name: 'Metformin 500 mg',
      call_times: ['13:30', '20:30'],
      note: 'After food with water',
    },
  ],
};

/**
 * Validates Indian mobile/phone numbers formatted with +91 (or 10 digits starting 6-9).
 * Returns normalized "+91 XXXXX XXXXX" string or null if invalid.
 */
export function validateIndiaPhone(input: string): string | null {
  const digitsOnly = input.replace(/\D/g, '');
  let national = '';

  if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
    national = digitsOnly.slice(2);
  } else if (digitsOnly.length === 10) {
    national = digitsOnly;
  } else {
    return null;
  }

  if (!/^[6-9]\d{9}$/.test(national)) {
    return null;
  }

  return `+91 ${national.slice(0, 5)} ${national.slice(5)}`;
}

export function formatTime12Hour(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const hour = Number(hStr);
  if (Number.isNaN(hour) || !mStr) return time24;
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${mStr} ${suffix}`;
}

export function countDailyCalls(medicines: MedicineScheduleRow[]): number {
  return medicines.reduce((sum, med) => sum + med.call_times.length, 0);
}
