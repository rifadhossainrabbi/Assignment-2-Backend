export type Role = 'attendee' | 'organizer';

export const USER_ROLE = {
  attendee: 'attendee',
  organizer: 'organizer',
} as const;

export const ROLES: readonly Role[] = [USER_ROLE.attendee, USER_ROLE.organizer];

export interface AuthUser {
  id: number;
  role: Role;
}
