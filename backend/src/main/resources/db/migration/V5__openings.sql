-- OpeningLoader copies the lines from openings.json at every start.
CREATE TABLE opening_lines (
	slug      VARCHAR(60) PRIMARY KEY,
	eco       VARCHAR(3) NOT NULL,
	name      VARCHAR(100) NOT NULL,
	-- The side the user plays: white or black.
	side      VARCHAR(5) NOT NULL,
	idea      VARCHAR(500) NOT NULL,
	-- In standard notation, separated by spaces, from the start of the game.
	moves     VARCHAR(300) NOT NULL,
	-- One explanation for each of the user's moves.
	reasons   JSONB NOT NULL,
	position  INT NOT NULL,
	-- False once a line leaves the file. Its row stays, so nobody's reviews are lost.
	published BOOLEAN NOT NULL
);

CREATE TABLE opening_reviews (
	user_id     UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	line_slug   VARCHAR(60) NOT NULL REFERENCES opening_lines (slug),
	-- How many reviews in a row went without a mistake when they were due. Sets the next gap.
	stage       INT NOT NULL,
	due_at      TIMESTAMPTZ NOT NULL,
	reviews     INT NOT NULL,
	misses      INT NOT NULL,
	reviewed_at TIMESTAMPTZ NOT NULL,
	PRIMARY KEY (user_id, line_slug)
);
