# Private-source hosting

The website can be public while its source repository is private. Do not make
the repository private until replacement hosting is verified, unless the GitHub
account has a plan that supports GitHub Pages from private repositories.

## Publish only website files

Requires Node.js 20 or later; there are no dependencies to install.

```sh
node --test scripts/build-site.test.mjs
node scripts/build-site.mjs
```

Deploy only `dist/`, never the repository root. The build copies the three
portfolio pages, chatbot files, BirdPop privacy page, and approved image/video
files. Environment files, editor settings, scripts, and documentation are not
copied. The generated folder is ignored by Git.

## Cloudflare Pages

Connect this GitHub repository to Cloudflare Pages using its Git integration.
Use the following settings:

- Production branch: `main`
- Framework preset: None
- Build command: `node scripts/build-site.mjs`
- Build output directory: `dist`

Verify the deployed portfolio pages, images, videos, and chatbot before changing
the GitHub repository visibility to private. Cloudflare must retain access to
the private repository. The replacement uses a `pages.dev` address or your own
domain; `arksow.github.io` remains a GitHub Pages address.

## Secrets

Keep local `.env` files untracked. `.env.example` contains placeholders only.
The current chatbot searches the portfolio locally and requires no secret.
If a backend is added later, configure secrets in the backend host and access
them only from server-side code. Never insert secret values into browser
JavaScript or HTML, including through build-time environment variables.

References: [Cloudflare build settings](https://developers.cloudflare.com/pages/configuration/build-configuration/)
and [GitHub Pages availability](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages).
