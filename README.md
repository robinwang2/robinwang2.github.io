# Sanxing Wang portfolio

Live site: https://robinwang2.github.io/

The portfolio includes English and Chinese project pages, a journal, downloadable game builds, and two visual styles: Original and Halloween. Switch languages and styles using the website controls. The design and assets were synchronized from the owner's Sites portfolio on November 15, 2026.

## Local preview

Serve the repository root with a static HTTP server. No application dependencies are required.

## Blog publishing

Article sources live in `posts/zh/` and `posts/en/`. Rebuild their pages and the blog index after editing:

```sh
node scripts/build-blog.js
```

The GitHub Actions workflow in `.github/workflows/pages.yml` runs this build and deploys to GitHub Pages after changes reach `main`. The browser editor at `admin.html` continues to publish to this repository.

## Visual styles

The default homepage is `index.html`; the alternate edition is `halloween.html`. Both share `js/i18n-embedded.js` for project content and translations. The style menu remembers the visitor's preference; `?style=main` and `?style=halloween` select a style explicitly. Reduced-motion preferences and the ambient-effect toggle are supported.

The original GitHub-only blog test post and existing download URLs are retained. Site source provenance: commit `0e1ec743ce93ff53b81053f9b7ad53fd701350ec` of the owner's Sites project.
