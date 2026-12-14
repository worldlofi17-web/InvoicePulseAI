"use client";
import {useRouter} from "next/navigation";
import { useEffect, useState } from "react";
import { apiFetch, toast } from "./ui";
import type { invoices, invoiceLines } from "@/db/schema";

type Props = {
  invoice: typeof invoices.$inferSelect;
  lines: (typeof invoiceLines.$inferSelect)[];
  buyer: string;
};

async function makePdf({ invoice: inv, lines }: Props, buyer: string, files: File[]) {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const canvas = document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);
  let y = 0;
  function label(value: string, x: number, width: number, size = 12, right = false, color = "#152d3c") {
    ctx.font = (size > 13 ? "bold " : "") + size + "px Arial";
    ctx.fillStyle = color;
    ctx.textAlign = right ? "right" : "left";
    ctx.fillText(value, x, y, width);
  }
  function start() {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 620, 877);
    y = 56;
    label(inv.isCreditNote ? "CREDIT NOTE" : "INVOICE", 36, 240, 24, false, "#00796b");
    label("# " + inv.invoiceNumber, 584, 295, 17, true);
    y += 29;
    label("Date  " + (inv.invoiceDate || "Unspecified"), 36, 270);
    label("Ref  " + (inv.poNumber || "N/A"), 584, 265, 12, true);
    if (inv.dueDate) { y+=17; label("Due  "+inv.dueDate,36,260); }
    y += 41;
    label("SUPPLIER", 36, 200, 10);
    label("BILL TO", 325, 200, 10);
    y += 22;
    label(inv.supplierName, 36, 270, 15);
    label(buyer, 325, 260, 15);
    y += 20;
    if (inv.supplierGstin) label("GSTIN  " + inv.supplierGstin, 36, 270);
    y += 40;
    ctx.fillStyle = "#def4f0";
    ctx.fillRect(30, y - 19, 560, 29);
    label("Description", 36, 210);
    ["Qty / unit", "Rate", "GST", "Net (INR)"].forEach((s,i) => label(s, [340,425,481,584][i], 80, 11, true));
    y += 33;
  }
  async function finish() {
    y = 850;
    label("InvoicePulse   /   " + (pdf.getPageCount()+1), 36, 240, 10);
    const img = await pdf.embedJpg(canvas.toDataURL("image/jpeg", .94));
    pdf.addPage([620,877]).drawImage(img,{x:0,y:0,width:620,height:877});
  }
  start();
  for (const l of lines) {
    const chunks = l.description.match(/[\s\S]{1,32}/gu) || [""];
    if (y + chunks.length*16 > 815) { await finish(); start(); }
    label(l.qty + " " + l.unit,340,85,11,true);
    label(l.rate,425,79,11,true);
    label(l.taxRate+"%",481,51,11,true);
    label(l.amount,584,96,11,true);
    for (const chunk of chunks) { label(chunk,36,210); y += 16; }
    y += 10;
  }
  if (y > 606) { await finish(); start(); }
  y += 18;
  for (const [name, value] of [["Subtotal",inv.subtotal],["GST " + (inv.taxType || ""),inv.taxTotal],["Total INR",inv.grandTotal]]) {
    const size = name === "Total INR" ? 17 : 12;
    label(name,310,128,size);
    label(value,584,142,size,true);
    y += 25;
  }
  for (const [i,file] of files.entries()) {
    if (!file?.size) continue;
    if (file.size > 3000000 || !["image/png","image/jpeg"].includes(file.type)) throw Error("Choose PNG or JPEG files under 3 MB.");
    const img = await createImageBitmap(file);
    const scale = Math.min(175/img.width,78/img.height);
    const x = i ? 390 : 36;
    ctx.drawImage(img,x,y+78-img.height*scale,img.width*scale,img.height*scale);
    img.close();
    y += 96;
    label(i ? "Company stamp" : "Authorised signature",x,185,11);
    y -= 96;
  }
  await finish();
  return pdf.saveAsBase64();
}

export function InvoiceDelivery(props: Props) {
  const [pdf,setPdf] = useState("");
  const [url,setUrl] = useState("");
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const router=useRouter();
  const inv = props.invoice;
  const title = (inv.isCreditNote ? "Credit note " : "Invoice ") + inv.invoiceNumber;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      if (!pdf) {
        const buyer = String(data.get("buyer")).trim();
        if (!buyer) throw Error("Enter a billing name.");
        const encoded = await makePdf(props,buyer,[data.get("signature") as File,data.get("stamp") as File]);
        const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
        setUrl(URL.createObjectURL(new Blob([bytes], {type:"application/pdf"})));
        setPdf(encoded);
      } else {
        const result=await apiFetch("/api/mail/send",{method:"POST",body: JSON.stringify({
          invoiceId:inv.id, version:inv.version, buyer:data.get("buyer"),
          to: String(data.get("to")).trim(), subject: title,
          message: "Please find " + title + " attached. Total INR " + inv.grandTotal + ".", pdf
        })});
        toast(result.trackingFailed ? "Sent, but tracking could not be saved." : "SMTP server accepted the invoice email.",!result.trackingFailed); router.refresh();
        setPdf(""); setUrl("");
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Could not prepare or send invoice."); }
    finally { setBusy(false); }
  }
  return <details className="panel rounded-2xl p-5">
    <summary className="cursor-pointer font-semibold text-brand-500">Sign, download or email PDF</summary>
    <p className="mt-2 text-sm muted">Uses the last saved invoice. Review the figures and billing name first. Optional images are visual marks only.</p>
    <form onSubmit={submit} className="mt-4 space-y-4">
      <fieldset disabled={busy} onChange={()=>{setPdf(""); setUrl("");}} className="grid gap-4 md:grid-cols-3 text-sm">
        <label>Bill to<input className="input-app mt-2" required name="buyer" maxLength={120} defaultValue={props.buyer}/></label>
        {["signature","stamp"].map(name=><label key={name}>Upload {name} / PNG/JPG, 3 MB<input className="input-app mt-2" type="file" name={name} accept="image/png,image/jpeg"/></label>)}
      </fieldset>
      {pdf && <>
        <iframe title="Invoice PDF preview" className="w-full h-96 rounded-xl" src={url}/>
        <a className="btn-ghost" download={title+".pdf"} href={url}>Download PDF</a>
        <label className="block text-sm">Recipient email<input type="email" name="to" defaultValue={inv.recipient||""} required className="input-app mt-2" placeholder="accounts@example.com"/></label>
      </>}
      {error && <p role="alert" className="text-red-500">{error}</p>}
      <button className="btn-primary" disabled={busy}>{busy ? "Working..." : pdf ? "Send PDF by email" : "Preview PDF"}</button>
    </form>
  </details>
}
