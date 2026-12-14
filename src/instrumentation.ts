export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const {deliverDueAlerts} = await import("./lib/reminders");
  let running = false;
  setInterval(async ()=>{
    if (running) return;
    running = true;
    try { await deliverDueAlerts(); }
    catch { console.error("Could not process invoice reminders"); }
    finally { running=false; }
  },60000).unref();
}
