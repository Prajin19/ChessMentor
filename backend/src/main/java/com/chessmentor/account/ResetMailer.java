package com.chessmentor.account;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/** Emails password reset links. During development, without a mail server, it logs them instead. */
@Component
class ResetMailer {

	private static final Logger logger = LoggerFactory.getLogger(ResetMailer.class);

	private final ObjectProvider<JavaMailSender> sender;

	private final String host;

	private final String from;

	private final String siteUrl;

	private final boolean logLinks;

	/**
	 * The site's address is a setting. Taking it from the request would let an attacker have
	 * links to their own site emailed to others.
	 */
	ResetMailer(ObjectProvider<JavaMailSender> sender, @Value("${spring.mail.host:}") String host,
			@Value("${spring.mail.username:}") String username,
			@Value("${chessmentor.mail-from:}") String from, @Value("${chessmentor.site-url:}") String siteUrl,
			@Value("${chessmentor.log-reset-links:false}") boolean logLinks) {
		this.sender = sender;
		this.host = host;
		this.from = from.isBlank() ? username : from;
		this.siteUrl = siteUrl.replaceAll("/+$", "");
		this.logLinks = logLinks;
	}

	private boolean canSend() {
		return !this.host.isBlank() && !this.from.isBlank() && !this.siteUrl.isBlank();
	}

	boolean isAvailable() {
		return canSend() || this.logLinks;
	}

	/** Returns whether the mail server accepted the message. */
	boolean send(String email, String token) {
		// Browsers never send the part after "#" to a server, so the token stays out of access logs.
		String link = this.siteUrl + "/reset-password#" + token;
		if (!canSend()) {
			logger.info("No mail server is set up. Password reset link: {}", link);
			return true;
		}
		SimpleMailMessage message = new SimpleMailMessage();
		message.setFrom(this.from);
		message.setTo(email);
		message.setSubject("Reset your ChessMentor password");
		message.setText("""
				Someone asked to reset the password of your ChessMentor account.

				To choose a new password, open this link. It works once, for 30 minutes:

				%s

				If this wasn't you, ignore this email. Your password stays the same.
				""".formatted(link));
		try {
			this.sender.getObject().send(message);
			return true;
		}
		catch (MailException exception) {
			// The message of a mail error can contain the recipient, so only its kind is logged.
			logger.error("Could not send a password reset email: {}", exception.getClass().getSimpleName());
			return false;
		}
	}

}
