export const poseRate = 24;
const zero = [0, 0, 0, 100, 0, 0, 0, 0, 0, 0, 0, 0];
const seated = [-3, 22, 0, 80, -2, -8, 11, -14, -26, -9, -6, 0];
const frame = (changes) => zero.map((value, index) => changes[index] ?? value);
const forward = (time, keys) => {
  const right = keys.findIndex(([at]) => at >= time);
  if (right <= 0) return [...keys[Math.max(0, right === -1 ? keys.length - 1 : right)][1]];
  const [from, before] = keys[right - 1];
  const [to, after] = keys[right];
  const t = (time - from) / (to - from);
  const weight = t * t * (3 - 2 * t);
  return before.map((value, i) => value + (after[i] - value) * weight);
};
const keys = (...entries) => entries;

export function createMotionBank(profile = {}) {
  const weight = profile.weight ?? 1;
  const height = profile.seat ?? 22;
  const reach = profile.reach ?? 13;
  const stride = profile.stride ?? .5;
  const tapping = profile.work ?? .6;
  const pose = (changes) => frame(changes);
  const sit = (changes = {}) => pose({ ...Object.fromEntries(seated.entries()), 1: height, 7: -reach, 8: -reach * 2, ...changes });
  const soft = (value) => value * weight;
  const definitions = {
    resting: [2.8, true, keys([0, zero], [.35, pose({1:-1.4,4:soft(4),7:soft(6)})], [.7, pose({4:soft(-4),8:soft(-5)})], [1, zero])],
    visiting: [1.6, true, keys([0, zero], [.3, pose({2:soft(-3),4:soft(-9),7:12})], [.7, pose({2:soft(2),4:soft(7),8:-9})], [1, zero])],
    walking: [stride, true, keys([0, pose({5:soft(-18),6:soft(18),7:soft(14),8:soft(-14)})], [.25, pose({1:-2.8,2:2})],
      [.5, pose({5:soft(18),6:soft(-18),7:soft(-14),8:soft(14)})], [.75, pose({1:-2.8,2:-2})], [1, pose({5:soft(-18),6:soft(18),7:soft(14),8:soft(-14)})])],
    'chair-pull': [.52, false, keys([0, zero], [.36, pose({0:5,2:9,4:-5,8:-42,9:0})], [1, pose({0:4,8:-25,9:18,10:4})])],
    'sitting-down': [.46, false, keys([0, pose({0:4,8:-25,9:18,10:4})], [.48, pose({1:height*.46,2:8,3:89,5:-17,6:20,9:18,10:4})],
      [1, sit({0:3,9:18,10:4})])],
    'chair-slide': [.42, false, keys([0, sit({0:3,9:18,10:4})], [.48, sit({2:-6,8:-reach*2.5,9:4})], [1, sit()])],
    working: [tapping, true, keys([0, sit({2:-3,4:-7})], [.22, sit({0:-4,7:-reach*2,8:-reach*.5,4:-5})],
      [.53, sit({0:-2,7:-reach*.5,8:-reach*2.6,4:-9})], [.78, sit({8:-reach,4:-6})], [1, sit({2:-3,4:-7})])],
    'standing-up': [.72, false, keys([0, sit()], [.32, sit({2:8,4:-5,9:16,10:4})], [.72, pose({1:6,2:7,5:-6,8:-27,9:18,10:4})], [1, pose({9:18,10:4})])],
    reporting: [1.4, true, keys([0, pose({7:-20,8:-26})], [.26, pose({0:4,2:5,4:-8,7:-29,8:-45,11:-8})],
      [.5, pose({0:5,4:6,8:-38,11:-7})], [.75, pose({2:-4,8:-18,11:-2})], [1, pose({7:-20,8:-26})])],
    'coffee-pickup': [1.5, false, keys([0, zero], [.6, pose({2:9,4:-6,8:-46,11:-10})], [1, pose({8:-20,11:0})])],
    'coffee-drink': [2.4, true, keys([0, pose({8:-14})], [.28, pose({8:-40,11:-24,4:8})], [.55, pose({8:-43,11:-26,4:13})], [.8, pose({8:-14})], [1, pose({8:-14})])],
    'square-rest': [3.4, true, keys([0, sit({7:0,8:8,4:-6})], [.5, sit({7:0,8:8,4:10,2:-4})], [1, sit({7:0,8:8,4:-6})])],
    mourning: [4.8, false, keys([0, zero], [.2, pose({0:7,2:14,4:13,7:-22,8:-28})], [.5, pose({0:8,2:17,4:17,8:-33})], [.8, pose({0:7,2:14,4:13,8:-28})], [1, zero])],
    'wall-touch': [.85, false, keys([0, zero], [.38, pose({0:9,2:16,4:15,8:-43})], [.72, pose({0:9,2:16,4:15,8:-43})], [1, zero])],
    listening: [1.8, true, keys([0, zero], [.24, pose({2:-4,4:-8,7:7})], [.56, pose({2:5,4:9,8:-10})], [.79, pose({4:-2})], [1, zero])],
    writing: [1.1, true, keys([0, sit({2:4,4:-12,7:-22,8:-32})], [.45, sit({2:5,4:-14,7:-22,8:-40,11:-3})], [1, sit({2:4,4:-12,7:-22,8:-32})])],
  };
  return {
    fps: poseRate,
    anatomy: { neck: profile.neck ?? 43, hip: profile.hip ?? 77, shoulder: profile.shoulder ?? 48 },
    clips: Object.fromEntries(Object.entries(definitions).map(([name, [seconds, loop, positions]]) => {
      const length = Math.max(2, Math.round(seconds * poseRate));
      const frames = Array.from({ length }, (_, index) =>
        forward(index / (length - 1), positions).map((value) => Math.round(value * 10) / 10));
      return [name, { loop, frames }];
    })),
  };
}

export function readPose(bank, action, frame, reduced = false) {
  const clip = bank.clips[action] || bank.clips.resting;
  const index = reduced ? (clip.loop ? 0 : clip.frames.length - 1) : Math.max(0, frame);
  return clip.frames[clip.loop ? index % clip.frames.length : Math.min(index, clip.frames.length - 1)];
}
