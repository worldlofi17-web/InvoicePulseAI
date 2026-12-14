export const modes = ["simple","logistics","healthcare","default"] as const;
export type Mode = typeof modes[number];
export const profiles = {
  simple: {name:"Simple invoicing", hint:"Create, send and track invoices. Catch errors and set email reminders.", reference:"Reference", unit:"pcs", items:["Services","Products"]},
  logistics: {name:"Logistics", hint:"Track shipments, freight charges and carrier rates.", reference:"LR / shipment ID", unit:"trip", items:["Freight","Loading","Fuel surcharge","Detention"]},
  healthcare: {name:"Healthcare", hint:"Bill consultations, tests and procedures by visit reference.", reference:"Visit / claim ID", unit:"visit", items:["Consultation","Lab test","Procedure","Supplies"]},
  default: {name:"Default", hint:"Manage suppliers, purchase orders, contracts and audit reports.", reference:"PO number", unit:"pcs", items:["Goods","Services"]}
};
export function modeOf(value: string): Mode {
  return modes.find(m=>m===value) ?? "default";
}
export function allowed(mode: string, path: string) {
  if (mode !== "simple") return true;
  return ["/invoices","/findings","/settings","/tracker"].includes("/"+path.split("/")[1]);
}
export function paymentStatus(inv: {paid:boolean; dueDate:string|null; sentAt:unknown}, today = new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Kolkata"})) {
  if (inv.paid) return "Paid";
  if (inv.dueDate && inv.dueDate < today) return "Overdue";
  if (inv.dueDate === today) return "Due today";
  return inv.sentAt ? "Sent" : "Unsent";
}
