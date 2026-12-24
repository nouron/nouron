import React from "react";
export function Dialog({open,onClose,title,children,footer,width="500px"}) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") onClose && onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div onClick={onClose} style={{position:"fixed",inset:0,background:"var(--color-scrim)",backdropFilter:"blur(3px)",WebkitBackdropFilter:"blur(3px)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:1000,animation:"ds-scrim-in var(--duration-base) ease-out"}}>
      <div onClick={(e)=>e.stopPropagation()} style={{width:`min(90vw, ${width})`,maxHeight:"85vh",overflow:"hidden",position:"relative",boxSizing:"border-box",border:"1px solid transparent",borderRadius:"var(--bevel-lg)",cornerShape:"bevel",background:"var(--face-panel) padding-box, var(--frame-red) border-box",boxShadow:"var(--shadow-dialog)",animation:"ds-dialog-in var(--duration-base) ease-out",display:"flex",flexDirection:"column"}}>
        {title && (
          <header style={{display:"flex",alignItems:"center",padding:"1rem 3rem 0.6rem 1.25rem",background:"linear-gradient(var(--color-accent), var(--color-accent)) 0 100% / 68px 2px no-repeat, linear-gradient(var(--color-border), var(--color-border)) 0 100% / 100% 2px no-repeat",position:"relative",flexShrink:0}}>
            <h3 style={{margin:0,fontFamily:"var(--font-title)",fontSize:"1.15rem",fontWeight:400,lineHeight:1.3,letterSpacing:"0.08em",textTransform:"uppercase",color:"var(--color-text-primary)",flex:"1 1 0",minWidth:0}}>{title}</h3>
            <button onClick={onClose} aria-label="Close" style={{position:"absolute",top:"50%",right:"0.5rem",transform:"translateY(-50%)",width:"44px",height:"44px",background:"none",border:"none",cursor:"pointer",color:"var(--color-text-secondary)",fontSize:"1rem",lineHeight:1}}>✕</button>
          </header>
        )}
        <div style={{padding:"0.9rem 1rem 0.9rem 1.25rem",overflowY:"auto",fontSize:"0.9rem",color:"var(--color-text-primary)",lineHeight:1.5}}>{children}</div>
        {footer && (
          <footer style={{borderTop:"1px solid var(--color-border)",padding:"0.75rem 1rem 0.9rem 1.25rem",display:"flex",justifyContent:"flex-end",gap:"0.5rem",flexShrink:0}}>{footer}</footer>
        )}
      </div>
    </div>
  );
}
