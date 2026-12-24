package com.chessmentor.account;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Slows down password guessing and mass sign-ups. Counts are kept in memory, so they are per server and
 * reset on restart. That is enough while ChessMentor runs as a single server.
 */
@Component
class LoginThrottle {

	/** For one account from one address. */
	static final int MAX_FAILURES = 10;

	/** For one address over all accounts. Higher, because a school or office shares one. */
	static final int MAX_FAILURES_PER_ADDRESS = 100;

	/** Sign-ups from one address, successful or not. */
	static final int MAX_SIGN_UPS = 20;

	/** Reset emails to one address, so nobody's inbox can be flooded. */
	static final int MAX_RESETS = 3;

	/** Reset emails asked for from one address. */
	static final int MAX_RESETS_PER_ADDRESS = 20;

	static final Duration WINDOW = Duration.ofMinutes(15);

	private static final int CLEANUP_SIZE = 10_000;

	private final ConcurrentMap<String, Failures> failures = new ConcurrentHashMap<>();

	private final Clock clock;

	@Autowired
	LoginThrottle() {
		this(Clock.systemUTC());
	}

	LoginThrottle(Clock clock) {
		this.clock = clock;
	}

	boolean isBlocked(String key, int max) {
		Failures current = this.failures.get(key);
		return current != null && !isExpired(current) && current.count() >= max;
	}

	void count(String key) {
		if (this.failures.size() >= CLEANUP_SIZE) {
			this.failures.values().removeIf(this::isExpired);
		}
		this.failures.compute(key, (ignored, current) -> (current == null || isExpired(current))
				? new Failures(1, this.clock.instant()) : new Failures(current.count() + 1, current.since()));
	}

	void reset(String key) {
		this.failures.remove(key);
	}

	private boolean isExpired(Failures entry) {
		return entry.since().plus(WINDOW).isBefore(this.clock.instant());
	}

	private record Failures(int count, Instant since) {
	}

}
