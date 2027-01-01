import { studioFace, studioLive, synthFace, synthLive } from './audioDeck.js';
import { broadcastFace, broadcastLive, retroFace, retroLive } from './videoDeck.js';
import { rackFace, rackLive } from './rackDeck.js';

const decks = {
  audio: [studioFace, studioLive],
  broadcast: [broadcastFace, broadcastLive],
  retro: [retroFace, retroLive],
  synth: [synthFace, synthLive],
  data: [rackFace, rackLive],
};

export const DECK_W = 960;
export const DECK_H = 260;

function face(g, spec) {
  g.fillStyle = '#090c11';
  g.fillRect(0, 0, DECK_W, DECK_H);
  decks[spec.workshop][0](g, spec);
}

// Shared by workshop selection, the live rack, challenge previews and cards.
export function deckStill(g, spec, signals, complete) {
  face(g, spec);
  decks[spec.workshop][1](g, spec, signals, complete, 0, 3);
}

export function liveDeck(canvas, spec) {
  const plate = document.createElement('canvas');
  plate.width = canvas.width = DECK_W * 1.5;
  plate.height = canvas.height = DECK_H * 1.5;
  const base = plate.getContext('2d');
  base.scale(1.5, 1.5);
  face(base, spec);
  const g = canvas.getContext('2d');
  g.scale(1.5, 1.5);
  const active = decks[spec.workshop][1];
  return (signals, complete, now, step) => {
    g.drawImage(plate, 0, 0, DECK_W, DECK_H);
    active(g, spec, signals, complete, now, step);
  };
}
