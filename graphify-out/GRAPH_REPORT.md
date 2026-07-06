# Graph Report - .  (2026-07-05)

## Corpus Check
- Corpus is ~5,393 words - fits in a single context window. You may not need a graph.

## Summary
- 55 nodes · 48 edges · 11 communities (6 shown, 5 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_TypeScript Compiler Options|TypeScript Compiler Options]]
- [[_COMMUNITY_Development Dependencies|Development Dependencies]]
- [[_COMMUNITY_Production Dependencies & Metadata|Production Dependencies & Metadata]]
- [[_COMMUNITY_Package Scripts|Package Scripts]]
- [[_COMMUNITY_Root Layout Component|Root Layout Component]]
- [[_COMMUNITY_TypeScript Files Scope|TypeScript Files Scope]]
- [[_COMMUNITY_ESLint Configuration|ESLint Configuration]]
- [[_COMMUNITY_Next.js Build Configuration|Next.js Build Configuration]]
- [[_COMMUNITY_PostCSS Stylesheets Configuration|PostCSS Stylesheets Configuration]]
- [[_COMMUNITY_TypeScript Module Resolution Paths|TypeScript Module Resolution Paths]]

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 16 edges
2. `scripts` - 5 edges
3. `paths` - 2 edges
4. `eslintConfig` - 1 edges
5. `nextConfig` - 1 edges
6. `private` - 1 edges
7. `dev` - 1 edges
8. `build` - 1 edges
9. `lint` - 1 edges
10. `next` - 1 edges

## Surprising Connections (you probably didn't know these)
- None detected - all connections are within the same source files.

## Import Cycles
- None detected.

## Communities (11 total, 5 thin omitted)

### Community 0 - "TypeScript Compiler Options"
Cohesion: 0.13
Nodes (15): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+7 more)

### Community 1 - "Development Dependencies"
Cohesion: 0.22
Nodes (9): devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/postcss, @types/node, @types/react, @types/react-dom (+1 more)

### Community 2 - "Production Dependencies & Metadata"
Cohesion: 0.25
Nodes (7): dependencies, next, react, react-dom, name, private, version

### Community 3 - "Package Scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, start

### Community 4 - "Root Layout Component"
Cohesion: 0.40
Nodes (3): geistMono, geistSans, metadata

## Knowledge Gaps
- **41 isolated node(s):** `eslintConfig`, `nextConfig`, `name`, `version`, `private` (+36 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `compilerOptions` connect `TypeScript Compiler Options` to `TypeScript Module Resolution Paths`, `TypeScript Files Scope`?**
  _High betweenness centrality (0.117) - this node is a cross-community bridge._
- **Why does `devDependencies` connect `Development Dependencies` to `Production Dependencies & Metadata`?**
  _High betweenness centrality (0.092) - this node is a cross-community bridge._
- **Why does `scripts` connect `Package Scripts` to `Production Dependencies & Metadata`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **What connects `eslintConfig`, `nextConfig`, `name` to the rest of the system?**
  _41 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `TypeScript Compiler Options` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._