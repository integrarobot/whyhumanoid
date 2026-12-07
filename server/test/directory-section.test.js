import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DATASETS} from '../src/datasets.js';
import {normalizeTab} from '../src/import/normalize.js';

test('reviewed research heading ends the Unitree section without becoming a software product', () => {
  const spec = DATASETS.find(x => x.id === 'software');
  const result = normalizeTab(spec, [spec.headers,
    ['SOFTWARE FOR UNITREE'],
    ['Unitree-specific tool', 'https://example.com/unitree', 'A vendor-specific tool.'],
    ['Robotics research and industrial software'],
    ['NVIDIA Isaac Lab', 'https://developer.nvidia.com/isaac/lab', 'Robot policy training.'],
  ]);
  assert.equal(result.rows.length, 2);
  assert.deepEqual(result.rows.map(x => x.data.group), ['Software for Unitree', 'Robotics research and industrial software']);
});
