const esbuild = require("esbuild");

async function build() {
  await esbuild.build({
    entryPoints: ["src/widget.js"],
    bundle: true,
    platform: "browser",
    format: "iife",
    globalName: "CyclingWidget",
    footer: { js: "CyclingWidget.main();" },
    target: "es2020",
    outfile: "scriptable.js",
  });
}

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});