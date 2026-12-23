package com.chessmentor;

import org.springframework.boot.SpringApplication;

public class TestChessMentorApplication {

	public static void main(String[] args) {
		SpringApplication.from(ChessMentorApplication::main).with(TestcontainersConfiguration.class).run(args);
	}

}
