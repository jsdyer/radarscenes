export const $ = (id) => document.getElementById(id),
  num = (n) => Number(n).toLocaleString("en-CA"),
  norm = (s) =>
    String(s ?? "")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .trim(),
  params = () => new URLSearchParams(location.hash.slice(1)),
  state = (v) => history.replaceState(null, "", "#" + new URLSearchParams(v));
export function el(tag, ...kids) {
  let n = document.createElement(tag);
  n.append(...kids.filter((x) => x !== null && x !== undefined));
  return n;
}
export function cls(tag, c, ...kids) {
  let n = el(tag, ...kids);
  n.className = c;
  return n;
}
export function link(label, url) {
  let a = el("a", label);
  a.href = url;
  return a;
}
export function btn(label, fn, active) {
  let a = el("button", label);
  a.type = "button";
  a.onclick = fn;
  if (active !== undefined) a.setAttribute("aria-pressed", String(active));
  return a;
}
export function opt(s, v, t = v) {
  s.add(new Option(t, v));
}
export function bar(t, v, max, display = num(v)) {
  let f = cls("div", "fill");
  f.style.width = (max ? (100 * Math.max(0, v)) / max : 0) + "%";
  return cls(
    "div",
    "bar",
    el("span", t),
    cls("div", "track", f),
    el("strong", display),
  );
}
export async function data(path = "data/index.json") {
  let r = await fetch("./" + path);
  if (!r.ok) throw Error("Could not load " + path);
  return r.json();
}
export function fail(e) {
  $("error").textContent =
    "This view could not load. Try refreshing or open the original source below. " +
    e.message;
}
export function save(name, text, type = "text/plain") {
  let a = link("", URL.createObjectURL(new Blob([text], { type })));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export function table(headers, rows) {
  let t = el(
    "table",
    el("thead", el("tr", ...headers.map((h) => el("th", h)))),
    el("tbody", ...rows.map((row) => el("tr", ...row.map((x) => el("td", x))))),
  );
  return cls("div", "scroll", t);
}
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Toronto" }).format(
    new Date(),
  );
