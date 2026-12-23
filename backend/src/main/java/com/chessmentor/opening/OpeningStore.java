package com.chessmentor.opening;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonRawValue;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
class OpeningStore {

	private final JdbcClient jdbc;

	OpeningStore(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** The user may be null: visitors see every line as new. */
	List<Line> lines(UUID userId) {
		return this.jdbc.sql("""
				SELECT l.slug, l.eco, l.name, l.side, l.idea, l.moves, l.reasons,
					coalesce(r.reviews, 0) AS reviews, r.due_at, coalesce(r.due_at <= now(), FALSE) AS due
				FROM opening_lines l
				LEFT JOIN opening_reviews r ON r.line_slug = l.slug AND r.user_id = CAST(:user AS UUID)
				WHERE l.published ORDER BY l.position""").param("user", userId).query(Line.class).list();
	}

	/**
	 * Practising before a line is due is welcome, but only a mistake then changes the schedule.
	 * @param reviews how many reviews the page knew about, so a repeated request can't count twice
	 * @return empty if there is no such line, or it was reviewed in the meantime
	 */
	@Transactional
	public Optional<OffsetDateTime> review(UUID userId, String slug, int reviews, boolean clean) {
		// Creates the row on the first review. Conflicting requests then wait for each other.
		this.jdbc.sql("""
				INSERT INTO opening_reviews (user_id, line_slug, stage, due_at, reviews, misses, reviewed_at)
				SELECT ?, slug, 0, now(), 0, 0, now() FROM opening_lines WHERE slug = ? AND published
				ON CONFLICT DO NOTHING""").params(userId, slug).update();
		Current current = this.jdbc.sql("""
				SELECT stage, reviews, due_at <= now() AS due FROM opening_reviews
				WHERE user_id = ? AND line_slug = ? FOR UPDATE""")
			.params(userId, slug)
			.query(Current.class)
			.optional()
			.orElse(null);
		if (current == null || current.reviews() != reviews) {
			return Optional.empty();
		}
		boolean reschedule = !clean || current.due();
		int stage = !clean ? 0 : current.due() ? current.stage() + 1 : current.stage();
		return this.jdbc.sql("""
				UPDATE opening_reviews SET stage = :stage, reviews = reviews + 1, misses = misses + :miss,
					reviewed_at = now(),
					due_at = CASE WHEN :reschedule THEN now() + :seconds * INTERVAL '1 second' ELSE due_at END
				WHERE user_id = :user AND line_slug = :slug RETURNING due_at""")
			.param("stage", stage)
			.param("miss", clean ? 0 : 1)
			.param("reschedule", reschedule)
			.param("seconds", ReviewSchedule.waitAfter(stage).toSeconds())
			.param("user", userId)
			.param("slug", slug)
			.query(OffsetDateTime.class)
			.optional();
	}

	private record Current(int stage, int reviews, boolean due) {
	}

	/** Without a due date the line is new to the user. */
	record Line(String slug, String eco, String name, String side, String idea, String moves,
			@JsonRawValue String reasons, int reviews, OffsetDateTime dueAt, boolean due) {
	}

}
