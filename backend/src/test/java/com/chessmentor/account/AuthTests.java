package com.chessmentor.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chessmentor.IntegrationTest;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.ResultActions;

class AuthTests extends IntegrationTest {

	@Autowired
	private UserRepository users;

	@Autowired
	private LoginThrottle throttle;

	private ResultActions send(String path, String json) throws Exception {
		return this.mockMvc
			.perform(post(path).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json));
	}

	private ResultActions logIn(String email, String password) throws Exception {
		return send("/api/auth/login", "{\"email\": \"%s\", \"password\": \"%s\"}".formatted(email, password));
	}

	@Test
	void registeringLogsInAndLoggingOutEndsTheSession() throws Exception {
		String email = uniqueEmail();
		Cookie session = registerUser(email);

		this.mockMvc.perform(get("/api/auth/me").cookie(session))
			.andExpect(jsonPath("$.user.email").value(email))
			.andExpect(jsonPath("$.user.displayName").value("Test Player"))
			.andExpect(jsonPath("$.user.passwordHash").doesNotExist());

		this.mockMvc.perform(post("/api/auth/logout").with(csrf()).cookie(session)).andExpect(status().isNoContent());
		this.mockMvc.perform(get("/api/auth/me").cookie(session)).andExpect(jsonPath("$.user").value(nullValue()));
		this.mockMvc.perform(get("/api/games").cookie(session)).andExpect(status().isUnauthorized());
	}

	@Test
	void hidesTheSessionCookieFromScriptsAndOtherSites() throws Exception {
		String email = uniqueEmail();
		registerUser(email);
		// Checks the header itself, because that is what a browser acts on.
		assertThat(logIn(email, PASSWORD).andReturn().getResponse().getHeaders("Set-Cookie"))
			.filteredOn((header) -> header.startsWith("SESSION="))
			.singleElement()
			.asString()
			.containsIgnoringCase("HttpOnly")
			.containsIgnoringCase("SameSite=Lax")
			.contains("Max-Age=1209600");
	}

	@Test
	void visitorsWithoutAnAccountAreNotAnError() throws Exception {
		this.mockMvc.perform(get("/api/auth/me"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.user").value(nullValue()));
	}

	@Test
	void storesPasswordsHashedAndEmailsInLowerCase() throws Exception {
		String email = uniqueEmail();
		registerUser("  " + email.toUpperCase() + " ");
		User user = this.users.findByEmail(email).orElseThrow();
		assertThat(user.getPasswordHash()).startsWith("{bcrypt}").doesNotContain(PASSWORD);
		logIn(email.toUpperCase(), PASSWORD).andExpect(status().isOk());
	}

	@Test
	void changesTheSessionIdAtLogin() throws Exception {
		String email = uniqueEmail();
		Cookie before = registerUser(email);
		MockHttpServletResponse response = this.mockMvc
			.perform(post("/api/auth/login").with(csrf())
				.cookie(before)
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"email\": \"%s\", \"password\": \"%s\"}".formatted(email, PASSWORD)))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse();
		assertThat(response.getCookie("SESSION")).isNotNull();
		assertThat(response.getCookie("SESSION").getValue()).isNotEqualTo(before.getValue());
	}

	@Test
	void rejectsAnEmailThatIsAlreadyRegistered() throws Exception {
		String email = uniqueEmail();
		registerUser(email);
		send("/api/auth/register",
				"{\"email\": \"%s\", \"displayName\": \"Copy\", \"password\": \"%s\"}".formatted(email, PASSWORD))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.errors.email").exists());
	}

	@Test
	void explainsEachInvalidField() throws Exception {
		send("/api/auth/register", "{\"email\": \"nope\", \"displayName\": \" \", \"password\": \"short\"}")
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors.email").value("Enter a valid email address."))
			.andExpect(jsonPath("$.errors.displayName").value("Enter a name."))
			.andExpect(jsonPath("$.errors.password").value("Use at least 10 characters."));
		send("/api/auth/register", "{\"email\": \"%s\", \"displayName\": \"A\", \"password\": \"%s\"}"
			.formatted(uniqueEmail(), "é".repeat(40)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.errors.password").exists());
	}

	@Test
	void givesTheSameAnswerForAWrongPasswordAndAnUnknownEmail() throws Exception {
		String email = uniqueEmail();
		registerUser(email);
		String message = "The email or password is incorrect.";
		logIn(email, "wrong password").andExpect(status().isUnauthorized())
			.andExpect(jsonPath("$.detail").value(message));
		logIn(uniqueEmail(), PASSWORD).andExpect(status().isUnauthorized())
			.andExpect(jsonPath("$.detail").value(message));
		logIn(email, "x".repeat(100)).andExpect(status().isUnauthorized());
	}

	@Test
	void blocksPasswordGuessingEvenWithTheRightPassword() throws Exception {
		String email = uniqueEmail();
		registerUser(email);
		for (int i = 0; i < LoginThrottle.MAX_FAILURES; i++) {
			logIn(email, "wrong password").andExpect(status().isUnauthorized());
		}
		logIn(email, PASSWORD).andExpect(status().isTooManyRequests());
	}

	@Test
	void blocksTryingManyAccountsFromOneAddress() throws Exception {
		for (int i = 0; i < LoginThrottle.MAX_FAILURES_PER_ADDRESS; i++) {
			this.throttle.count("address|203.0.113.1");
		}
		String email = uniqueEmail();
		registerUser(email);
		String login = "{\"email\": \"%s\", \"password\": \"%s\"}".formatted(email, PASSWORD);
		this.mockMvc
			.perform(post("/api/auth/login").with(csrf())
				.with(from("203.0.113.1"))
				.contentType(MediaType.APPLICATION_JSON)
				.content(login))
			.andExpect(status().isTooManyRequests());
		// Everyone else can still log in.
		logIn(email, PASSWORD).andExpect(status().isOk());
	}

	@Test
	void limitsSignUpsFromOneAddress() throws Exception {
		for (int i = 0; i <= LoginThrottle.MAX_SIGN_UPS; i++) {
			this.mockMvc
				.perform(post("/api/auth/register").with(csrf())
					.with(from("203.0.113.2"))
					.contentType(MediaType.APPLICATION_JSON)
					.content("{\"email\": \"%s\", \"displayName\": \"A\", \"password\": \"%s\"}".formatted(uniqueEmail(),
							PASSWORD)))
				.andExpect(status().is((i < LoginThrottle.MAX_SIGN_UPS) ? 201 : 429));
		}
	}

	@Test
	void refusesHugeRequests() throws Exception {
		logIn(uniqueEmail(), "x".repeat(1_100_000)).andExpect(status().isBadRequest());
	}

	@Test
	void rejectsRequestsWithoutACsrfToken() throws Exception {
		this.mockMvc
			.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.content("{\"email\": \"a@example.com\", \"password\": \"%s\"}".formatted(PASSWORD)))
			.andExpect(status().isForbidden());
	}

}
