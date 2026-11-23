# Life Compass

An open-source space to explore personal values. Life Compass uses vanilla TypeScript, Vite, and a Node.js server with [built-in SQLite](https://nodejs.org/api/sqlite.html).

## Run locally

Use Node.js 22.18 or newer.

```sh
npm install
npm run dev
```

## Serve a production build

```sh
npm run build
npm start
```

The server defaults to `127.0.0.1:4173`. Set `HOST` and `PORT` to change the listening address. When serving over HTTPS through a reverse proxy, set `APP_ORIGIN` to the public origin, such as `https://compass.example.com`, to enable secure session cookies and same-origin writes.

### Behind a reverse proxy

Sign-up and sign-in are limited to 15 attempts a minute per address, and sign-in to 10 attempts per email every 15 minutes until one succeeds. Behind a reverse proxy, every request arrives from the proxy's address, so set `TRUST_PROXY` to the number of proxies in front of Life Compass. The server then reads the client's address from the `X-Forwarded-For` header those proxies add, and people using the same proxy get their own limits.

| Setup                                     | `TRUST_PROXY`  |
| ----------------------------------------- | -------------- |
| Visitors connect to Life Compass directly | unset (or `0`) |
| nginx or Caddy in front                   | `1`            |
| Cloudflare in front of nginx or Caddy     | `2`            |

Each proxy must add the address it received the request from to `X-Forwarded-For`. Cloudflare and Caddy do this by default; in nginx, add `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. Caddy replaces the header unless it trusts the proxy in front of it, so behind Cloudflare, list Cloudflare's addresses in Caddy's `trusted_proxies`. Keep the server reachable only through the proxy, as the default `HOST` of `127.0.0.1` does: anyone who could reach it directly while `TRUST_PROXY` is set could choose their own address. With Cloudflare, also allow only Cloudflare's addresses to reach your proxy.

## Tests

`npm run check` runs formatting, lint, type checks, and the unit tests, which must cover every line of `src/` and `server/`.

`npm run test:visual` opens each screen in Chromium, on a desktop and a phone-sized screen, and compares it with the approved screenshots in `tests/visual/__screenshots__`. The tests answer the account API themselves, so they need no database.

The approved screenshots stay on each machine and are not committed: text renders slightly differently on each operating system. On a new checkout, or after an intended change to how the app looks, run `npm run test:visual:update` to record them, and look through them before relying on them.

## Contributing

Small, focused contributions are welcome. Keep the app framework-free, preserve the values data, and run `npm run check` and `npm run build` before submitting changes.

## License

MIT — see [LICENSE](LICENSE).
