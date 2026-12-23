package com.chessmentor.coach;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

import com.chessmentor.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Counts answers, because each one costs money. Days run from midnight to midnight UTC. */
@Component
class CoachUsage {

	private final JdbcClient jdbc;

	private final CoachProperties properties;

	CoachUsage(JdbcClient jdbc, CoachProperties properties) {
		this.jdbc = jdbc;
		this.properties = properties;
	}

	int remaining(UUID userId) {
		int used = this.jdbc.sql("SELECT answers FROM coach_usage WHERE user_id = ? AND day = ?")
			.params(userId, today())
			.query(Integer.class)
			.optional()
			.orElse(0);
		return Math.max(0, this.properties.dailyLimit() - used);
	}

	/**
	 * Counts one answer before it is requested, so parallel requests can't exceed the limit.
	 * @return the day it was counted on, for {@link #giveBack}
	 */
	LocalDate take(UUID userId) {
		LocalDate day = today();
		long total = this.jdbc.sql("SELECT coalesce(sum(answers), 0) FROM coach_usage WHERE day = ?")
			.param(day)
			.query(Long.class)
			.single();
		if (total >= this.properties.totalDailyLimit()) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
					"The coach has answered as many questions as it can today. Try again tomorrow.");
		}
		int counted = this.jdbc.sql("""
				INSERT INTO coach_usage (user_id, day, answers) VALUES (?, ?, 1)
				ON CONFLICT (user_id, day) DO UPDATE SET answers = coach_usage.answers + 1
				WHERE coach_usage.answers < ?""").params(userId, day, this.properties.dailyLimit()).update();
		if (counted == 0) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
					"You have used all %d of today's answers. You get new ones tomorrow."
						.formatted(this.properties.dailyLimit()));
		}
		return day;
	}

	void giveBack(UUID userId, LocalDate day) {
		this.jdbc.sql("UPDATE coach_usage SET answers = answers - 1 WHERE user_id = ? AND day = ? AND answers > 0")
			.params(userId, day)
			.update();
	}

	private static LocalDate today() {
		return LocalDate.now(ZoneOffset.UTC);
	}

}
