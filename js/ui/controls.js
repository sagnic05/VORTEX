const h = (tag, attrs = {}, text) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
};
export { h };

let uid = 0;
/** Labelled range input with live value and per-control reset. */
export function slider(host, { label, min, max, step = 1, value, reset = value, format = v => v, onInput }) {
  const id = `s${++uid}`, row = h('div', { class: 'slider' });
  const out = h('output', { for: id });
  const input = h('input', { id, type: 'range', min, max, step });
  const button = h('button', { type: 'button', class: 'mini', 'aria-label': `Reset ${label}`, title: `Reset ${label}` }, '↺');
  const show = v => {
    input.value = v; out.textContent = format(Number(v));
    input.style.setProperty('--fill', `${(v - min) / (max - min) * 100}%`);
  };
  input.addEventListener('input', () => { const v = Number(input.value); show(v); onInput(v); });
  button.addEventListener('click', () => { show(reset); onInput(reset); });
  row.append(h('label', { for: id }, label), out, input, button);
  host.append(row);
  show(value);
  return show;
}

export function select(host, { label, options, value, onChange }) {
  const id = `s${++uid}`, row = h('div', { class: 'field' });
  const input = h('select', { id });
  for (const [v, text] of options) input.append(h('option', { value: v }, text));
  input.value = value;
  input.addEventListener('change', () => {
    const match = options.find(o => String(o[0]) === input.value);
    onChange(match[0]);
  });
  row.append(h('label', { for: id }, label), input);
  host.append(row);
  return v => { input.value = v; };
}
