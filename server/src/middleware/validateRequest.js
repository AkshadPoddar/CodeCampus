export function validateRequest(schema) {
  return (request, response, next) => {
    request.validatedBody = schema.parse(request.body);
    next();
  };
}
