const { webcrypto } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const root = join(__dirname, '../..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
// Load the same scripts, in the same order, as a normal visit to HQ.
const scripts = [...html.matchAll(/<script src="([^"?]+)[^"]*"/g)].map(
  ([, name]) =>
    new vm.Script(readFileSync(join(root, 'public', name.replace(/^\//, '')), 'utf8'), {
      filename: name,
    }),
);
const stateKey = 'personal-hq-v1';

function eventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, handler, options) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push({ handler, once: options?.once });
    },
    dispatch(type, event = {}) {
      const handlers = listeners.get(type) ?? [];
      listeners.set(
        type,
        handlers.filter((entry) => !entry.once),
      );
      for (const { handler } of handlers)
        handler({ preventDefault() {}, currentTarget: this, ...event });
    },
  };
}

function openHq(storage = new Map(), hash = '#home', href, runtime = {}) {
  const elements = new Map();
  const location = href ? new URL(href) : { href };
  location.hash = hash;
  let exported;
  let denyWrites = false;
  const BlobURL = class extends URL {
    static createObjectURL(blob) {
      exported = blob;
      return 'blob:fixture';
    }
    static revokeObjectURL() {}
  };

  function node() {
    return {
      ...eventTarget(),
      dataset: {},
      innerHTML: '',
      value: '',
      hidden: true,
      classList: {
        add() {},
        remove() {},
        toggle() {},
        contains() {
          return false;
        },
      },
      style: { setProperty() {} },
      contains() {
        return false;
      },
      setAttribute() {},
      removeAttribute() {},
      focus() {},
      click() {},
      closest() {
        return null;
      },
      scrollIntoView() {},
      querySelector: select,
      querySelectorAll: () => [],
      showModal() {
        this.open = true;
        this.onShow?.();
      },
      close(value) {
        this.open = false;
        this.returnValue = value;
        this.dispatch('close');
      },
    };
  }

  function select(selector) {
    if (/^([.#]account-menu|\[data-toggle-theme|\.roundup)/.test(selector)) return null;
    if (!elements.has(selector)) elements.set(selector, node());
    return elements.get(selector);
  }

  select('[data-dev-capture]').elements = { note: node() };
  select('#fields').closest = () => select('#edit-form');
  const document = {
    ...eventTarget(),
    querySelector: select,
    querySelectorAll: () => [],
    createElement: node,
    documentElement: node(),
    body: node(),
    readyState: 'loading',
  };
  const window = {
    ...eventTarget(),
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    history: {
      replaceState(_state, _title, hash) {
        location.hash = hash;
      },
    },
  };
  const context = vm.createContext({
    URL: BlobURL,
    Blob,
    Intl,
    structuredClone,
    crypto: webcrypto,
    location,
    document,
    window,
    localStorage: {
      getItem(name) {
        return storage.get(name) ?? null;
      },
      setItem(name, value) {
        if (denyWrites) throw new Error('Synthetic quota error');
        storage.set(name, value);
      },
    },
    setTimeout() {},
    clearTimeout() {},
    setInterval() {},
    ...runtime,
  });
  for (const script of scripts) script.runInContext(context);
  const run = (source) => vm.runInContext(source, context);
  const fields = (values) =>
    Object.fromEntries(
      Object.entries(values).map(([name, value]) => [
        name,
        typeof value === 'boolean' ? { checked: value } : { value, valueAsNumber: Number(value) },
      ]),
    );
  return {
    run,
    select,
    storage,
    location,
    view: () => select('#main').innerHTML,
    state: () => JSON.parse(run('JSON.stringify(state)')),
    submitEditor(values, submitter) {
      select('#edit-form').dispatch('submit', { target: { elements: fields(values) }, submitter });
    },
    changeUpcoming(sources, days = '7') {
      const values = fields({ upcomingDays: days, upcomingSources: JSON.stringify(sources) });
      select('#edit-form').elements = values;
      select('[name="upcomingSources"]').value = values.upcomingSources.value;
      select('[name="upcomingDays"]:checked').value = days;
      select('[data-upcoming-source-picker]').dispatch('change', {
        target: { name: 'upcomingDays' },
      });
    },
    changeRoutineSchedule(values) {
      select('#edit-form').elements = fields(values);
      select('[name="routineMode"]').dispatch('change');
    },
    submitInline(dataset, text) {
      document.dispatch('submit', { target: { dataset, elements: fields({ text }) } });
    },
    change(dataset, checked) {
      document.dispatch('change', { target: { dataset, checked } });
    },
    clickButton(dataset) {
      const target = { dataset, closest: (selector) => (selector === 'button' ? target : null) };
      document.dispatch('click', { target, detail: 1 });
    },
    export() {
      select('#export').onclick();
      return exported.text();
    },
    restore(text, { confirm = true, failWrite = false } = {}) {
      const modal = select('#hq-confirm');
      modal.onShow = () => modal.close(confirm ? 'confirm' : 'cancel');
      const input = select('#file');
      input.files = [new Blob([text], { type: 'application/json' })];
      denyWrites = failWrite;
      return input.onchange({ currentTarget: input }).finally(() => {
        denyWrites = false;
      });
    },
  };
}

function createArea(hq, name) {
  hq.run("edit('new-area')");
  hq.submitEditor({ name, description: '', icon: '' });
}

module.exports = { openHq, createArea, stateKey, html };
