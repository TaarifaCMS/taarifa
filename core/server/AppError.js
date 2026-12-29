class AppError extends Error {
  constructor(messageOrSpec, status = 500, defaultCode = 'internal_error') {
    const isSpec = messageOrSpec && typeof messageOrSpec === 'object';
    const message = isSpec ? (messageOrSpec.message || messageOrSpec.code || '') : messageOrSpec;
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = isSpec && messageOrSpec.code ? messageOrSpec.code : defaultCode;
    this.params = isSpec && messageOrSpec.params ? messageOrSpec.params : {};
  }
}

class BadRequestError extends AppError {
  constructor(messageOrSpec = 'Bad Request') {
    super(messageOrSpec, 400, 'bad_request');
  }
}

class UnauthorizedError extends AppError {
  constructor(messageOrSpec = 'Unauthorized') {
    super(messageOrSpec, 401, 'unauthorized');
  }
}

class ForbiddenError extends AppError {
  constructor(messageOrSpec = 'Forbidden') {
    super(messageOrSpec, 403, 'forbidden');
  }
}

class NotFoundError extends AppError {
  constructor(messageOrSpec = 'Not Found') {
    super(messageOrSpec, 404, 'not_found');
  }
}

class ConflictError extends AppError {
  constructor(messageOrSpec = 'Conflict') {
    super(messageOrSpec, 409, 'conflict');
  }
}

class TooManyRequestsError extends AppError {
  constructor(messageOrSpec = 'Too Many Requests') {
    super(messageOrSpec, 429, 'too_many_requests');
  }
}

module.exports = {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  TooManyRequestsError
};
