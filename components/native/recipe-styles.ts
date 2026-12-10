// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>;
// the platform ships no stylesheet of its own, so the site's look is this
// recipe and the styles its engineer writes. Rules that fetch, execute or
// cover the page are not allowed in it.
export const recipeStyles: string = ":root{--background:#14352c;--surface:#f4efe4;--text:color-mix(in srgb, #14241e 92%, var(--background));--accent:#b42318;--secondary:#c8a15a;--heading:\"Fraunces\",Georgia,serif;--body:\"Source Sans 3\",sans-serif;--ink:#14241e;--paper:#f4efe4;--desk:#14352c}html,body{background:var(--desk);color:var(--paper);font-family:var(--body);font-size:18px;line-height:1.6}h1,h2,h3{font-family:var(--heading);font-weight:560;text-wrap:balance;color:var(--paper)}p{text-wrap:pretty;max-width:72ch;color:var(--paper)}a{color:var(--paper)}";
