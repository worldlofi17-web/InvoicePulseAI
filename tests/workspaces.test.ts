import {test,expect} from "vitest";
import {allowed,modeOf,paymentStatus,profiles} from "../src/lib/workspaces";

test("simple accounts only see invoicing tools",()=>{
  for(const path of ["/suppliers","/contracts","/system","/dashboard","/reports"]) expect(allowed("simple",path)).toBe(false);
  for(const path of ["/invoices/123","/settings","/findings","/tracker"]) expect(allowed("simple",path)).toBe(true);
});
test("industry templates have distinct billing units",()=>{
  expect(profiles.logistics.unit).toBe("trip");
  expect(profiles.healthcare.unit).toBe("visit");
  expect(modeOf("default")).toBe("default");
});
test("paid overrides due and delivery status",()=>{
  const inv={paid:false,dueDate:"2026-12-10",sentAt:new Date()};
  expect(paymentStatus(inv,"2026-12-09")).toBe("Sent");
  expect(paymentStatus(inv,"2026-12-10")).toBe("Due today");
  expect(paymentStatus(inv,"2026-12-11")).toBe("Overdue");
  expect(paymentStatus({...inv,paid:true},"2026-12-11")).toBe("Paid");
});
