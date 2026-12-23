-- From the Lichess puzzle database (CC0). PuzzleImporter fills this at the first start.
CREATE TABLE puzzles (
	id          VARCHAR(10) PRIMARY KEY,
	-- The position before the opponent's move that sets up the puzzle.
	fen         VARCHAR(100) NOT NULL,
	-- In engine notation, separated by spaces. The first is the opponent's.
	moves       VARCHAR(200) NOT NULL,
	-- Other last moves that also checkmate, and so also solve it.
	other_mates VARCHAR(200) NOT NULL,
	rating      INT NOT NULL,
	themes      TEXT[] NOT NULL
);

CREATE INDEX puzzles_rating_idx ON puzzles (rating);

CREATE TABLE puzzle_attempts (
	user_id     UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	puzzle_id   VARCHAR(10) NOT NULL REFERENCES puzzles (id),
	started_at  TIMESTAMPTZ NOT NULL,
	-- How many of the puzzle's moves are on the board, starting with the opponent's.
	ply         INT NOT NULL DEFAULT 1,
	mistakes    INT NOT NULL DEFAULT 0,
	-- Hints shown for the current move, and the most shown for any move: 0 to 3.
	hint_stage  INT NOT NULL DEFAULT 0,
	max_hint    INT NOT NULL DEFAULT 0,
	-- Set together when the attempt ends.
	finished_at TIMESTAMPTZ,
	result      VARCHAR(10),
	rating      INT,
	PRIMARY KEY (user_id, puzzle_id)
);

-- One unfinished puzzle per user.
CREATE UNIQUE INDEX puzzle_attempts_open_idx ON puzzle_attempts (user_id) WHERE finished_at IS NULL;
CREATE INDEX puzzle_attempts_finished_idx ON puzzle_attempts (user_id, finished_at DESC);
