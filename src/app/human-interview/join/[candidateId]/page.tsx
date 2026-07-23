"use client";
import "@/app/(dashboard)/human-interview/workspace.css";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { apiClient } from "@/lib/interviewer-client";
import { Sparkles, Mic, Video, VideoOff, MicOff, Loader2, PhoneOff, MessageSquare, Send, X, User, Pin, PinOff, MonitorUp } from "lucide-react";
import { LiveKitRoom, VideoTrack, AudioTrack, useTracks, useLocalParticipant, useChat } from "@livekit/components-react";
import { Track } from "livekit-client";

function CandidateVideoGrid() {
  const { localParticipant } = useLocalParticipant();
  const tracks = useTracks([{ source:Track.Source.Camera,withPlaceholder:true },{ source:Track.Source.Microphone,withPlaceholder:false },{ source:Track.Source.ScreenShare,withPlaceholder:false }],{ onlySubscribed:false });
  const cam=tracks.filter(t=>t.source===Track.Source.Camera);
  const audio=tracks.filter(t=>t.source===Track.Source.Microphone&&t.participant?.identity!==localParticipant?.identity);
  const screen=tracks.filter(t=>t.source===Track.Source.ScreenShare);
  const [pinned,setPinned]=useState<string|null>(null);
  const [drag,setDrag]=useState({x:0,y:0});
  const ds=useRef({x:0,y:0,ox:0,oy:0});
  const [dragging,setDragging]=useState(false);
  useEffect(()=>{ if(!dragging)return; const mm=(e:MouseEvent)=>setDrag({x:ds.current.ox+(e.clientX-ds.current.x),y:ds.current.oy+(e.clientY-ds.current.y)}); const mu=()=>setDragging(false); window.addEventListener("mousemove",mm);window.addEventListener("mouseup",mu); return()=>{window.removeEventListener("mousemove",mm);window.removeEventListener("mouseup",mu);}; },[dragging]);
  const total=cam.length+screen.length;
  const single=cam.length===1&&screen.length===0;
  const actualPin=pinned||(total>1?(screen[0]?.participant?.identity||cam.find(t=>t.participant?.identity!==localParticipant?.identity)?.participant?.identity||null):null);
  const gridStyle:React.CSSProperties={flex:1,display:"grid",gridTemplateColumns:single?"1fr":"repeat(2,1fr)",gridTemplateRows:total>2?"repeat(2,1fr)":"1fr",gap:2,background:"#09090b",overflow:"hidden",minHeight:0};
  return (<>
    <div className={`ws-meeting-grid ${actualPin?"has-pinned":""}`} style={actualPin?{display:"block",overflow:"hidden",flex:1,background:"#09090b",position:"relative"}:gridStyle}>
      {cam.map(tr=>{ const p=tr.participant; const isLocal=p?.identity===localParticipant?.identity; const pub=isLocal&&localParticipant?localParticipant.getTrackPublication(Track.Source.Camera):tr.publication; const hasTrack=!!pub?.track; const id=p?.identity||"unknown"; const isPinned=actualPin===id; const isUnpin=actualPin&&!isPinned;
        return (<div key={id} className={`ws-meeting-tile ${isPinned?"pinned":isUnpin?"unpinned":""}`} onMouseDown={isUnpin?e=>{setDragging(true);ds.current={x:e.clientX,y:e.clientY,ox:drag.x,oy:drag.y}}:undefined} style={{position:actualPin?"absolute":"relative",background:"#111113",overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center",minHeight:0,transform:isUnpin?`translate(${drag.x}px,${drag.y}px)`:"none",cursor:isUnpin?(dragging?"grabbing":"grab"):"default"}}>
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {hasTrack?<VideoTrack trackRef={{...tr,publication:pub} as any} style={{width:"100%",height:"100%",objectFit:"cover",transform:isLocal?"scaleX(-1)":undefined}}/>:(<div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",height:"100%",gap:8,color:"#475569"}}><div style={{width:64,height:64,borderRadius:"50%",background:"rgba(255,255,255,0.04)",border:"1px solid rgba(255,255,255,0.08)",display:"flex",alignItems:"center",justifyContent:"center",color:"#71717a",fontSize:26,fontWeight:700}}>{(p?.name||"?").charAt(0).toUpperCase()}</div><div style={{fontSize:13,color:"#e2e8f0",fontWeight:500}}>{p?.name||"Participant"}</div><div style={{fontSize:11,display:"flex",alignItems:"center",gap:4}}><VideoOff size={12}/>Camera off</div></div>)}
          <div className="ws-meeting-label">{isLocal?`${p?.name||"You"} (You)`:(p?.name||"Interviewer")}</div>
          <button className="pin-button" onMouseDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();setPinned(pinned===id?null:id);}}>{pinned===id?<PinOff size={14}/>:<Pin size={14}/>}</button>
        </div>);
      })}
      {screen.map(tr=>{ const p=tr.participant; const hasTrack=!!tr.publication?.track; const id=`screen-${p?.identity||"unknown"}`; const isPinned=actualPin===id||actualPin===p?.identity; const isUnpin=actualPin&&!isPinned;
        return (<div key={id} className={`ws-meeting-tile ${isPinned?"pinned":isUnpin?"unpinned":""}`} style={{position:actualPin?"absolute":"relative",background:"#111113",overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center",minHeight:0}}>
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          {hasTrack&&<VideoTrack trackRef={tr as any} style={{width:"100%",height:"100%",objectFit:"contain"}}/>}
          <div className="ws-meeting-label">{p?.name||"Screen Share"}</div>
          <button className="pin-button" onMouseDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();setPinned(pinned===id?null:id);}}>{pinned===id?<PinOff size={14}/>:<Pin size={14}/>}</button>
        </div>);
      })}
    </div>
    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
    {audio.map(tr=>tr.publication?.track?<AudioTrack key={tr.participant?.identity} trackRef={tr as any}/>:null)}
  </>);
}

function CandidateChat({ isOpen, onClose }: { isOpen:boolean; onClose:()=>void }) {
  const { chatMessages, send, isSending } = useChat();
  const [msg, setMsg] = useState("");
  const handleSend = async () => { if(!msg.trim()||isSending) return; try { await send(msg); setMsg(""); } catch(e){console.error(e);} };
  if (!isOpen) return null;
  return (
    <div style={{width:320,background:"#1C1C20",borderLeft:"1px solid #33333C",display:"flex",flexDirection:"column",height:"100%",flexShrink:0}}>
      <div style={{padding:"14px 16px",borderBottom:"1px solid #33333C",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <div style={{fontWeight:600,fontSize:14,color:"#e2e8f0",display:"flex",alignItems:"center",gap:6}}><MessageSquare size={15}/>Meeting Chat</div>
        <button onClick={onClose} style={{background:"none",border:"none",color:"#94a3b8",cursor:"pointer"}}><X size={17}/></button>
      </div>
      <div style={{flex:1,overflowY:"auto",padding:14,display:"flex",flexDirection:"column",gap:12}}>
        {chatMessages.length===0?<div style={{margin:"auto",color:"#64748b",fontSize:13}}>No messages yet. Say hi!</div>:chatMessages.map((c,i)=>{ const local=c.from?.isLocal; return (<div key={i} style={{display:"flex",gap:8,flexDirection:local?"row-reverse":"row"}}><div style={{width:26,height:26,borderRadius:"50%",background:local?"#A09AF7":"rgba(160,154,247,0.3)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}><User size={13}/></div><div style={{display:"flex",flexDirection:"column",alignItems:local?"flex-end":"flex-start",maxWidth:"75%"}}><div style={{fontSize:11,fontWeight:600,color:"#e2e8f0",marginBottom:3}}>{local?"You":(c.from?.name||"Unknown")}</div><div style={{background:local?"#A09AF7":"rgba(160,154,247,0.2)",color:local?"#fff":"#e2e8f0",padding:"7px 11px",borderRadius:10,fontSize:13,lineHeight:1.4,wordBreak:"break-word"}}>{c.message}</div></div></div>); })}
      </div>
      <div style={{padding:"10px 14px",borderTop:"1px solid #33333C"}}>
        <div style={{display:"flex",background:"rgba(255,255,255,0.04)",borderRadius:20,padding:"4px 4px 4px 14px",alignItems:"center",border:"1px solid rgba(255,255,255,0.09)"}}>
          <input type="text" placeholder="Send a message..." value={msg} onChange={e=>setMsg(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleSend()} style={{flex:1,background:"none",border:"none",color:"#e2e8f0",fontSize:13,outline:"none"}}/>
          <button onClick={handleSend} disabled={isSending||!msg.trim()} style={{background:msg.trim()?"#A09AF7":"transparent",border:"none",color:msg.trim()?"white":"#475569",cursor:msg.trim()?"pointer":"default",display:"flex",alignItems:"center",justifyContent:"center",width:30,height:30,borderRadius:"50%"}}><Send size={13}/></button>
        </div>
      </div>
    </div>
  );
}

function CandidateControls({ onLeave, chatOpen, setChatOpen }: { onLeave:()=>void; chatOpen:boolean; setChatOpen:(v:boolean)=>void }) {
  const { localParticipant } = useLocalParticipant();
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  useEffect(()=>{ if(!localParticipant) return; const h=(t:any)=>{ if(t.source==="screen_share") setScreenOn(false); }; localParticipant.on("localTrackUnpublished",h); return () => { localParticipant.off("localTrackUnpublished",h); }; },[localParticipant]);
  const btnStyle=(on:boolean,danger?:boolean):React.CSSProperties=>({width:44,height:44,borderRadius:"50%",border:"none",cursor:"pointer",background:danger?"#ef4444":on?"rgba(255,255,255,0.08)":"rgba(239,68,68,0.15)",color:danger?"white":on?"#e2e8f0":"#f87171",display:"flex",alignItems:"center",justifyContent:"center",transition:"all 0.2s"});
  return (
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:12,padding:"14px 24px",borderTop:"1px solid rgba(255,255,255,0.06)",background:"rgba(255,255,255,0.02)",flexShrink:0}}>
      <button style={btnStyle(micOn)} onClick={()=>{const n=!micOn;localParticipant?.setMicrophoneEnabled(n).catch(console.error);setMicOn(n);}}>{micOn?<Mic size={18}/>:<MicOff size={18}/>}</button>
      <button style={btnStyle(camOn)} onClick={()=>{const n=!camOn;localParticipant?.setCameraEnabled(n).catch(console.error);setCamOn(n);}}>{camOn?<Video size={18}/>:<VideoOff size={18}/>}</button>
      <button style={{...btnStyle(screenOn),background:screenOn?"rgba(16,185,129,0.15)":"rgba(255,255,255,0.08)",color:screenOn?"#10b981":"#e2e8f0"}} onClick={async()=>{ try{const n=!screenOn;await localParticipant?.setScreenShareEnabled(n,{resolution:{width:1920,height:1080,frameRate:30}},{videoEncoding:{maxBitrate:5000000,maxFramerate:30}});setScreenOn(n);}catch{setScreenOn(false);} }}><MonitorUp size={18}/></button>
      <button style={{...btnStyle(chatOpen),background:chatOpen?"rgba(160,154,247,0.15)":"rgba(255,255,255,0.08)",color:chatOpen?"#A09AF7":"#e2e8f0"}} onClick={()=>setChatOpen(!chatOpen)}><MessageSquare size={18}/></button>
      <button style={{width:50,height:50,borderRadius:"50%",border:"none",cursor:"pointer",background:"#ef4444",color:"white",display:"flex",alignItems:"center",justifyContent:"center"}} onClick={onLeave}><PhoneOff size={20}/></button>
    </div>
  );
}

export default function CandidateJoinPage() {
  const params = useParams<{ candidateId: string }>();
  const candidateId = params?.candidateId ?? "";
  const [status, setStatus] = useState<"ready"|"loading"|"joined"|"error"|"left">("ready");
  const [candidateName, setCandidateName] = useState("");
  const [token, setToken] = useState<string|null>(null);
  const [url, setUrl] = useState<string|null>(null);
  const [chatOpen, setChatOpen] = useState(false);

  const handleJoin = async () => {
    if (!candidateName.trim()) return;
    setStatus("loading");
    try {
      const { token: t, livekit_url } = await apiClient.getMeetingToken(candidateId, candidateName.trim(), false);
      setToken(t); setUrl(livekit_url); setStatus("joined");
    } catch { setStatus("error"); }
  };

  return (
    <div style={{width:"100vw",height:"100vh",background:"#09090b",display:"flex",flexDirection:"column",overflow:"hidden"}}>
      <div style={{display:"flex",alignItems:"center",gap:12,padding:"14px 24px",borderBottom:"1px solid rgba(255,255,255,0.06)",background:"rgba(255,255,255,0.02)",flexShrink:0}}>
        <div style={{width:32,height:32,borderRadius:8,background:"linear-gradient(135deg,#A09AF7,#7c6fef)",display:"flex",alignItems:"center",justifyContent:"center"}}><Sparkles size={15} color="white"/></div>
        <div><div style={{fontSize:14,fontWeight:700,color:"#e2e8f0"}}>Interview Copilot</div><div style={{fontSize:11,color:"#64748b"}}>Secure video session</div></div>
        {status==="joined"&&<div style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:6,padding:"3px 10px",background:"rgba(16,185,129,0.08)",border:"1px solid rgba(16,185,129,0.2)",borderRadius:20}}><div style={{width:6,height:6,borderRadius:"50%",background:"#10b981",animation:"ws-pulse 2s ease-in-out infinite"}}/><span style={{fontSize:11,color:"#10b981",fontWeight:500}}>Connected</span></div>}
      </div>

      {status==="joined"&&token&&url?(
        <LiveKitRoom serverUrl={url} token={token} connect video={false} audio={false} style={{display:"flex",flexDirection:"column",flex:1,background:"#09090b",minHeight:0}}>
          <div style={{display:"flex",flex:1,minHeight:0,overflow:"hidden"}}><CandidateVideoGrid/><CandidateChat isOpen={chatOpen} onClose={()=>setChatOpen(false)}/></div>
          <CandidateControls onLeave={()=>{setToken(null);setUrl(null);setStatus("left");}} chatOpen={chatOpen} setChatOpen={setChatOpen}/>
        </LiveKitRoom>
      ):status==="left"?(
        <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center"}}>
          <div style={{textAlign:"center",color:"#64748b"}}>
            <div style={{fontSize:48,marginBottom:16,opacity:0.3}}>👋</div>
            <div style={{fontSize:18,fontWeight:600,color:"#e2e8f0",marginBottom:8}}>Interview ended</div>
            <div style={{fontSize:13}}>Thank you for your time. You can close this tab.</div>
          </div>
        </div>
      ):(
        <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center"}}>
          <div style={{width:400,padding:40,background:"rgba(255,255,255,0.03)",border:"1px solid rgba(255,255,255,0.06)",borderRadius:16,textAlign:"center"}}>
            <div style={{width:64,height:64,borderRadius:"50%",margin:"0 auto 20px",background:"linear-gradient(135deg,#A09AF7,#7c6fef)",display:"flex",alignItems:"center",justifyContent:"center"}}><Video size={27} color="white"/></div>
            <h1 style={{fontSize:22,fontWeight:700,color:"#e2e8f0",marginBottom:8}}>Join Interview</h1>
            <p style={{fontSize:13,color:"#64748b",marginBottom:28,lineHeight:1.5}}>Enter your name to join the video session.<br/>Make sure your camera and microphone are enabled.</p>
            {status==="loading"?<div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,color:"#A09AF7"}}><Loader2 size={18} style={{animation:"spin 0.7s linear infinite"}}/><span style={{fontSize:13}}>Connecting...</span></div>:status==="error"?<div style={{color:"#ef4444",fontSize:13,marginBottom:16}}>Failed to connect. Please refresh and try again.</div>:null}
            {(status==="ready"||status==="error")&&(
              <>
                <input type="text" placeholder="Your full name" value={candidateName} onChange={e=>setCandidateName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleJoin()} autoFocus style={{width:"100%",padding:"12px 16px",fontSize:14,background:"rgba(255,255,255,0.04)",border:"1px solid rgba(255,255,255,0.1)",borderRadius:10,color:"#e2e8f0",outline:"none",marginBottom:16,boxSizing:"border-box"}}/>
                <button onClick={handleJoin} disabled={!candidateName.trim()} style={{width:"100%",padding:"12px 0",fontSize:14,fontWeight:700,background:candidateName.trim()?"linear-gradient(135deg,#A09AF7,#7c6fef)":"rgba(255,255,255,0.05)",color:candidateName.trim()?"white":"#475569",border:"none",borderRadius:10,cursor:candidateName.trim()?"pointer":"not-allowed",transition:"all 0.2s",display:"flex",alignItems:"center",justifyContent:"center",gap:8}}><Mic size={15}/>Join Meeting</button>
              </>
            )}
          </div>
        </div>
      )}
      <style>{`@keyframes spin{to{transform:rotate(360deg);}}`}</style>
    </div>
  );
}
