-- How many answers each user has had from the AI coach, per day in UTC.
CREATE TABLE coach_usage (
    user_id uuid    NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    day     date    NOT NULL,
    answers integer NOT NULL,
    PRIMARY KEY (user_id, day)
);

CREATE INDEX coach_usage_day ON coach_usage (day);
