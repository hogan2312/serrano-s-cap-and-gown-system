import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Button } from "../../components/ui/Button";
import { db, money, dateText, useRows, loadSchoolYearOptions, PageHead, Field, TextInput, SelectInput, Table, Notice, type Row } from "./OperationsShared";

type InventoryLine = { inventory_item_id: string; quantity: string };
type InspectionLine = { inventory_item_id: string; good_quantity: string; damaged_quantity: string; pending: number };
const emptyLine = (): InventoryLine => ({ inventory_item_id: "", quantity: "" });
const inventoryLabel = (item: Row) => item.item_type === "cap"
  ? `${item.gown_color ?? "BLACK"} Cap`
  : `${item.gown_color ?? "BLACK"} Gown · Size ${item.gown_size} · ${String(item.classification ?? "").toUpperCase()}`;

export function RentalsPage() {
 const rentals=useRows("rentals"); const packages=useRows("rental_packages"); const prices=useRows("rental_prices");
 const distributions=useRows("distributions"); const returns=useRows("returns");
 const inventory=useRows("inventory_items"); const movements=useRows("inventory_movements");
 const [years,setYears]=useState<Row[]>([]); const [referenceError,setReferenceError]=useState("");
 const [tab,setTab]=useState("rentals"); const [modal,setModal]=useState(""); const [action,setAction]=useState("");
 const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const [f,setF]=useState<Row>({});
 const [distributionLines,setDistributionLines]=useState<InventoryLine[]>([emptyLine(),emptyLine()]);
 const [returnLines,setReturnLines]=useState<InventoryLine[]>([emptyLine()]);
 const [inspectionReturnId,setInspectionReturnId]=useState("");
 const [inspectionLines,setInspectionLines]=useState<InspectionLine[]>([]);
 const set=(k:string,v:any)=>setF((p)=>({...p,[k]:v}));
 const refresh=()=>Promise.all([rentals.refresh(),packages.refresh(),prices.refresh(),distributions.refresh(),returns.refresh(),inventory.refresh(),movements.refresh()]);
 useEffect(()=>{ let active=true; void loadSchoolYearOptions().then(({rows,error})=>{if(!active)return;setYears(rows);setReferenceError(error);}); return ()=>{active=false;}; },[]);
 const selectedRental=rentals.rows.find(r=>r.id===f.rental_id);
 const selectedYear=years.find(y=>y.id===selectedRental?.school_academic_year_id);
 const eligibleInventory=useMemo(()=>inventory.rows.filter(item=>{
   if(item.archived_at) return false;
   if(!selectedYear) return true;
   const color=String(selectedYear.gown_color ?? "BLACK").toUpperCase();
   if(String(item.gown_color ?? "BLACK").toUpperCase()!==color) return false;
   if(item.item_type==="cap") return true;
   const schoolClass=String(selectedYear.gown_classification ?? "ANY").toUpperCase();
   return schoolClass==="ANY" || String(item.classification ?? "").toUpperCase()===schoolClass;
 }),[inventory.rows,selectedYear]);
 const distributionMovementRows=movements.rows.filter(m=>m.movement_type==="distribution");
 const returnMovementRows=movements.rows.filter(m=>m.movement_type==="return");
 function remainingForDistribution(distributionId:string, itemId:string) {
   const distributed=distributionMovementRows.filter(m=>m.distribution_id===distributionId&&m.inventory_item_id===itemId).reduce((s,m)=>s+Number(m.quantity),0);
   const returnedIds=new Set(returns.rows.filter(r=>r.distribution_id===distributionId).map(r=>r.id));
   const returned=returnMovementRows.filter(m=>returnedIds.has(m.return_id)&&m.inventory_item_id===itemId).reduce((s,m)=>s+Number(m.quantity),0);
   return Math.max(0,distributed-returned);
 }
 function pendingInspection(returnId:string,itemId:string) {
   const returned=returnMovementRows.filter(m=>m.return_id===returnId&&m.inventory_item_id===itemId).reduce((s,m)=>s+Number(m.quantity),0);
   const inspected=movements.rows.filter(m=>m.return_id===returnId&&m.inventory_item_id===itemId&&m.movement_type==="inspection_release").reduce((s,m)=>s+Number(m.quantity),0);
   return Math.max(0,returned-inspected);
 }
 function openInspection(returnRow:Row) {
   const ids=[...new Set<string>(returnMovementRows.filter(m=>m.return_id===returnRow.id).map(m=>String(m.inventory_item_id)))];
   const lines=ids.map(id=>({inventory_item_id:id,good_quantity:"",damaged_quantity:"",pending:pendingInspection(returnRow.id,id)})).filter(line=>line.pending>0);
   setInspectionReturnId(returnRow.id);
   setF({});
   setInspectionLines(lines);
   setError("");
   setModal("inspection");
 }
 const returnableItems=useMemo(()=>{
   if(!f.distribution_id) return [];
   const ids=[...new Set<string>(distributionMovementRows.filter(m=>m.distribution_id===f.distribution_id).map(m=>String(m.inventory_item_id)))];
   return ids.map(id=>({item:inventory.rows.find(i=>i.id===id),remaining:remainingForDistribution(f.distribution_id,id)})).filter(x=>x.item&&x.remaining>0) as {item:Row;remaining:number}[];
 },[f.distribution_id,distributionMovementRows,inventory.rows,returns.rows,returnMovementRows]);
 async function save() {
  setBusy(true);setError("");
  try {
   const client=db();
   if(action==="package"){const {error}=await client.from("rental_packages").insert({name:f.name,includes_gown:true,includes_cap:true});if(error)throw error;}
   if(action==="rental"){
    const schoolYear=years.find(y=>y.id===f.school_academic_year_id);
    if(!schoolYear)throw new Error("Select a valid active school and academic year.");
    if(schoolYear.rental_price==null||Number(schoolYear.rental_price)<0)throw new Error("Set the rental price in School Management → Academic Years & Schools → Schools first.");
    const {error}=await client.from("rentals").upsert({school_academic_year_id:f.school_academic_year_id,rental_package_id:f.rental_package_id,price_per_set:Number(schoolYear.rental_price),student_count:Number(schoolYear.student_count||0),status:"active"},{onConflict:"school_academic_year_id,rental_package_id"});if(error)throw error;
   }
   if(action==="distribution"){
    const lines=distributionLines.map(line=>({inventory_item_id:line.inventory_item_id,quantity:Number(line.quantity)}));
    if(!lines.length||lines.some(line=>!line.inventory_item_id||!Number.isInteger(line.quantity)||line.quantity<1)) throw new Error("Select an inventory item and enter a positive whole-number quantity for every distribution line.");
    if(new Set(lines.map(line=>line.inventory_item_id)).size!==lines.length) throw new Error("Each inventory item can only appear once. Combine its quantity into one line.");
    const {error}=await client.rpc("inventory_create_distribution",{p_rental_id:f.rental_id,p_total_sets:Number(f.total_sets),p_items:lines,p_remarks:f.remarks||null});if(error)throw error;
   }
   if(action==="inspection"){
    const lines=inspectionLines.map(line=>({inventory_item_id:line.inventory_item_id,good_quantity:Number(line.good_quantity||0),damaged_quantity:Number(line.damaged_quantity||0)})).filter(line=>line.good_quantity+line.damaged_quantity>0);
    if(!lines.length) throw new Error("Enter at least one inspection result.");
    for(const line of lines){
      if(!Number.isInteger(line.good_quantity)||!Number.isInteger(line.damaged_quantity)||line.good_quantity<0||line.damaged_quantity<0) throw new Error("Inspection quantities must be non-negative whole numbers.");
      const pending=pendingInspection(inspectionReturnId,line.inventory_item_id);
      if(line.good_quantity+line.damaged_quantity>pending) throw new Error(`Inspection exceeds the pending quantity. Only ${pending} item(s) remain to inspect.`);
    }
    const {error}=await client.rpc("inventory_inspect_return",{p_return_id:inspectionReturnId,p_items:lines,p_remarks:f.remarks||null});if(error)throw error;
   }
   if(action==="return"){
    const lines=returnLines.map(line=>({inventory_item_id:line.inventory_item_id,quantity:Number(line.quantity)}));
    if(!lines.length||lines.some(line=>!line.inventory_item_id||!Number.isInteger(line.quantity)||line.quantity<1)) throw new Error("Select a returned inventory item and enter a positive whole-number quantity for every line.");
    if(new Set(lines.map(line=>line.inventory_item_id)).size!==lines.length) throw new Error("Each inventory item can only appear once. Combine its quantity into one line.");
    for(const line of lines){const available=remainingForDistribution(f.distribution_id,line.inventory_item_id);if(line.quantity>available)throw new Error(`Return quantity exceeds the outstanding amount for ${inventoryLabel(inventory.rows.find(i=>i.id===line.inventory_item_id)||{})}. Only ${available} remain.`);}
    const {error}=await client.rpc("inventory_create_return",{p_distribution_id:f.distribution_id,p_returned_sets:Number(f.returned_sets),p_items:lines,p_remarks:f.remarks||null});if(error)throw error;
   }
   setModal("");setF({});setDistributionLines([emptyLine(),emptyLine()]);setReturnLines([emptyLine()]);setInspectionLines([]);setInspectionReturnId("");await refresh();
  }catch(e:any){setError(e.message||"Unable to save record.");setModal(action);}finally{setBusy(false);}
 }
 const outstanding=distributions.rows.reduce((s,d)=>s+Number(d.total_sets)-returns.rows.filter(r=>r.distribution_id===d.id).reduce((a,r)=>a+Number(r.returned_sets),0),0);
 const setLine=(kind:"distribution"|"return",index:number,key:keyof InventoryLine,value:string)=>{
  const setter=kind==="distribution"?setDistributionLines:setReturnLines;
  setter(current=>current.map((line,i)=>i===index?{...line,[key]:value}:line));
 };
 const addLine=(kind:"distribution"|"return")=>kind==="distribution"?setDistributionLines(current=>[...current,emptyLine()]):setReturnLines(current=>[...current,emptyLine()]);
 const removeLine=(kind:"distribution"|"return",index:number)=>{
  const setter=kind==="distribution"?setDistributionLines:setReturnLines;
  setter(current=>current.filter((_,i)=>i!==index));
 };
 return <section className="page-container ops-page rentals-page">
 {referenceError&&<Notice>{`School / academic year list: ${referenceError}`}</Notice>}
 <PageHead title="Rental Operations" subtitle="Manage school rentals, inventory distributions, and inspected returns." action={<Button onClick={()=>{setF({});setError("");setModal(tab==="packages"?"package":tab==="distributions"?"distribution":tab==="returns"?"return":"rental");setDistributionLines([emptyLine(),emptyLine()]);setReturnLines([emptyLine()]);}}>＋ Add {tab.slice(0,-1)||"rental"}</Button>}/>
 <div className="ops-stats"><article><span>Rental records</span><strong>{rentals.rows.length}</strong></article><article><span>Sets distributed</span><strong>{distributions.rows.reduce((s,x)=>s+Number(x.total_sets),0)}</strong></article><article><span>Sets returned</span><strong>{returns.rows.reduce((s,x)=>s+Number(x.returned_sets),0)}</strong></article><article><span>Outstanding</span><strong>{outstanding}</strong></article></div>
 <div className="ops-tabs">{[["rentals","Rentals"],["packages","Packages"],["distributions","Distributions"],["returns","Returns"]].map(([k,v])=><button className={tab===k?"active":""} onClick={()=>setTab(k)} key={k}>{v}</button>)}</div>
 {(rentals.error||packages.error||prices.error||distributions.error||returns.error||inventory.error||movements.error||error)&&<Notice>{error||rentals.error||packages.error||prices.error||distributions.error||returns.error||inventory.error||movements.error}</Notice>}
 {tab==="rentals"&&<Table headers={["School / academic year","Package","Students","Price / set","Total charge","Status"]}>{rentals.rows.map(r=><tr key={r.id}><td>{years.find(y=>y.id===r.school_academic_year_id)?.schools?.name||"School"} · {years.find(y=>y.id===r.school_academic_year_id)?.academic_years?.name||"Academic year"}</td><td>{packages.rows.find(p=>p.id===r.rental_package_id)?.name||"Gown + Cap"}</td><td>{r.student_count}</td><td>{money(r.price_per_set)}</td><td>{money(r.total_charge)}</td><td>{r.status}</td></tr>)}</Table>}
 {tab==="packages"&&<Table headers={["Package","Includes","Status"]}>{packages.rows.map(r=><tr key={r.id}><td>{r.name}</td><td>Gown and cap</td><td>{r.is_active?"Active":"Inactive"}</td></tr>)}</Table>}
 {tab==="distributions"&&<Table headers={["School","Distributed","Date","Remarks"]}>{distributions.rows.map(r=><tr key={r.id}><td>{(()=>{const rental=rentals.rows.find(x=>x.id===r.rental_id);const year=years.find(y=>y.id===rental?.school_academic_year_id);return year?`${year.schools?.name||"School"} · ${year.academic_years?.name||"Year"}`:`Rental ${r.rental_id.slice(0,8)}`;})()}</td><td>{r.total_sets}</td><td>{dateText(r.distributed_at)}</td><td>{r.remarks||"—"}</td></tr>)}</Table>}
 {tab==="returns"&&<Table headers={["Distribution","Returned","Date","Outstanding after return","Inspection"]}>{returns.rows.map(r=>{const d=distributions.rows.find(x=>x.id===r.distribution_id);const total=returns.rows.filter(x=>x.distribution_id===r.distribution_id).reduce((s,x)=>s+Number(x.returned_sets),0);const pending=returnMovementRows.filter(m=>m.return_id===r.id).reduce((s,m)=>s+pendingInspection(r.id,m.inventory_item_id),0);return <tr key={r.id}><td>{r.distribution_id.slice(0,8)}</td><td>{r.returned_sets}</td><td>{dateText(r.returned_at)}</td><td>{Math.max(0,Number(d?.total_sets||0)-total)}</td><td>{pending>0?<Button variant="outline" onClick={()=>openInspection(r)}>Inspect ({pending})</Button>:"Completed"}</td></tr>})}</Table>}
 {modal&&modal!=="confirm"&&modal!=="saving"&&<div className="ops-modal"><form className="ops-form" onSubmit={e=>{e.preventDefault();setAction(modal);setModal("confirm");}}><h2>{({package:"New rental package",price:"Set school annual price",rental:"Create school rental",distribution:"Record distribution",return:"Record return",inspection:"Inspect returned items"} as any)[modal]}</h2>
 {modal==="package"&&<Field label="Package name"><TextInput required value={f.name||"Gown + Cap"} onChange={e=>set("name",e.target.value)}/></Field>}
 {modal==="rental"&&<><Field label="School academic year"><SelectInput required value={f.school_academic_year_id||""} onChange={e=>set("school_academic_year_id",e.target.value)}><option value="">{years.length?"Select school and year":"No active school academic years available"}</option>{years.map(y=><option value={y.id} key={y.id}>{y.schools?.name} — {y.academic_years?.name}</option>)}</SelectInput></Field><Field label="Package"><SelectInput required value={f.rental_package_id||packages.rows[0]?.id||""} onChange={e=>set("rental_package_id",e.target.value)}>{packages.rows.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</SelectInput></Field><Notice>Registered students: {years.find(y=>y.id===f.school_academic_year_id)?.student_count??0}. Rental price per student: {years.find(y=>y.id===f.school_academic_year_id)?.rental_price==null?"Not set — configure it in School Management.":money(years.find(y=>y.id===f.school_academic_year_id)?.rental_price)}.</Notice></>}
 {modal==="distribution"&&<><Field label="Rental"><SelectInput required value={f.rental_id||""} onChange={e=>{set("rental_id",e.target.value);setDistributionLines([emptyLine(),emptyLine()]);}}><option value="">{rentals.rows.length?"Select rental":"No rental records available"}</option>{rentals.rows.map(r=><option value={r.id} key={r.id}>{years.find(y=>y.id===r.school_academic_year_id)?.schools?.name||"School"} — {r.student_count} students</option>)}</SelectInput></Field><Notice>Eligible inventory follows the school's assigned gown color ({selectedYear?.gown_color??"select a rental"}) and gown classification ({selectedYear?.gown_classification??"—"}).</Notice><Field label="Total sets distributed"><TextInput type="number" min="1" step="1" required value={f.total_sets||""} onChange={e=>set("total_sets",e.target.value)}/></Field><strong>Inventory items to distribute</strong>{distributionLines.map((line,index)=><div className="ops-form-row" style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(110px,160px) auto",gap:12,alignItems:"end"}} key={index}><Field label={`Item ${index+1}`}><SelectInput required value={line.inventory_item_id} onChange={e=>setLine("distribution",index,"inventory_item_id",e.target.value)}><option value="">Select eligible item</option>{eligibleInventory.map(item=><option key={item.id} value={item.id}>{inventoryLabel(item)} · Available: {item.available_quantity}</option>)}</SelectInput></Field><Field label="Quantity"><TextInput type="number" min="1" step="1" required value={line.quantity} onChange={e=>setLine("distribution",index,"quantity",e.target.value)}/></Field><Button type="button" variant="outline" onClick={()=>removeLine("distribution",index)} disabled={distributionLines.length===1}>Remove</Button></div>)}<Button type="button" variant="outline" onClick={()=>addLine("distribution")}>+ Add inventory item</Button></>}
 {modal==="return"&&<><Field label="Distribution"><SelectInput required value={f.distribution_id||""} onChange={e=>{set("distribution_id",e.target.value);setReturnLines([emptyLine()]);}}><option value="">Select distribution</option>{distributions.rows.map(d=><option key={d.id} value={d.id}>{d.id.slice(0,8)} — {Math.max(0,Number(d.total_sets)-returns.rows.filter(r=>r.distribution_id===d.id).reduce((s,r)=>s+Number(r.returned_sets),0))} sets outstanding</option>)}</SelectInput></Field>{f.distribution_id&&!returnableItems.length&&<Notice>No item-level outstanding stock is available for this distribution. Older distributions recorded before inventory integration cannot restore stock automatically.</Notice>}<Field label="Sets returned"><TextInput type="number" min="1" step="1" required value={f.returned_sets||""} onChange={e=>set("returned_sets",e.target.value)}/></Field><strong>Returned inventory items</strong>{returnLines.map((line,index)=><div className="ops-form-row" style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(110px,160px) auto",gap:12,alignItems:"end"}} key={index}><Field label={`Item ${index+1}`}><SelectInput required value={line.inventory_item_id} onChange={e=>setLine("return",index,"inventory_item_id",e.target.value)}><option value="">Select distributed item</option>{returnableItems.map(({item,remaining})=><option key={item.id} value={item.id}>{inventoryLabel(item)} · Remaining: {remaining}</option>)}</SelectInput></Field><Field label="Quantity"><TextInput type="number" min="1" step="1" required value={line.quantity} onChange={e=>setLine("return",index,"quantity",e.target.value)}/></Field><Button type="button" variant="outline" onClick={()=>removeLine("return",index)} disabled={returnLines.length===1}>Remove</Button></div>)}<Button type="button" variant="outline" onClick={()=>addLine("return")} disabled={!returnableItems.length}>+ Add returned item</Button><Notice>Returned items move to Awaiting Inspection. They become available only after inspection.</Notice></>}
 {modal==="inspection"&&<><p>Record the condition of returned items. Good items return to available stock; damaged items remain excluded from usable stock.</p>{inspectionLines.map((line,index)=><div key={line.inventory_item_id} style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) 100px 100px",gap:12,alignItems:"end"}}><Field label={`${inventoryLabel(inventory.rows.find(i=>i.id===line.inventory_item_id)||{})} · Pending ${line.pending}`}><span>Returned inventory</span></Field><Field label="Good"><TextInput type="number" min="0" step="1" value={line.good_quantity} onChange={e=>setInspectionLines(current=>current.map((x,i)=>i===index?{...x,good_quantity:e.target.value}:x))}/></Field><Field label="Damaged"><TextInput type="number" min="0" step="1" value={line.damaged_quantity} onChange={e=>setInspectionLines(current=>current.map((x,i)=>i===index?{...x,damaged_quantity:e.target.value}:x))}/></Field></div>)}</>}
 {(modal==="distribution"||modal==="return"||modal==="inspection")&&<Field label="Remarks"><TextInput value={f.remarks||""} onChange={e=>set("remarks",e.target.value)}/></Field>}
 <div className="ops-actions"><Button type="button" variant="outline" onClick={()=>setModal("")}>Cancel</Button><Button type="submit">Continue</Button></div></form></div>}
 {modal==="confirm"&&<ConfirmDialog open title="Confirm rental operation" message="Confirm this transaction. Distribution deducts the selected color, size, and classification from available stock. Returns move matching items into Awaiting Inspection; inspection then releases good stock or records damaged stock." confirmLabel="Save transaction" loading={busy} onCancel={()=>setModal(action)} onConfirm={()=>{setModal("saving");void save();}}/>}
 {modal==="saving"&&<Notice>Saving…</Notice>}
 </section>;
}
