package com.chessmentor.account;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import com.chessmentor.common.ApiException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
class AccountService {

	/** BCrypt ignores or rejects anything longer, so say so instead of failing oddly. */
	private static final int MAX_PASSWORD_BYTES = 72;

	private final UserRepository users;

	private final PasswordEncoder passwords;

	private final LoginThrottle throttle;

	private final String unknownUserHash;

	AccountService(UserRepository users, PasswordEncoder passwords, LoginThrottle throttle) {
		this.users = users;
		this.passwords = passwords;
		this.throttle = throttle;
		this.unknownUserHash = passwords.encode(UUID.randomUUID().toString());
	}

	User register(String email, String displayName, String password, String clientAddress) {
		String key = "sign-up|" + clientAddress;
		if (this.throttle.isBlocked(key, LoginThrottle.MAX_SIGN_UPS)) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
					"Too many sign-ups from your network. Wait 15 minutes, then try again.");
		}
		this.throttle.count(key);
		if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Some details need to be corrected.",
					Map.of("password", "Use a shorter password, up to 72 characters."));
		}
		try {
			return this.users.saveAndFlush(new User(email, this.passwords.encode(password), displayName));
		}
		catch (DataIntegrityViolationException exception) {
			// The database decides, so two sign-ups at the same moment can't both succeed.
			throw new ApiException(HttpStatus.CONFLICT, "An account with this email already exists.",
					Map.of("email", "An account with this email already exists. Log in instead."));
		}
	}

	User logIn(String email, String password, String clientAddress) {
		String key = email + "|" + clientAddress;
		String addressKey = "address|" + clientAddress;
		if (this.throttle.isBlocked(key, LoginThrottle.MAX_FAILURES)
				|| this.throttle.isBlocked(addressKey, LoginThrottle.MAX_FAILURES_PER_ADDRESS)) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
					"Too many failed attempts. Wait 15 minutes, then try again.");
		}
		Optional<User> user = this.users.findByEmail(email);
		// Do the same slow check for unknown emails, so timing doesn't reveal who has an account.
		String hash = user.map(User::getPasswordHash).orElse(this.unknownUserHash);
		boolean fits = password.getBytes(StandardCharsets.UTF_8).length <= MAX_PASSWORD_BYTES;
		boolean matches = this.passwords.matches(fits ? password : "", hash);
		if (user.isEmpty() || !fits || !matches) {
			this.throttle.count(key);
			this.throttle.count(addressKey);
			throw new ApiException(HttpStatus.UNAUTHORIZED, "The email or password is incorrect.");
		}
		this.throttle.reset(key);
		return user.get();
	}

	Optional<User> find(UUID id) {
		return this.users.findById(id);
	}

}
