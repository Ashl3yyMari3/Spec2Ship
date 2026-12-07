# Staging bug markers

The staging widget lets QA pin a report on a separate staging site. A teammate who opens the link on that site sees the report and is scrolled to the tagged element.

## Install on staging

Deploy Spec2Ship with the Vite build. The build copies `src/frontend/public/staging-bug-marker.js` to `/staging-bug-marker.js`. Include the script in the staging site's HTML and set the exact staging origin, including any port:

```html
<script
  defer
  src="https://spec2ship.onrender.com/staging-bug-marker.js"
  data-staging-origin="https://staging.example.com"
></script>
```

Use the latest Spec2Ship deployment or serve the file from the staging site's own assets. If staging uses Content Security Policy, allow the script's origin in its existing `script-src` policy. This prototype assumes normal path routing on the staging site.

## Try the workflow

1. On staging, choose **Pin a bug** and select the affected part of the page. The widget anchors to the nearest element with a unique `id` or `data-testid`.
2. Enter a title, steps, expected behavior, and actual behavior, then choose **Create report link**.
3. Copy the link and open it in a fresh tab with staging access. The report opens automatically. After closing it, choose **Open bug report** on the marker to reopen it.
4. Remove the anchor temporarily and reopen the link. The report should still open with a message that the element is unavailable.

## Prototype limits

The URL fragment carries the report. Anyone who receives the full link can read its contents, so use test data and omit credentials and customer details. Staging authentication still applies. This version has no central report inbox, status tracking, or requirement and PR links. For a production workflow, store reports behind Spec2Ship authentication and put only an opaque report identifier in the staging link.
