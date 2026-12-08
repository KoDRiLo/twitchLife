/** Every Forma script in tools/forma, as text, keyed by its name: Vite reloads this module when one is edited or added. */
const raw = import.meta.glob('/tools/forma/*.forma', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export const formaSources: Record<string, string> = Object.fromEntries(
  Object.entries(raw)
    .map(([path, text]) => [path.replace(/^.*\/(.+)\.forma$/, '$1'), text] as const)
    .sort(([a], [b]) => a.localeCompare(b)),
);
