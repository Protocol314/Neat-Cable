/**
 * Headless gameplay integration test (Node):
 *   node scripts/test-gameplay.mjs
 *
 * Exercises the two-end level runtime end-to-end without a browser:
 *   - Cleaning: end0 pre-seated, end1 misplugged/dangling → solvable through
 *     the public seat API (including derangement cycles); re-grabbing a
 *     correctly seated end works
 *   - Plugging: both ends loose on the floor → plug both ends of every cable
 *   - wrong-seat → popOut ejection physics
 *   - sleep: solved cables reach state 'sleeping' after quiet frames
 */

// Path2D is only used to bake render paths — a stub is fine headless.
globalThis.Path2D = class Path2D {
  moveTo() {}
  lineTo() {}
  bezierCurveTo() {}
};

const { setSoundEnabled } = await import('../src/audio/sfx.js');
setSoundEnabled(false); // keep sfx() from touching window/AudioContext

const { loadLevel } = await import('../src/game/level.js');
const { getLevel } = await import('../src/config/levels.js');

let failures = 0;
function assert(cond, msg) {
  if (!cond) {
    failures++;
    console.error('  FAIL', msg);
  }
}

/** Mirrors engine/input.js release(): physical seat, then correctness. */
function seatLikeInput(gl, cable, end, port) {
  gl.seat(cable, end, port);
  if (port.correctCableId === cable.id) {
    gl.winCheck();
    return 'correct';
  }
  gl.markWrong(cable, end);
  return 'wrong';
}

function isSolved(gl, cable) {
  let n = 0;
  for (const rec of cable.ends) {
    if (!rec.seatedPortId) continue;
    const p = gl.portsById.get(rec.seatedPortId);
    if (p && p.correctCableId === cable.id) n++;
  }
  return n === 2;
}

/** Solve any level through the public API, breaking derangement cycles. */
function solve(gl, label) {
  const dt = 1 / 60;
  let guard = 0;
  while (!gl.won && guard++ < 6000) {
    const pending = gl.level.cables.filter((c) => !isSolved(gl, c));
    if (!pending.length) break;

    // find a (cable, end, designatedPort) where the port is free
    let move = null;
    for (const c of pending) {
      for (const pid of [c.portAId, c.portBId]) {
        const port = gl.portsById.get(pid);
        if (port.occupiedBy === c.id) continue; // already filled by this cable
        if (port.occupiedBy) continue; // blocked by another cable
        // pick the end to move: a loose end, else the wrong-seated one
        const end = c.ends[0].seatedPortId === null ? 0
          : c.ends[1].seatedPortId === null ? 1
          : (gl.portsById.get(c.ends[1].seatedPortId).correctCableId !== c.id ? 1
          : (gl.portsById.get(c.ends[0].seatedPortId).correctCableId !== c.id ? 0 : null));
        if (end === null) continue;
        move = { cable: c, end, port };
        break;
      }
      if (move) break;
    }

    if (!move) {
      // every remaining designated port is blocked → yank a wrong end loose
      const c = pending[0];
      const end = c.ends[1].seatedPortId ? 1 : 0;
      gl.grabCable(c, end, 100 + guard, 100);
      gl.dropFree(c, end);
      continue;
    }

    gl.grabCable(move.cable, move.end, move.port.x, move.port.y - 40);
    for (let i = 0; i < 5; i++) gl.step(dt);
    const snap = gl.findSnapPort(move.cable, move.port.x, move.port.y, 30);
    assert(snap && snap.id === move.port.id, `${label}: snap should find the free designated port for ${move.cable.id}`);
    const result = seatLikeInput(gl, move.cable, move.end, move.port);
    assert(result === 'correct', `${label}: seating ${move.cable.id} end${move.end} into its own port must be correct`);
    assert(move.port.occupiedBy === move.cable.id, `${label}: occupancy not recorded for ${move.cable.id}`);
  }
  assert(gl.won, `${label}: level should be solvable through the public API (guard=${guard})`);
}

// ---- 1. Cleaning: settle → dormant → solvable ------------------------------
{
  const gl = loadLevel(getLevel('easy-05'), 'cleaning', false);
  gl.settle();
  assert(gl.level.cables.every((c) => c.dormant), 'cleaning: all cables dormant after settle');
  assert(gl.level.cables.every((c) => c.bakedPath), 'cleaning: all cables baked after settle');
  assert(gl.level.cables.every((c) => c.ends[0].seatedPortId === c.portAId), 'cleaning: end0 starts in portA');
  assert(!gl.won && gl.winStatus().seated === 0, 'cleaning: starts unsolved');
  const hasDangling = gl.level.cables.some((c) => !c.ends[1].seatedPortId);
  const hasWrong = gl.level.cables.some((c) => c.ends[1].seatedPortId);
  assert(hasDangling || hasWrong, 'cleaning: end1 states mix wrong-seated/dangling');

  // re-grabbing a correctly seated end frees its port
  const c0 = gl.level.cables[0];
  const portA = gl.portsById.get(c0.portAId);
  gl.grabCable(c0, 0, portA.x, portA.y - 30);
  assert(portA.occupiedBy === null, 'cleaning: grabbing a seated end frees the port');
  seatLikeInput(gl, c0, 0, portA);
  assert(portA.occupiedBy === c0.id, 'cleaning: reseating end0 works');

  solve(gl, 'cleaning easy-05');
  console.log('ok  cleaning easy-05 solved');
}

// ---- 2. Plugging: both ends loose → both must be plugged ----------------------
{
  const gl = loadLevel(getLevel('middle-03'), 'plugging', false);
  gl.settle();
  assert(
    gl.level.cables.every((c) => !c.ends[0].seatedPortId && !c.ends[1].seatedPortId),
    'plugging: all cables start fully loose',
  );
  assert(gl.level.cables.every((c) => c.state === 'unseated'), 'plugging: derived state unseated');
  // plugging ONE end must not count the cable as solved
  const c0 = gl.level.cables[0];
  const pA = gl.portsById.get(c0.portAId);
  gl.grabCable(c0, 0, pA.x, pA.y - 30);
  for (let i = 0; i < 5; i++) gl.step(1 / 60);
  assert(seatLikeInput(gl, c0, 0, pA) === 'correct', 'plugging: end0 into portA is correct');
  assert(gl.winStatus().seated === 0, 'plugging: half-plugged cable is not solved');
  // orientation freedom: end0 into portB must ALSO be accepted
  gl.grabCable(c0, 0, pA.x, pA.y - 30);
  const pB = gl.portsById.get(c0.portBId);
  gl.grabCable(c0, 0, pB.x, pB.y - 30);
  for (let i = 0; i < 5; i++) gl.step(1 / 60);
  assert(seatLikeInput(gl, c0, 0, pB) === 'correct', 'plugging: orientation-free — end0 into portB is also correct');
  gl.grabCable(c0, 0, pB.x, pB.y - 30);
  gl.dropFree(c0, 0);

  solve(gl, 'plugging middle-03');
  console.log('ok  plugging middle-03 solved (both ends per cable)');
}

// ---- 3. Wrong seat + popOut ejection -------------------------------------------
{
  const gl = loadLevel(getLevel('easy-07'), 'plugging', false);
  gl.settle();
  const cable = gl.level.cables[0];
  const wrongPort = gl.level.ports.find(
    (p) => p.type === cable.type && p.correctCableId !== cable.id && !p.occupiedBy,
  );
  assert(wrongPort, 'wrong-seat: a free same-type wrong port exists');
  gl.grabCable(cable, 1, wrongPort.x, wrongPort.y - 30);
  for (let i = 0; i < 5; i++) gl.step(1 / 60);
  const result = seatLikeInput(gl, cable, 1, wrongPort);
  assert(result === 'wrong', 'wrong-seat: same-type wrong port must seat as wrong');
  assert(cable.state === 'seatedWrong', 'wrong-seat: derived state is seatedWrong');
  assert(gl.isWrongSeated(cable, 1, wrongPort.id), 'wrong-seat: isWrongSeated guard true');
  gl.popOut(cable, 1, wrongPort);
  assert(cable.state === 'unseated' && cable.ends[1].seatedPortId === null, 'popOut: cable ejected');
  assert(!wrongPort.occupiedBy, 'popOut: port freed');
  const tip = cable.particles[cable.particles.length - 1];
  assert(!tip.pinned, 'popOut: tip unpinned (falls under gravity)');
  for (let i = 0; i < 90; i++) gl.step(1 / 60);
  assert(
    gl.level.cables.every((c) => c.particles.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))),
    'physics stays finite after ejection',
  );
  console.log('ok  wrong-seat → popOut ejection');
}

// ---- 4. Sleep: quiet solved cables bake to sleeping ------------------------------
{
  const gl = loadLevel(getLevel('easy-01'), 'plugging', false);
  gl.settle();
  for (const cable of gl.level.cables) {
    for (const [end, pid] of [[0, cable.portAId], [1, cable.portBId]]) {
      const port = gl.portsById.get(pid);
      gl.grabCable(cable, end, port.x, port.y - 30);
      for (let i = 0; i < 4; i++) gl.step(1 / 60);
      seatLikeInput(gl, cable, end, port);
    }
  }
  assert(gl.won, 'sleep: tiny level solved');
  // long slack cables need ~150 frames to damp below SLEEP_VEL — give them 5s
  for (let i = 0; i < 300; i++) gl.step(1 / 60);
  const sleeping = gl.level.cables.filter((c) => c.state === 'sleeping' && c.dormant && c.bakedPath);
  assert(
    sleeping.length === gl.level.cables.length,
    `sleep: all solved cables should sleep+bake (${sleeping.length}/${gl.level.cables.length})`,
  );
  console.log('ok  sleep/bake after win');
}

if (failures) {
  console.error(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log('\nAll gameplay tests passed.');
