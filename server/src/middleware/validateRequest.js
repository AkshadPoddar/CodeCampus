export function validateRequest(schema, source = 'body') {
  return (request, response, next) => {
    request[`validated${source[0].toUpperCase()}${source.slice(1)}`] = schema.parse(request[source]);
    next();
  };
}
