// Workshop sockets have signal names, not random IDs. A lead's own index
// identifies its input, even when the input row is in a different order.
// "needs" lists earlier signals that have to be live for this one to carry data.
function lead(out, input, type, ...needs) {
  return { out, input, type, needs };
}

function room(id, title, accent, description, boards) {
  return {
    id, title, accent, description,
    boards: boards.map((board, index) => ({
      ...board,
      workshop: id, roomTitle: title, accent, number: index + 1,
      cableCount: board.leads.length, recordRevision: 1,
    })),
  };
}

// Never reuse these IDs or change the port map without a new revision.
// Each "crossed" entry is [lead, occupied input]. Every other end hangs free.
export const WORKSHOPS = [
  room('audio', 'Audio Studio', '#f7b865', 'Trace the left and right channels through the mixer.', [
    {
      id: 'stereo-check', code: 'A1', title: 'Stereo Check',
      brief: 'Send both interface channels through the mixer to the amp.',
      leads: [
        lead('OUT L', 'MIX L', 'TRS'), lead('OUT R', 'MIX R', 'TRS'),
        lead('BUS L', 'AMP L', 'XLR', 0), lead('BUS R', 'AMP R', 'XLR', 1),
      ],
      inputs: [0, 1, 2, 3],
    },
    {
      id: 'cue-mix', code: 'A2', title: 'Cue Mix',
      brief: 'Free the crossed amp leads and restore the headphone cue.',
      leads: [
        lead('MIC', 'PRE 1', 'XLR'), lead('KEYS', 'PRE 2', 'TRS'),
        lead('AUX', 'CUE', 'TRS', 0, 1),
        lead('BUS L', 'AMP L', 'XLR', 0, 1), lead('BUS R', 'AMP R', 'XLR', 0, 1),
      ],
      inputs: [0, 1, 2, 3, 4], crossed: [[3, 4], [4, 3]],
    },
  ]),
  room('broadcast', 'Broadcast Room', '#ff8886', 'Patch the video switcher and put the right feed on air.', [
    {
      id: 'first-take', code: 'B1', title: 'First Take',
      brief: 'Connect the cameras and program monitor. Take CAM A live.',
      leads: [
        lead('CAM A', 'IN 2', 'BNC'), lead('CAM B', 'IN 1', 'BNC'),
        lead('PGM', 'LIVE', 'BNC', 0, 1),
      ],
      inputs: [1, 0, 2], take: 0,
    },
    {
      id: 'remote-feed', code: 'B2', title: 'Remote Feed',
      brief: 'Restore the switcher and recorder. Take LINK live.',
      leads: [
        lead('CAM A', 'IN 3', 'BNC'), lead('LINK', 'IN 1', 'BNC'),
        lead('CAM B', 'IN 2', 'BNC'),
        lead('PGM', 'LIVE', 'BNC', 0, 1, 2), lead('AUX', 'REC', 'BNC', 1),
      ],
      inputs: [1, 2, 0, 3, 4], crossed: [[1, 2], [2, 0]], take: 1,
    },
  ]),
  room('retro', 'Retro Computing', '#9ddfb3', 'Bring a CRT desktop and its peripherals back to life.', [
    {
      id: 'cold-boot', code: 'R1', title: 'Cold Boot',
      brief: 'Connect the VGA display and the two PS/2 peripherals.',
      leads: [
        lead('VIDEO', 'CRT', 'VGA'), lead('KEYS', 'KBD', 'PS/2'), lead('MOUSE', 'MSE', 'PS/2'),
      ],
      inputs: [0, 2, 1],
    },
    {
      id: 'print-queue', code: 'R2', title: 'Print Queue',
      brief: 'Swap the two PS/2 plugs, then get the printer online.',
      leads: [
        lead('VIDEO', 'CRT', 'VGA'), lead('KEYS', 'KBD', 'PS/2'), lead('MOUSE', 'MSE', 'PS/2'),
        lead('LINE', 'SPKR', 'TRS'), lead('LPT', 'PRINT', 'DB25', 0, 1, 2),
      ],
      inputs: [0, 1, 2, 4, 3], crossed: [[1, 2], [2, 1]],
    },
  ]),
  room('synth', 'Modular Synth', '#baabff', 'Build a live loop one patch cable at a time.', [
    {
      id: 'night-shift', code: 'S1', title: 'Night Shift',
      brief: 'Patch the beat, bass, keys and pad into the four mixer channels.',
      leads: [
        lead('BEAT', 'CH 1', 'TS'), lead('BASS', 'CH 3', 'TS'),
        lead('KEYS', 'CH 2', 'TS'), lead('PAD', 'CH 4', 'TS'),
      ],
      inputs: [0, 2, 1, 3],
    },
    {
      id: 'orbit-clock', code: 'S2', title: 'Orbit Clock',
      brief: 'Follow the empty channel to restore all five voices.',
      leads: [
        lead('BEAT', 'CH 2', 'TS'), lead('BASS', 'CH 1', 'TS'),
        lead('KEYS', 'CH 5', 'TS'), lead('PAD', 'CH 3', 'TS'), lead('HATS', 'CH 4', 'TS'),
      ],
      inputs: [1, 0, 3, 4, 2], crossed: [[0, 1], [1, 3], [3, 4]],
    },
  ]),
  room('data', 'Data Center', '#6cd4ed', 'Connect the racks, then clip fiber and copper into separate trays.', [
    {
      id: 'rack-pair', code: 'D1', title: 'Rack Pair',
      brief: 'Patch both racks, then route LC to fiber and RJ45 to copper.',
      leads: [
        lead('ODF 1', 'A RX', 'LC'), lead('ODF 2', 'B RX', 'LC'),
        lead('SW 1', 'A NET', 'RJ45', 0), lead('SW 2', 'B NET', 'RJ45', 1),
      ],
      inputs: [0, 2, 1, 3], trays: true,
    },
    {
      id: 'spine-link', code: 'D2', title: 'Spine Link',
      brief: 'Restore all three uplinks. Separate the optical and network trays.',
      leads: [
        lead('ODF 1', 'A RX', 'LC'), lead('ODF 2', 'C RX', 'LC'), lead('ODF 3', 'B RX', 'LC'),
        lead('SW 1', 'A NET', 'RJ45', 0), lead('SW 2', 'B NET', 'RJ45', 2),
        lead('SW 3', 'C NET', 'RJ45', 1),
      ],
      inputs: [0, 3, 2, 4, 1, 5], crossed: [[0, 2], [1, 0], [3, 4], [4, 5]], trays: true,
    },
  ]),
];

export const PATCH_BOARDS = WORKSHOPS.flatMap(room => room.boards);
export const getPatchBoard = id => PATCH_BOARDS.find(board => board.id === id);
