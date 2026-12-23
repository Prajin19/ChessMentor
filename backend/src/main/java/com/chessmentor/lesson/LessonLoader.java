package com.chessmentor.lesson;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Makes the database match the lesson files, so editing a file is all it takes to change one. */
@Component
class LessonLoader implements ApplicationRunner {

	private final JdbcClient jdbc;

	private final JsonMapper json;

	LessonLoader(JdbcClient jdbc, JsonMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	@Override
	@Transactional
	public void run(ApplicationArguments arguments) throws IOException {
		this.jdbc.sql("UPDATE lessons SET published = FALSE").update();
		for (Resource file : new PathMatchingResourcePatternResolver().getResources("classpath:lessons/*.json")) {
			try (InputStream content = file.getInputStream()) {
				load(this.json.readValue(content, CourseFile.class));
			}
		}
	}

	private void load(CourseFile course) {
		this.jdbc.sql("""
				INSERT INTO courses (slug, title, level, description, position) VALUES (?, ?, ?, ?, ?)
				ON CONFLICT (slug) DO UPDATE SET title = excluded.title, level = excluded.level,
					description = excluded.description, position = excluded.position""")
			.params(course.slug(), course.title(), course.level(), course.description(), course.position())
			.update();
		for (int position = 0; position < course.lessons().size(); position++) {
			LessonFile lesson = course.lessons().get(position);
			this.jdbc.sql("""
					INSERT INTO lessons (slug, course_slug, title, summary, position, version, steps, published)
					VALUES (?, ?, ?, ?, ?, ?, CAST(? AS JSONB), TRUE)
					ON CONFLICT (slug) DO UPDATE SET course_slug = excluded.course_slug, title = excluded.title,
						summary = excluded.summary, position = excluded.position, version = excluded.version,
						steps = excluded.steps, published = TRUE""")
				.params(lesson.slug(), course.slug(), lesson.title(), lesson.summary(), position, lesson.version(),
						lesson.steps().toString())
				.update();
		}
	}

	record CourseFile(String slug, String title, String level, String description, int position,
			List<LessonFile> lessons) {
	}

	/** The steps are for the page. The server only counts them. */
	record LessonFile(String slug, int version, String title, String summary, JsonNode steps) {
	}

}
