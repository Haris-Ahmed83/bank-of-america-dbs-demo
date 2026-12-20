import { getCurrentUser } from "./auth";
import { redirect } from "next/navigation";
export async function requireUserPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return user;
}
export async function requireRolePage(roles: string[]) {
  const user = await requireUserPage();
  if (!roles.includes(user.role)) redirect('/dashboard');
  return user;
}
