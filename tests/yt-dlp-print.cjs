// How yt-dlp prints what --print asks for, for its stand-ins in the tests
// (fake-yt-dlp.cjs, unit/downloader.test.mjs). As yt-dlp 2026.12.12 does:
// "%(name)s" is the value as it is, line breaks too, and "%(name)j" is
// JSON in plain ASCII; either way NA for one it doesn't have.

const asJson = (value) =>
  JSON.stringify(value).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

/**
 * Prints the lines `args` ask for at `when` ("before_dl", "after_move").
 * @param {string[]} args yt-dlp's
 * @param {string} when
 * @param {Record<string, any>} info
 */
function print(args, when, info) {
  args.forEach((arg, i) => {
    if (args[i - 1] !== "--print" || !arg.startsWith(`${when}:`)) return;
    const line = arg
      .slice(when.length + 1)
      .replace(/%\((\w+)\)([sj])/g, (_, name, how) =>
        info[name] == null ? "NA" : how === "j" ? asJson(info[name]) : String(info[name]),
      );
    console.log(line);
  });
}

module.exports = { print };
