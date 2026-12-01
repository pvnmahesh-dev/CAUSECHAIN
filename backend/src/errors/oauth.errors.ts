import { AppError } from '../middleware/errorHandler';

export class OAuthStateMismatchError extends Error implements AppError {
  public readonly statusCode = 400;
  public readonly code = 'OAUTH_STATE_MISMATCH';

  constructor(message = 'Invalid or mismatched OAuth state parameter.') {
    super(message);
    this.name = 'OAuthStateMismatchError';
  }
}

export class OAuthExpiredTransactionError extends Error implements AppError {
  public readonly statusCode = 400;
  public readonly code = 'OAUTH_TRANSACTION_EXPIRED';

  constructor(message = 'The OAuth authentication transaction has expired. Please initiate login again.') {
    super(message);
    this.name = 'OAuthExpiredTransactionError';
  }
}

export class OAuthReplayedTransactionError extends Error implements AppError {
  public readonly statusCode = 400;
  public readonly code = 'OAUTH_TRANSACTION_REPLAYED';

  constructor(message = 'The OAuth authentication transaction has already been consumed.') {
    super(message);
    this.name = 'OAuthReplayedTransactionError';
  }
}

export class OAuthInvalidTokenError extends Error implements AppError {
  public readonly statusCode = 401;
  public readonly code = 'OAUTH_INVALID_TOKEN';

  constructor(message = 'Google ID token verification failed.') {
    super(message);
    this.name = 'OAuthInvalidTokenError';
  }
}

export class OAuthUnverifiedEmailError extends Error implements AppError {
  public readonly statusCode = 403;
  public readonly code = 'OAUTH_UNVERIFIED_EMAIL';

  constructor(message = 'Google email address is not verified by Google.') {
    super(message);
    this.name = 'OAuthUnverifiedEmailError';
  }
}

export class OAuthAccountLinkRequiredError extends Error implements AppError {
  public readonly statusCode = 401;
  public readonly code = 'OAUTH_AUTH_FAILED';

  constructor(
    message = 'Authentication failed. If you already have an account, sign in using your existing credentials to link Google in Settings.'
  ) {
    super(message);
    this.name = 'OAuthAccountLinkRequiredError';
  }
}

export class OAuthReauthenticationRequiredError extends Error implements AppError {
  public readonly statusCode = 403;
  public readonly code = 'REAUTHENTICATION_REQUIRED';

  constructor(
    message = 'Recent reauthentication is required to link an external identity. Please log in again.'
  ) {
    super(message);
    this.name = 'OAuthReauthenticationRequiredError';
  }
}

export class OAuthIdentityConflictError extends Error implements AppError {
  public readonly statusCode = 409;
  public readonly code = 'OAUTH_IDENTITY_CONFLICT';

  constructor(message = 'This Google account is already linked to another user.') {
    super(message);
    this.name = 'OAuthIdentityConflictError';
  }
}

export class OAuthUnlinkSafeguardError extends Error implements AppError {
  public readonly statusCode = 400;
  public readonly code = 'OAUTH_CANNOT_UNLINK_PRIMARY';

  constructor(message = 'Cannot unlink your only active authentication method. Please configure a password or secondary identity first.') {
    super(message);
    this.name = 'OAuthUnlinkSafeguardError';
  }
}

export class OAuthProviderError extends Error implements AppError {
  public readonly statusCode = 502;
  public readonly code = 'OAUTH_PROVIDER_ERROR';

  constructor(message = 'Authentication provider returned an error or is unreachable.') {
    super(message);
    this.name = 'OAuthProviderError';
  }
}

export class OAuthConfigurationError extends Error implements AppError {
  public readonly statusCode = 500;
  public readonly code = 'OAUTH_CONFIG_ERROR';

  constructor(message = 'Google OAuth is not configured on this server.') {
    super(message);
    this.name = 'OAuthConfigurationError';
  }
}
