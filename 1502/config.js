/* Where the 책장 server lives: a Cloudflare Worker ("bookshelf") on the owner's workers.dev subdomain. */
// room: the 연구실's number, which is the app's name ('연구실 1502호'); each person's own shelf would have its own
window.SHELF_CONFIG = { api: 'https://bookshelf.yhahn0128.workers.dev', room: '1502' };
