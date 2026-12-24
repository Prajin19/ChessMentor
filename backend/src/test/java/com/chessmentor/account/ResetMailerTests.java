package com.chessmentor.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

class ResetMailerTests {

	private final JavaMailSender sender = mock();

	private ResetMailer mailer(String host, String siteUrl) {
		ObjectProvider<JavaMailSender> provider = mock();
		given(provider.getObject()).willReturn(this.sender);
		return new ResetMailer(provider, host, "chess@example.com", "", siteUrl, false);
	}

	@Test
	void emailsALinkToTheConfiguredSite() {
		assertThat(mailer("smtp.example.com", "https://chess.example/").send("player@example.com", "abc")).isTrue();
		ArgumentCaptor<SimpleMailMessage> message = ArgumentCaptor.captor();
		verify(this.sender).send(message.capture());
		assertThat(message.getValue().getTo()).containsExactly("player@example.com");
		assertThat(message.getValue().getFrom()).isEqualTo("chess@example.com");
		assertThat(message.getValue().getText()).contains("\nhttps://chess.example/reset-password#abc\n");
	}

	@Test
	void isUnavailableInProductionUntilTheSettingsAreComplete() {
		assertThat(mailer("smtp.example.com", "https://chess.example").isAvailable()).isTrue();
		assertThat(mailer("", "https://chess.example").isAvailable()).isFalse();
		assertThat(mailer("smtp.example.com", "").isAvailable()).isFalse();
	}

	@Test
	void reportsAFailure() {
		willThrow(new MailSendException("no")).given(this.sender).send(any(SimpleMailMessage.class));
		assertThat(mailer("smtp.example.com", "https://chess.example").send("player@example.com", "abc")).isFalse();
	}

}
