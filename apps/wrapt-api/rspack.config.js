// Adds a second entry to the bundle Nest CLI builds for wrapt-api:
// dist/apps/wrapt-api/openapi.js, which writes the OpenAPI document
// (see src/openapi.ts). Everything else stays as the CLI configures it.
export default (options) => ({
  ...options,
  entry: {
    main: options.entry,
    openapi: './apps/wrapt-api/src/openapi.ts',
  },
  output: {
    ...options.output,
    filename: 'apps/wrapt-api/[name].js',
  },
});
