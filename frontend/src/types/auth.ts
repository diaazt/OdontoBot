export type UserRole =
  | "admin"
  | "secretary"
  | "professional"
  | "patient";

export type CurrentUser = {
  id: number;
  email: string;
  role: UserRole;
  active: boolean;
  created_at: string;
  updated_at: string;
};