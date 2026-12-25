import assert from 'node:assert/strict';
import {
  SAMPLE_HINDI_TEST_TRANSCRIPTS,
  applyUrgentBackup,
  buildNeedsReviewSummary,
  detectUrgentKeyword,
  extractJsonObjectString,
  validateCallSummary,
} from '../src/lib/callSummaryLogic.ts';

let passed = 0;
let failed = 0;

function runTest(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

runTest('All 5 Hindi test transcripts are clearly labelled as test data', () => {
  assert.equal(SAMPLE_HINDI_TEST_TRANSCRIPTS.length, 5);
  for (const item of SAMPLE_HINDI_TEST_TRANSCRIPTS) {
    assert.ok(
      item.label.toLowerCase().includes('test data'),
      `Missing test data label on ${item.id}`
    );
    assert.ok(item.transcript.length > 20, `Transcript too short on ${item.id}`);
  }
});

runTest('Urgent keyword backup detects Hindi chest pain and breathing difficulty', () => {
  const chestCase = SAMPLE_HINDI_TEST_TRANSCRIPTS.find(
    (c) => c.id === 'test_hi_urgent_chest_breath'
  )!;
  const hit = detectUrgentKeyword(chestCase.transcript);
  assert.ok(hit, 'Expected urgent keyword hit for chest pain / breathing difficulty');

  const modelSaidFalse = {
    medicine_taken: 'no' as const,
    summary: 'Elder did not take evening dose.',
    mood: 'uncomfortable',
    food: null,
    problem: null,
    urgent: false,
  };
  const safeguarded = applyUrgentBackup(modelSaidFalse, chestCase.transcript);
  assert.equal(safeguarded.output.urgent, true);
  assert.ok(safeguarded.output.problem !== null);
});

runTest('Urgent keyword backup detects Hindi fall', () => {
  const fallCase = SAMPLE_HINDI_TEST_TRANSCRIPTS.find(
    (c) => c.id === 'test_hi_urgent_fall'
  )!;
  const hit = detectUrgentKeyword(fallCase.transcript);
  assert.ok(hit, 'Expected urgent keyword hit for fall');
});

runTest('Urgent keyword backup detects Hindi "सांस नहीं आ रही" even though it contains नहीं', () => {
  const hit = detectUrgentKeyword('मुझे अभी सांस नहीं आ रही है बेटा।');
  assert.ok(hit, 'Expected urgent keyword hit for सांस नहीं आ');
});

runTest('Urgent keyword backup detects English fainting and Hinglish chest pain', () => {
  assert.ok(detectUrgentKeyword('She almost fainted in the hallway'));
  assert.ok(detectUrgentKeyword('Papa ko seene mein dard ho raha hai'));
  assert.ok(detectUrgentKeyword('Nana ji bathroom me gir gaye')); // check phrase coverage
});

runTest('Non-urgent Hindi transcripts do NOT trigger urgent keyword backup', () => {
  for (const item of SAMPLE_HINDI_TEST_TRANSCRIPTS.filter((c) => !c.expected.urgent)) {
    const hit = detectUrgentKeyword(item.transcript);
    assert.equal(hit, null, `Unexpected urgent hit "${hit}" on ${item.id}`);
  }
});

runTest('extractJsonObjectString handles markdown code fences cleanly', () => {
  const fenced = '```json\n{"medicine_taken":"yes","summary":"Took dose.","mood":"good","food":"poha","problem":null,"urgent":false}\n```';
  const parsed = JSON.parse(extractJsonObjectString(fenced));
  const check = validateCallSummary(parsed);
  assert.equal(check.valid, true);
  if (check.valid) {
    assert.equal(check.data.medicine_taken, 'yes');
    assert.equal(check.data.urgent, false);
  }
});

runTest('validateCallSummary rejects invalid enum and non-boolean urgent', () => {
  const badEnum = validateCallSummary({
    medicine_taken: 'maybe',
    summary: null,
    mood: null,
    food: null,
    problem: null,
    urgent: false,
  });
  assert.equal(badEnum.valid, false);

  const badUrgent = validateCallSummary({
    medicine_taken: 'yes',
    summary: null,
    mood: null,
    food: null,
    problem: null,
    urgent: 'true',
  });
  assert.equal(badUrgent.valid, false);
});

runTest('validateCallSummary accepts nulls and "unclear" for unknown elder statements', () => {
  const unclear = validateCallSummary({
    medicine_taken: 'unclear',
    summary: null,
    mood: null,
    food: null,
    problem: null,
    urgent: false,
  });
  assert.equal(unclear.valid, true);
});

runTest('buildNeedsReviewSummary preserves transcript urgency even when model fails', () => {
  const chestCase = SAMPLE_HINDI_TEST_TRANSCRIPTS.find(
    (c) => c.id === 'test_hi_urgent_chest_breath'
  )!;
  const fallback = buildNeedsReviewSummary(chestCase.transcript);
  assert.equal(fallback.output.medicine_taken, 'unclear');
  assert.equal(fallback.output.summary, null);
  assert.equal(fallback.output.urgent, true);
  assert.ok(fallback.matchedKeyword);

  const normalCase = SAMPLE_HINDI_TEST_TRANSCRIPTS.find(
    (c) => c.id === 'test_hi_taken_ok'
  )!;
  const normalFallback = buildNeedsReviewSummary(normalCase.transcript);
  assert.equal(normalFallback.output.urgent, false);
  assert.equal(normalFallback.matchedKeyword, null);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
