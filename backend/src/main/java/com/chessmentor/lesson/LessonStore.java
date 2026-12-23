package com.chessmentor.lesson;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonRawValue;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The user may be null: visitors can take every lesson, but nothing is saved for them. */
@Repository
class LessonStore {

	/** Steps done in an older version no longer count. A completed lesson stays completed. */
	private static final String PROGRESS = """
			CASE WHEN p.lesson_version = l.version THEN p.steps_done ELSE 0 END AS steps_done,
			p.completed_at IS NOT NULL AS completed""";

	private static final String JOIN_PROGRESS = """
			LEFT JOIN lesson_progress p ON p.lesson_slug = l.slug AND p.user_id = CAST(:user AS UUID)""";

	private final JdbcClient jdbc;

	LessonStore(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	List<Course> courses() {
		return this.jdbc.sql("SELECT slug, title, level, description FROM courses ORDER BY position")
			.query(Course.class)
			.list();
	}

	List<LessonSummary> lessons(UUID userId) {
		return this.jdbc.sql("""
				SELECT l.course_slug, l.slug, l.title, l.summary, jsonb_array_length(l.steps) AS step_count, %s
				FROM lessons l %s WHERE l.published ORDER BY l.position""".formatted(PROGRESS, JOIN_PROGRESS))
			.param("user", userId)
			.query(LessonSummary.class)
			.list();
	}

	Optional<Lesson> lesson(String slug, UUID userId) {
		return this.jdbc.sql("""
				SELECT l.slug, l.title, l.version, l.steps, %s,
					(SELECT n.slug FROM lessons n WHERE n.published AND n.course_slug = l.course_slug
						AND n.position > l.position ORDER BY n.position LIMIT 1) AS next_slug
				FROM lessons l %s WHERE l.published AND l.slug = :slug""".formatted(PROGRESS, JOIN_PROGRESS))
			.param("user", userId)
			.param("slug", slug)
			.query(Lesson.class)
			.optional();
	}

	/**
	 * Never moves backwards, so going over old steps again or an old tab does no harm.
	 * @return false if the lesson has no such version or step
	 */
	boolean saveProgress(UUID userId, String slug, int version, int stepsDone) {
		return this.jdbc.sql("""
				INSERT INTO lesson_progress AS p
					(user_id, lesson_slug, lesson_version, steps_done, updated_at, completed_at)
				SELECT :user, slug, version, :done, now(),
					CASE WHEN :done = jsonb_array_length(steps) THEN now() END
				FROM lessons WHERE slug = :slug AND version = :version AND published
					AND :done <= jsonb_array_length(steps)
				ON CONFLICT (user_id, lesson_slug) DO UPDATE SET
					steps_done = CASE WHEN p.lesson_version = excluded.lesson_version
						THEN greatest(p.steps_done, excluded.steps_done) ELSE excluded.steps_done END,
					lesson_version = excluded.lesson_version,
					updated_at = excluded.updated_at,
					completed_at = coalesce(p.completed_at, excluded.completed_at)""")
			.param("user", userId)
			.param("slug", slug)
			.param("version", version)
			.param("done", stepsDone)
			.update() == 1;
	}

	record Course(String slug, String title, String level, String description) {
	}

	record LessonSummary(@JsonIgnore String courseSlug, String slug, String title, String summary, int stepCount,
			int stepsDone, boolean completed) {
	}

	record Lesson(String slug, String title, int version, @JsonRawValue String steps, int stepsDone,
			boolean completed, String nextSlug) {
	}

}
