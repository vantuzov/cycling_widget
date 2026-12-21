export const C = {
  background: "#0D1116", panel: "#192028", line: "#333F49",
  text: "#F5F7FA", secondary: "#B1BDCA", accent: "#BEF56D", tint: "#253423",
};

export function label(parent, text, font, color = C.text) {
  const view = parent.addText(text);
  view.font = font;
  view.textColor = new Color(color);
  view.lineLimit = 1;
  view.minimumScaleFactor = 0.75;
  return view;
}

export function row(parent, height = 0) {
  const view = parent.addStack();
  view.layoutHorizontally();
  view.centerAlignContent();
  if (height) view.size = new Size(0, height);
  return view;
}

export function column(parent) {
  const view = parent.addStack();
  view.layoutVertically();
  return view;
}

export function tap(stack, title, id) {
  if (typeof stack.setAction === "function") stack.setAction(title, { id });
}
