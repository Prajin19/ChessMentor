package com.chessmentor;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

class HealthEndpointTests extends IntegrationTest {

	@Test
	void reportsApplicationAndDatabaseAsUp() throws Exception {
		this.mockMvc.perform(get("/api/health"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("UP"))
			.andExpect(jsonPath("$.components.db.status").value("UP"));
	}

	@Test
	void doesNotExposeConnectionDetails() throws Exception {
		this.mockMvc.perform(get("/api/health"))
			.andExpect(jsonPath("$.components.db.details").doesNotExist());
	}

	@Test
	void doesNotExposeOtherActuatorEndpoints() throws Exception {
		this.mockMvc.perform(get("/api/env")).andExpect(status().isUnauthorized());
		this.mockMvc.perform(get("/api/env").with(user("someone"))).andExpect(status().isNotFound());
	}

}
