import { useEffect, useState } from "react";
import type { AdminFinanceData, FinanceWorkspace, FinanceRecurringInput, FinanceLedgerData } from "@workspace/api-client-react";
import { adminApi } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { FinanceField } from "./FinanceDetailsFields";
import { categoryLabels, fieldClass, money } from "./finance-ui";

const freshRecurring=():FinanceRecurringInput=>({direction:"income",category:"monthly_fee",description:"",amountCents:0,intervalMonths:1,state:"potential",startDate:null,nextDate:null,endDate:null});

export default function FinanceOperations({data,workspace,onRefresh,prefillClientId,onPrefillHandled}:{
  data?:AdminFinanceData;
  workspace?:FinanceWorkspace;
  onRefresh:()=>Promise<void>;
  prefillClientId?:string|null;
  onPrefillHandled?:()=>void;
}) {
  const [editor,setEditor]=useState<FinanceRecurringInput|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [ledger,setLedger]=useState<FinanceLedgerData>();
  const month=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Rome",year:"numeric",month:"2-digit"}).format(new Date());
  const loadLedger=async()=>{try{setLedger(await adminApi<FinanceLedgerData>(`/finance/ledger?month=${month}`));}catch{setLedger(undefined);}};
  useEffect(()=>{void loadLedger();},[data,workspace,month]);
  useEffect(()=>{
    if(!prefillClientId)return;
    setEditor({...freshRecurring(),clientId:prefillClientId,state:"active"});
    onPrefillHandled?.();
  },[prefillClientId,onPrefillHandled]);
  const act=async (work:()=>Promise<unknown>)=>{
    setError("");setBusy(true);setNotice("");
    try {await work();await onRefresh();await loadLedger();setNotice("Operazione completata e dati ricaricati.");return true;}
    catch(err){setError(err instanceof Error?err.message:"Operazione non riuscita.");return false;}
    finally{setBusy(false);}
  };
  const set=(patch:Partial<FinanceRecurringInput>)=>setEditor(editor?{...editor,...patch}:null);
  return <section className="space-y-5" aria-label="Canoni, storico ed esportazione">
    {error&&<p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {notice&&<p role="status" className="text-sm text-emerald-800">{notice}</p>}
    <section className="rounded-2xl border bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-bold">Canoni e costi ricorrenti</h3><Button size="sm" disabled={busy} onClick={()=>setEditor(freshRecurring())}>Nuovo canone o costo</Button></div>
      <p className="my-3 text-xs text-slate-600">Un canone può essere collegato direttamente al cliente, anche senza un lavoro aperto o se il lavoro iniziale è già saldato. L’importo è fisso per ogni scadenza; lascia la fine vuota per continuare, oppure indica una data di fine per limitarlo a un periodo. Le scadenze entrano nel saldo quando maturano; nessun incasso viene registrato automaticamente.</p>
      {editor&&<form className="mb-4 grid gap-3 rounded-xl bg-indigo-50/50 p-4 sm:grid-cols-2" onSubmit={async e=>{
        e.preventDefault();if(await act(()=>adminApi("/finance/recurring",{method:"POST",body:JSON.stringify(editor)})))setEditor(null);
      }}>
        <FinanceField label="Descrizione servizio / costo"><input required maxLength={240} className={fieldClass} value={editor.description} onChange={e=>set({description:e.target.value})}/></FinanceField>
        <FinanceField label="Tipo"><select className={fieldClass} value={editor.direction} onChange={e=>set({direction:e.target.value as "income"|"expense",category:e.target.value==="income"?"monthly_fee":"software"})}><option value="income">Canone cliente</option><option value="expense">Costo ricorrente</option></select></FinanceField>
        <FinanceField label={editor.direction==="income"?"Cliente obbligatorio":"Cliente (facoltativo)"}><select required={editor.direction==="income"} className={fieldClass} value={editor.clientId??""} onChange={e=>set({clientId:e.target.value||null,projectId:null})}><option value="">{editor.direction==="income"?"Seleziona cliente":"Nessuno / costo generale"}</option>{data?.clients.map(c=><option key={c.id} value={c.id}>{c.companyName||c.name}</option>)}</select></FinanceField>
        <FinanceField label="Lavoro collegato (facoltativo)"><select className={fieldClass} value={editor.projectId??""} onChange={e=>{const project=data?.projects.find(p=>p.id===e.target.value);set({projectId:e.target.value||null,...(project?.clientId?{clientId:project.clientId}:{})});}}><option value="">Nessuno: canone del cliente</option>{data?.projects.filter(p=>!editor.clientId||p.clientId===editor.clientId).map(p=><option key={p.id} value={p.id}>{p.clientName} · {p.name}</option>)}</select></FinanceField>
        <FinanceField label="Importo per periodo (€)"><input required type="number" step=".01" min=".01" className={fieldClass} value={editor.amountCents/100} onChange={e=>set({amountCents:Math.round(Number(e.target.value)*100)})}/></FinanceField>
        <FinanceField label="Frequenza"><select className={fieldClass} value={editor.intervalMonths} onChange={e=>set({intervalMonths:Number(e.target.value)})}><option value={1}>Mensile</option><option value={3}>Trimestrale</option><option value={6}>Semestrale</option><option value={12}>Annuale</option></select></FinanceField>
        <FinanceField label="Decorrenza"><input required={editor.state==="active"} type="date" className={fieldClass} value={editor.startDate??""} onChange={e=>set({startDate:e.target.value||null})}/></FinanceField>
        <FinanceField label="Prossima scadenza"><input required={editor.state==="active"} type="date" className={fieldClass} value={editor.nextDate??""} onChange={e=>set({nextDate:e.target.value||null})}/></FinanceField>
        <FinanceField label="Fine canone (facoltativa)"><input type="date" className={fieldClass} value={editor.endDate??""} onChange={e=>set({endDate:e.target.value||null})}/></FinanceField>
        <FinanceField label="Stato"><select className={fieldClass} value={editor.state} onChange={e=>set({state:e.target.value as FinanceRecurringInput["state"]})}><option value="potential">Potenziale, non accettato</option><option value="active">Attivo, accordo confermato</option><option value="suspended">Sospeso</option></select></FinanceField>
        <p className="text-xs text-slate-600 sm:col-span-2">{editor.state==="active"?"Il canone attivo entra nel saldo alle scadenze previste; inserisci decorrenza e prossima scadenza.":"Solo un canone attivo e confermato genera scadenze nel saldo."}</p>
        {editor.direction==="expense"&&<FinanceField label="Categoria"><select className={fieldClass} value={editor.category} onChange={e=>set({category:e.target.value})}>{Object.entries(categoryLabels).filter(([k])=>!["deposit","balance","installment","monthly_fee"].includes(k)).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></FinanceField>}
        <div className="flex gap-2 sm:col-span-2"><Button disabled={busy}>Salva ricorrenza</Button><Button type="button" variant="outline" onClick={()=>setEditor(null)}>Annulla</Button></div>
      </form>}
      <div className="grid gap-3 lg:grid-cols-2">{workspace?.recurring.map(r=><article key={r.id} className="rounded-xl border p-4">
        <h4 className="font-semibold">{r.description}</h4><p className="text-xs text-slate-500">{data?.clients.find(c=>c.id===r.clientId)?.name||data?.projects.find(p=>p.id===r.projectId)?.clientName||"Costo generale"}</p>
        <p className="my-2 text-sm">{money(r.amountCents)} ogni {r.intervalMonths} mesi · {r.state==="active"?"Attivo":r.state==="potential"?"Potenziale":"Sospeso"}</p>
        <p className="text-xs text-slate-500">Da {r.startDate||"definire"} · prossima {r.nextDate||"da definire"}{r.endDate?` · fine ${r.endDate}`:""}</p>
        <div className="my-3 flex flex-wrap gap-3"><button className="text-xs font-semibold text-indigo-700" disabled={busy} onClick={()=>setEditor(r)}>Modifica / sospendi</button>
          {r.state==="active"&&r.nextDate&&(!r.endDate||r.nextDate<=r.endDate)&&<button disabled={busy} className="text-xs font-semibold text-indigo-700" onClick={()=>void act(()=>adminApi(`/finance/recurring/${r.id}/generate`,{method:"POST",body:JSON.stringify({dueDate:r.nextDate})}))}>Genera prossima scadenza</button>}
        </div>
       <details><summary className="cursor-pointer text-xs font-semibold">Storico delle mensilità</summary><ul className="mt-2 space-y-1 text-xs">{ledger?.obligations.filter(item=>item.sourceType==="recurring"&&item.sourceId===r.id).map(item=><li key={item.id}>{item.dueDate?.slice(0,10)??"Data assente"} · {money(item.amountCents)} · {item.remainingCents===0?"Incassato / pagato":item.direction==="income"?"Da incassare":"Da pagare"} · residuo {money(item.remainingCents)}</li>)}</ul>{!ledger?.obligations.some(item=>item.sourceType==="recurring"&&item.sourceId===r.id)&&<p className="mt-2 text-xs text-slate-500">Nessuna scadenza maturata registrata.</p>}</details>
      </article>)}</div>
      {!workspace?.recurring.length&&<p className="py-3 text-sm text-slate-500">Nessun canone registrato. Aggiungi un servizio mensile per cliente o una spesa ricorrente.</p>}
    </section>
    <details className="rounded-2xl border bg-white p-5"><summary className="cursor-pointer font-bold">Storico delle variazioni e annullamenti</summary><div className="mt-3 space-y-2">
      {workspace?.history.map(h=><details className="rounded-xl border p-3 text-xs" key={h.id}><summary className="cursor-pointer">{new Date(h.createdAt).toLocaleString("it-IT")} · {h.reason} · {h.actor}</summary><p className="mt-2 break-all">Riferimento: {h.entityId}</p><div className="grid gap-2 sm:grid-cols-2"><pre className="overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-2">Prima: {JSON.stringify(h.before,null,2)}</pre><pre className="overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-2">Dopo: {JSON.stringify(h.after,null,2)}</pre></div></details>)}
      {!workspace?.history.length&&<p className="text-sm text-slate-500">Nessuna rettifica registrata.</p>}
    </div></details>
  </section>;
}
