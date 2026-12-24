import React from "react";
export function Table({columns,rows}) {
  return (
    <table style={{width:"100%",borderCollapse:"collapse",fontSize:"0.9rem",fontFamily:"var(--font-body)"}}>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.key} style={{padding:"0.55rem 0.75rem",textAlign:c.numeric?"right":"left",verticalAlign:"middle",fontFamily:"var(--font-display)",fontWeight:700,fontSize:"0.85rem",textTransform:"uppercase",letterSpacing:"0.04em",color:"var(--color-text-secondary)",borderBottom:"1px solid var(--color-border-strong)"}}>{c.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row,i) => (
          <tr key={i} style={{borderBottom: i===rows.length-1?"none":"1px solid var(--color-border)"}}>
            {columns.map((c) => (
              <td key={c.key} style={{padding:"0.55rem 0.75rem",textAlign:c.numeric?"right":"left",verticalAlign:"middle",fontFamily:c.numeric?"var(--font-mono)":undefined,color:"var(--color-text-primary)"}}>{row[c.key]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
