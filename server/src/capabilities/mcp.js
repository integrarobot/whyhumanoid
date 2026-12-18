// The MCP tool robot_capabilities: the same answers as GET /v1/capabilities. Public for everyone and read-only; it never
// contacts, commands or configures a robot.
import { z } from 'zod';
import { HttpError } from '../http.js';
import { capabilityAnswer, errorBody } from './public.js';
import { CapabilityInputError, DETAILS, OPERATIONS } from './service.js';

export function registerCapabilityTool(server, { fetchPublic, readOnly }) {
  const text = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value) }] });
  server.registerTool('robot_capabilities', {
    ...readOnly('Check robot tasks and agent capabilities'),
    description: 'Evidence about robot tasks and what software agents can do with named robots, from reviewed sources and published catalogue records. Operations: find_capabilities (optional task, interface, robot), check_agent_compatibility (interface and robot), get_capability_history (capability), assess_task_feasibility (task; optional robot, territory) and get_relevant_changes (since; optional task, capability). Covers four tasks: industrial inspection rounds, multi-cobot coordination, container unloading and robot skill development. Tasks match exact ids or reviewed English and Spanish phrases. Answers separate actions from observations, demonstrations from operation and offers, and list permissions, versions, human work, costs and other unknowns with next checks. find_capabilities and assess_task_feasibility answer in brief by default; detail=full returns every field. When the user names a robot but no interface, first run find_capabilities with that robot and no interface: one robot can have several interfaces at different evidence stages, and an answer about one interface says nothing about the others. check_agent_compatibility lists other interfaces documented for the same exact robot as separate leads to check on their own. For the Model Hardware Standard use check_agent_compatibility with interface mhs and robot Universal Robots: its source names the manufacturer, not the models. Feasibility and compatibility are never certified. It reads published data only and never controls a robot. Same as GET /v1/capabilities.',
    // Strict, as over HTTP: an unknown argument is an error, not ignored.
    inputSchema: z.object({
      op: z.enum(Object.keys(OPERATIONS)).describe('Operation to run'),
      task: z.string().max(100).optional().describe('Task id task_<slug>_v<n>, or its exact reviewed phrase in English or Spanish, e.g. container unloading, rondas de inspección industrial'),
      capability: z.string().max(100).optional().describe('Capability id cap-..., from find_capabilities'),
      interface: z.string().max(100).optional().describe('Agent interface id: orbit, spot-sdk-gemini, mhs or unitree-robotskills'),
      robot: z.string().max(100).optional().describe('other_robot_model:OR-M-... or the exact robot name, e.g. Spot, ANYmal X, G1-D; check_agent_compatibility also takes the manufacturer Universal Robots'),
      territory: z.string().length(2).optional().describe('ISO 3166-1 alpha-2 country code, e.g. ES; assess_task_feasibility only'),
      since: z.string().max(10).optional().describe('Earliest publication date, YYYY-MM-DD; get_relevant_changes only'),
      detail: z.enum(DETAILS).optional().describe('brief (default) or full; find_capabilities and assess_task_feasibility only'),
    }).strict(),
  }, async ({ op, ...params }) => {
    try { return text(await capabilityAnswer(fetchPublic, op, params)); } catch (e) {
      if (e instanceof CapabilityInputError) return { ...text(errorBody(e)), isError: true };
      if (e instanceof HttpError) return { ...text({ error: 'atlas_unavailable' }), isError: true };
      throw e;
    }
  });
}
