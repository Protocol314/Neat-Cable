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
      cableCount: board.leads.length, recordRevision: 2,
    })),
  };
}

// Never reuse these IDs or change the port map without a new revision.
// Each "crossed" entry is [lead, occupied input]. Every other end hangs free.
export const WORKSHOPS = [
  room('audio', 'Audio Studio', '#f7b865', 'Trace the left and right channels through the mixer.', [
    {
      id: 'stereo-check', code: 'A1', title: 'Stereo Check',
      brief: 'Route both channels through the effects unit to the amp.',
      leads: [
        lead('OUT L', 'MIX L', 'TRS'), lead('OUT R', 'MIX R', 'TRS'),
        lead('SND L', 'FX L', 'TRS', 0), lead('SND R', 'FX R', 'TRS', 1),
        lead('FX 1', 'RTN L', 'TRS', 2), lead('FX 2', 'RTN R', 'TRS', 3),
        lead('BUS L', 'AMP L', 'XLR', 4), lead('BUS R', 'AMP R', 'XLR', 5),
      ],
      inputs: [2, 3, 0, 1, 6, 7, 4, 5], crossed: [[2, 0], [4, 2]],
    },
    {
      id: 'cue-mix', code: 'A2', title: 'Cue Mix',
      brief: 'Free the amp leads and restore the headphone cue.',
      leads: [
        lead('MIC', 'PRE 1', 'XLR'), lead('KEYS', 'PRE 2', 'TRS'),
        lead('AUX', 'CUE', 'TRS', 0, 1),
        lead('BUS L', 'AMP L', 'XLR', 0, 1), lead('BUS R', 'AMP R', 'XLR', 0, 1),
        lead('PH 1', 'HP L', 'TRS', 2), lead('PH 2', 'HP R', 'TRS', 2),
        lead('MIX', 'REC', 'TRS', 3, 4),
      ],
      inputs: [5, 3, 0, 7, 2, 4, 1, 6], crossed: [[3, 4], [4, 3], [5, 1], [2, 5]],
    },
  ]),
  room('broadcast', 'Broadcast Room', '#ff8886', 'Patch the video switcher and put the right feed on air.', [
    {
      id: 'first-take', code: 'B1', title: 'First Take',
      brief: 'Restore the monitors and recorders. Take CAM A live.',
      leads: [
        lead('CAM A', 'IN 2', 'BNC'), lead('CAM B', 'IN 3', 'BNC'), lead('LINK', 'IN 1', 'BNC'),
        lead('PGM', 'LIVE', 'BNC', 0, 1, 2), lead('PVW', 'MON', 'BNC', 0, 1, 2),
        lead('ISO A', 'REC A', 'BNC', 0), lead('ISO B', 'REC B', 'BNC', 1),
        lead('AUX', 'WALL', 'BNC', 3),
      ],
      inputs: [2, 0, 1, 5, 6, 3, 7, 4], crossed: [[1, 0], [2, 1], [6, 5]],
      take: 0,
    },
    {
      id: 'remote-feed', code: 'B2', title: 'Remote Feed',
      brief: 'Recover the remote feed and recorder. Take LINK live.',
      leads: [
        lead('CAM A', 'IN 3', 'BNC'), lead('LINK', 'IN 1', 'BNC'), lead('CAM B', 'IN 2', 'BNC'),
        lead('PGM', 'LIVE', 'BNC', 0, 1, 2), lead('AUX', 'REC', 'BNC', 1),
        lead('PVW', 'MON', 'BNC', 0, 1, 2), lead('LOOP', 'RTN', 'BNC', 4),
        lead('DA', 'WALL', 'BNC', 3),
      ],
      inputs: [1, 2, 0, 6, 5, 7, 4, 3], crossed: [[1, 2], [2, 0], [3, 4], [4, 6], [6, 3]],
      take: 1,
    },
  ]),
  room('retro', 'Retro Computing', '#9ddfb3', 'Bring a CRT desktop and its peripherals back to life.', [
    {
      id: 'cold-boot', code: 'R1', title: 'Cold Boot',
      brief: 'Boot the CRT desktop and reconnect its audio and network.',
      leads: [
        lead('VIDEO', 'CRT', 'VGA'), lead('KEYS', 'KBD', 'PS/2'), lead('MOUSE', 'MSE', 'PS/2'),
        lead('LINE', 'SPKR', 'TRS'), lead('MIC', 'VOICE', 'TRS'),
        lead('CD', 'AUX', 'TRS'), lead('NIC', 'HUB', 'RJ45'), lead('UP', 'LAN', 'RJ45', 6),
      ],
      inputs: [6, 2, 1, 5, 7, 0, 3, 4], crossed: [[4, 3], [5, 4], [6, 7]],
    },
    {
      id: 'print-queue', code: 'R2', title: 'Print Queue',
      brief: 'Swap the PS/2 plugs and put the print server online.',
      leads: [
        lead('VIDEO', 'CRT', 'VGA'), lead('KEYS', 'KBD', 'PS/2'), lead('MOUSE', 'MSE', 'PS/2'),
        lead('LINE', 'SPKR', 'TRS'), lead('LPT', 'PRINT', 'DB25', 0, 1, 2),
        lead('NIC', 'HUB', 'RJ45'), lead('UP', 'LAN', 'RJ45', 5), lead('SRV', 'QUEUE', 'RJ45', 4, 6),
      ],
      inputs: [4, 7, 0, 6, 2, 3, 5, 1], crossed: [[1, 2], [2, 1], [7, 6], [6, 5]],
    },
  ]),
  room('synth', 'Modular Synth', '#baabff', 'Build a live loop one patch cable at a time.', [
    {
      id: 'night-shift', code: 'S1', title: 'Night Shift',
      brief: 'Follow the open channels to bring in all eight layers.',
      leads: [
        lead('BEAT', 'CH 4', 'TS'), lead('BASS', 'CH 7', 'TS'),
        lead('KEYS', 'CH 2', 'TS'), lead('PAD', 'CH 1', 'TS'),
        lead('HATS', 'CH 8', 'TS'), lead('RIM', 'CH 3', 'TS'),
        lead('BELL', 'CH 5', 'TS'), lead('AIR', 'CH 6', 'TS'),
      ],
      inputs: [3, 2, 5, 0, 6, 7, 1, 4], crossed: [[1, 3], [0, 1], [6, 0]],
    },
    {
      id: 'orbit-clock', code: 'S2', title: 'Orbit Clock',
      brief: 'Untangle the drum and synth leads across eight channels.',
      leads: [
        lead('BEAT', 'CH 2', 'TS'), lead('BASS', 'CH 1', 'TS'),
        lead('KEYS', 'CH 7', 'TS'), lead('PAD', 'CH 6', 'TS'),
        lead('HATS', 'CH 4', 'TS'), lead('RIM', 'CH 8', 'TS'),
        lead('BELL', 'CH 3', 'TS'), lead('AIR', 'CH 5', 'TS'),
      ],
      inputs: [1, 0, 6, 4, 7, 3, 2, 5], crossed: [[0, 1], [1, 3], [3, 4], [2, 7], [7, 6], [6, 2]],
    },
  ]),
  room('data', 'Data Center', '#6cd4ed', 'Connect the racks, then clip fiber and copper into separate trays.', [
    {
      id: 'rack-pair', code: 'D1', title: 'Rack Pair',
      brief: 'Link two pairs of racks. Clip LC to fiber, RJ45 to copper.',
      leads: [
        lead('ODF 1', 'B RX', 'LC'), lead('ODF 2', 'A RX', 'LC'),
        lead('ODF 3', 'D RX', 'LC'), lead('ODF 4', 'C RX', 'LC'),
        lead('SW 1', 'A NET', 'RJ45', 1), lead('SW 2', 'B NET', 'RJ45', 0),
        lead('SW 3', 'C NET', 'RJ45', 3), lead('SW 4', 'D NET', 'RJ45', 2),
      ],
      inputs: [1, 4, 0, 5, 3, 6, 2, 7], crossed: [[2, 0], [0, 3], [6, 5]],
      trays: true,
    },
    {
      id: 'spine-link', code: 'D2', title: 'Spine Link',
      brief: 'Restore four uplinks. Separate optical and copper runs.',
      leads: [
        lead('ODF 1', 'A RX', 'LC'), lead('ODF 2', 'C RX', 'LC'),
        lead('ODF 3', 'D RX', 'LC'), lead('ODF 4', 'B RX', 'LC'),
        lead('SW 1', 'D NET', 'RJ45', 2), lead('SW 2', 'A NET', 'RJ45', 0),
        lead('SW 3', 'B NET', 'RJ45', 3), lead('SW 4', 'C NET', 'RJ45', 1),
      ],
      inputs: [0, 5, 3, 6, 1, 7, 2, 4], crossed: [[0, 2], [1, 0], [2, 3], [4, 6], [6, 7], [7, 4]],
      trays: true,
    },
  ]),
];

export const PATCH_BOARDS = WORKSHOPS.flatMap(room => room.boards);
export const getPatchBoard = id => PATCH_BOARDS.find(board => board.id === id);
