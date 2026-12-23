package com.chessmentor.account;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Test;

class LoginThrottleTests {

	private final AtomicReference<Instant> now = new AtomicReference<>(Instant.parse("2026-01-01T00:00:00Z"));

	private final LoginThrottle throttle = new LoginThrottle(new Clock() {
		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}

		@Override
		public Instant instant() {
			return LoginThrottleTests.this.now.get();
		}
	});

	private void fail(int times) {
		for (int i = 0; i < times; i++) {
			this.throttle.count("a");
		}
	}

	@Test
	void blocksOneKeyOnlyAndUnblocksAfterTheWindow() {
		fail(LoginThrottle.MAX_FAILURES);
		assertThat(this.throttle.isBlocked("a", LoginThrottle.MAX_FAILURES)).isTrue();
		assertThat(this.throttle.isBlocked("b", LoginThrottle.MAX_FAILURES)).isFalse();
		this.now.updateAndGet((time) -> time.plus(LoginThrottle.WINDOW).plusSeconds(1));
		assertThat(this.throttle.isBlocked("a", LoginThrottle.MAX_FAILURES)).isFalse();
	}

	@Test
	void forgetsFailuresAfterASuccess() {
		fail(LoginThrottle.MAX_FAILURES - 1);
		this.throttle.reset("a");
		fail(1);
		assertThat(this.throttle.isBlocked("a", LoginThrottle.MAX_FAILURES)).isFalse();
	}

}
