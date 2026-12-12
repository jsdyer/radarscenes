import {
  $,
  num,
  norm,
  params,
  state,
  el,
  cls,
  link,
  btn,
  opt,
  bar,
  data,
  fail,
  save,
  table,
  today,
} from "./ui.mjs";
import * as M from "./model.mjs";

Promise.all([data(), data("config.json")])
  .then(([rows, c]) => {
    let q = params(),
      a = $("a"),
      b = $("b"),
      slider = $("slide"),
      scene = $("scene"),
      [w, s, e, n] = c.bounds,
      pt = M.point(parseFloat(q.get("lon")), parseFloat(q.get("lat")), c.bounds)
        ? [+q.get("lon"), +q.get("lat")]
        : c.places.Morris,
      seq = 0;
    for (let r of rows) for (let sel of [a, b]) opt(sel, r.day);
    for (let [sel, key, def] of [
      [a, "a", c.before],
      [b, "b", c.after],
    ])
      sel.value = rows.some((r) => r.day === q.get(key)) ? q.get(key) : def;
    function split() {
      scene.style.setProperty("--pos", slider.value + "%");
      slider.setAttribute(
        "aria-valuetext",
        slider.value + " percent left image",
      );
    }
    slider.oninput = split;
    split();
    let start = null;
    scene.onpointerdown = (e) => {
      start = [e.clientX, e.clientY];
      scene.setPointerCapture(e.pointerId);
    };
    scene.onpointermove = (ev) => {
      if (!start || Math.abs(ev.clientX - start[0]) < 4) return;
      let box = scene.getBoundingClientRect();
      slider.value = (100 * (ev.clientX - box.left)) / box.width;
      split();
    };
    scene.onpointercancel = () => (start = null);
    scene.onpointerup = (ev) => {
      if (
        start &&
        Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) < 6
      ) {
        let box = scene.getBoundingClientRect();
        choose(
          w + ((ev.clientX - box.left) / box.width) * (e - w),
          n - ((ev.clientY - box.top) / box.height) * (n - s),
        );
      }
      start = null;
    };
    $("contrast").onchange = () =>
      scene.classList.toggle("plain", !$("contrast").checked);
    function choose(x, y) {
      if (!M.point(x, y, c.bounds)) {
        $("message").textContent =
          "Choose coordinates inside the image bounds listed below.";
        return;
      }
      pt = [x, y];
      render().catch(fail);
    }
    $("locate").onclick = () =>
      choose($("lon").valueAsNumber, $("lat").valueAsNumber);
    for (let [name, xy] of Object.entries(c.places))
      $("places").append(btn(name, () => choose(...xy)));
    $("swap").onclick = () => {
      [a.value, b.value] = [b.value, a.value];
      render().catch(fail);
    };
    $("step").onclick = () => {
      b.selectedIndex = (b.selectedIndex + 1) % rows.length;
      render().catch(fail);
    };
    a.onchange = b.onchange = () => render().catch(fail);
    async function render() {
      let ticket = ++seq,
        [x, y] = pt,
        [u, v] = M.point(x, y, c.bounds);
      if (!$("original").hidden) state({ a: a.value, b: b.value, lon: x.toFixed(5), lat: y.toFixed(5) });
      $("lon").value = x.toFixed(5);
      $("lat").value = y.toFixed(5);
      $("dot").style.left = u * 100 + "%";
      $("dot").style.top = v * 100 + "%";
      $("coords").textContent =
        y.toFixed(4) + "° N · " + (-x).toFixed(4) + "° W";
      $("message").textContent = "Loading both dates…";
      $("reading").replaceChildren();
      let [from, to] = [a.value, b.value].sort();
      $("trend").href =
        "https://coolcode.ca/datadrawer/?" +
        new URLSearchParams({ drawer: "radar", id: "weak", from, to }) +
        "#explore";
      let pair = [a, b].map((sel) => rows.find((r) => r.day === sel.value));
      $("sources").replaceChildren(
        el("h2", "Selected source scenes"),
        ...pair.map((r) =>
          el(
            "p",
            link(r.day + " · GeoTIFF crop", r.url),
            " · " + num(r.valid) + " valid cells · ",
            link(
              r.id,
              "https://planetarycomputer.microsoft.com/api/stac/v1/collections/sentinel-1-rtc/items/" +
                r.id,
            ),
          ),
        ),
      );
      $("series").replaceChildren(
        ...rows.map((r) =>
          bar(
            btn(
              r.day,
              () => {
                b.value = r.day;
                render().catch(fail);
              },
              r.day === b.value,
            ),
            r.dark,
            Math.max(...rows.map((x) => x.dark)),
            r.dark.toFixed(2) + "%",
          ),
        ),
      );
      let imgs = [$("left"), $("right")];
      try {
        await Promise.all(
          imgs.map((im, i) => {
            let src = "./data/" + pair[i].day + ".png";
            if (im.getAttribute("src") !== src) im.src = src;
            return im.decode();
          }),
        );
      } catch (err) {
        if (ticket === seq) throw err;
        return;
      }
      if (ticket !== seq) return;
      let canvas = el("canvas");
      canvas.width = canvas.height = 1;
      let ctx = canvas.getContext("2d");
      imgs.forEach((im, i) => {
        ctx.drawImage(
          im,
          Math.min(1079, Math.floor(u * 1080)),
          Math.min(1099, Math.floor(v * 1100)),
          1,
          1,
          0,
          0,
          1,
          1,
        );
        $("reading").append(
          el(
            "p",
            el("strong", (i ? "Right" : "Left") + " · " + pair[i].day),
            " · " + M.db(ctx.getImageData(0, 0, 1, 1).data[0]),
          ),
        );
      });
      $("message").textContent = "Approximate VV return at this grid cell";
      document.body.id = "ready";
    }
    return render();
  })
  .catch(fail);
