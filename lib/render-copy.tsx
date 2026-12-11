import type { ReactNode } from "react";

/** Turn approved copy's [label](href) and **bold** into elements. */
export function renderCopy(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = re.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    if (match[1] && match[2]) {
      const href = match[2];
      const external = /^https?:/.test(href);
      parts.push(
        <a key={i} href={href} {...(external ? { rel: "noopener noreferrer", target: "_blank" } : {})}>
          {match[1]}
        </a>,
      );
    } else if (match[3]) {
      parts.push(<strong key={i}>{match[3]}</strong>);
    } else if (match[4]) {
      parts.push(<em key={i}>{match[4]}</em>);
    }
    last = match.index + match[0].length;
    i += 1;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
