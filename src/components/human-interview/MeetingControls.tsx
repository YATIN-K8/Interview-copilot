"use client";
import { useState } from "react";
import { Mic, MicOff, Video, VideoOff, Subtitles, PhoneOff, MonitorUp, Sparkles, Send, Flag, Users } from "lucide-react";

const FLAG_REASONS = [
  { value:"suspected_assistance", label:"Suspected external assistance" },
  { value:"contradicts_resume", label:"Contradicts resume claim" },
  { value:"inconsistent_seniority", label:"Inconsistent seniority" },
  { value:"other", label:"Other observation" },
];

interface Props {
  micOn: boolean; cameraOn: boolean; isScreenSharing: boolean; sttActive: boolean;
  currentSpeaker: "interviewer"|"candidate"; completing: boolean;
  onToggleMic: ()=>void; onToggleCamera: ()=>void; onToggleScreenShare: ()=>void;
  onToggleSTT: ()=>void; onToggleSpeaker: ()=>void; onComplete: ()=>void; onTriggerCopilot: ()=>void;
  manualQuestion: string; onManualQuestionChange: (v:string)=>void; onSendManualQuestion: ()=>void;
  flagReason: string; onFlagReasonChange: (r:string)=>void; onFlag: ()=>void; flagStatus: string;
}

export default function MeetingControls({ micOn, cameraOn, isScreenSharing, sttActive, currentSpeaker, completing, onToggleMic, onToggleCamera, onToggleScreenShare, onToggleSTT, onToggleSpeaker, onComplete, onTriggerCopilot, manualQuestion, onManualQuestionChange, onSendManualQuestion, flagReason, onFlagReasonChange, onFlag, flagStatus }: Props) {
  const [showFlag, setShowFlag] = useState(false);
  return (
    <div className="ir-controls-bar">
      <div style={{width:120}}/>
      <div style={{display:"flex",alignItems:"center",gap:10}}>
        <button className={`ir-ctrl-btn-icon ${micOn?"active":"muted"}`} onClick={onToggleMic} title={micOn?"Mute":"Unmute"}>{micOn?<Mic size={18}/>:<MicOff size={18}/>}</button>
        <button className={`ir-ctrl-btn-icon ${cameraOn?"active":"muted"}`} onClick={onToggleCamera} title={cameraOn?"Camera off":"Camera on"}>{cameraOn?<Video size={18}/>:<VideoOff size={18}/>}</button>
        <button className={`ir-ctrl-btn ${isScreenSharing?"recording":""}`} onClick={onToggleScreenShare} style={{height:38,padding:"0 14px",borderRadius:9999,fontSize:12,fontWeight:700,display:"flex",alignItems:"center",gap:6,borderColor:isScreenSharing?"rgba(16,185,129,0.3)":"rgba(255,255,255,0.1)",background:isScreenSharing?"rgba(16,185,129,0.1)":"rgba(255,255,255,0.05)",color:isScreenSharing?"#10b981":"#94a3b8"}}>
          <MonitorUp size={14}/>{isScreenSharing?"SHARING":"SHARE SCREEN"}
        </button>
        <button className={`ir-ctrl-btn-icon ${sttActive?"active":""}`} onClick={onToggleSTT} title="Toggle transcription"><Subtitles size={18}/></button>
        <div style={{position:"relative"}}>
          <button className={`ir-ctrl-btn-icon ${showFlag?"active":""}`} onClick={()=>setShowFlag(f=>!f)} title="Flag candidate"><Flag size={18}/></button>
          {flagStatus&&!showFlag&&<div style={{position:"absolute",top:-22,left:"50%",transform:"translateX(-50%)",fontSize:10,color:"#f59e0b",whiteSpace:"nowrap"}}>Flagged!</div>}
          {showFlag&&(
            <div style={{position:"absolute",bottom:"calc(100% + 10px)",left:"50%",transform:"translateX(-50%)",background:"#18181b",border:"1px solid rgba(160,154,247,0.2)",borderRadius:10,padding:6,width:240,zIndex:100,boxShadow:"0 10px 30px rgba(0,0,0,0.5)"}}>
              {FLAG_REASONS.map(r=>(
                <button key={r.value} onClick={()=>{onFlagReasonChange(r.value);onFlag();setShowFlag(false);}} style={{display:"flex",alignItems:"center",width:"100%",textAlign:"left",padding:"9px 12px",background:"none",border:"none",color:"#e2e8f0",fontSize:13,borderRadius:7,cursor:"pointer",gap:8,transition:"all 0.15s"}} onMouseEnter={e=>(e.currentTarget.style.background="rgba(160,154,247,0.15)")} onMouseLeave={e=>(e.currentTarget.style.background="none")}><Flag size={13} style={{opacity:0.6}}/>{r.label}</button>
              ))}
            </div>
          )}
        </div>
        <button className="ir-ctrl-btn-icon end-call" onClick={onComplete} disabled={completing} title="End Interview">
          {completing?<div className="spinner" style={{width:18,height:18}}/>:<PhoneOff size={18}/>}
        </button>
      </div>
      <div className="ir-ask-bar">
        <span style={{opacity:0.5,display:"flex"}}><Sparkles size={15}/></span>
        <input type="text" placeholder="Ask a question..." value={manualQuestion} onChange={e=>onManualQuestionChange(e.target.value)} onKeyDown={e=>e.key==="Enter"&&onSendManualQuestion()}/>
        <button onClick={onSendManualQuestion} style={{background:"none",border:"none",color:"#818cf8",cursor:"pointer",fontSize:13,fontWeight:600,display:"flex",alignItems:"center",gap:5}}><Send size={13}/>Send</button>
      </div>
    </div>
  );
}
