package com.chessmentor.game;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "games")
class Game {

	@Id
	private UUID id;

	private UUID userId;

	private String pgn;

	private String white;

	private String black;

	private String result;

	private String openingMoves;

	private int moveCount;

	private Instant createdAt;

	private Instant updatedAt;

	protected Game() {
	}

	Game(UUID userId, GameRequest content) {
		this.id = UUID.randomUUID();
		this.userId = userId;
		this.createdAt = Instant.now();
		update(content);
	}

	final void update(GameRequest content) {
		this.pgn = content.pgn();
		this.white = content.white();
		this.black = content.black();
		this.result = content.result();
		this.openingMoves = content.openingMoves();
		this.moveCount = content.moveCount();
		this.updatedAt = Instant.now();
	}

	UUID getId() {
		return this.id;
	}

	String getPgn() {
		return this.pgn;
	}

}
