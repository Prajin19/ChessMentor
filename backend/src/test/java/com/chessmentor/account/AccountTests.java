package com.chessmentor.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.UUID;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;

import com.chessmentor.IntegrationTest;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Password reset and account deletion. Without a mail server, reset links appear in the log. */
@ExtendWith(OutputCaptureExtension.class)
class AccountTests extends IntegrationTest {

	private static final String NEW_PASSWORD = "a brand new password";

	@Autowired
	private UserRepository users;

	@Autowired
	private JdbcClient jdbc;

	/** Each from a new address, so the limits only matter where a test is about them. */
	private ResultActions send(String path, String json, Cookie... cookies) throws Exception {
		MockHttpServletRequestBuilder request = post(path).with(csrf())
			.with(from(UUID.randomUUID().toString()))
			.contentType(MediaType.APPLICATION_JSON)
			.content(json);
		return this.mockMvc.perform((cookies.length > 0) ? request.cookie(cookies) : request);
	}

	private ResultActions logIn(String email, String password) throws Exception {
		return send("/api/auth/login", "{\"email\": \"%s\", \"password\": \"%s\"}".formatted(email, password));
	}

	private ResultActions forgot(String email) throws Exception {
		return send("/api/auth/forgot-password", "{\"email\": \"%s\"}".formatted(email));
	}

	private ResultActions reset(String token, String password) throws Exception {
		return send("/api/auth/reset-password", "{\"token\": \"%s\", \"password\": \"%s\"}".formatted(token, password));
	}

	private ResultActions delete(Cookie session, String password) throws Exception {
		return send("/api/account/delete", "{\"password\": \"%s\"}".formatted(password), session);
	}

	private void expectLoggedOut(Cookie session) throws Exception {
		this.mockMvc.perform(get("/api/auth/me").cookie(session)).andExpect(jsonPath("$.user").value(nullValue()));
		this.mockMvc.perform(get("/api/games").cookie(session)).andExpect(status().isUnauthorized());
	}

	private static List<String> tokens(CapturedOutput output) {
		return Pattern.compile("/reset-password#([\\w-]+)")
			.matcher(output.getOut())
			.results()
			.map((MatchResult match) -> match.group(1))
			.toList();
	}

	@Test
	void aResetLinkChangesThePasswordOnceAndLogsOutEverywhere(CapturedOutput output) throws Exception {
		String email = uniqueEmail();
		Cookie first = registerUser(email);
		Cookie second = logIn(email, PASSWORD).andReturn().getResponse().getCookie("SESSION");
		forgot(" " + email.toUpperCase()).andExpect(status().isNoContent());
		String token = tokens(output).getLast();
		assertThat(this.jdbc.sql("SELECT count(*) FROM password_resets WHERE token_hash = ?")
			.param(token)
			.query(Integer.class)
			.single()).isZero();

		// Mistakes don't use up the link.
		reset(token, "short").andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.password").exists());
		reset(token, "é".repeat(40)).andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors.password").exists());
		reset(token, NEW_PASSWORD).andExpect(status().isNoContent());

		expectLoggedOut(first);
		expectLoggedOut(second);
		logIn(email, PASSWORD).andExpect(status().isUnauthorized());
		logIn(email, NEW_PASSWORD).andExpect(status().isOk());
		reset(token, "yet another password").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.detail").value("This link has expired or was already used. Ask for a new one."));
	}

	@Test
	void onlyTheNewestUnexpiredLinkWorks(CapturedOutput output) throws Exception {
		String email = uniqueEmail();
		registerUser(email);
		forgot(email);
		forgot(email);
		List<String> tokens = tokens(output);
		assertThat(tokens).hasSize(2).doesNotHaveDuplicates();
		reset(tokens.getFirst(), NEW_PASSWORD).andExpect(status().isBadRequest());

		this.jdbc.sql("UPDATE password_resets SET expires_at = now() WHERE user_id = ?")
			.param(this.users.findByEmail(email).orElseThrow().getId())
			.update();
		reset(tokens.getLast(), NEW_PASSWORD).andExpect(status().isBadRequest());
		logIn(email, PASSWORD).andExpect(status().isOk());
	}

	@Test
	void doesNotRevealWhoHasAnAccount(CapturedOutput output) throws Exception {
		forgot(uniqueEmail()).andExpect(status().isNoContent());
		assertThat(tokens(output)).isEmpty();
	}

	@Test
	void limitsResetEmailsToOneInbox(CapturedOutput output) throws Exception {
		String email = uniqueEmail();
		registerUser(email);
		for (int i = 0; i <= LoginThrottle.MAX_RESETS; i++) {
			forgot(email).andExpect(status().is((i < LoginThrottle.MAX_RESETS) ? 204 : 429));
		}
		assertThat(tokens(output)).hasSize(LoginThrottle.MAX_RESETS);
	}

	@Test
	void deletingAnAccountRemovesEverythingAndLogsOutEverywhere() throws Exception {
		String email = uniqueEmail();
		Cookie session = registerUser(email);
		Cookie other = logIn(email, PASSWORD).andReturn().getResponse().getCookie("SESSION");
		Cookie someoneElse = registerUser(uniqueEmail());
		UUID id = this.users.findByEmail(email).orElseThrow().getId();
		forgot(email);
		this.jdbc.sql("""
				INSERT INTO games (id, user_id, pgn, opening_moves, move_count, created_at, updated_at)
				VALUES (gen_random_uuid(), ?, '1. e4', 'e4', 1, now(), now())
				""").param(id).update();

		delete(session, PASSWORD).andExpect(status().isNoContent());

		expectLoggedOut(session);
		expectLoggedOut(other);
		logIn(email, PASSWORD).andExpect(status().isUnauthorized());
		// Every table that belongs to a user, including ones added later.
		List<String> tables = this.jdbc
			.sql("SELECT table_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'user_id'")
			.query(String.class)
			.list();
		assertThat(tables).contains("games", "password_resets");
		for (String table : tables) {
			assertThat(this.jdbc.sql("SELECT count(*) FROM " + table + " WHERE user_id = ?")
				.param(id)
				.query(Integer.class)
				.single()).as(table).isZero();
		}
		this.mockMvc.perform(get("/api/games").cookie(someoneElse)).andExpect(status().isOk());
		// The address is free again.
		registerUser(email);
	}

	@Test
	void remembersAChessComProfile() throws Exception {
		Cookie session = registerUser(uniqueEmail());
		for (String username : List.of("\"Some_Player-1\"", "null")) {
			this.mockMvc
				.perform(put("/api/account/chess-com").with(csrf())
					.cookie(session)
					.contentType(MediaType.APPLICATION_JSON)
					.content("{\"username\": %s}".formatted(username)))
				.andExpect(status().isNoContent());
			this.mockMvc.perform(get("/api/auth/me").cookie(session))
				.andExpect(jsonPath("$.user.chessComUsername")
					.value(username.equals("null") ? nullValue() : is("Some_Player-1")));
		}
		this.mockMvc
			.perform(put("/api/account/chess-com").with(csrf())
				.cookie(session)
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"username\": \"../clubs\"}"))
			.andExpect(status().isBadRequest());
	}

	@Test
	void deletingNeedsTheRightPasswordAndALogin() throws Exception {
		String email = uniqueEmail();
		Cookie session = registerUser(email);
		for (int i = 0; i < LoginThrottle.MAX_FAILURES; i++) {
			delete(session, "wrong password").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.errors.password").value("This is not your current password."));
		}
		delete(session, PASSWORD).andExpect(status().isTooManyRequests());
		send("/api/account/delete", "{\"password\": \"%s\"}".formatted(PASSWORD)).andExpect(status().isUnauthorized());
		assertThat(this.users.findByEmail(email)).isPresent();
	}

}
