import React from "react";
const AP_COLORS = {
  ap:["var(--ap-bg)","var(--ap-fg)"],
  neutral:["var(--ap-neutral-bg)","var(--ap-neutral-fg)"],
};
export function APChip({type="ap",children}) {
  const [bg,fg] = AP_COLORS[type] || AP_COLORS.ap;
  return <span style={{fontSize:"0.72rem",fontWeight:600,padding:"0.2rem 0.55rem",borderRadius:"var(--radius-pill)",cornerShape:"bevel",whiteSpace:"nowrap",background:bg,color:fg,fontFamily:"var(--font-body)"}}>{children}</span>;
}
