export type UserRole =
  | "admin"
  | "secretary"
  | "professional";

export type CurrentUser = {
  id: number;
  email: string;
  role: UserRole;
  active: boolean;
  created_at: string;
  updated_at: string;
};