"use client";
import type { CandidateFullData } from "@/lib/interviewer-client";
import { PanelLeftClose, PanelLeftOpen, ClipboardList, AlertTriangle, Star } from "lucide-react";

interface Props { data: CandidateFullData | null; collapsed: boolean; onToggleCollapse: ()=>void; }

export default function ResumePanel({ data, collapsed, onToggleCollapse }: Props) {
  if (collapsed) return (
    <div className="ws-panel ws-resume-panel" style={{width:48,minWidth:48,padding:0,flexShrink:0}}>
      <button onClick={onToggleCollapse} style={{background:"none",border:"none",color:"#94a3b8",cursor:"pointer",margin:"16px auto",display:"block"}} title="Expand Intel"><PanelLeftOpen size={20}/></button>
    </div>
  );
  if (!data) return (
    <div className="ws-panel ws-resume-panel">
      <div className="ws-panel-header" style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span className="ws-panel-title">Candidate</span>
        <button onClick={onToggleCollapse} style={{background:"none",border:"none",color:"#94a3b8",cursor:"pointer"}}><PanelLeftClose size={18}/></button>
      </div>
      <div className="ws-panel-body"><div style={{textAlign:"center",padding:40,color:"#64748b"}}><div className="spinner" style={{width:24,height:24,margin:"0 auto 12px"}}/>Loading...</div></div>
    </div>
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { candidate, role, fit_score, fit_score_breakdown: bd, claim_graph, verification_flags } = data as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const topClaims = claim_graph ? Object.entries(claim_graph as Record<string,any>).sort(([,a],[,b])=>b.confidence-a.confidence).slice(0,8) : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const claimStats = claim_graph ? (() => { const e=Object.values(claim_graph as Record<string,any>); return { total:e.length, verified:e.filter((c: any)=>c.evidence_sources?.resume||c.evidence_sources?.external_profile).length, unverified:e.filter((c: any)=>!c.evidence_sources?.resume&&!c.evidence_sources?.external_profile).length }; })() : null;
  const fitColor = (s:number) => s>=75?"#10b981":s>=55?"#f59e0b":"#ef4444";
  return (
    <div className="ws-panel ws-resume-panel">
      <div className="ws-panel-header" style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span className="ws-panel-title" style={{display:"flex",alignItems:"center",gap:6}}><ClipboardList size={16}/>Candidate Intel</span>
        <button onClick={onToggleCollapse} style={{background:"none",border:"none",color:"#94a3b8",cursor:"pointer"}}><PanelLeftClose size={18}/></button>
      </div>
      <div className="ws-panel-body">
        <div className="ws-section">
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12}}>
            <div className="ws-avatar">{candidate?.name?.charAt(0)||"?"}</div>
            <div><div style={{fontWeight:600,fontSize:14,color:"#e2e8f0"}}>{candidate?.name}</div><div style={{fontSize:12,color:"#64748b"}}>{candidate?.email||"No email"}</div></div>
          </div>
          <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
            <span className="badge badge-neutral" style={{fontSize:10}}>{candidate?.source||"manual"}</span>
            {role&&<span className="badge badge-technical" style={{fontSize:10}}>{role.title}</span>}
          </div>
        </div>
        {fit_score!==null&&fit_score!==undefined&&(
          <div className="ws-section">
            <div className="ws-section-label">Fit Score</div>
            <div style={{display:"flex",alignItems:"center",gap:12}}>
              <div className="ws-score-badge" style={{color:fitColor(fit_score),borderColor:fit_score>=75?"rgba(16,185,129,0.3)":fit_score>=55?"rgba(245,158,11,0.3)":"rgba(239,68,68,0.3)"}}>{Number(fit_score).toFixed(0)}</div>
              {bd&&<div style={{flex:1}}>{Object.entries(bd as Record<string,number>).slice(0,4).map(([k,v])=>(
                <div key={k} className="ws-mini-bar"><span className="ws-mini-bar-label">{k.replace(/_/g," ")}</span><div className="ws-mini-bar-track"><div className="ws-mini-bar-fill" style={{width:`${v}%`}}/></div><span className="ws-mini-bar-val">{Number(v).toFixed(0)}</span></div>
              ))}</div>}
            </div>
          </div>
        )}
        {claimStats&&(
          <div className="ws-section">
            <div className="ws-section-label">Claims</div>
            <div style={{display:"flex",gap:8}}>
              <div className="ws-stat-chip"><span className="ws-stat-num">{claimStats.total}</span><span className="ws-stat-label">Total</span></div>
              <div className="ws-stat-chip ws-stat-success"><span className="ws-stat-num">{claimStats.verified}</span><span className="ws-stat-label">Verified</span></div>
              <div className="ws-stat-chip ws-stat-warning"><span className="ws-stat-num">{claimStats.unverified}</span><span className="ws-stat-label">Unverified</span></div>
            </div>
          </div>
        )}
        {verification_flags?.length>0&&(
          <div className="ws-section">
            <div className="ws-section-label" style={{display:"flex",alignItems:"center",gap:6}}><AlertTriangle size={12}/>Flags ({verification_flags.length})</div>
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {verification_flags.slice(0,3).map((f:any,i:number)=><div key={i} className="ws-flag-item">{typeof f==="string"?f:f.reason||"Unspecified"}</div>)}
          </div>
        )}
        {topClaims.length>0&&(
          <div className="ws-section">
            <div className="ws-section-label">Key Claims</div>
            <div style={{display:"flex",flexDirection:"column",gap:4}}>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {topClaims.map(([id,claim]:any)=>{const ev=claim.evidence_sources?.resume||claim.evidence_sources?.external_profile;return(
                <div key={id} className="ws-claim-item"><span className={`ws-claim-dot ${ev?"verified":"pending"}`}/><span className="ws-claim-text">{claim.text}</span><span className="ws-claim-conf">{(claim.confidence*100).toFixed(0)}%</span></div>
              );})}
            </div>
          </div>
        )}
        {role?.primary_segments?.length>0&&(
          <div className="ws-section">
            <div className="ws-section-label">Focus Areas</div>
            <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
              {role.primary_segments.map((s:string)=><span key={s} className="badge badge-technical" style={{display:"flex",alignItems:"center",gap:4}}><Star size={10}/>{s}</span>)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
