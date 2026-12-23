-- LessonLoader copies courses and lessons from the JSON files at every start.
CREATE TABLE courses (
	slug        VARCHAR(60) PRIMARY KEY,
	title       VARCHAR(100) NOT NULL,
	level       VARCHAR(20) NOT NULL,
	description VARCHAR(500) NOT NULL,
	position    INT NOT NULL
);

CREATE TABLE lessons (
	slug        VARCHAR(60) PRIMARY KEY,
	course_slug VARCHAR(60) NOT NULL REFERENCES courses (slug),
	title       VARCHAR(100) NOT NULL,
	summary     VARCHAR(300) NOT NULL,
	position    INT NOT NULL,
	-- Raised when steps change, because a saved step number then means something else.
	version     INT NOT NULL,
	steps       JSONB NOT NULL,
	-- False once a lesson leaves the files. Its row stays, so nobody's progress is lost.
	published   BOOLEAN NOT NULL
);

CREATE TABLE lesson_progress (
	user_id        UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
	lesson_slug    VARCHAR(60) NOT NULL REFERENCES lessons (slug),
	lesson_version INT NOT NULL,
	-- How many steps are done.
	steps_done     INT NOT NULL,
	updated_at     TIMESTAMPTZ NOT NULL,
	completed_at   TIMESTAMPTZ,
	PRIMARY KEY (user_id, lesson_slug)
);
