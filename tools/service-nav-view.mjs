// Subscriber navigation on public pages. The app uses its own private workspace routes.
export const SERVICE_LINKS = Object.freeze([
  { id: 'planner', label: 'Planner', href: '/planner/' },
  { id: 'reports', label: 'Reports', href: '/reports/' },
]);

export const renderServiceNav = (active = null) => `<div class="subscriber-bar"><nav class="service-nav" aria-label="Subscriber area">
  ${SERVICE_LINKS.map(s => `<a href="${s.href}"${active === s.id ? ' aria-current="page"' : ''}>${s.label}</a>`).join('')}
  <a class="session-link" href="/app/">Sign in</a><button type="button" class="session-exit" hidden>Sign out</button>
  <span class="session-status" role="status" hidden></span>
</nav></div>`;

export const serviceForPath = path => path.startsWith('/planner/') || path === '/deployment-planner/' ? 'planner' : path === '/reports/' || path === '/robot-deployment-report/' || path === '/es/despliegue-de-robots/' || path === '/industrial-diversification/' || path === '/es/diversificacion-industrial/' ? 'reports' : null;
