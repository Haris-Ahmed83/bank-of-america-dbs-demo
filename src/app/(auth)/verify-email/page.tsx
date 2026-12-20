import VerifyEmailClient from "@/components/VerifyEmailClient";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; send?: string }>;
}) {
  const params = await searchParams;
  return <VerifyEmailClient initialEmail={params.email || ""} autoSend={params.send === "1"} />;
}
