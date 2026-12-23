package com.chessmentor.opening;

import java.time.Duration;

/** Every success makes the wait longer. A mistake starts again with a very short one. */
final class ReviewSchedule {

	private static final int[] DAYS = { 1, 3, 7, 14, 30, 60, 120 };

	/** Someone who trains at eight one evening and at seven the next should find the line ready. */
	private static final Duration EARLY = Duration.ofHours(4);

	private static final Duration AFTER_MISTAKE = Duration.ofMinutes(10);

	private ReviewSchedule() {
	}

	/** @param stage successes in a row, 0 after a mistake */
	static Duration waitAfter(int stage) {
		if (stage == 0) {
			return AFTER_MISTAKE;
		}
		return Duration.ofDays(DAYS[Math.min(stage, DAYS.length) - 1]).minus(EARLY);
	}

}
