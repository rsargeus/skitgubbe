/**
 * A small reader for the markup react-dom/server writes, so component tests
 * can ask for "the plats elements inside Bot 1's panel" instead of slicing
 * strings. Test support only: nothing in the app imports it. It reads only
 * well-formed static markup, which is all renderToStaticMarkup produces.
 */

export type Node = {
  tag: string;
  attrs: Record<string, string>;
  children: Node[];
  /** Text directly inside, in order, with the children's text in between. */
  text: string;
};

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#x27': "'", '#39': "'", nbsp: ' ' };
const decode = (s: string) => s.replace(/&(#x27|#39|amp|lt|gt|quot|nbsp);/g, (_, e: string) => ENTITIES[e]);

export function parse(markup: string): Node {
  const root: Node = { tag: '#root', attrs: {}, children: [], text: '' };
  const stack: Node[] = [root];
  const token = /<\/([a-zA-Z0-9-]+)>|<([a-zA-Z0-9-]+)((?:\s+[^\s=/>]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = token.exec(markup))) {
    const top = stack[stack.length - 1];
    if (m[1]) {
      if (top.tag !== m[1]) throw new Error(`Unbalanced </${m[1]}> inside <${top.tag}>`);
      stack.pop();
      stack[stack.length - 1].text += top.text;
    } else if (m[2]) {
      const attrs: Record<string, string> = {};
      for (const a of m[3].matchAll(/([^\s=/>]+)(?:="([^"]*)")?/g)) attrs[a[1]] = decode(a[2] ?? '');
      const node: Node = { tag: m[2], attrs, children: [], text: '' };
      top.children.push(node);
      if (!m[4] && !VOID.has(m[2])) stack.push(node);
    } else if (m[5]) {
      top.text += decode(m[5]);
    }
  }
  if (stack.length !== 1) throw new Error(`Unclosed <${stack[stack.length - 1].tag}>`);
  return root;
}

export function classes(node: Node): string[] {
  return (node.attrs.class ?? '').split(/\s+/).filter(Boolean);
}

export const hasClass = (node: Node, name: string) => classes(node).includes(name);

/** Every descendant, depth first, in document order. */
export function descendants(node: Node): Node[] {
  return node.children.flatMap((child) => [child, ...descendants(child)]);
}

export function findAll(node: Node, match: (n: Node) => boolean): Node[] {
  return descendants(node).filter(match);
}

export const byClass = (node: Node, name: string) => findAll(node, (n) => hasClass(n, name));

export function one(node: Node, match: (n: Node) => boolean, what = 'element'): Node {
  const found = findAll(node, match);
  if (found.length !== 1) throw new Error(`Expected one ${what}, found ${found.length}`);
  return found[0];
}

export const oneByClass = (node: Node, name: string) => one(node, (n) => hasClass(n, name), `.${name}`);

export const byAttr = (node: Node, name: string, value?: string) =>
  findAll(node, (n) => name in n.attrs && (value === undefined || n.attrs[name] === value));

/** Whitespace-normalised text. */
export const textOf = (node: Node) => node.text.replace(/\s+/g, ' ').trim();
