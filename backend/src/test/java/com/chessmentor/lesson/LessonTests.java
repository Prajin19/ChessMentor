package com.chessmentor.lesson;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import com.chessmentor.IntegrationTest;
import com.jayway.jsonpath.DocumentContext;
import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class LessonTests extends IntegrationTest {

	private static final String SLUG = "check";

	@Autowired
	private JdbcClient jdbc;

	@Autowired
	private LessonLoader loader;

	/** Undoes whatever a test did to the lessons, just as a restart would. */
	@AfterEach
	void reload() throws Exception {
		this.loader.run(null);
	}

	private DocumentContext read(String path, Cookie session) throws Exception {
		MockHttpServletRequestBuilder request = get("/api/lessons" + path);
		return JsonPath.parse(this.mockMvc.perform((session != null) ? request.cookie(session) : request)
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString());
	}

	private void save(Cookie session, int version, int stepsDone, int expectedStatus) throws Exception {
		MockHttpServletRequestBuilder request = put("/api/lessons/" + SLUG + "/progress").with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"version\": %d, \"stepsDone\": %d}".formatted(version, stepsDone));
		this.mockMvc.perform((session != null) ? request.cookie(session) : request)
			.andExpect(status().is(expectedStatus));
	}

	@Test
	void visitorsCanReadLessonsButNotSaveProgress() throws Exception {
		DocumentContext courses = read("", null);
		List<String> slugs = courses.read("$[0].lessons[*].slug");
		assertThat(slugs).hasSizeGreaterThan(5).contains(SLUG);
		assertThat((List<Integer>) courses.read("$[0].lessons[*].stepsDone")).containsOnly(0);
		for (int i = 0; i < slugs.size(); i++) {
			DocumentContext lesson = read("/" + slugs.get(i), null);
			assertThat((String) lesson.read("$.steps[0].text")).isNotBlank();
			assertThat((String) lesson.read("$.nextSlug")).isEqualTo((i + 1 < slugs.size()) ? slugs.get(i + 1) : null);
		}
		save(null, 1, 1, 401);
		this.mockMvc.perform(get("/api/lessons/nonsense")).andExpect(status().isNotFound());
	}

	@Test
	void progressIsKeptPerUserAndNeverGoesBack() throws Exception {
		Cookie session = registerUser(uniqueEmail());
		int version = read("/" + SLUG, session).read("$.version");
		int count = read("/" + SLUG, session).read("$.steps.length()");
		save(session, version, 2, 204);
		save(session, version, 1, 204);
		assertThat((Integer) read("/" + SLUG, session).read("$.stepsDone")).isEqualTo(2);
		assertThat((Boolean) read("/" + SLUG, session).read("$.completed")).isFalse();

		save(session, version, count, 204);
		save(session, version, 1, 204);
		assertThat((List<Boolean>) read("", session).read("$[0].lessons[?(@.slug == 'check')].completed"))
			.containsExactly(true);
		assertThat((Integer) read("/" + SLUG, registerUser(uniqueEmail())).read("$.stepsDone")).isZero();
	}

	@Test
	void rejectsStepsThatDoNotExist() throws Exception {
		Cookie session = registerUser(uniqueEmail());
		int version = read("/" + SLUG, session).read("$.version");
		save(session, version, 0, 400);
		save(session, version, 100, 409);
		save(session, version + 1, 1, 409);
	}

	@Test
	void aNewVersionRestartsUnfinishedLessonsOnly() throws Exception {
		Cookie unfinished = registerUser(uniqueEmail());
		Cookie finished = registerUser(uniqueEmail());
		int version = read("/" + SLUG, null).read("$.version");
		save(unfinished, version, 2, 204);
		save(finished, version, read("/" + SLUG, null).read("$.steps.length()"), 204);

		this.jdbc.sql("UPDATE lessons SET version = version + 1 WHERE slug = ?").param(SLUG).update();
		assertThat((Integer) read("/" + SLUG, unfinished).read("$.stepsDone")).isZero();
		assertThat((Boolean) read("/" + SLUG, finished).read("$.completed")).isTrue();
		save(unfinished, version, 3, 409);
		save(unfinished, version + 1, 1, 204);
		assertThat((Integer) read("/" + SLUG, unfinished).read("$.stepsDone")).isEqualTo(1);
	}

	@Test
	void lessonsThatLeftTheFilesAreHidden() throws Exception {
		this.jdbc.sql("""
				INSERT INTO lessons (slug, course_slug, title, summary, position, version, steps, published)
				SELECT 'old', course_slug, title, summary, 99, 1, steps, TRUE FROM lessons WHERE slug = 'check'
				ON CONFLICT DO NOTHING""").update();
		read("/old", null);
		this.loader.run(null);
		this.mockMvc.perform(get("/api/lessons/old")).andExpect(status().isNotFound());
		assertThat((List<String>) read("", null).read("$[*].lessons[*].slug")).doesNotContain("old");
	}

}
