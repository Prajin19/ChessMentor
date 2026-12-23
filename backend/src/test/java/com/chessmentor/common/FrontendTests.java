package com.chessmentor.common;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chessmentor.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** Uses the small files in src/test/resources/static instead of a real build. */
class FrontendTests extends IntegrationTest {

	@ParameterizedTest
	@ValueSource(strings = { "/", "/lessons", "/lessons/check", "/openings/italian-game", "/progress", "/login" })
	void everyPageAddressServesTheFrontend(String address) throws Exception {
		String target = address.equals("/") ? "index.html" : "/index.html";
		this.mockMvc.perform(get(address)).andExpect(status().isOk()).andExpect(forwardedUrl(target));
	}

	@Test
	void pagesAreProtectedAndNeverStored() throws Exception {
		this.mockMvc.perform(get("/index.html"))
			.andExpect(status().isOk())
			.andExpect(content().string(containsString("Stands in")))
			.andExpect(header().string("Cache-Control", containsString("no-store")))
			.andExpect(header().string("Content-Security-Policy", containsString("script-src 'self' 'wasm-unsafe-eval';")))
			.andExpect(header().string("X-Content-Type-Options", "nosniff"))
			.andExpect(header().string("X-Frame-Options", "DENY"))
			.andExpect(header().string("Referrer-Policy", "same-origin"));
	}

	@Test
	void builtFilesAreCachedAndCarryNoCookies() throws Exception {
		this.mockMvc.perform(get("/assets/app.js"))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "max-age=31536000, public, immutable"))
			.andExpect(header().exists("Content-Security-Policy"))
			.andExpect(header().doesNotExist("Set-Cookie"));
		// A missing file must not be remembered, or an update could stay broken.
		this.mockMvc.perform(get("/assets/old.js"))
			.andExpect(status().isNotFound())
			.andExpect(header().string("Cache-Control", containsString("no-store")));
	}

	@Test
	void everythingElseStaysClosed() throws Exception {
		this.mockMvc.perform(get("/api/unknown")).andExpect(status().isUnauthorized());
		this.mockMvc.perform(get("/api/env")).andExpect(status().isUnauthorized());
		this.mockMvc.perform(post("/lessons").with(csrf())).andExpect(status().isUnauthorized());
		this.mockMvc.perform(get("/missing.txt")).andExpect(status().isNotFound());
	}

}
