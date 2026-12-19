/**
 * Wraps an async Express route handler and forwards rejections to error middleware.
 */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
