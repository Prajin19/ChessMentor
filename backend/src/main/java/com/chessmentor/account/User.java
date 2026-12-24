package com.chessmentor.account;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "users")
class User {

	@Id
	private UUID id;

	private String email;

	private String passwordHash;

	private String displayName;

	private String chessComUsername;

	private Instant createdAt;

	protected User() {
	}

	User(String email, String passwordHash, String displayName) {
		this.id = UUID.randomUUID();
		this.email = email;
		this.passwordHash = passwordHash;
		this.displayName = displayName;
		this.createdAt = Instant.now();
	}

	UUID getId() {
		return this.id;
	}

	String getEmail() {
		return this.email;
	}

	String getPasswordHash() {
		return this.passwordHash;
	}

	void setPasswordHash(String passwordHash) {
		this.passwordHash = passwordHash;
	}

	String getChessComUsername() {
		return this.chessComUsername;
	}

	void setChessComUsername(String chessComUsername) {
		this.chessComUsername = chessComUsername;
	}

	String getDisplayName() {
		return this.displayName;
	}

}
