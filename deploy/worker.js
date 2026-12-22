// Freebuff Sites worker: serves the static Vite build from env.ASSETS.
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
