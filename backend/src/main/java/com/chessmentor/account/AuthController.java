package com.chessmentor.account;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Logging out is handled by Spring Security, at /api/auth/logout. */
@RestController
@RequestMapping("/api/auth")
class AuthController {

	private final AccountService accounts;

	private final PasswordResetService resets;

	private final SessionAuthenticationStrategy sessions;

	private final SecurityContextRepository securityContexts;

	AuthController(AccountService accounts, PasswordResetService resets, SessionAuthenticationStrategy sessions,
			SecurityContextRepository securityContexts) {
		this.accounts = accounts;
		this.resets = resets;
		this.sessions = sessions;
		this.securityContexts = securityContexts;
	}

	/** Answers with a null user, not an error, because visiting without an account is normal. */
	@GetMapping("/me")
	MeResponse me(Authentication authentication) {
		if (authentication == null) {
			return new MeResponse(null);
		}
		return new MeResponse(
				this.accounts.find(UUID.fromString(authentication.getName())).map(UserResponse::of).orElse(null));
	}

	@PostMapping("/register")
	@ResponseStatus(HttpStatus.CREATED)
	MeResponse register(@Valid @RequestBody RegisterRequest body, HttpServletRequest request,
			HttpServletResponse response) {
		User user = this.accounts.register(body.email(), body.displayName(), body.password(),
				request.getRemoteAddr());
		return startSession(user, request, response);
	}

	@PostMapping("/login")
	MeResponse logIn(@Valid @RequestBody LoginRequest body, HttpServletRequest request,
			HttpServletResponse response) {
		User user = this.accounts.logIn(body.email(), body.password(), request.getRemoteAddr());
		return startSession(user, request, response);
	}

	/** Gives the same answer whether or not the account exists. */
	@PostMapping("/forgot-password")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void forgotPassword(@Valid @RequestBody ForgotPasswordRequest body, HttpServletRequest request) {
		this.resets.request(body.email(), request.getRemoteAddr());
	}

	@PostMapping("/reset-password")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void resetPassword(@Valid @RequestBody ResetPasswordRequest body, HttpServletRequest request) {
		this.resets.reset(body.token(), body.password(), request.getRemoteAddr());
	}

	private MeResponse startSession(User user, HttpServletRequest request, HttpServletResponse response) {
		Authentication authentication = UsernamePasswordAuthenticationToken.authenticated(user.getId().toString(),
				null, List.of());
		this.sessions.onAuthentication(authentication, request, response);
		SecurityContext context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(authentication);
		SecurityContextHolder.setContext(context);
		this.securityContexts.saveContext(context, request, response);
		return new MeResponse(UserResponse.of(user));
	}

	private static String normaliseEmail(String email) {
		return (email != null) ? email.strip().toLowerCase(Locale.ROOT) : null;
	}

	record RegisterRequest(
			@NotBlank(message = "Enter your email address.") @Email(message = "Enter a valid email address.") @Size(
					max = 254, message = "Enter a valid email address.") String email,
			@NotBlank(message = "Enter a name.") @Size(max = 50,
					message = "Use a name of up to 50 characters.") String displayName,
			@NotNull(message = "Enter a password.") @Size(min = 10,
					message = "Use at least 10 characters.") String password) {

		RegisterRequest {
			email = normaliseEmail(email);
			displayName = (displayName != null) ? displayName.strip() : null;
		}

	}

	record LoginRequest(
			@NotBlank(message = "Enter your email address.") @Size(max = 254,
					message = "Enter a valid email address.") String email,
			@NotBlank(message = "Enter your password.") String password) {

		LoginRequest {
			email = normaliseEmail(email);
		}

	}

	record ForgotPasswordRequest(
			@NotBlank(message = "Enter your email address.") @Size(max = 254,
					message = "Enter a valid email address.") String email) {

		ForgotPasswordRequest {
			email = normaliseEmail(email);
		}

	}

	record ResetPasswordRequest(@NotNull String token, @NotNull(message = "Enter a password.") @Size(min = 10,
			message = "Use at least 10 characters.") String password) {
	}

	record UserResponse(UUID id, String email, String displayName, String chessComUsername) {

		static UserResponse of(User user) {
			return new UserResponse(user.getId(), user.getEmail(), user.getDisplayName(),
					user.getChessComUsername());
		}

	}

	record MeResponse(UserResponse user) {
	}

}
