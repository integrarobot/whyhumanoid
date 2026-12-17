// Reviewed exact phrases for the tasks of the commercial offers atlas, in English and Spanish (17 Dec 2026).
// A phrase resolves only when the whole text equals a reviewed phrase after normalising case, accents, punctuation and
// spaces. There is no partial, fuzzy or word-order matching, and a phrase belongs to exactly one task. Neighbouring
// tasks stay distinct, so a phrase that could mean two of them is left out and remains a plain text search: "hull
// cleaning" (in-water cleaning or proactive grooming), "floor cleaning", "seabed mapping", "order picking"...
// A resolved phrase names a task. It says nothing about eligibility, territory, availability or price.

export const TASK_PHRASES = Object.freeze({
  task_aerial_surface_mapping_v1: ['aerial surface mapping', 'aerial surface scanning', 'mapeo aéreo de superficies', 'escaneo aéreo de superficies'],
  task_asset_integrity_inspection_v1: ['asset integrity inspection', 'inspección de integridad de activos', 'inspección de la integridad de activos'],
  task_commercial_floor_cleaning_v1: ['commercial floor cleaning', 'limpieza comercial de suelos', 'limpieza de suelos comerciales', 'limpieza de pisos comerciales'],
  task_commercial_painting_v1: ['commercial painting', 'pintura comercial'],
  task_confined_space_visual_mapping_v1: ['confined space visual mapping', 'visual mapping of confined spaces', 'mapeo visual de espacios confinados', 'mapeo visual en espacios confinados'],
  task_construction_layout_printing_v1: ['construction layout printing', 'impresión de replanteos de obra', 'impresión de replanteo de obra', 'impresión del replanteo de obra'],
  task_domestic_assistance_v1: ['domestic assistance', 'household assistance', 'asistencia doméstica', 'asistencia en el hogar'],
  task_ecommerce_fulfillment_v1: ['ecommerce fulfillment', 'e-commerce fulfillment', 'ecommerce fulfilment', 'e-commerce fulfilment', 'preparación de pedidos de comercio electrónico', 'logística de pedidos de comercio electrónico'],
  task_goods_to_person_fulfillment_v1: ['goods to person fulfillment', 'goods to person fulfilment', 'goods to person', 'preparación de pedidos producto a persona', 'preparación de pedidos mercancía a persona'],
  task_industrial_inspection_rounds_v1: ['industrial inspection rounds', 'rondas de inspección industrial', 'rondas de inspección industriales', 'rondas industriales de inspección'],
  task_inservice_tank_inspection_v1: ['inservice tank inspection', 'in-service tank inspection', 'inspección de tanques en servicio'],
  task_inwater_hull_cleaning_v1: ['inwater hull cleaning', 'in-water hull cleaning', 'limpieza de cascos en el agua', 'limpieza subacuática de cascos'],
  task_local_drone_delivery_v1: ['local drone delivery', 'entrega local con drones', 'reparto local con drones'],
  task_machine_tending_v1: ['machine tending', 'carga y descarga de máquinas', 'atención de máquinas'],
  task_nonclinical_hospital_delivery_v1: ['nonclinical hospital delivery', 'non-clinical hospital delivery', 'entregas hospitalarias no clínicas', 'entrega hospitalaria no clínica', 'reparto hospitalario no clínico'],
  task_ocean_environmental_data_collection_v1: ['ocean environmental data collection', 'recogida de datos ambientales oceánicos', 'recopilación de datos ambientales oceánicos'],
  task_outdoor_security_patrol_v1: ['outdoor security patrol', 'patrulla de seguridad exterior', 'patrulla de seguridad en exteriores', 'patrullaje de seguridad en exteriores'],
  task_proactive_hull_grooming_v1: ['proactive hull grooming', 'mantenimiento proactivo de cascos', 'limpieza proactiva de cascos'],
  task_robotic_bricklaying_v1: ['robotic bricklaying', 'colocación robotizada de ladrillos', 'albañilería robotizada'],
  task_robotic_palletizing_v1: ['robotic palletizing', 'robotic palletising', 'paletizado robotizado', 'paletizado robótico', 'paletización robotizada'],
  task_robotic_sheet_metal_forming_v1: ['robotic sheet metal forming', 'conformado robotizado de chapa', 'conformado robotizado de chapa metálica'],
  task_seafloor_bathymetric_mapping_v1: ['seafloor bathymetric mapping', 'mapeo batimétrico del fondo marino', 'cartografía batimétrica del fondo marino'],
  task_sidewalk_last_mile_delivery_v1: ['sidewalk last mile delivery', 'entrega de última milla por acera', 'reparto de última milla por acera', 'entrega de última milla por aceras'],
  task_subsea_geophysical_survey_v1: ['subsea geophysical survey', 'estudio geofísico submarino', 'levantamiento geofísico submarino', 'prospección geofísica submarina'],
});

// Lower case, without accents, with every run of other characters as one space: "In-service  TANK" -> "in service tank".
export const normalizePhrase = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const BY_PHRASE = new Map(Object.entries(TASK_PHRASES).flatMap(([ref, phrases]) => phrases.map((p) => [normalizePhrase(p), ref])));

// The reviewed task a whole phrase names, or null.
export const taskForPhrase = (phrase) => BY_PHRASE.get(normalizePhrase(phrase)) ?? null;
