/* CodeMirror syntax highlighting for ```mermaid fences */
import { LanguageDescription, LanguageSupport, StreamLanguage } from '@codemirror/language';

/* ---- mermaid syntax highlighting inside ```mermaid fences (context-aware) ---- */
const MERMAID_HEADS = /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|userJourney|journey|gitGraph|mindmap|timeline|quadrantChart|sankey-beta|xychart-beta|block-beta|architecture-beta|swimlane(?:-beta)?|requirementDiagram|C4\w*|kanban|packet-beta|radar-beta|treemap-beta)\b/;
const MERMAID_WORDS = /^(subgraph|end|direction|click|style|classDef|class|linkStyle|activate|deactivate|participant|actor|note|loop|alt|opt|par|and|else|rect|title|section|dateFormat|axisFormat|TB|TD|BT|RL|LR)\b/;
const mermaidLang = StreamLanguage.define({
  name: 'mermaid',
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match('%%')) { stream.skipToEnd(); return 'comment'; }
    if (stream.match('"')) {
      let ch;
      while ((ch = stream.next()) != null) { if (ch === '"') break; }
      return 'string';
    }
    if (stream.sol() && stream.match(MERMAID_HEADS)) return 'keyword';
    if (stream.match(MERMAID_WORDS)) return 'keyword';
    if (stream.match(/^(<-->|-->|---|--x|--o|==>|===|-\.->|->>|-->>|->|--)/)) return 'operator';
    if (stream.match(/^\|[^|]*\|/)) return 'string';
    if (stream.match(/^\d+(?:\.\d+)?/)) return 'number';
    if (stream.match(/^[\p{L}\p{N}_-]+(?=\s*[[({"])/u)) return 'variableName';
    stream.next();
    return null;
  }
});
export const mermaidDesc = LanguageDescription.of({ name: 'mermaid', alias: ['mmd'], support: new LanguageSupport(mermaidLang) });
