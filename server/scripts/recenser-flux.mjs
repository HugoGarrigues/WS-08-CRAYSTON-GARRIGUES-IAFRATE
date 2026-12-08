import { readFileSync } from 'node:fs';

export function recenserFluxPivot(document) {
  const diagramme = document.match(/```mermaid\s*\n([\s\S]*?)```/)?.[1] ?? '';
  const fleches = /^\s*(\w+)\s+(<-->|-->)\|"(F\d+)\s*:\s*([^"]+)"\|\s+(\w+)\s*$/gm;

  return [...diagramme.matchAll(fleches)].map(
    ([, source, sens, id, description, destination]) => ({
      id,
      source,
      destination,
      sens,
      description,
    }),
  );
}

const document = readFileSync(
  new URL('../../docs/threat-model.md', import.meta.url),
  'utf8',
);
console.table(recenserFluxPivot(document));
