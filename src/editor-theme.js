/* Editor syntax colors (replaces CodeMirror's default, which underlines headings) */
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

export const editorHighlight = syntaxHighlighting(HighlightStyle.define([
  { tag: t.heading, color: '#174f4c', fontWeight: '700' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: [t.link, t.url], color: '#2867c4' },
  { tag: t.quote, color: '#4d575f' },
  { tag: [t.processingInstruction, t.contentSeparator, t.meta], color: '#6b747c' },
  { tag: t.comment, color: '#6f7a72', fontStyle: 'italic' },
  { tag: [t.keyword, t.modifier, t.operatorKeyword], color: '#8a2fb0' },
  { tag: [t.string, t.special(t.string), t.regexp], color: '#a8452c' },
  { tag: [t.number, t.bool, t.null, t.atom], color: '#0f766e' },
  { tag: [t.function(t.variableName), t.definition(t.variableName), t.propertyName], color: '#2558b8' },
  { tag: [t.typeName, t.className, t.tagName], color: '#0b6b8a' },
  { tag: t.invalid, color: '#c2343b' }
]));
