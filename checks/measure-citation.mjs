import { formatReference, emptyWork } from "../lib/citation.ts";

function expect(name, got, needle) {
  const ok = got.includes(needle);
  console.log(
    "MEASURE " +
      JSON.stringify({ name, ok, value: got.slice(0, 120), unit: "text", detail: "contains " + needle }),
  );
  return ok;
}

const w = emptyWork();
w.authors = ["Smith, J."];
w.year = "2021";
w.title = "The measured coast";
w.source = "Coastal Review";
w.type = "article";

const apa = formatReference("apa7", w);
const mla = formatReference("mla9", w);
let ok = true;
ok = expect("apa author year", apa, "Smith, J. (2021)") && ok;
ok = expect("apa title case", apa, "The measured coast") && ok;
ok = expect("mla inverted", mla, "Smith, J.") && ok;
ok = expect("gap author", formatReference("apa7", emptyWork()), "[Author]") && ok;
process.exit(ok ? 0 : 1);
