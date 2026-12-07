export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === 'http:') {
      const target = new URL('https://neat-cable.jtech-co.workers.dev/');
      target.pathname = url.pathname;
      target.search = url.search;
      return Response.redirect(target, 308);
    }

    return env.ASSETS.fetch(request);
  },
};
