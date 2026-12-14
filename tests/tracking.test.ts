import {it,expect,vi} from "vitest";
import {migrate} from "drizzle-orm/pglite/migrator";
import {db} from "@/db";
import {organizations,invoices} from "@/db/schema";
import {PATCH} from "@/app/api/tracker/route";
import {GET} from "@/app/api/contracts/route";
import {deliverDueAlerts} from "@/lib/reminders";
import {sendMail} from "@/lib/mailer";

vi.mock("@/db",async()=>{
  const {drizzle}=await import("drizzle-orm/pglite");
  const db=drizzle();
  return {db,pool:db.$client};
});
vi.mock("@/lib/auth",()=>({
  requireAuth:async()=>({org:{id:"a",workspace:"simple"},user:{id:"user"}}),
  logActivity:async()=>{}
}));
vi.mock("@/lib/mailer",()=>({sendMail:vi.fn()}));

it("locks simple accounts, isolates invoice updates and sends only one due reminder",async()=>{
  await migrate(db as unknown as Parameters<typeof migrate>[0],{migrationsFolder:"drizzle/postgresql"});
  expect((await GET()).status).toBe(403);
  await db.insert(organizations).values(["a","b"].map(id=>({id,slug:id,name:id,workspace:"simple"})));
  const rows=await db.insert(invoices).values(["a","b","a"].map((orgId,i)=>({
    orgId,supplierName:"Demo",invoiceNumber:"test"+i
  }))).returning();
  const save=(id:string,paid=false)=>PATCH(new Request("http://localhost/api/tracker",{method:"PATCH",body:JSON.stringify({
    id,version:1,paid,dueDate:"2020-01-01",alertEmail:"demo@example.com"
  })}));
  expect((await save(rows[1].id)).status).toBe(409);
  expect((await save(rows[0].id)).status).toBe(200);
  expect((await save(rows[2].id,true)).status).toBe(200);
  await deliverDueAlerts();
  await deliverDueAlerts();
  expect(sendMail).toHaveBeenCalledTimes(1);
  expect(sendMail).toHaveBeenCalledWith("a",expect.objectContaining({to:"demo@example.com"}));
});
