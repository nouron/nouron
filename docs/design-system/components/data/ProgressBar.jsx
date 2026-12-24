import React from "react";
export function ProgressBar({value,max,segmented=false,segments=10,color="var(--color-accent)"}) {
  const pct = Math.max(0,Math.min(100,(value/max)*100));
  if (!segmented) {
    return (
      <div style={{height:"12px",padding:"2px",boxSizing:"border-box",border:"1px solid var(--color-border-strong)",borderRadius:"3px",background:"var(--color-recessed)",boxShadow:"var(--shadow-inset)"}}>
        <div style={{height:"100%",width:pct+"%",backgroundColor:color,backgroundImage:"var(--gloss-bar)",transition:"width 0.4s var(--ease-out)"}} />
      </div>
    );
  }
  const filled = Math.round((value/max)*segments);
  return (
    <div style={{display:"flex",gap:"2px",height:"0.28rem"}}>
      {Array.from({length:segments}).map((_,i) => (
        <div key={i} style={{flex:"1 1 0",minWidth:0,borderRadius:"1px",background:i<filled?color:"var(--color-border-strong)",transition:"background 0.4s var(--ease-out)"}} />
      ))}
    </div>
  );
}
