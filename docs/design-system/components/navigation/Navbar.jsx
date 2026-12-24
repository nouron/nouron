import React from "react";
export function Navbar({items=[],active,rightSlot,onSelect}) {
  return (
    <nav style={{display:"flex",alignItems:"center",justifyContent:"space-between",height:"60px",padding:"0 1rem",background:"var(--face-bar)",borderBottom:"1px solid var(--color-border-strong)",fontFamily:"var(--font-body)"}}>
      <a href="#" style={{fontFamily:"var(--font-title)",fontWeight:400,letterSpacing:"var(--text-logo-tracking)",textTransform:"uppercase",color:"var(--color-text-primary)",fontSize:"1.05rem",textDecoration:"none"}}>Nouron</a>
      <ul style={{display:"flex",flex:1,justifyContent:"center",gap:"1rem",listStyle:"none",margin:0,padding:0}}>
        {items.map((it) => (
          <li key={it.key}>
            <a
              href="#"
              onClick={(e)=>{e.preventDefault(); !it.locked && onSelect && onSelect(it.key);}}
              style={{
                display:"inline-flex",alignItems:"center",gap:"0.35rem",fontSize:"0.85rem",padding:"10px",textDecoration:"none",whiteSpace:"nowrap",
                color: it.locked ? "var(--color-text-secondary)" : (active===it.key ? "var(--color-accent)" : "var(--color-text-secondary)"),
                fontFamily:"var(--font-display)",fontWeight:700,textTransform:"uppercase",
                opacity: it.locked ? 0.45 : 1,
                background: active===it.key ? "var(--color-accent-tint)" : "transparent",
                boxShadow: active===it.key ? "inset 0 2px 0 var(--color-accent)" : "none",
                cursor: it.locked ? "default" : "pointer",
              }}
            >
              {it.icon && <i className={"bi "+it.icon} aria-hidden="true" />}{it.label}
            </a>
          </li>
        ))}
      </ul>
      <div style={{display:"flex",alignItems:"center",gap:"0.75rem"}}>{rightSlot}</div>
    </nav>
  );
}
