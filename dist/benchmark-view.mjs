const filters = document.getElementById("filters");
const rows = Array.from(document.querySelectorAll("[data-case]"));
function update() {
  const values = new FormData(filters);
  let shown = 0;
  for (const row of rows) {
    row.hidden = ["outcome", "group", "split"].some(k => values.get(k) && row.dataset[k] !== values.get(k));
    if (!row.hidden) shown++;
  }
  document.getElementById("count").textContent = shown + " / " + rows.length + " 論点";
  document.getElementById("no-results").hidden = shown !== 0;
}
filters.hidden = false;
filters.addEventListener("change", update);
filters.addEventListener("submit", event => event.preventDefault());
const linked = document.getElementById(location.hash.slice(1));
if (linked?.matches("[data-case]")) linked.open = true;
update();
const sourceArchive = document.getElementById("bench-source");
fetch(sourceArchive.href, {method:"HEAD"}).then(response => {
  if (response.ok && !/text\/html/i.test(response.headers.get("content-type") || "")) sourceArchive.hidden = false;
}).catch(() => {});

