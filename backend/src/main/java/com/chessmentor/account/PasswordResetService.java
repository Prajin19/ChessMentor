package com.chessmentor.account;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

import com.chessmentor.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class PasswordResetService {

	private final SecureRandom random = new SecureRandom();

	private final UserRepository users;

	private final AccountService accounts;

	private final LoginThrottle throttle;

	private final ResetMailer mailer;

	private final JdbcClient jdbc;

	private final TransactionTemplate transaction;

	PasswordResetService(UserRepository users, AccountService accounts, LoginThrottle throttle, ResetMailer mailer,
			JdbcClient jdbc, TransactionTemplate transaction) {
		this.users = users;
		this.accounts = accounts;
		this.throttle = throttle;
		this.mailer = mailer;
		this.jdbc = jdbc;
		this.transaction = transaction;
	}

	/** Says nothing about whether the account exists. A newer link replaces the earlier one. */
	void request(String email, String clientAddress) {
		if (!this.mailer.isAvailable()) {
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Password reset by email isn't available yet.");
		}
		String key = "reset|" + email;
		String addressKey = "reset-address|" + clientAddress;
		if (this.throttle.isBlocked(key, LoginThrottle.MAX_RESETS)
				|| this.throttle.isBlocked(addressKey, LoginThrottle.MAX_RESETS_PER_ADDRESS)) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
					"Too many reset emails. Wait 15 minutes, then try again.");
		}
		this.throttle.count(key);
		this.throttle.count(addressKey);
		Optional<User> user = this.users.findByEmail(email);
		if (user.isEmpty()) {
			return;
		}
		byte[] bytes = new byte[32];
		this.random.nextBytes(bytes);
		String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		this.jdbc.sql("""
				INSERT INTO password_resets (user_id, token_hash, expires_at)
				VALUES (:user, :hash, now() + interval '30 minutes')
				ON CONFLICT (user_id) DO UPDATE
				SET token_hash = excluded.token_hash, expires_at = excluded.expires_at
				""").param("user", user.get().getId()).param("hash", hash(token)).update();
		if (!this.mailer.send(user.get().getEmail(), token)) {
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
					"The email could not be sent. Try again in a few minutes.");
		}
	}

	/** Sets the password and logs the user out everywhere, including whoever knew the old one. */
	void reset(String token, String password, String clientAddress) {
		// Before the token is used up, so a password that is too long doesn't waste the link.
		String passwordHash = this.accounts.hash(password);
		User changed = this.transaction.execute((status) -> {
			UUID id = this.jdbc
				.sql("DELETE FROM password_resets WHERE token_hash = :hash AND expires_at > now() RETURNING user_id")
				.param("hash", hash(token))
				.query(UUID.class)
				.optional()
				.orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST,
						"This link has expired or was already used. Ask for a new one."));
			User user = this.users.findById(id).orElseThrow();
			user.setPasswordHash(passwordHash);
			return user;
		});
		this.accounts.endSessions(changed.getId());
		// Earlier wrong guesses should not keep the user out now.
		this.throttle.reset(AccountService.loginKey(changed.getEmail(), clientAddress));
	}

	private static String hash(String token) {
		try {
			return HexFormat.of()
				.formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException exception) {
			throw new IllegalStateException(exception);
		}
	}

}
