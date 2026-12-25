/**
 * Supabase-ready mock data types and defaults for /dashboard/family.
 * Field names use snake_case to mirror future Postgres tables cleanly.
 * All records below are Sample data (UI state only, no backend connected).
 */

export type MemberNotificationStatus = 'enabled' | 'pending' | 'blocked';
export type DeviceNotificationState = 'default' | 'allowed' | 'blocked' | 'unsupported';
export type FamilyFilter = 'all' | 'problem_alerts' | 'no_answer_alerts';
export type FamilyViewMode = 'default' | 'loading' | 'empty' | 'no_results' | 'error';

export interface FamilyMemberRow {
  id: string;
  elder_id: string;
  full_name: string;
  relation: string;
  phone_raw: string;
  notification_status: MemberNotificationStatus;
  problem_alerts_enabled: boolean;
  no_answer_alerts_enabled: boolean;
}

export const INITIAL_FAMILY_MEMBERS: FamilyMemberRow[] = [
  {
    id: 'fam_001',
    elder_id: 'elder_001',
    full_name: 'Rohan Sharma',
    relation: 'Son',
    phone_raw: '+91 98111 22334',
    notification_status: 'enabled',
    problem_alerts_enabled: true,
    no_answer_alerts_enabled: true,
  },
  {
    id: 'fam_002',
    elder_id: 'elder_001',
    full_name: 'Meera Nair',
    relation: 'Daughter',
    phone_raw: '+91 98450 67123',
    notification_status: 'pending',
    problem_alerts_enabled: true,
    no_answer_alerts_enabled: false,
  },
  {
    id: 'fam_003',
    elder_id: 'elder_001',
    full_name: 'Anil Sharma',
    relation: 'Brother',
    phone_raw: '+91 97170 44890',
    notification_status: 'blocked',
    problem_alerts_enabled: false,
    no_answer_alerts_enabled: true,
  },
];

export const RELATION_SUGGESTIONS = [
  'Son',
  'Daughter',
  'Spouse',
  'Brother',
  'Sister',
  'Caregiver',
];
