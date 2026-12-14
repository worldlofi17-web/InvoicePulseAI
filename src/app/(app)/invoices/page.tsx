import {getCurrentUser} from "@/lib/auth";
import {redirect} from "next/navigation";
import {modeOf} from "@/lib/workspaces";
import InvoiceList from "@/components/invoice-list";
export default async function InvoicesPage(){
  const cur=await getCurrentUser();
  if (!cur?.org) redirect("/login");
  return <InvoiceList mode={modeOf(cur.org.workspace)} company={cur.org.name} gstin={cur.org.gstin||""}/>;
}
