// Framework identity shared by the public guide, the app and the integration PDF.
export const AGENTE_PATH = '/deployments/#agente';
export const AGENTE_URL = 'https://whyhumanoid.com' + AGENTE_PATH;
export const AGENTE_LINK = 'Learn how AGENTE works';

// Glyph geometry in the original 24 × 24 view box.
export const AGENTE_ICONS = {
  brief: [['path', { d: 'M14 3H6v18h12V7zM14 3v5h5M9 12h6M9 16h6' }]],
  context: [['ellipse', { cx: 12, cy: 5, rx: 8, ry: 3 }], ['path', { d: 'M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0' }]],
  tools: [['path', { d: 'm14 6 4-4a6 6 0 0 1-7 8L4 17a2.1 2.1 0 0 0 3 3l7-7a6 6 0 0 0 8-7l-4 4z' }]],
  loop: [['path', { d: 'M20 7a9 9 0 0 0-15-2L2 8m0-6v6h6M4 17a9 9 0 0 0 15 2l3-3m0 6v-6h-6' }]],
  graph: [['circle', { cx: 5, cy: 5, r: 3 }], ['circle', { cx: 19, cy: 5, r: 3 }], ['circle', { cx: 5, cy: 19, r: 3 }], ['circle', { cx: 19, cy: 19, r: 3 }], ['path', { d: 'M8 5h8M5 8v8M19 8v8M8 19h8M7 7l10 10' }]],
  chart: [['path', { d: 'M3 3v18h18M7 16v2M12 12v6M17 8v10M6 10l5-5 4 2 6-5m-5 0h5v5' }]],
  robot: [['path', { d: 'M5 21h14M8 21v-4l5-5-4-4m0 0L6 5l3-3 5 5m-5 1 5-1 4 4m-5 1 5-1 3 3-3 3M5 21v-4h6' }], ['circle', { cx: 9, cy: 7, r: 2 }], ['circle', { cx: 14, cy: 11, r: 2 }]],
};

export const AGENTE_STEPS = [
  { id: 'agente-goal', letter: 'A', title: 'Align the goal', symbol: 'brief', colour: 'yellow' },
  { id: 'agente-context', letter: 'G', title: 'Gather context', symbol: 'context', colour: 'green' },
  { id: 'agente-tools', letter: 'E', title: 'Equip the agent', symbol: 'tools', colour: 'white' },
  { id: 'agente-tests', letter: 'N', title: 'Navigate in loops', symbol: 'loop', colour: 'yellow' },
  { id: 'agente-coordination', letter: 'T', title: 'Tie agents together', symbol: 'graph', colour: 'green' },
  { id: 'agente-outcomes', letter: 'E', title: 'Evaluate and evolve', symbol: 'chart', colour: 'white' },
];
