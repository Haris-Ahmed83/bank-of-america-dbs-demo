import { prisma } from "./prisma";
export async function notify(userId: string, type: string, title: string, message: string) {
  return prisma.notification.create({ data: { userId, type, title, message, channel: "IN_APP", status: "SENT" } });
}
