function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function wrapController(controller) {
  const wrapped = {};
  for (const [key, fn] of Object.entries(controller)) {
    wrapped[key] = typeof fn === 'function' ? asyncHandler(fn) : fn;
  }
  return wrapped;
}

module.exports = { asyncHandler, wrapController };
