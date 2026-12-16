export type Texts = Record<string, unknown>;
export type Translate = (key: string, replace?: Record<string, string | number>) => string;

/** The same lookup as `t()` in the frontend. */
export function translator(texts: Texts): Translate {
  return (key, replace = {}) => {
    const value = key.split('.').reduce<unknown>((node, part) => (node as Texts | undefined)?.[part], texts);
    let text = typeof value === 'string' ? value : key;
    for (const [name, v] of Object.entries(replace)) text = text.replaceAll(`:${name}`, String(v));
    return text;
  };
}
