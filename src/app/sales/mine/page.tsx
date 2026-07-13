import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import PageHeader from "@/components/page-header";
import MineClient from "./mine-client";

export default async function MySalesPage() {
  const me = await getCurrentProfile();
  if (!me) redirect("/login");

  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-8">
      <PageHeader title="내 판매 내역" subtitle="내가 등록한 판매 확인·수정·삭제 (금액은 비공개)" />
      <MineClient />
    </main>
  );
}
