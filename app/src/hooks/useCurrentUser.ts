import { useEffect, useState } from "react";
import { db } from "../features/shared/operations.utils";

export function useCurrentUser() { const [id,setId]=useState(""); useEffect(()=>{ let active=true; void db().auth.getUser().then(({data})=>{if(active)setId(data.user?.id||"");}); return ()=>{active=false;}; },[]); return id; }
