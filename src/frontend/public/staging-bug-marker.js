(() => {
  const script = document.currentScript;
  if (script?.dataset.stagingOrigin !== location.origin) return;
  if (document.querySelector('spec2ship-bug-marker')) return;

  const fragmentKey = '&spec2ship-bug=';
  const host = document.createElement('spec2ship-bug-marker');
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      :host { all: initial; position: fixed; right: 1rem; bottom: 1rem; z-index: 2147483647; font: 16px system-ui; color: #202035; }
      button, input, textarea { font: inherit; }
      button { cursor: pointer; padding: .5rem .75rem; }
      #start, #pin { background: #472292; color: white; border: 0; border-radius: .5rem; }
      #pin { position: fixed; transform: translate(-50%, -50%); }
      dialog { box-sizing: border-box; max-width: min(96vw, 34rem); border: 1px solid #9d94ae; border-radius: .75rem; padding: 1.25rem; color: inherit; }
      dialog::backdrop { background: #10102175; }
      h2 { margin: 0 0 1rem; }
      label { display: block; margin: .75rem 0; }
      input, textarea { display: block; box-sizing: border-box; width: 100%; margin-top: .25rem; }
      textarea { resize: vertical; }
      dl { min-width: min(70vw, 24rem); }
      dt { font-weight: 600; }
      dd { margin: .25rem 0 .75rem; white-space: pre-wrap; overflow-wrap: anywhere; }
      #status { margin: .5rem 0 0; background: white; }
      .actions { display: flex; flex-wrap: wrap; gap: .5rem; }
    </style>
    <button id="start" type="button" aria-pressed="false">Pin a bug</button>
    <button id="pin" type="button" hidden>Open bug report</button>
    <p id="status" role="status" hidden></p>
    <dialog aria-labelledby="heading">
      <form>
        <h2 id="heading">New bug report</h2>
        <p id="location"></p>
        <label>Title<input name="title" required maxlength="100"></label>
        <label>Steps to reproduce<textarea name="steps" required maxlength="350" rows="3"></textarea></label>
        <label>Expected behavior<textarea name="expected" required maxlength="250" rows="2"></textarea></label>
        <label>Actual behavior<textarea name="actual" required maxlength="250" rows="2"></textarea></label>
        <div class="actions"><button type="submit">Create report link</button><button type="button" id="cancel">Cancel</button></div>
      </form>
      <section hidden>
        <h2 id="report-title"></h2>
        <dl></dl>
        <label>Shareable staging link<input id="link" readonly></label>
        <div class="actions"><button type="button" id="copy">Copy link</button><button type="button" id="close">Close</button></div>
        <p id="copy-status" role="status"></p>
      </section>
    </dialog>
  `;

  const start = shadow.querySelector('#start');
  const pin = shadow.querySelector('#pin');
  const status = shadow.querySelector('#status');
  const dialog = shadow.querySelector('dialog');
  const form = shadow.querySelector('form');
  const section = shadow.querySelector('section');
  const link = shadow.querySelector('#link');
  let selecting = false;
  let selection;
  let report;
  let observer;
  let shareUrl;
  let generation = 0;

  function setSelecting(active) {
    selecting = active;
    start.textContent = active ? 'Cancel pin' : 'Pin a bug';
    start.setAttribute('aria-pressed', String(active));
    status.hidden = !active;
    status.textContent = active ? 'Select an element on the page. Press Escape to cancel.' : '';
  }

  function locate(element) {
    for (let current = element; current && current !== document.body; current = current.parentElement) {
      const testId = current.getAttribute('data-testid');
      const selector = testId ? `[data-testid="${CSS.escape(testId)}"]` : current.id ? `#${CSS.escape(current.id)}` : '';
      if (selector && document.querySelectorAll(selector).length === 1) return selector;
    }
    return '';
  }

  function targetFor(entry) {
    if (!entry.selector) return null;
    try {
      const matches = document.querySelectorAll(entry.selector);
      if (matches.length !== 1 || matches[0] === host) return null;
      return matches[0];
    } catch {
      return null;
    }
  }

  function positionPin() {
    if (!report) return;
    const target = targetFor(report);
    const rect = target?.getBoundingClientRect();
    const visible = rect && rect.width && rect.height && rect.bottom > 0 &&
      rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
    pin.hidden = !visible;
    if (!visible) return;
    pin.style.left = `${Math.min(innerWidth - 65, Math.max(65, rect.left + rect.width * report.x))}px`;
    pin.style.top = `${Math.min(innerHeight - 20, Math.max(20, rect.top + rect.height * report.y))}px`;
  }

  function reportUrl(entry) {
    const url = new URL(location.href);
    url.hash = url.hash.split(fragmentKey)[0] + fragmentKey + encodeURIComponent(JSON.stringify(entry));
    return url.href;
  }

  function readReport() {
    const raw = location.hash.split(fragmentKey)[1];
    if (!raw || raw.length > 16000) return null;
    try {
      const entry = JSON.parse(decodeURIComponent(raw));
      const limits = { title: 100, steps: 350, expected: 250, actual: 250, selector: 512 };
      if (!entry || entry.version !== 1 ||
          !Object.entries(limits).every(([key, max]) => typeof entry[key] === 'string' && entry[key].length <= max) ||
          ![entry.x, entry.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) return null;
      return entry;
    } catch {
      return null;
    }
  }

  function openReport(entry, generateLink = false) {
    report = entry;
    form.hidden = true;
    section.hidden = false;
    dialog.setAttribute('aria-labelledby', 'report-title');
    shadow.querySelector('#report-title').textContent = entry.title;
    const details = section.querySelector('dl');
    details.replaceChildren();
    for (const [label, value] of [
      ['Location', targetFor(entry) ? entry.selector : 'Target unavailable on this version of the page.'],
      ['Steps to reproduce', entry.steps],
      ['Expected behavior', entry.expected],
      ['Actual behavior', entry.actual],
    ]) {
      const term = document.createElement('dt');
      const description = document.createElement('dd');
      term.textContent = label;
      description.textContent = value;
      details.append(term, description);
    }
    shareUrl = generateLink ? reportUrl(entry) : shareUrl;
    link.value = shareUrl;
    shadow.querySelector('#copy-status').textContent = '';
    if (!dialog.open) dialog.showModal();
    positionPin();
  }

  function followLink() {
    observer?.disconnect();
    const current = ++generation;
    report = readReport();
    positionPin();
    if (!report) {
      pin.hidden = true;
      return;
    }
    const entry = report;
    shareUrl = location.href;
    const reveal = target => {
      observer?.disconnect();
      observer = undefined;
      target?.scrollIntoView({ block: 'center', inline: 'nearest' });
      openReport(entry);
    };
    const target = targetFor(entry);
    if (target || !entry.selector) {
      reveal(target);
      return;
    }
    observer = new MutationObserver(() => {
      const match = targetFor(entry);
      if (match) reveal(match);
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['id', 'data-testid'] });
    setTimeout(() => {
      if (current === generation && observer) reveal(targetFor(entry));
    }, 4000);
  }

  start.addEventListener('click', () => setSelecting(!selecting));
  pin.addEventListener('click', () => report && openReport(report));
  shadow.querySelector('#close').addEventListener('click', () => dialog.close());
  shadow.querySelector('#cancel').addEventListener('click', () => dialog.close());
  shadow.querySelector('#copy').addEventListener('click', async () => {
    const feedback = shadow.querySelector('#copy-status');
    try {
      await navigator.clipboard.writeText(link.value);
      feedback.textContent = 'Link copied.';
    } catch {
      link.select();
      feedback.textContent = 'Copy the selected link.';
    }
  });
  window.addEventListener('keydown', event => {
    if (selecting && event.key === 'Escape') setSelecting(false);
  });
  window.addEventListener('click', event => {
    const element = event.composedPath()[0];
    if (!selecting || event.composedPath().includes(host) || !(element instanceof Element)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    setSelecting(false);
    const selector = locate(element);
    const target = selector && document.querySelector(selector);
    const rect = target ? target.getBoundingClientRect() : null;
    const fraction = (value, start, size) => size ? Math.min(1, Math.max(0, (value - start) / size)) : 0.5;
    selection = {
      selector: selector.length <= 512 ? selector : '',
      x: rect ? fraction(event.clientX, rect.left, rect.width) : 0.5,
      y: rect ? fraction(event.clientY, rect.top, rect.height) : 0.5,
    };
    form.reset();
    form.hidden = false;
    section.hidden = true;
    dialog.setAttribute('aria-labelledby', 'heading');
    shadow.querySelector('#location').textContent = selection.selector ?
      `Pinned to ${selection.selector}` : 'This element has no stable ID. The link will open the report on this page.';
    dialog.showModal();
  }, true);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(form);
    const entry = { version: 1, ...selection };
    for (const name of ['title', 'steps', 'expected', 'actual']) {
      entry[name] = String(fields.get(name)).trim();
      if (!entry[name]) {
        form.elements.namedItem(name).focus();
        return;
      }
    }
    openReport(entry, true);
  });
  window.addEventListener('scroll', positionPin, true);
  window.addEventListener('resize', positionPin);
  window.addEventListener('hashchange', followLink);

  document.body.append(host);
  followLink();
})();
