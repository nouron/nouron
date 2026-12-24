import React from "react";
export function Checkbox({checked,onChange,label,disabled=false,id,name}) {
  return (
    <label htmlFor={id} style={{display:"inline-flex",alignItems:"center",gap:"0.55rem",fontFamily:"var(--font-body)",fontSize:"0.85rem",color:"var(--color-text-primary)",cursor:disabled?"not-allowed":"pointer",opacity:disabled?0.45:1,userSelect:"none"}}>
      <input type="checkbox" id={id} name={name} checked={checked} onChange={onChange} disabled={disabled}
        style={{appearance:"none",width:"22px",height:"22px",margin:0,flexShrink:0,border:"1px solid",borderColor:checked?"var(--color-accent)":"var(--color-text-secondary)",borderRadius:"0 4px 0 4px",cornerShape:"bevel",
          background:checked?"linear-gradient(#fff, #fff) center / 8px 8px no-repeat, var(--face-strong)":"var(--color-input-bg)",boxShadow:"var(--shadow-inset)",cursor:disabled?"not-allowed":"pointer"}} />
      {label}
    </label>
  );
}
