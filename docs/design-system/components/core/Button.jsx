import React from "react";
const VARIANTS = {
  primary:{frame:"var(--frame-btn-red)",hover:"var(--face-btn-hover-red)",ink:"var(--color-accent)"},
  secondary:{frame:"var(--frame-btn)",hover:"var(--face-btn-hover)",ink:"var(--color-text-primary)"},
  danger:{frame:"var(--frame-btn-quiet)",hover:"var(--face-btn-hover-red)",ink:"var(--color-danger)"},
  ghost:{frame:"var(--frame-btn-quiet)",hover:"var(--face-btn-hover)",ink:"var(--color-text-secondary)"},
};
const OFF = {frame:"linear-gradient(var(--color-border-strong), var(--color-border-strong))",ink:"var(--color-locked-fg)"};
export function Button({variant="primary",disabled=false,apCost=null,apType="build",children,onClick,style}) {
  const [hover,setHover] = React.useState(false);
  const v = disabled ? OFF : (VARIANTS[variant] || VARIANTS.primary);
  const face = disabled ? "var(--face-btn-off)" : hover ? v.hover : "var(--face-btn)";
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      onMouseEnter={()=>setHover(true)}
      onMouseLeave={()=>setHover(false)}
      style={{position:"relative",display:"inline-flex",alignItems:"center",justifyContent:apCost!=null?"space-between":"center",gap:"0.6rem",minHeight:"44px",padding:"0.6rem 1.2rem",boxSizing:"border-box",width:apCost!=null?"100%":undefined,
        border:"1px solid transparent",borderRadius:"0 var(--bevel-md) 0 var(--bevel-md)",cornerShape:"bevel",
        background:`${face} padding-box, ${v.frame} border-box`,boxShadow:"inset 0 1px 0 #fff, var(--shadow-btn)",
        color:v.ink,fontFamily:"var(--font-display)",fontWeight:"var(--text-button-weight)",fontSize:"1rem",lineHeight:1.2,letterSpacing:"var(--text-button-tracking)",textTransform:"uppercase",
        cursor:disabled?"not-allowed":"pointer",...style}}
    >
      <span aria-hidden="true" style={{position:"absolute",inset:hover&&!disabled?"11px 0":"50% 0",borderLeft:"3px solid var(--color-accent)",borderRight:"3px solid var(--color-accent)",pointerEvents:"none",transition:"inset 0.22s var(--ease-out)"}} />
      <span>{children}</span>
      {apCost != null && <APBadge amount={apCost} type={apType} />}
    </button>
  );
}
function APBadge({amount,type}) {
  const colors = {build:["var(--ap-build-bg)","var(--ap-build-fg)"],nav:["var(--ap-nav-bg)","var(--ap-nav-fg)"],research:["var(--ap-research-bg)","var(--ap-research-fg)"],economy:["var(--ap-economy-bg)","var(--ap-economy-fg)"],strategy:["var(--ap-strategy-bg)","var(--ap-strategy-fg)"]};
  const [bg,fg] = colors[type] || colors.build;
  return <span style={{flexShrink:0,fontFamily:"var(--font-mono)",fontSize:"0.72rem",fontWeight:700,padding:"0.2rem 0.55rem",borderRadius:"var(--radius-pill)",cornerShape:"bevel",background:bg,color:fg,whiteSpace:"nowrap"}}>{amount} AP</span>;
}
