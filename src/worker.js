import { solve } from './scheduler.js';
self.onmessage = ({ data }) => {
  try {
    self.postMessage(solve(data.event, data.mode));
  } catch {
    self.postMessage({ error: true });
  }
};
