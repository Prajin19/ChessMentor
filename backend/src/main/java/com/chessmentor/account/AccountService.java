package com.chessmentor.account;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import com.chessmentor.common.ApiException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.stereotype.Service;

@Service
class AccountService {

	/** BCrypt ignores or rejects anything longer, so say so instead of failing oddly. */
	private static final int MAX_PASSWORD_BYTES = 72;

	private final UserRepository users;

	private final PasswordEncoder passwords;

	private final LoginThrottle throttle;

	private final FindByIndexNameSessionRepository<?> sessions;

	private final String unknownUserHash;

	AccountService(UserRepository users, PasswordEncoder passwords, LoginThrottle throttle,
			FindByIndexNameSessionRepository<?> sessions) {
		this.users = users;
		this.passwords = passwords;
		this.throttle = throttle;
		this.sessions = sessions;
		this.unknownUserHash = passwords.encode(UUID.randomUUID().toString());
	}

	User register(String email, String displayName, String password, String clientAddress) {
		String key = "sign-up|" + clientAddress;
		if (this.throttle.isBlocked(key, LoginThrottle.MAX_SIGN_UPS)) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
					"Too many sign-ups from your network. Wait 15 minutes, then try again.");
		}
		this.throttle.count(key);
		String hash = hash(password);
		try {
			return this.users.saveAndFlush(new User(email, hash, displayName));
		}
		catch (DataIntegrityViolationException exception) {
			// The database decides, so two sign-ups at the same moment can't both succeed.
			throw new ApiException(HttpStatus.CONFLICT, "An account with this email already exists.",
					Map.of("email", "An account with this email already exists. Log in instead."));
		}
	}

	User logIn(String email, String password, String clientAddress) {
		String key = loginKey(email, clientAddress);
		String addressKey = "address|" + clientAddress;
		if (this.throttle.isBlocked(key, LoginThrottle.MAX_FAILURES)
				|| this.throttle.isBlocked(addressKey, LoginThrottle.MAX_FAILURES_PER_ADDRESS)) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
					"Too many failed attempts. Wait 15 minutes, then try again.");
		}
		Optional<User> user = this.users.findByEmail(email);
		// Do the same slow check for unknown emails, so timing doesn't reveal who has an account.
		String hash = user.map(User::getPasswordHash).orElse(this.unknownUserHash);
		boolean matches = matches(password, hash);
		if (user.isEmpty() || !matches) {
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

	void setChessComUsername(UUID id, String username) {
		User user = find(id)
			.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "This account no longer exists."));
		user.setChessComUsername(username);
		this.users.save(user);
	}

	/** Also removes the user's games and progress, because the database deletes those along with them. */
	void delete(UUID id, String password) {
		User user = this.users.findById(id)
			.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "This account no longer exists."));
		String key = "delete|" + id;
		if (this.throttle.isBlocked(key, LoginThrottle.MAX_FAILURES)) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
					"Too many failed attempts. Wait 15 minutes, then try again.");
		}
		if (!matches(password, user.getPasswordHash())) {
			this.throttle.count(key);
			throw new ApiException(HttpStatus.BAD_REQUEST, "Some details need to be corrected.",
					Map.of("password", "This is not your current password."));
		}
		this.users.deleteById(id);
		endSessions(id);
	}

	/** Logs the user out on every device. */
	void endSessions(UUID id) {
		this.sessions.findByPrincipalName(id.toString()).keySet().forEach(this.sessions::deleteById);
	}

	String hash(String password) {
		if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Some details need to be corrected.",
					Map.of("password", "Use a shorter password, up to 72 characters."));
		}
		return this.passwords.encode(password);
	}

	private boolean matches(String password, String hash) {
		boolean fits = password.getBytes(StandardCharsets.UTF_8).length <= MAX_PASSWORD_BYTES;
		return this.passwords.matches(fits ? password : "", hash) && fits;
	}

	static String loginKey(String email, String clientAddress) {
		return email + "|" + clientAddress;
	}

}
