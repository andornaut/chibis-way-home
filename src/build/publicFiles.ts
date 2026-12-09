// Public files a build ships though no shipped file names them: the favicon browsers request
// without a link, and the licence that travels with the shipped typefaces. The kit's
// publicFilesPlugin ships them with each public file the output names.
export const UNNAMED_PUBLIC_FILES: readonly string[] = [
  "/art/fonts/chibi-sans/OFL.txt",
  "/favicon.ico",
];
