'use strict';
const MAX_PAYLOAD_BYTES = 16 * 1024;
const OBJECT_ID = /^[a-f\d]{24}$/i;
function fail(code) { return Object.assign(new Error(code), { code }); }

// The only operations that may be queued. Paths are built here, never taken from the renderer.
const TYPES = Object.freeze({
  'defect.create': { label: 'ثبت عیب', fields: ['organizationId', 'siteId', 'title', 'description', 'category', 'severity', 'productionLine', 'productCode', 'lotNumber', 'quantityAffected'], path: () => 'api/v1/defects', result: 'defect' },
  'defect.containment': { label: 'ثبت اقدام مهار', fields: ['siteId', 'containment', 'expectedVersion'], target: true, path: id => `api/v1/defects/${id}/containment`, result: 'defect' },
  'warranty.create': { label: 'ثبت درخواست گارانتی', fields: ['organizationId', 'siteId', 'vin', 'productCode', 'customerName', 'purchaseDate', 'warrantyStartAt', 'warrantyEndAt', 'mileageAtClaim', 'mileageLimit', 'symptom'], path: () => 'api/v1/warranty', result: 'claim' },
  'ci.create': { label: 'ثبت پیشنهاد بهبود', fields: ['siteId', 'title', 'category', 'problem', 'proposedSolution', 'expectedBenefit', 'estimatedCost'], path: () => 'api/v1/continuous-improvement', result: 'initiative' }
});

function buildOperation(type, input, targetId) {
  if (!Object.hasOwn(TYPES, type)) throw fail('OPERATION_NOT_ALLOWED');
  const spec = TYPES[type];
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw fail('OPERATION_INPUT_INVALID');
  if (spec.target && (typeof targetId !== 'string' || !OBJECT_ID.test(targetId))) throw fail('OPERATION_INPUT_INVALID');
  if (!OBJECT_ID.test(input.siteId || '')) throw fail('SITE_ID_INVALID');
  const body = {};
  for (const field of spec.fields) {
    const value = input[field];
    if (value === undefined) continue;
    if (value !== null && !['string', 'number'].includes(typeof value)) throw fail('OPERATION_INPUT_INVALID');
    body[field] = value;
  }
  if (Buffer.byteLength(JSON.stringify(body)) > MAX_PAYLOAD_BYTES) throw fail('OPERATION_TOO_LARGE');
  const summary = String(body.title || body.vin || body.containment || '').slice(0, 80);
  return { type, label: spec.label, summary, path: spec.path(targetId), entity: spec.target ? targetId : null, body };
}
module.exports = { TYPES, buildOperation, MAX_PAYLOAD_BYTES };
