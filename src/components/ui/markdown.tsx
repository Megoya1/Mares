import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Minimal Markdown renderer for client briefs.
 *
 * Purpose-built rather than a dependency for three reasons: briefs use a tiny
 * subset of Markdown, the bundle stays small on a metered mobile connection,
 * and — most importantly — it emits React nodes instead of raw HTML, so a brief
 * authored in the admin can never inject markup.
 *
 * Supported: `#`/`##`/`###`, `**bold**`, `*italic*`, `` `code` ``, `- ` and
 * `1. ` lists, `> ` quotes, `---` rules, blank-line paragraphs.
 */

type Inline = { text: string; bold?: boolean; italic?: boolean; code?: boolean };

/** Splits a line into styled runs. Non-greedy so `**a** and **b**` both match. */
function parseInline(line: string): Inline[] {
  const runs: Inline[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let cursor = 0;

  for (const match of line.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > cursor) runs.push({ text: line.slice(cursor, index) });

    const token = match[0];
    if (token.startsWith('**')) {
      runs.push({ text: token.slice(2, -2), bold: true });
    } else if (token.startsWith('`')) {
      runs.push({ text: token.slice(1, -1), code: true });
    } else {
      runs.push({ text: token.slice(1, -1), italic: true });
    }
    cursor = index + token.length;
  }

  if (cursor < line.length) runs.push({ text: line.slice(cursor) });
  return runs.length > 0 ? runs : [{ text: line }];
}

function renderInline(line: string, keyPrefix: string): ReactNode[] {
  return parseInline(line).map((run, i) => {
    const key = `${keyPrefix}-${i}`;
    if (run.code) {
      return (
        <code
          key={key}
          className="rounded-md bg-sunken px-1.5 py-0.5 font-mono text-[0.88em] text-brand-400"
        >
          {run.text}
        </code>
      );
    }
    if (run.bold) {
      return (
        <strong key={key} className="font-semibold text-fg">
          {run.text}
        </strong>
      );
    }
    if (run.italic) {
      return (
        <em key={key} className="italic">
          {run.text}
        </em>
      );
    }
    return <span key={key}>{run.text}</span>;
  });
}

type Block =
  | { kind: 'heading'; level: 2 | 3 | 4; text: string }
  | { kind: 'paragraph'; lines: string[] }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'quote'; lines: string[] }
  | { kind: 'rule' };

function toBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let current: Block | null = null;

  const flush = () => {
    if (current) blocks.push(current);
    current = null;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();

    if (line.trim() === '') {
      flush();
      continue;
    }

    if (/^---+$/.test(line.trim())) {
      flush();
      blocks.push({ kind: 'rule' });
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading?.[1] && heading[2] !== undefined) {
      flush();
      const level = (heading[1].length + 1) as 2 | 3 | 4;
      blocks.push({ kind: 'heading', level, text: heading[2] });
      continue;
    }

    const bullet = /^[-*•]\s+(.*)$/.exec(line.trim());
    if (bullet?.[1] !== undefined) {
      if (current?.kind === 'list' && !current.ordered) current.items.push(bullet[1]);
      else {
        flush();
        current = { kind: 'list', ordered: false, items: [bullet[1]] };
      }
      continue;
    }

    const numbered = /^\d+[.)]\s+(.*)$/.exec(line.trim());
    if (numbered?.[1] !== undefined) {
      if (current?.kind === 'list' && current.ordered) current.items.push(numbered[1]);
      else {
        flush();
        current = { kind: 'list', ordered: true, items: [numbered[1]] };
      }
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(line.trim());
    if (quote?.[1] !== undefined) {
      if (current?.kind === 'quote') current.lines.push(quote[1]);
      else {
        flush();
        current = { kind: 'quote', lines: [quote[1]] };
      }
      continue;
    }

    if (current?.kind === 'paragraph') current.lines.push(line);
    else {
      flush();
      current = { kind: 'paragraph', lines: [line] };
    }
  }

  flush();
  return blocks;
}

export function Markdown({ source, className }: { source: string; className?: string }) {
  const blocks = toBlocks(source);

  return (
    <div className={cn('space-y-4 text-[14.5px] leading-[1.85] text-muted', className)}>
      {blocks.map((block, index) => {
        const key = `b${index}`;

        if (block.kind === 'rule') {
          return <hr key={key} className="border-0 border-t border-[var(--hairline)]" />;
        }

        if (block.kind === 'heading') {
          const sizes = {
            2: 'text-[17px] leading-7 mt-6 first:mt-0',
            3: 'text-[15.5px] leading-6 mt-5 first:mt-0',
            4: 'text-[14px] leading-6 mt-4 first:mt-0',
          } as const;
          const Tag = `h${block.level}` as 'h2' | 'h3' | 'h4';
          return (
            <Tag key={key} className={cn('font-semibold text-fg', sizes[block.level])}>
              {renderInline(block.text, key)}
            </Tag>
          );
        }

        if (block.kind === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag
              key={key}
              className={cn(
                'space-y-1.5 ps-5',
                block.ordered ? 'list-decimal' : 'list-disc',
                'marker:text-brand-400',
              )}
            >
              {block.items.map((item, i) => (
                <li key={`${key}-${i}`} className="ps-1">
                  {renderInline(item, `${key}-${i}`)}
                </li>
              ))}
            </ListTag>
          );
        }

        if (block.kind === 'quote') {
          return (
            <blockquote
              key={key}
              className="rounded-e-xl border-s-2 border-brand-500/60 bg-brand-500/5 py-2.5 ps-4 pe-3 text-fg/90"
            >
              {block.lines.map((line, i) => (
                <p key={`${key}-${i}`}>{renderInline(line, `${key}-${i}`)}</p>
              ))}
            </blockquote>
          );
        }

        return (
          <p key={key}>
            {block.lines.map((line, i) => (
              <span key={`${key}-${i}`}>
                {renderInline(line, `${key}-${i}`)}
                {i < block.lines.length - 1 ? <br /> : null}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
