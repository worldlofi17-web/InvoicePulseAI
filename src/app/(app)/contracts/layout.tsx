import { requireAuth } from "@/lib/auth";
import { redirect } from "next/navigation";
export default async function Guard({children}:{children:React.ReactNode}) {
  const {org} = await requireAuth().catch(()=>redirect("/login"));
  if (org.workspace === "simple") redirect("/invoices");
  return children;
}
