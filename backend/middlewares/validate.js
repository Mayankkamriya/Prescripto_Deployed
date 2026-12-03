// validate(schema) checks req.body, validate(schema, 'query') checks the query string.
// The app's convention is HTTP 200 + { success:false, message }, so the frontend shows the real message.
const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source] || {})
  if (!result.success) {
    return res.json({ success: false, message: result.error.issues[0]?.message || 'Invalid input' })
  }
  next()
}

export default validate
