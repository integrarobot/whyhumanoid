// Only these deliberate denials are mapped to an opaque access response.
export class InspectionDenied extends Error {
  constructor() { super('Inspection denied'); }
}
export class InspectionFault extends Error {
  constructor(kind) {
    super('Inspection unavailable');
    this.kind = ['primary_session', 'media_unavailable', 'media_integrity', 'original_transfer', 'consumption_readback'].includes(kind) ? kind : 'internal';
  }
}
export function requireOk(value) {
  if (!value) throw new InspectionDenied();
}
