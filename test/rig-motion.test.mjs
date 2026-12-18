import assert from 'node:assert/strict';
import test from 'node:test';
import { createMotionBank, poseRate, readPose } from '../src/rig-motion.mjs';

test('karakter partisyonları 24 fps, süre, uzuv ve sandalye hareketlerini taşır', () => {
  const first = createMotionBank({ stride: .5, seat: 21, reach: 10, weight: .8 });
  const second = createMotionBank({ stride: .625, seat: 24, reach: 16, weight: 1.2 });
  assert.equal(poseRate, 24);
  assert.equal(first.clips.walking.frames.length, 12);
  assert.equal(second.clips.walking.frames.length, 15);
  assert.notDeepEqual(readPose(first, 'working', 3), readPose(second, 'working', 3));
  assert.notEqual(readPose(first, 'chair-pull', 0)[9], readPose(first, 'chair-pull', 100)[9]);
  assert.deepEqual(readPose(first, 'walking', 15), readPose(first, 'walking', 3));
  assert.deepEqual(readPose(first, 'working', 5, true), readPose(first, 'working', 0));
});
