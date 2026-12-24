-- One open password reset per user. Only a hash of the emailed token is kept, so a copy of the
-- database can't be used to take over an account.
CREATE TABLE password_resets (
	user_id UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
	token_hash VARCHAR(64) NOT NULL UNIQUE,
	expires_at TIMESTAMPTZ NOT NULL
);
