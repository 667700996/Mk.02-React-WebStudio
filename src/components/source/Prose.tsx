import { Fragment } from 'react';
import type { Block, Inline } from '@/lib/literate';

type LeadOf = (word: string) => string | null;

function Inlines({ content, leadOf }: { content: Inline[]; leadOf: LeadOf }) {
  return content.map((token, index) => {
    switch (token.kind) {
      case 'code': {
        const lead = leadOf(token.text);
        return lead ? <a key={index} href={lead}><code>{token.text}</code></a> : <code key={index}>{token.text}</code>;
      }
      case 'strong':
        return <strong key={index}>{token.text}</strong>;
      case 'em':
        return <em key={index}>{token.text}</em>;
      default:
        return <Fragment key={index}>{token.text}</Fragment>;
    }
  });
}

/** What the comments of a module say. `leadOf` tells where a name in them leads. */
export default function Prose({ blocks, leadOf, hasTitle }: { blocks: Block[]; leadOf: LeadOf; /** The title of the file is that of the page, and is not said twice. */ hasTitle: boolean }) {
  const inlines = (content: Inline[]) => <Inlines content={content} leadOf={leadOf} />;
  return blocks.map((block, index) => {
    switch (block.kind) {
      case 'heading':
        if (hasTitle && index === 0 && block.level === 1) return null;
        return block.level <= 2 ? <h2 key={index} className="t-h3">{inlines(block.content)}</h2> : <h3 key={index}>{inlines(block.content)}</h3>;
      case 'paragraph':
        return <p key={index}>{inlines(block.content)}</p>;
      case 'list': {
        const List = block.ordered ? 'ol' : 'ul';
        return <List key={index}>{block.items.map((item, i) => <li key={i}>{inlines(item)}</li>)}</List>;
      }
      case 'pre':
        return <pre key={index} className="literate__math">{block.text}</pre>;
    }
  });
}
