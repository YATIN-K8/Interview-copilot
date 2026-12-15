"use client";
import { tileMoveHandler } from "@/lib/tile-move";
import { AntifirmWordmark } from "@/components/ui/antifirm-logo";
import "@/app/(dashboard)/human-interview/workspace.css";
import {  useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { apiClient } from "@/lib/interviewer-client";
import { Mic, Video, VideoOff, MicOff, PhoneOff, MessageSquare, Send, X, User, Pin, PinOff, MonitorUp } from "lucide-react";
import { type TrackReference, LiveKitRoom, VideoTrack, AudioTrack, useTracks, useLocalParticipant, useChat } from "@livekit/components-react";
import { type LocalTrackPublication, Track } from "livekit-client";
import { PreFlightGreenRoom } from "@/components/interview/PreFlightGreenRoom";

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
  useEffect(()=>{ if(!dragging)return; const mm=(e:PointerEvent)=>setDrag({x:ds.current.ox+(e.clientX-ds.current.x),y:ds.current.oy+(e.clientY-ds.current.y)}); const mu=()=>setDragging(false); window.addEventListener("pointermove",mm);window.addEventListener("pointerup",mu); window.addEventListener("pointercancel", mu); return()=>{window.removeEventListener("pointermove",mm);window.removeEventListener("pointerup",mu); window.removeEventListener("pointercancel", mu);}; },[dragging]);
  const total=cam.length+screen.length;
  const single=cam.length===1&&screen.length===0;
  const actualPin=pinned||(total>1?(screen[0]?.participant?.identity||cam.find(t=>t.participant?.identity!==localParticipant?.identity)?.participant?.identity||null):null);
  const gridStyle:React.CSSProperties={flex:1,display:"grid",gridTemplateColumns:single?"1fr":"repeat(2,1fr)",gridTemplateRows:total>2?"repeat(2,1fr)":"1fr",gap:2,background:"hsl(var(--background))",overflow:"hidden",minHeight:0};
  return (<>
    <div className={`ws-meeting-grid ${actualPin?"has-pinned":""}`} style={actualPin?{display:"block",overflow:"hidden",flex:1,background:"hsl(var(--background))",position:"relative"}:gridStyle}>
      {cam.map(tr=>{ const p=tr.participant; const isLocal=p?.identity===localParticipant?.identity; const pub=isLocal&&localParticipant?localParticipant.getTrackPublication(Track.Source.Camera):tr.publication; const hasTrack=!!pub?.track; const id=p?.identity||"unknown"; const isPinned=actualPin===id; const isUnpin=actualPin&&!isPinned;
        return (<div key={id} className={`ws-meeting-tile ${isPinned?"pinned":isUnpin?"unpinned":""}`} onPointerDown={isUnpin?e=>{setDragging(true);ds.current={x:e.clientX,y:e.clientY,ox:drag.x,oy:drag.y}}:undefined} style={{position:actualPin?"absolute":"relative",background:"hsl(var(--card))",overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center",minHeight:0,touchAction:isUnpin?"none":undefined,transform:isUnpin?`translate(${drag.x}px,${drag.y}px)`:"none",cursor:isUnpin?(dragging?"grabbing":"grab"):"default"}}>
          {hasTrack?<VideoTrack trackRef={{...tr,publication:pub} as TrackReference} style={{width:"100%",height:"100%",objectFit:"cover",transform:isLocal?"scaleX(-1)":undefined}}/>:(<div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",height:"100%",gap:8,color:"hsl(var(--muted-foreground))"}}><div style={{width:64,height:64,borderRadius:"50%",background:"hsl(var(--foreground) / 0.04)",border:"1px solid hsl(var(--foreground) / 0.08)",display:"flex",alignItems:"center",justifyContent:"center",color:"hsl(var(--muted-foreground))",fontSize:26,fontWeight:700}}>{(p?.name||"?").charAt(0).toUpperCase()}</div><div style={{fontSize:13,color:"hsl(var(--foreground))",fontWeight:500}}>{p?.name||"Participant"}</div><div style={{fontSize:11,display:"flex",alignItems:"center",gap:4}}><VideoOff size={12}/>Camera off</div></div>)}
          <div className="ws-meeting-label">{isLocal?`${p?.name||"You"} (You)`:(p?.name||"Interviewer")}</div>
          <button className="pin-button"
              aria-keyshortcuts={isUnpin ? "ArrowLeft ArrowRight ArrowUp ArrowDown Home" : undefined}
              onKeyDown={isUnpin ? tileMoveHandler(setDrag) : undefined} onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();setPinned(pinned===id?null:id);}} aria-label={pinned===id?"Unpin participant":"Pin participant"} title={pinned===id?"Unpin participant":"Pin participant"}>{pinned===id?<PinOff size={14}/>:<Pin size={14}/>}</button>
        </div>);
      })}
      {screen.map(tr=>{ const p=tr.participant; const hasTrack=!!tr.publication?.track; const id=`screen-${p?.identity||"unknown"}`; const isPinned=actualPin===id||actualPin===p?.identity; const isUnpin=actualPin&&!isPinned;
        return (<div key={id} className={`ws-meeting-tile ${isPinned?"pinned":isUnpin?"unpinned":""}`} style={{position:actualPin?"absolute":"relative",background:"hsl(var(--card))",overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center",minHeight:0}}>
          {hasTrack&&<VideoTrack trackRef={tr as TrackReference} style={{width:"100%",height:"100%",objectFit:"contain"}}/>}
          <div className="ws-meeting-label">{p?.name||"Screen Share"}</div>
          <button className="pin-button"
              aria-keyshortcuts={isUnpin ? "ArrowLeft ArrowRight ArrowUp ArrowDown Home" : undefined}
              onKeyDown={isUnpin ? tileMoveHandler(setDrag) : undefined} onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();setPinned(pinned===id?null:id);}} aria-label={pinned===id?"Unpin participant":"Pin participant"} title={pinned===id?"Unpin participant":"Pin participant"}>{pinned===id?<PinOff size={14}/>:<Pin size={14}/>}</button>
        </div>);
      })}
    </div>
    {audio.map(tr=>tr.publication?.track?<AudioTrack key={tr.participant?.identity} trackRef={tr as TrackReference}/>:null)}
  </>);
}

function CandidateChat({ isOpen, onClose }: { isOpen:boolean; onClose:()=>void }) {
  const { chatMessages, send, isSending } = useChat();
  const [msg, setMsg] = useState("");
  const handleSend = async () => { if(!msg.trim()||isSending) return; try { await send(msg); setMsg(""); } catch(e){console.error(e);} };
  if (!isOpen) return null;
  return (
    <div style={{width:320,background:"hsl(var(--card))",borderLeft:"1px solid hsl(var(--border))",display:"flex",flexDirection:"column",height:"100%",flexShrink:0}}>
      <div style={{padding:"14px 16px",borderBottom:"1px solid hsl(var(--border))",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <div style={{fontWeight:600,fontSize:14,color:"hsl(var(--foreground))",display:"flex",alignItems:"center",gap:6}}><MessageSquare size={15}/>Meeting Chat</div>
        <button onClick={onClose} aria-label="Close meeting chat" title="Close chat" style={{background:"none",border:"none",color:"hsl(var(--muted-foreground))",cursor:"pointer"}}><X size={17}/></button>
      </div>
      <div style={{flex:1,overflowY:"auto",padding:14,display:"flex",flexDirection:"column",gap:12}}>
        {chatMessages.length===0?<div style={{margin:"auto",color:"hsl(var(--muted-foreground))",fontSize:13}}>No messages yet. Say hi!</div>:chatMessages.map((c,i)=>{ const local=c.from?.isLocal; return (<div key={i} style={{display:"flex",gap:8,flexDirection:local?"row-reverse":"row"}}><div style={{width:26,height:26,borderRadius:"50%",background:local?"hsl(var(--royal))":"hsl(var(--royal-icon) / 0.3)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}><User size={13}/></div><div style={{display:"flex",flexDirection:"column",alignItems:local?"flex-end":"flex-start",maxWidth:"75%"}}><div style={{fontSize:11,fontWeight:600,color:"hsl(var(--foreground))",marginBottom:3}}>{local?"You":(c.from?.name||"Unknown")}</div><div style={{background:local?"hsl(var(--royal))":"hsl(var(--royal-icon) / 0.2)",color:local?"#fff":"hsl(var(--foreground))",padding:"7px 11px",borderRadius:10,fontSize:13,lineHeight:1.4,wordBreak:"break-word"}}>{c.message}</div></div></div>); })}
      </div>
      <div style={{padding:"10px 14px",borderTop:"1px solid hsl(var(--border))"}}>
        <div style={{display:"flex",background:"hsl(var(--foreground) / 0.04)",borderRadius:20,padding:"4px 4px 4px 14px",alignItems:"center",border:"1px solid hsl(var(--foreground) / 0.09)"}}>
          <input id="candidate-chat-input" aria-label="Send a message to meeting" type="text" placeholder="Send a message..." value={msg} onChange={e=>setMsg(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleSend()} style={{flex:1,background:"none",border:"none",color:"hsl(var(--foreground))",fontSize:13,outline:"none"}}/>
          <button onClick={handleSend} disabled={isSending||!msg.trim()} aria-label="Send message" title="Send" style={{background:msg.trim()?"hsl(var(--royal))":"transparent",border:"none",color:msg.trim()?"white":"hsl(var(--muted-foreground))",cursor:msg.trim()?"pointer":"default",display:"flex",alignItems:"center",justifyContent:"center",width:30,height:30,borderRadius:"50%"}}><Send size={13}/></button>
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
  useEffect(()=>{ if(!localParticipant) return; const h=(t: LocalTrackPublication)=>{ if(t.source==="screen_share") setScreenOn(false); }; localParticipant.on("localTrackUnpublished",h); return () => { localParticipant.off("localTrackUnpublished", h); }; },[localParticipant]);
  const btnStyle=(on:boolean,danger?:boolean):React.CSSProperties=>({width:44,height:44,borderRadius:"50%",border:"none",cursor:"pointer",background:danger?"#ef4444":on?"hsl(var(--foreground) / 0.08)":"rgba(239,68,68,0.15)",color:danger?"white":on?"hsl(var(--foreground))":"#f87171",display:"flex",alignItems:"center",justifyContent:"center",transition:"all 0.2s"});
  return (
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:12,padding:"14px 24px",borderTop:"1px solid hsl(var(--foreground) / 0.06)",background:"hsl(var(--foreground) / 0.02)",flexShrink:0}}>
      <button style={btnStyle(micOn)} onClick={()=>{const n=!micOn;localParticipant?.setMicrophoneEnabled(n).catch(console.error);setMicOn(n);}} aria-label={micOn?"Mute microphone":"Unmute microphone"} title={micOn?"Mute microphone":"Unmute microphone"}>{micOn?<Mic size={18}/>:<MicOff size={18}/>}</button>
      <button style={btnStyle(camOn)} onClick={()=>{const n=!camOn;localParticipant?.setCameraEnabled(n).catch(console.error);setCamOn(n);}} aria-label={camOn?"Turn camera off":"Turn camera on"} title={camOn?"Turn camera off":"Turn camera on"}>{camOn?<Video size={18}/>:<VideoOff size={18}/>}</button>
      <button style={{...btnStyle(screenOn),background:screenOn?"rgba(160,185,129,0.15)":"hsl(var(--foreground) / 0.08)",color:screenOn?"#10b981":"hsl(var(--foreground))"}} onClick={async()=>{ try{const n=!screenOn;await localParticipant?.setScreenShareEnabled(n,{resolution:{width:1920,height:1080,frameRate:30}},{videoEncoding:{maxBitrate:5000000,maxFramerate:30}});setScreenOn(n);}catch{setScreenOn(false);} }} aria-label={screenOn?"Stop screen sharing":"Share your screen"} title={screenOn?"Stop screen sharing":"Share screen"}><MonitorUp size={18}/></button>
      <button style={{...btnStyle(chatOpen),background:chatOpen?"hsl(var(--royal-icon) / 0.15)":"hsl(var(--foreground) / 0.08)",color:chatOpen?"hsl(var(--link))":"hsl(var(--foreground))"}} onClick={()=>setChatOpen(!chatOpen)} aria-label={chatOpen?"Close chat":"Open chat"} title={chatOpen?"Close chat":"Open chat"}><MessageSquare size={18}/></button>
      <button style={{width:50,height:50,borderRadius:"50%",border:"none",cursor:"pointer",background:"#ef4444",color:"white",display:"flex",alignItems:"center",justifyContent:"center"}} onClick={onLeave} aria-label="Leave interview room" title="Leave call"><PhoneOff size={20}/></button>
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
  const [initialMedia, setInitialMedia] = useState<{ camera: boolean; mic: boolean }>({ camera: true, mic: true });

  const handleJoinFromGreenRoom = async (settings: {
    candidateName: string;
    cameraId?: string;
    micId?: string;
    cameraEnabled: boolean;
    micEnabled: boolean;
  }) => {
    setStatus("loading");
    setCandidateName(settings.candidateName);
    setInitialMedia({ camera: settings.cameraEnabled, mic: settings.micEnabled });
    try {
      const { token: t, livekit_url } = await apiClient.getMeetingToken(candidateId, settings.candidateName, false);
      setToken(t);
      setUrl(livekit_url);
      setStatus("joined");
    } catch {
      setStatus("error");
    }
  };

  if (status !== "joined" && status !== "left") {
    return (
      <PreFlightGreenRoom
        initialCandidateName={candidateName}
        onJoin={handleJoinFromGreenRoom}
        joining={status === "loading"}
        roomTitle="Technical Assessment"
      />
    );
  }

  return (
    <div style={{width:"100vw",height:"100vh",background:"hsl(var(--background))",display:"flex",flexDirection:"column",overflow:"hidden"}}>
      <div style={{display:"flex",alignItems:"center",gap:12,padding:"14px 24px",borderBottom:"1px solid hsl(var(--foreground) / 0.06)",background:"hsl(var(--foreground) / 0.02)",flexShrink:0}}>
        <div><AntifirmWordmark /><div style={{fontSize:11,color:"hsl(var(--muted-foreground))"}}>Secure video session</div></div>
        {status==="joined"&&<div style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:6,padding:"3px 10px",background:"rgba(16,185,129,0.08)",border:"1px solid rgba(16,185,129,0.2)",borderRadius:20}}><div style={{width:6,height:6,borderRadius:"50%",background:"#10b981",animation:"ws-pulse 2s ease-in-out infinite"}}/><span style={{fontSize:11,color:"#10b981",fontWeight:500}}>Connected</span></div>}
      </div>

      {status==="joined"&&token&&url?(
        <LiveKitRoom serverUrl={url} token={token} connect video={initialMedia.camera} audio={initialMedia.mic} style={{display:"flex",flexDirection:"column",flex:1,background:"hsl(var(--background))",minHeight:0}}>
          <div style={{display:"flex",flex:1,minHeight:0,overflow:"hidden"}}><CandidateVideoGrid/><CandidateChat isOpen={chatOpen} onClose={()=>setChatOpen(false)}/></div>
          <CandidateControls onLeave={()=>{setToken(null);setUrl(null);setStatus("left");}} chatOpen={chatOpen} setChatOpen={setChatOpen}/>
        </LiveKitRoom>
      ):(
        <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center"}}>
          <div style={{textAlign:"center",color:"hsl(var(--muted-foreground))"}}>
            <div style={{fontSize:48,marginBottom:16,opacity:0.3}}>👋</div>
            <div style={{fontSize:18,fontWeight:600,color:"hsl(var(--foreground))",marginBottom:8}}>Interview ended</div>
            <div style={{fontSize:13}}>Thank you for your time. You can close this tab.</div>
          </div>
        </div>
      )}
      <style>{`@keyframes spin{to{transform:rotate(360deg);}}`}</style>
    </div>
  );
}
