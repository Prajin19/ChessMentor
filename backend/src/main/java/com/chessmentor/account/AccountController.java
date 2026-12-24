package com.chessmentor.account;

import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** For the logged-in user's own account. */
@RestController
@RequestMapping("/api/account")
class AccountController {

	private final AccountService accounts;

	AccountController(AccountService accounts) {
		this.accounts = accounts;
	}

	/** Remembers which public Chess.com profile to show. Null removes it. */
	@PutMapping("/chess-com")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void setChessComUsername(@Valid @RequestBody ChessComRequest body, Authentication authentication) {
		this.accounts.setChessComUsername(UUID.fromString(authentication.getName()), body.username());
	}

	/** A POST, because some proxies drop the body of a DELETE. */
	@PostMapping("/delete")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@Valid @RequestBody DeleteRequest body, Authentication authentication, HttpServletRequest request,
			HttpServletResponse response) {
		this.accounts.delete(UUID.fromString(authentication.getName()), body.password());
		new SecurityContextLogoutHandler().logout(request, response, authentication);
	}

	record ChessComRequest(
			@Pattern(regexp = "[A-Za-z0-9_-]{1,50}", message = "Enter a Chess.com username.") String username) {
	}

	record DeleteRequest(@NotBlank(message = "Enter your password.") String password) {
	}

}
