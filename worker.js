// The site on Cloudflare, plus a timer that waters plants from GitHub. The times are in wrangler.jsonc.
import site from './.open-next/worker.js';

export default {
  fetch: site.fetch,
  async scheduled(_event, env, ctx) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`tend ${env.SPONSOR_SECRET_KEY}`));
    const key = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const res = await site.fetch(new Request(`${env.SITE_URL}/api/tend`, { method: 'POST', headers: { 'x-tend': key } }), env, ctx);
    console.log('tend', res.status, await res.text());
  },
};
