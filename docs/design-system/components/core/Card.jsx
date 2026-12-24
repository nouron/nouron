import React from "react";
export function Card({title,badge,footer,children,style}) {
  return (
    <article style={{boxSizing:"border-box",minWidth:0,padding:"var(--card-padding)",fontFamily:"var(--font-body)",border:"1px solid transparent",borderRadius:"var(--bevel-lg)",cornerShape:"bevel",background:"var(--face-panel) padding-box, var(--frame-panel) border-box",boxShadow:"var(--shadow-card)",...style}}>
      {(title || badge) && (
        <header style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:"0.5rem",marginBottom:"0.5rem"}}>
          {title && <h3 style={{margin:0,fontFamily:"var(--font-display)",fontSize:"var(--text-h3-size)",fontWeight:"var(--text-h3-weight)",letterSpacing:"0.04em",textTransform:"uppercase",color:"var(--color-text-primary)"}}>{title}</h3>}
          {badge}
        </header>
      )}
      <div>{children}</div>
      {footer && <footer style={{marginTop:"1rem",display:"flex",gap:"0.5rem",flexWrap:"wrap",alignItems:"center"}}>{footer}</footer>}
    </article>
  );
}
