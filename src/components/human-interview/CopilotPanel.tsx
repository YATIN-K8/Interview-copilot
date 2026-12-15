"use client";
import React, { useState, useRef, useEffect } from "react";
import { useMeeting } from "./MeetingProvider";
import { ChevronUp, ChevronDown, MessageSquare, Lightbulb, Send, User, Volume2, Mic } from "lucide-react";

interface TranscriptEntry { speaker: "interviewer"|"candidate"; text: string; time: string; questionNum?: number; }
interface SuggestedQuestion { question: string; reason: string; skill_tested: string; priority: number; question_type: string; }

function ChatBox() {
  const { chatMessages, sendChat, isSendingChat } = useMeeting();
  const [msg, setMsg] = useState("");
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chatMessages]);
  const handleSend = async () => {
    if (!msg.trim() || isSendingChat) return;
    try { await sendChat(msg.trim()); setMsg(""); } catch(e) { console.error("Chat send failed:", e); }
  };
  return (
    <div style={{flex:1,display:"flex",flexDirection:"column",height:"100%"}}>
      <div style={{flex:1,overflowY:"auto",padding:16,display:"flex",flexDirection:"column",gap:12}}>
        {chatMessages.length===0?(<div style={{margin:"auto",color:"hsl(var(--muted-foreground))",fontSize:13,textAlign:"center"}}>No messages yet.<br/>The candidate will see messages you send here.</div>):(
          chatMessages.map((c,i)=>{const t=new Date(c.timestamp).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});return(
            <div key={i} style={{display:"flex",gap:8,flexDirection:c.from.isLocal?"row-reverse":"row"}}>
              <div style={{width:26,height:26,borderRadius:"50%",background:c.from.isLocal?"hsl(var(--royal))":"hsl(var(--royal-icon) / 0.3)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}><User size={13}/></div>
              <div style={{display:"flex",flexDirection:"column",alignItems:c.from.isLocal?"flex-end":"flex-start",maxWidth:"75%"}}>
                <div style={{display:"flex",gap:6,marginBottom:3}}><span style={{fontSize:11,fontWeight:600,color:"hsl(var(--foreground))"}}>{c.from.isLocal?"You":c.from.name}</span><span style={{fontSize:10,color:"hsl(var(--muted-foreground))"}}>{t}</span></div>
                <div style={{background:c.from.isLocal?"hsl(var(--royal))":"hsl(var(--royal-icon) / 0.2)",color:c.from.isLocal?"#fff":"hsl(var(--foreground))",padding:"7px 11px",borderRadius:10,fontSize:13,lineHeight:1.4,wordBreak:"break-word"}}>{c.message}</div>
              </div>
            </div>
          );})
        )}
        <div ref={chatEndRef}/>
      </div>
      <div style={{padding:"10px 14px",borderTop:"1px solid hsl(var(--foreground) / 0.07)"}}>
        <div style={{display:"flex",background:"hsl(var(--foreground) / 0.04)",borderRadius:20,padding:"4px 4px 4px 14px",alignItems:"center",border:"1px solid hsl(var(--foreground) / 0.09)"}}>
          <input type="text" placeholder="Send a message to candidate..." value={msg} onChange={e=>setMsg(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleSend()} style={{flex:1,background:"none",border:"none",color:"hsl(var(--foreground))",fontSize:13,outline:"none"}}/>
          <button onClick={handleSend} disabled={isSendingChat||!msg.trim()} style={{background:msg.trim()?"hsl(var(--royal))":"transparent",border:"none",color:msg.trim()?"white":"hsl(var(--muted-foreground))",cursor:msg.trim()&&!isSendingChat?"pointer":"default",display:"flex",alignItems:"center",justifyContent:"center",width:30,height:30,borderRadius:"50%",transition:"all 0.2s"}}><Send size={13}/></button>
        </div>
      </div>
    </div>
  );
}

interface Props {
  collapsed: boolean; onToggleCollapse: ()=>void; sttActive: boolean;
  suggestions: SuggestedQuestion[]; loadingSuggestions: boolean;
  selectedQuestion: string;
  onUseSuggestion: (q:string)=>void; onTriggerCopilot: ()=>void;
  transcript: TranscriptEntry[]; interimText: string; activeSpeaker?: "interviewer"|"candidate"|"idle";
  candidateName: string; transcriptEndRef: React.RefObject<HTMLDivElement>;
  activeTab: "transcript"|"suggestions"|"chat"; onTabChange: (t:"transcript"|"suggestions"|"chat")=>void;
}

export default function CopilotPanel({ collapsed, onToggleCollapse, suggestions, loadingSuggestions, selectedQuestion, onUseSuggestion, onTriggerCopilot, transcript, interimText, activeSpeaker = "idle", candidateName, transcriptEndRef, activeTab, onTabChange }: Props) {
  const [width, setWidth] = useState(420);
  const resizing = useRef(false);
  useEffect(() => {
    const mm = (e: PointerEvent) => { if (!resizing.current) return; setWidth(()=>Math.max(280,Math.min(window.innerWidth*0.38,window.innerWidth-e.clientX))); };
    const mu = () => { resizing.current=false; };
    window.addEventListener("pointermove",mm); window.addEventListener("pointerup",mu); window.addEventListener("pointercancel", mu);
    return ()=>{ window.removeEventListener("pointermove",mm); window.removeEventListener("pointerup",mu); window.removeEventListener("pointercancel", mu); };
  }, []);
  return (
    <div className={`ir-copilot-panel ${collapsed?"collapsed":""}`} style={collapsed?undefined:{width,flex:`0 0 ${width}px`}}>
      {!collapsed&&<div role="separator" aria-label="Resize side panel" aria-orientation="vertical"
          aria-valuenow={width} aria-valuemin={280} aria-valuemax={Math.max(width, typeof window === "undefined" ? width : Math.floor(window.innerWidth * 0.38))}
          tabIndex={0} onKeyDown={event => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
            event.preventDefault()
            const delta = event.key === "ArrowLeft" ? 16 : -16
            setWidth(previous => Math.max(280, Math.min(Math.max(previous, window.innerWidth * 0.38), previous + delta)))
          }} onPointerDown={()=>{resizing.current=true;}} style={{position:"absolute",top:0,bottom:0,left:-4,width:8,touchAction: "none", cursor:"col-resize",zIndex:10}}/>}
      <div className="ir-copilot-header">
        <span className="ir-copilot-title">Interview Copilot</span>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "3px 8px",
            borderRadius: 12,
            background: activeSpeaker === "candidate" ? "rgba(16,185,129,0.12)" : activeSpeaker === "interviewer" ? "rgba(99,102,241,0.12)" : "hsl(var(--foreground) / 0.05)",
            border: "1px solid",
            borderColor: activeSpeaker === "candidate" ? "rgba(16,185,129,0.3)" : activeSpeaker === "interviewer" ? "rgba(99,102,241,0.3)" : "hsl(var(--foreground) / 0.08)",
            fontSize: 11,
            color: activeSpeaker === "candidate" ? "#34d399" : activeSpeaker === "interviewer" ? "#a5b4fc" : "hsl(var(--muted-foreground))"
          }}>
            <span style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: activeSpeaker === "candidate" ? "#10b981" : activeSpeaker === "interviewer" ? "hsl(var(--indicator))" : "hsl(var(--muted-foreground))",
              boxShadow: activeSpeaker !== "idle" ? "0 0 8px currentColor" : "none"
            }} />
            <span>{activeSpeaker === "candidate" ? `${candidateName}` : activeSpeaker === "interviewer" ? "Interviewer" : "Auto Diarizer Active"}</span>
          </div>
          <button onClick={onToggleCollapse} style={{background:"none",border:"none",color:"hsl(var(--muted-foreground))",cursor:"pointer",display:"flex"}}>{collapsed?<ChevronUp size={16}/>:<ChevronDown size={16}/>}</button>
        </div>
      </div>
      {!collapsed&&(
        <div style={{flex:1,display:"flex",flexDirection:"column",minHeight:0,overflow:"hidden",padding:"0 12px"}}>
          <div style={{display:"flex",gap:4,padding:"8px 0"}}>
            {(["transcript","suggestions","chat"] as const).map(tab=>(
              <button key={tab} className={`ir-section-tab ${activeTab===tab?"active":""}`} onClick={()=>onTabChange(tab)} style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
                {tab==="transcript"?<MessageSquare size={13}/>:tab==="suggestions"?<Lightbulb size={13}/>:<MessageSquare size={13}/>}
                {tab==="transcript"?"Transcript":tab==="suggestions"?`Follow-ups${suggestions.length>0?` (${suggestions.length})`:""}`:  "Chat"}
              </button>
            ))}
          </div>
          <div style={{flex:1,overflow:"hidden",display:"flex",flexDirection:"column"}}>
            {activeTab==="transcript"&&(
              <div role="log" aria-live="polite" aria-label="Real-time interview transcript" style={{flex:1,overflowY:"auto",padding:"4px 0",scrollbarWidth:"thin"}}>
                {transcript.length===0&&!interimText&&<div style={{textAlign:"center",padding:32,color:"hsl(var(--muted-foreground))",fontSize:13}}>Start speaking to capture the conversation</div>}
                {transcript.map((e,i)=>(
                  <div key={i} style={{padding:"6px 0",borderBottom:"none"}}>
                    <div style={{display:"flex",alignItems:"flex-start",gap:8}}>
                      <div style={{marginTop:3,color:e.speaker==="interviewer"?"#ef4444":"hsl(var(--muted-foreground))"}}>{e.speaker==="interviewer"?<Volume2 size={14}/>:<Mic size={14}/>}</div>
                      <div style={{flex:1,fontSize:13,color:"hsl(var(--muted-foreground))",lineHeight:1.6}}>
                        <span style={{fontWeight:600,color:e.speaker==="interviewer"?"#ef4444":"hsl(var(--muted-foreground))",marginRight:4}}>{e.speaker==="interviewer"?"Interviewer":candidateName}:</span>{e.text}
                      </div>
                    </div>
                  </div>
                ))}
                {interimText&&<div style={{padding:"6px 0",opacity:0.6}}><div style={{display:"flex",gap:8}}><div style={{marginTop:3,color:activeSpeaker==="interviewer"?"#ef4444":"hsl(var(--muted-foreground))"}}>{activeSpeaker==="interviewer"?<Volume2 size={14}/>:<Mic size={14}/>}</div><div style={{fontSize:13,color:"hsl(var(--muted-foreground))",fontStyle:"italic"}}><span style={{fontWeight:600,color:activeSpeaker==="interviewer"?"#ef4444":"hsl(var(--muted-foreground))",marginRight:4}}>{activeSpeaker==="interviewer"?"Interviewer":candidateName}:</span>{interimText}...</div></div></div>}
                <div ref={transcriptEndRef}/>
              </div>
            )}
            {activeTab==="suggestions"&&(
              <div role="region" aria-live="polite" aria-label="AI Copilot Suggestions" style={{flex:1,overflowY:"auto",padding:"4px 0",scrollbarWidth:"thin"}}>
                {loadingSuggestions?(<div style={{textAlign:"center",padding:20}}><div className="spinner" style={{width:20,height:20,margin:"0 auto 8px"}}/><div style={{fontSize:12,color:"hsl(var(--muted-foreground))"}}>Analyzing transcript...</div></div>):suggestions.length>0?(
                  suggestions.map((s)=>(
                    <button type="button" aria-pressed={selectedQuestion===s.question} style={{width:"100%",textAlign:"left",borderColor:selectedQuestion===s.question?"hsl(var(--indicator))":undefined}} key={s.question} className="ir-copilot-suggestion" onClick={()=>onUseSuggestion(s.question)}>
                      <div className="sg-type">Follow Up · Priority {s.priority}</div>
                      <div className="sg-text">{s.question}</div>
                    </button>
                  ))
                ):(
                  <div style={{textAlign:"center",padding:20,color:"hsl(var(--muted-foreground))",fontSize:12}}>
                    <div style={{marginBottom:12}}>{transcript.length===0?"Start the interview to get AI follow-up suggestions":"Click to generate AI follow-up questions."}</div>
                    <button onClick={onTriggerCopilot} disabled={transcript.length===0} className="ir-ctrl-btn" style={{opacity:transcript.length===0?0.5:1}}>Generate Follow-ups</button>
                  </div>
                )}
              </div>
            )}
            <div style={{display:activeTab==="chat"?"flex":"none",flex:1,flexDirection:"column",height:"100%"}}><ChatBox/></div>
          </div>
        </div>
      )}
    </div>
  );
}
