package com.chessmentor;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

// Accounts live in our own table, so Spring's generated default user is not wanted.
@ConfigurationPropertiesScan
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class ChessMentorApplication {

	public static void main(String[] args) {
		SpringApplication.run(ChessMentorApplication.class, args);
	}

}
