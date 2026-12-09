// validate(schema) — checks req.body against a Zod schema and replaces it with the parsed data.
function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const details = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join('.') || '_';
        (details[key] ||= []).push(issue.message);
      }
      return res.status(400).json({ error: 'Validation failed', code: 'VALIDATION_FAILED', details });
    }
    req.body = result.data;
    next();
  };
}

module.exports = validate;
